#!/usr/bin/env node
// Verifica del "contratto" tra sito e gestionale SENZA database: fa passare dati di prova
// dalle funzioni vere del sito (feed incassi, prenotazioni dell'allievo) a quelle vere del gestionale
// (sanitizeShowReceipts, sanitizeBookings) e controlla che soldi e informazioni arrivino intatti.
//
//   node scripts/verifica-contratto.mjs [cartella-gestionale/platform]
//   (default: GESTIONALE_DIR oppure ../gestionaleartyou/platform)
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const dir = path.resolve(process.argv[2] || process.env.GESTIONALE_DIR || "../gestionaleartyou/platform");
const modPath = path.join(dir, "lib/site-bookings.js");
if (!fs.existsSync(modPath)) { console.error("Non trovo il gestionale in " + dir + " (passa la cartella platform come argomento)"); process.exit(2); }
const g = await import(pathToFileURL(modPath).href);
const { showReceipts } = require("../lib/show-receipts");
const { bookingsForEmail } = require("../lib/student-bookings");

let errori = 0;
const esito = (ok, msg, dettaglio = "") => { if (!ok) errori++; console.log((ok ? "  ✓ " : "  ✗ ") + msg + (dettaglio && !ok ? "\n      " + dettaglio : "")); };
const EUR = (c) => (c / 100).toFixed(2);

console.log("\n== Incassi spettacoli: sito → gestionale");
const D = "2026-11-20 20:00:00";
const rows = [
  { public_id: "OK-STRIPE", event_title: "Vortice", amount: "24.00", currency: "EUR", provider: "stripe", provider_reference: "pi_1", payment_intent: "pi_1", receipt_kind: "online", payment_date: D },
  { public_id: "OK-PAYPAL", event_title: "ShortYou", amount: "12.00", currency: "EUR", provider: "paypal", provider_reference: "PP1", payment_intent: null, receipt_kind: "online", payment_date: D },
  { public_id: "OK-CASH", event_title: "Vortice", amount: "12", currency: "EUR", provider: null, provider_reference: null, payment_intent: null, receipt_kind: "cash", payment_date: new Date("2026-11-21T19:00:00Z") },
  { public_id: "BAD-ZERO", event_title: "Vortice", amount: "0", currency: "EUR", provider: "stripe", receipt_kind: "online", payment_date: D },
  { public_id: "BAD-USD", event_title: "Vortice", amount: "12", currency: "USD", provider: "paypal", receipt_kind: "online", payment_date: D },
  { public_id: "BAD-DATE", event_title: "Vortice", amount: "12", currency: "EUR", provider: "paypal", receipt_kind: "online", payment_date: null },
  { public_id: "OK-STRIPE", event_title: "Vortice", amount: "24.00", currency: "EUR", provider: "stripe", receipt_kind: "online", payment_date: D }
];
const feed = await showReceipts({}, async () => rows);
const attesi = ["show-booking:OK-STRIPE", "show-booking:OK-PAYPAL", "show-booking:OK-CASH"];
esito(JSON.stringify(feed.receipts.map((r) => r.id)) === JSON.stringify(attesi), "il sito scarta importi nulli, valute diverse, date mancanti e duplicati", feed.receipts.map((r) => r.id).join(", "));
esito(feed.total === "48.00" && feed.count === 3, `totale del feed ${feed.total} € su ${feed.count} incassi (attesi 48.00 € su 3)`);
const rx = g.sanitizeShowReceipts(feed);
esito(rx.length === feed.count, `il gestionale accetta tutti gli incassi inviati dal sito (${rx.length} su ${feed.count})`);
const somma = rx.reduce((s, r) => s + Math.round(r.amount * 100), 0);
esito(EUR(somma) === feed.total, `totale ricevuto dal gestionale ${EUR(somma)} € = totale inviato ${feed.total} €`);
esito(feed.receipts.every((r, i) => rx[i] && rx[i].id === r.id && rx[i].date === r.date && rx[i].amount === r.amount && rx[i].provider === r.provider && rx[i].method === r.method),
  "id, data, importo, metodo e provider arrivano uguali", JSON.stringify(rx));
esito(!JSON.stringify(feed).match(/@|first_name|phone|checkin/i), "il feed non contiene dati personali");
esito(g.sanitizeShowReceipts({ source: "altro", receipts: feed.receipts }).length === 0, "il gestionale rifiuta un feed con origine diversa");
esito(g.sanitizeShowReceipts({ source: feed.source, receipts: [{ ...feed.receipts[0], amount: -5 }, { ...feed.receipts[0], status: "pending" }] }).length === 0, "il gestionale rifiuta importi negativi e incassi non verificati");

console.log("\n== Prenotazioni dell'allievo: sito → area socio del gestionale");
const base = { seats: 2, checkin_code: "CK1", checked_in_at: null, updated_at: "2026-11-21 19:00:00", title: "Vortice", venue: "Teatro", address: "Via X 1", starts_at: "2026-12-12 21:00:00", date_label: "12 dicembre", payment_currency: "EUR" };
const bk = await bookingsForEmail("a@b.it", async () => [
  { ...base, public_id: "B1", status: "PAGATO", payment_id: 1, payment_provider: "stripe", payment_reference: "pi_1", payment_amount: "24.00", payment_status: "paid", payment_created_at: D, payment_method: "Carta", declared_amount: null },
  { ...base, public_id: "B2", status: "PAGATO", payment_id: null, payment_method: "In cassa", declared_amount: "12" },
  { ...base, public_id: "B3", status: "PAGATO", payment_id: null, payment_method: null, declared_amount: null },
  { ...base, public_id: "B4", status: "RISERVATO", payment_id: null },
  { ...base, public_id: "B5", status: "ANNULLATO", payment_id: null }
]);
const sb = g.sanitizeBookings(bk);
esito(sb.length === bk.length, `il gestionale riceve tutte le prenotazioni (${sb.length} su ${bk.length})`);
const per = Object.fromEntries(sb.map((b) => [b.id, b]));
esito(per.B1.paymentStatus === "verified" && per.B1.amount === 24 && per.B1.paymentProvider === "stripe", "pagamento online: verificato, 24 €, Stripe");
esito(per.B2.paymentStatus === "manual_confirmed" && per.B2.amount === 12 && per.B2.paymentProvider === "" , "pagamento in cassa: confermato a mano, 12 €", JSON.stringify(per.B2));
esito(per.B3.paymentStatus === "missing", "PAGATO senza pagamento tracciabile: segnalato come 'missing'");
esito(per.B4.paymentStatus === "not_paid" && per.B4.checkinCode === "CK1", "prenotato non pagato: 'not_paid' con codice di ingresso");
esito(per.B5.checkinCode === "" && per.B5.status === "ANNULLATO", "annullato: nessun codice di ingresso");
esito(sb.every((b) => b.startsAt.startsWith("2026-12-12T21:00") && b.seats === 2 && b.event === "Vortice"), "data, posti ed evento arrivano intatti");

console.log(errori ? `\n${errori} controlli falliti: sito e gestionale non parlano la stessa lingua.` : "\nContratto sito ↔ gestionale rispettato.");
process.exit(errori ? 1 : 0);
