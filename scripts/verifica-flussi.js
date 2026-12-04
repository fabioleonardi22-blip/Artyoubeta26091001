#!/usr/bin/env node
// Verifica, flusso per flusso, gli scambi economici e le informazioni della piattaforma:
// prenotazioni e pagamenti del sito → incassi inviati al gestionale → eventi → piano operativo,
// più la coerenza interna del gestionale (corsi, iscrizioni, quote, spese, rimborsi, docenti).
//
// SOLA LETTURA: esegue solo SELECT e, se richiesto, una POST al feed incassi (che non scrive nulla).
//
//   DATABASE_URL=mysql://...            node scripts/verifica-flussi.js
//   GESTIONALE_DATABASE_URL=mysql://... (facoltativo: abilita i controlli sul gestionale)
//   ARTYOU_INTEGRATION_SECRET=...       (facoltativo, con --live=https://sito: confronta il feed vero)
//
// Opzioni:
//   --flusso=F1,F4   esegue solo alcuni flussi (F1..F6)
//   --dal=AAAA-MM-GG --al=AAAA-MM-GG   intervallo per il confronto incassi (F2)
//   --live=URL       confronta anche la risposta di URL/api/integrazione-incassi
//   --json           stampa il report in JSON
//   --verbose        mostra tutti gli esempi, non solo i primi 5
//
// Codice di uscita: 0 nessun errore, 1 almeno un errore, 2 impossibile eseguire i controlli.
// Livelli: ERRORE = soldi o dati incoerenti da correggere; AVVISO = da controllare; INFO = da sapere.

"use strict";

const EUR = (n) => (Math.round(Number(n) * 100) / 100).toFixed(2);
const cents = (n) => Math.round(Number(n) * 100);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}/.test(String(v || "")) && !Number.isNaN(Date.parse(String(v).slice(0, 10)));
const isMoney = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

// ---------------------------------------------------------------- Registro dei controlli SQL (sito)
// Ogni controllo SQL elenca le righe che rappresentano un problema: nessuna riga = tutto a posto.
const ACTIVE = `(b.status IN ('RISERVATO','PAGATO') OR (b.status='HOLD' AND (b.hold_expires_at IS NULL OR b.hold_expires_at>UTC_TIMESTAMP())))`;
const LIVE_PAY = `(p.status='paid' AND (p.provider='paypal' OR (p.provider='stripe' AND JSON_EXTRACT(p.payload,'$.livemode')=TRUE)))`;
const CASH = `LOWER(JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.pagamento'))) IN ('in cassa','contanti','cash')`;

const SQL_CHECKS = [
  // ---- F1 · prenotazioni → pagamenti
  { id: "F1.1", flusso: "F1", livello: "ERRORE",
    titolo: "Prenotazioni PAGATO senza incasso tracciabile (né pagamento online né contanti)",
    sql: `SELECT b.public_id AS rif, b.email, b.seats AS posti, b.updated_at AS data
            FROM bookings b
           WHERE b.status='PAGATO'
             AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.booking_id=b.id AND ${LIVE_PAY})
             AND NOT (${CASH})
           ORDER BY b.updated_at DESC LIMIT 200`,
    perche: "Il feed non le conta: nel rendiconto mancherebbe l'incasso." },
  { id: "F1.2", flusso: "F1", livello: "ERRORE",
    titolo: "Pagamenti online incassati ma prenotazione non in stato PAGATO",
    sql: `SELECT b.public_id AS rif, b.status AS stato_prenotazione, p.provider, p.amount AS importo, p.created_at AS data
            FROM payments p JOIN bookings b ON b.id=p.booking_id
           WHERE ${LIVE_PAY} AND b.status<>'PAGATO'
           ORDER BY p.created_at DESC LIMIT 200`,
    perche: "Soldi incassati ma il posto risulta non pagato, scaduto o annullato: serve un rimborso o una correzione." },
  { id: "F1.3", flusso: "F1", livello: "ERRORE",
    titolo: "Prenotazioni con più di un pagamento incassato (possibile doppio addebito)",
    sql: `SELECT b.public_id AS rif, COUNT(*) AS pagamenti, SUM(p.amount) AS totale
            FROM payments p JOIN bookings b ON b.id=p.booking_id
           WHERE p.status='paid' GROUP BY b.id, b.public_id HAVING COUNT(*)>1 LIMIT 200`,
    perche: "Il feed conta solo l'ultimo: gli altri addebiti non compaiono nel rendiconto." },
  { id: "F1.4", flusso: "F1", livello: "ERRORE",
    titolo: "Pagamenti incassati con importo mancante, zero o valuta diversa da EUR",
    sql: `SELECT b.public_id AS rif, p.provider, p.amount AS importo, p.currency AS valuta, p.created_at AS data
            FROM payments p JOIN bookings b ON b.id=p.booking_id
           WHERE p.status='paid' AND (p.amount IS NULL OR p.amount<=0 OR p.currency<>'EUR')
           ORDER BY p.created_at DESC LIMIT 200`,
    perche: "Il feed scarta questi pagamenti." },
  { id: "F1.5", flusso: "F1", livello: "AVVISO",
    titolo: "Importo incassato diverso da posti × contributo dell'evento",
    sql: `SELECT b.public_id AS rif, e.title AS evento, b.seats AS posti,
                 COALESCE(ed.price_override,e.price) AS contributo_unitario,
                 ROUND(b.seats*COALESCE(ed.price_override,e.price),2) AS atteso, p.amount AS incassato
            FROM bookings b
            JOIN events e ON e.id=b.event_id
            LEFT JOIN event_dates ed ON ed.id=b.event_date_id
            JOIN payments p ON p.id=(SELECT p2.id FROM payments p2 WHERE p2.booking_id=b.id AND p2.status='paid'
                                     ORDER BY p2.created_at DESC,p2.id DESC LIMIT 1)
           WHERE b.status='PAGATO' AND COALESCE(ed.price_override,e.price) IS NOT NULL
             AND ABS(p.amount-b.seats*COALESCE(ed.price_override,e.price))>0.01
           ORDER BY b.updated_at DESC LIMIT 200`,
    perche: "Può dipendere da un prezzo cambiato dopo la prenotazione o da uno sconto: va confermato a mano." },
  { id: "F1.6", flusso: "F1", livello: "ERRORE",
    titolo: "Stesso riferimento di pagamento usato da prenotazioni diverse",
    sql: `SELECT p.provider, p.provider_reference AS riferimento, COUNT(DISTINCT p.booking_id) AS prenotazioni
            FROM payments p WHERE p.provider_reference IS NOT NULL AND p.provider_reference<>'' AND p.status='paid'
           GROUP BY p.provider, p.provider_reference HAVING COUNT(DISTINCT p.booking_id)>1 LIMIT 200`,
    perche: "Un solo incasso collegato a più prenotazioni." },
  { id: "F1.7", flusso: "F1", livello: "INFO",
    titolo: "Pagamenti Stripe incassati in modalità test (esclusi dal rendiconto)",
    sql: `SELECT b.public_id AS rif, p.amount AS importo, p.created_at AS data
            FROM payments p JOIN bookings b ON b.id=p.booking_id
           WHERE p.provider='stripe' AND p.status='paid' AND COALESCE(JSON_EXTRACT(p.payload,'$.livemode'),FALSE)<>TRUE
           ORDER BY p.created_at DESC LIMIT 50`,
    perche: "Normale in collaudo; in produzione non dovrebbero comparire." },
  { id: "F1.8", flusso: "F1", livello: "AVVISO",
    titolo: "Prenotazioni in attesa (HOLD) scadute da più di un giorno e mai chiuse",
    sql: `SELECT b.public_id AS rif, b.email, b.hold_expires_at AS scaduta_il
            FROM bookings b WHERE b.status='HOLD' AND b.hold_expires_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)
           ORDER BY b.hold_expires_at DESC LIMIT 200`,
    perche: "Non occupano posti, ma sporcano gli elenchi: vanno portate a SCADUTO." },
  { id: "F1.9", flusso: "F1", livello: "INFO",
    titolo: "Prenotazioni attive senza risposta sulla tessera associativa",
    sql: `SELECT b.public_id AS rif, b.created_at AS data
            FROM bookings b
           WHERE b.status IN ('RISERVATO','PAGATO') AND b.created_at>='2026-12-04'
             AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.tessera')),'')=''
           ORDER BY b.created_at DESC LIMIT 50`,
    perche: "Dal 4 dicembre 2026 la domanda è obbligatoria nel modulo: se compaiono righe il modulo vecchio è ancora in uso." },

  // ---- F3 · posti e check-in
  { id: "F3.1", flusso: "F3", livello: "ERRORE",
    titolo: "Check-in registrato su prenotazioni non attive (annullate, scadute o in attesa scaduta)",
    sql: `SELECT b.public_id AS rif, b.status AS stato, b.checked_in_at AS check_in
            FROM bookings b WHERE b.checked_in_at IS NOT NULL AND NOT ${ACTIVE} LIMIT 200`,
    perche: "Ingresso confermato per un posto che non risulta valido." },
  { id: "F3.2", flusso: "F3", livello: "ERRORE",
    titolo: "Eventi con più posti prenotati della capienza",
    sql: `SELECT e.title AS evento, COALESCE(ed.date_label,'(senza data)') AS data,
                 COALESCE(ed.capacity_override,e.capacity) AS capienza, SUM(b.seats) AS prenotati
            FROM bookings b
            JOIN events e ON e.id=b.event_id
            LEFT JOIN event_dates ed ON ed.id=b.event_date_id
           WHERE ${ACTIVE}
           GROUP BY e.id, e.title, ed.id, ed.date_label, ed.capacity_override, e.capacity
          HAVING COALESCE(ed.capacity_override,e.capacity)>0 AND SUM(b.seats)>COALESCE(ed.capacity_override,e.capacity)
           LIMIT 200`,
    perche: "Overbooking: più persone del teatro." },
  { id: "F3.3", flusso: "F3", livello: "AVVISO",
    titolo: "Prenotazioni attive con posti a zero o email non valida",
    sql: `SELECT b.public_id AS rif, b.seats AS posti, b.email
            FROM bookings b
           WHERE ${ACTIVE} AND (b.seats<1 OR b.email IS NULL OR b.email NOT REGEXP '^[^@ ]+@[^@ ]+\\\\.[^@ ]+$')
           LIMIT 200`,
    perche: "Senza email non partono conferma e promemoria." },

  // ---- F4 · eventi → piano operativo
  { id: "F4.1", flusso: "F4", livello: "ERRORE",
    titolo: "Eventi con pagamento online ma senza contributo o senza capienza",
    sql: `SELECT e.slug, e.title AS evento, e.price AS contributo, e.capacity AS capienza
            FROM events e WHERE e.active=1 AND e.online_payment=1 AND (e.price IS NULL OR e.price<=0 OR e.capacity=0) LIMIT 200`,
    perche: "Il modulo di prenotazione non può calcolare l'importo o i posti." },
  { id: "F4.2", flusso: "F4", livello: "AVVISO",
    titolo: "Eventi futuri senza nessun compito nel piano operativo",
    sql: `SELECT e.id, e.slug, e.title AS evento, MIN(ed.starts_at) AS prima_data
            FROM events e JOIN event_dates ed ON ed.event_id=e.id AND ed.active=1 AND ed.starts_at>=UTC_TIMESTAMP()
           WHERE e.active=1 AND NOT EXISTS (SELECT 1 FROM operational_tasks t WHERE t.event_id=e.id)
           GROUP BY e.id, e.slug, e.title ORDER BY prima_data LIMIT 200`,
    perche: "Nessuno ha generato il piano (SIAE, sicurezza, pagamenti artisti, rendicontazione…)." },
  { id: "F4.3", flusso: "F4", livello: "AVVISO",
    titolo: "Compiti scaduti non completati",
    sql: `SELECT t.id, t.title AS compito, t.due_at AS scadenza,
                 COALESCE(JSON_UNQUOTE(JSON_EXTRACT(t.metadata,'$.taskStatus')),t.status) AS stato
            FROM operational_tasks t
           WHERE t.due_at<UTC_TIMESTAMP()
             AND LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(t.metadata,'$.taskStatus')),t.status)) NOT IN ('done','completato','fatto')
           ORDER BY t.due_at LIMIT 200`,
    perche: "Compiti passati ancora aperti: pagamenti artisti e rendicontazione compresi." },
  { id: "F4.4", flusso: "F4", livello: "AVVISO",
    titolo: "Compiti generati da un evento che non esiste più",
    sql: `SELECT t.id, t.title AS compito, JSON_UNQUOTE(JSON_EXTRACT(t.metadata,'$.parentEventId')) AS evento_origine
            FROM operational_tasks t
           WHERE JSON_UNQUOTE(JSON_EXTRACT(t.metadata,'$.parentEventId')) IS NOT NULL AND t.event_id IS NULL LIMIT 200`,
    perche: "L'evento è stato cancellato ma i compiti sono rimasti." },
  { id: "F4.5", flusso: "F4", livello: "AVVISO",
    titolo: "Compiti dei prossimi 14 giorni senza responsabile o con responsabile disattivato",
    sql: `SELECT t.id, t.title AS compito, t.due_at AS scadenza, COALESCE(u.display_name,'(nessuno)') AS responsabile
            FROM operational_tasks t LEFT JOIN users u ON u.id=t.owner_user_id
           WHERE t.due_at BETWEEN UTC_TIMESTAMP() AND DATE_ADD(UTC_TIMESTAMP(),INTERVAL 14 DAY)
             AND LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(t.metadata,'$.taskStatus')),t.status)) NOT IN ('done','completato','fatto')
             AND (t.owner_user_id IS NULL OR u.active=0)
           ORDER BY t.due_at LIMIT 200`,
    perche: "Nessuno riceverà il promemoria." },
  { id: "F4.6", flusso: "F4", livello: "AVVISO",
    titolo: "Date evento senza data né etichetta",
    sql: `SELECT e.title AS evento, ed.id AS id_data FROM event_dates ed JOIN events e ON e.id=ed.event_id
           WHERE e.active=1 AND ed.active=1 AND ed.starts_at IS NULL AND (ed.date_label IS NULL OR ed.date_label='') LIMIT 200`,
    perche: "Il piano operativo non può collocarle nel calendario." },

  // ---- F5 · merchandising / raccolta fondi
  { id: "F5.1", flusso: "F5", livello: "AVVISO",
    titolo: "Ordini con totale diverso dalla somma delle righe",
    sql: `SELECT o.order_code AS rif, o.status AS stato, o.total AS totale_ordine,
                 ROUND(SUM(i.quantity*COALESCE(i.unit_price,0)),2) AS somma_righe
            FROM merch_orders o JOIN merch_order_items i ON i.order_id=o.id
           GROUP BY o.id, o.order_code, o.status, o.total
          HAVING ABS(o.total-SUM(i.quantity*COALESCE(i.unit_price,0)))>0.01 LIMIT 200`,
    perche: "Sconti o correzioni manuali da confermare." },
  { id: "F5.2", flusso: "F5", livello: "AVVISO",
    titolo: "Ordini con numero pezzi diverso dalla somma delle righe, o senza righe",
    sql: `SELECT o.order_code AS rif, o.status AS stato, o.pieces AS pezzi_ordine, COALESCE(SUM(i.quantity),0) AS pezzi_righe
            FROM merch_orders o LEFT JOIN merch_order_items i ON i.order_id=o.id
           GROUP BY o.id, o.order_code, o.status, o.pieces
          HAVING o.pieces<>COALESCE(SUM(i.quantity),0) LIMIT 200`,
    perche: "Il magazzino potrebbe non tornare." }
];

// ---------------------------------------------------------------- Esecuzione dei controlli SQL
async function runSqlChecks(q, wanted) {
  const out = [];
  for (const c of SQL_CHECKS) {
    if (wanted && !wanted.has(c.flusso)) continue;
    try {
      const rows = await q(c.sql, c.params || []);
      out.push({ id: c.id, flusso: c.flusso, livello: c.livello, titolo: c.titolo, perche: c.perche,
                 n: rows.length, esempi: rows.map(plain) });
    } catch (e) {
      out.push({ id: c.id, flusso: c.flusso, livello: "AVVISO", titolo: c.titolo + " (controllo non eseguibile)",
                 perche: "Errore SQL: " + String(e && e.message || e).slice(0, 160), n: 1, esempi: [], nonEseguito: true });
    }
  }
  return out;
}

function plain(row) {
  const o = {};
  for (const [k, v] of Object.entries(row || {})) {
    o[k] = v instanceof Date ? v.toISOString().slice(0, 19).replace("T", " ") : (v !== null && typeof v === "object" ? JSON.stringify(v) : v);
  }
  return o;
}

// ---------------------------------------------------------------- F2 · feed incassi sito → gestionale
// Ricalcola gli incassi con una query indipendente e li confronta con showReceipts() (e, con --live, con l'endpoint vero).
async function checkReceiptsFeed(q, { dal = "", al = "", live = "", secret = "", fetchImpl = globalThis.fetch, showReceipts } = {}) {
  const out = [];
  const feed = await showReceipts({ from: dal, to: al }, q);
  const ids = feed.receipts.map((r) => r.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  out.push({ id: "F2.1", flusso: "F2", livello: dup.length ? "ERRORE" : "INFO",
    titolo: "Identificativi duplicati nel feed incassi", perche: "Il gestionale li scarterebbe come duplicati.",
    n: dup.length, esempi: dup.slice(0, 20).map((id) => ({ id })) });

  const rows = await q(
    `SELECT b.public_id, COALESCE(p.amount, JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.importo'))) AS amount,
            CASE WHEN p.id IS NULL THEN 'cash' ELSE 'online' END AS kind
       FROM bookings b
       LEFT JOIN payments p ON p.id=(SELECT p2.id FROM payments p2 WHERE p2.booking_id=b.id AND ${LIVE_PAY.replace(/\bp\./g, "p2.")}
                                      ORDER BY p2.created_at DESC,p2.id DESC LIMIT 1)
      WHERE b.status='PAGATO' AND (p.id IS NOT NULL OR ${CASH})
        AND (?='' OR DATE(COALESCE(p.created_at,b.updated_at))>=?) AND (?='' OR DATE(COALESCE(p.created_at,b.updated_at))<=?)`,
    [dal, dal, al, al]);
  const valid = rows.filter((r) => isMoney(r.amount) && Number(r.amount) > 0);
  const sqlTotal = valid.reduce((s, r) => s + cents(r.amount), 0);
  const feedTotal = feed.receipts.reduce((s, r) => s + cents(r.amount), 0);
  const scartati = rows.length - valid.length;
  out.push({ id: "F2.2", flusso: "F2", livello: sqlTotal === feedTotal && valid.length === feed.count ? "INFO" : "ERRORE",
    titolo: `Feed incassi (${feed.count} incassi, ${EUR(feedTotal / 100)} €) contro ricalcolo indipendente (${valid.length} incassi, ${EUR(sqlTotal / 100)} €)`,
    perche: sqlTotal === feedTotal && valid.length === feed.count ? "Coincidono." : "Differenza di " + EUR((sqlTotal - feedTotal) / 100) + " € e " + (valid.length - feed.count) + " incassi: il gestionale riceve un rendiconto diverso dal sito.",
    n: sqlTotal === feedTotal && valid.length === feed.count ? 0 : 1, esempi: [], totale: EUR(feedTotal / 100) });
  if (scartati) out.push({ id: "F2.3", flusso: "F2", livello: "ERRORE", titolo: "Incassi con importo non valido scartati dal feed",
    perche: "Soldi presenti nel sito ma non trasmessi al gestionale.", n: scartati, esempi: rows.filter((r) => !(isMoney(r.amount) && Number(r.amount) > 0)).slice(0, 20).map(plain) });

  if (live) {
    const url = live.replace(/\/$/, "") + "/api/integrazione-incassi";
    if (!secret) out.push({ id: "F2.4", flusso: "F2", livello: "AVVISO", titolo: "Confronto con l'endpoint pubblicato non eseguito",
      perche: "Manca ARTYOU_INTEGRATION_SECRET.", n: 1, esempi: [] });
    else {
      try {
        const res = await fetchImpl(url, { method: "POST", headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
          body: JSON.stringify({ from: dal, to: al }), redirect: "error" });
        const data = await res.json().catch(() => null);
        const ok = res.ok && data && data.ok;
        const same = ok && data.count === feed.count && String(data.total) === EUR(feedTotal / 100);
        out.push({ id: "F2.4", flusso: "F2", livello: same ? "INFO" : "ERRORE",
          titolo: ok ? `Endpoint pubblicato: ${data.count} incassi, ${data.total} € (locale: ${feed.count}, ${EUR(feedTotal / 100)} €)` : `Endpoint pubblicato non raggiungibile (HTTP ${res.status})`,
          perche: same ? "Coincide con il database." : "Il sito pubblicato e il database non danno lo stesso rendiconto.", n: same ? 0 : 1, esempi: [] });
      } catch (e) {
        out.push({ id: "F2.4", flusso: "F2", livello: "ERRORE", titolo: "Endpoint pubblicato non raggiungibile",
          perche: String(e && e.message || e).slice(0, 160), n: 1, esempi: [] });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- F6 · coerenza interna del gestionale (puro, testabile)
function checkGestionaleState(state, { siteTeacherEmails = null } = {}) {
  const out = [];
  const list = (k) => Array.isArray(state && state[k]) ? state[k] : [];
  const add = (id, livello, titolo, perche, items) => out.push({ id, flusso: "F6", livello: items.length ? livello : "INFO", titolo, perche, n: items.length, esempi: items.slice(0, 200) });
  const byId = (k) => new Map(list(k).map((r) => [String(r.id), r]));
  const users = byId("users"), courses = byId("courses"), enrollments = byId("enrollments"), memberships = byId("memberships");
  const dupes = (arr, key) => { const seen = new Set(), d = []; for (const r of arr) { const v = String(key(r) || ""); if (!v) continue; if (seen.has(v)) d.push(v); seen.add(v); } return d; };

  const pay = list("payments");
  add("F6.1", "ERRORE", "Pagamenti dei corsi con importo o data non validi", "Entrano male nei totali del rendiconto.",
    pay.filter((p) => !(isMoney(p.importo) && Number(p.importo) > 0) || !isDate(p.data)).map((p) => ({ id: p.id, importo: p.importo, data: p.data })));
  add("F6.2", "ERRORE", "Pagamenti collegati a un'iscrizione inesistente", "Incasso senza allievo né corso.",
    pay.filter((p) => !enrollments.has(String(p.iscrizione))).map((p) => ({ id: p.id, iscrizione: p.iscrizione, importo: p.importo })));
  add("F6.3", "ERRORE", "Stessa sessione Stripe registrata più volte", "Possibile incasso contato due volte.",
    dupes(pay, (p) => p.stripeSession).map((s) => ({ stripeSession: s })));
  add("F6.4", "ERRORE", "Identificativi di pagamento duplicati", "Righe sovrapposte nel registro.", dupes(pay, (p) => p.id).map((id) => ({ id })));

  const mp = list("membershipPayments");
  add("F6.5", "ERRORE", "Quote associative con importo/data non validi o tessera inesistente", "Tessere pagate non collegate o importi errati.",
    mp.filter((p) => !(isMoney(p.importo) && Number(p.importo) > 0) || !isDate(p.data) || !memberships.has(String(p.tessera ?? p.membership)))
      .map((p) => ({ id: p.id, tessera: p.tessera ?? p.membership, importo: p.importo, data: p.data })));
  add("F6.6", "ERRORE", "Tessere con utente inesistente o numero duplicato", "Soci non identificabili.",
    list("memberships").filter((m) => !users.has(String(m.utente))).map((m) => ({ id: m.id, utente: m.utente }))
      .concat(dupes(list("memberships"), (m) => m.numero).map((n) => ({ numero_duplicato: n }))));

  const spese = ["expenses", "refunds", "transfers", "otherMovements"];
  for (const k of spese) {
    const bad = list(k).filter((r) => !(isMoney(r.importo) && Number(r.importo) !== 0) || !isDate(r.data)).map((r) => ({ id: r.id, importo: r.importo, data: r.data }));
    add("F6.7" + k[0], "ERRORE", `Movimenti in "${k}" con importo o data non validi`, "Uscite/entrate fuori controllo nel rendiconto.", bad);
  }
  add("F6.8", "ERRORE", "Rimborsi e bonifici ai docenti con docente inesistente", "Pagamento a una persona non in anagrafica.",
    list("refunds").concat(list("transfers")).filter((r) => r.docente && !users.has(String(r.docente))).map((r) => ({ id: r.id, docente: r.docente, importo: r.importo })));

  add("F6.9", "ERRORE", "Iscrizioni con utente o corso inesistente", "Allievi senza anagrafica o corso.",
    list("enrollments").filter((e) => !users.has(String(e.utente)) || !courses.has(String(e.corso))).map((e) => ({ id: e.id, utente: e.utente, corso: e.corso })));
  add("F6.10", "AVVISO", "Corsi con docente inesistente", "Il corso non compare nell'area docente.",
    list("courses").filter((c) => c.docente && !users.has(String(c.docente))).map((c) => ({ id: c.id, corso: c.nome, docente: c.docente })));
  const activeByCourse = new Map();
  for (const e of list("enrollments")) if (!e.sospesa) activeByCourse.set(String(e.corso), (activeByCourse.get(String(e.corso)) || 0) + 1);
  add("F6.11", "AVVISO", "Corsi con più iscritti attivi dei posti", "Posti oltre la capienza dichiarata.",
    list("courses").filter((c) => Number.isInteger(c.posti) && c.posti > 0 && (activeByCourse.get(String(c.id)) || 0) > c.posti)
      .map((c) => ({ corso: c.nome, posti: c.posti, iscritti: activeByCourse.get(String(c.id)) })));
  const paidEnr = new Set(pay.map((p) => String(p.iscrizione)));
  const senzaPag = list("enrollments").filter((e) => !e.sospesa && !paidEnr.has(String(e.id)));
  add("F6.12", "INFO", "Iscrizioni attive senza alcun pagamento registrato", "Da verificare con la segreteria (omaggi, borse, pagamenti da incassare).",
    senzaPag.slice(0, 50).map((e) => ({ id: e.id, utente: (users.get(String(e.utente)) || {}).nome || e.utente, corso: (courses.get(String(e.corso)) || {}).nome || e.corso })));
  add("F6.13", "ERRORE", "Movimenti di cassa (ledger) con importo/data non validi, id duplicati o corso inesistente", "Registro contabile incoerente.",
    list("ledger").filter((r) => (r.importo !== undefined && !isMoney(r.importo)) || (r.data !== undefined && r.data !== "" && !isDate(r.data)) || (r.corso && !courses.has(String(r.corso))))
      .map((r) => ({ id: r.id, tipo: r.tipo, importo: r.importo, data: r.data, corso: r.corso }))
      .concat(dupes(list("ledger"), (r) => r.id).map((id) => ({ id_duplicato: id }))));

  const emails = dupes(list("users"), (u) => String(u.email || "").trim().toLowerCase());
  add("F6.14", "ERRORE", "Utenti con la stessa email", "Doppie anagrafiche: pagamenti e tessere divisi tra due persone.", emails.map((e) => ({ email: e })));

  if (siteTeacherEmails) {
    const docenti = list("users").filter((u) => /docent/i.test(String(u.ruolo || "")) && !u.testAccount && u.email);
    add("F6.15", "AVVISO", "Docenti del gestionale che non sono responsabili nel piano operativo del sito", "Non possono ricevere compiti né promemoria.",
      docenti.filter((u) => !siteTeacherEmails.has(String(u.email).trim().toLowerCase())).map((u) => ({ docente: u.nome, email: u.email })));
  }
  return out;
}

// ---------------------------------------------------------------- Report
function summarize(findings) {
  const count = (l) => findings.filter((f) => f.livello === l && f.n > 0).length;
  return { errori: count("ERRORE"), avvisi: count("AVVISO"), info: findings.filter((f) => f.livello === "INFO" && f.n > 0).length, controlli: findings.length };
}

const FLUSSI = {
  F1: "Prenotazioni e pagamenti del sito",
  F2: "Incassi: dal sito al gestionale (feed del rendiconto)",
  F3: "Posti e check-in",
  F4: "Eventi → piano operativo",
  F5: "Merchandising e raccolta fondi",
  F6: "Gestionale: corsi, iscrizioni, quote, spese, rimborsi, docenti"
};

function render(findings, { verbose = false } = {}) {
  const lines = [], mark = { ERRORE: "✗", AVVISO: "!", INFO: "i" };
  for (const f of Object.keys(FLUSSI)) {
    const items = findings.filter((x) => x.flusso === f);
    if (!items.length) continue;
    lines.push("", `== ${f} · ${FLUSSI[f]}`);
    for (const x of items) {
      if (x.n === 0) { lines.push(`  ✓ ${x.id} ${x.titolo}`); continue; }
      lines.push(`  ${mark[x.livello]} ${x.id} [${x.livello}] ${x.titolo}${x.esempi.length || x.n > 1 ? ` — ${x.n}` : ""}`);
      if (x.perche) lines.push(`      ${x.perche}`);
      for (const e of x.esempi.slice(0, verbose ? 200 : 5)) lines.push("      · " + Object.entries(e).map(([k, v]) => `${k}=${v}`).join("  "));
      if (!verbose && x.esempi.length > 5) lines.push(`      … altri ${x.esempi.length - 5} (usa --verbose)`);
    }
  }
  const s = summarize(findings);
  lines.push("", `Riepilogo: ${s.errori} errori, ${s.avvisi} avvisi, ${s.info} informazioni su ${s.controlli} controlli.`,
    s.errori ? "Ci sono errori da correggere." : (s.avvisi ? "Nessun errore, ma ci sono avvisi da guardare." : "Tutto coerente."));
  return lines.join("\n");
}

function parseArgs(argv) {
  const a = { flussi: null, json: false, verbose: false, dal: "", al: "", live: "" };
  for (const x of argv) {
    if (x === "--json") a.json = true;
    else if (x === "--verbose") a.verbose = true;
    else if (x.startsWith("--flusso=")) a.flussi = new Set(x.slice(9).toUpperCase().split(",").filter(Boolean));
    else if (x.startsWith("--dal=")) a.dal = x.slice(6);
    else if (x.startsWith("--al=")) a.al = x.slice(5);
    else if (x.startsWith("--live=")) a.live = x.slice(7);
    else throw new Error("Opzione sconosciuta: " + x);
  }
  for (const d of [a.dal, a.al]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Data non valida (usa AAAA-MM-GG): " + d);
  return a;
}

// ---------------------------------------------------------------- Programma principale
async function loadGestionaleState(url, env = process.env) {
  const mysql = require("mysql2/promise");
  const u = new URL(url);
  const cfg = { host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.replace(/^\//, "")), timezone: "Z" };
  if (String(env.GESTIONALE_MYSQL_SSL || "").toLowerCase() === "true") cfg.ssl = { rejectUnauthorized: false };
  const conn = await mysql.createConnection(cfg);
  try {
    const [rows] = await conn.query("SELECT payload FROM ag_state WHERE id=1");
    if (!rows.length) throw new Error("ag_state vuota");
    return typeof rows[0].payload === "string" ? JSON.parse(rows[0].payload) : rows[0].payload;
  } finally { await conn.end(); }
}

async function main(argv = process.argv.slice(2), env = process.env) {
  const args = parseArgs(argv);
  const want = (f) => !args.flussi || args.flussi.has(f);
  const findings = [];
  let db;

  if (!env.DATABASE_URL && !env.MYSQL_URL) throw new Error("DATABASE_URL non configurato (database del sito)");
  db = require("../lib/db");
  const q = (sql, params) => db.query(sql, params);
  try {
    findings.push(...await runSqlChecks(q, args.flussi));
    if (want("F2")) findings.push(...await checkReceiptsFeed(q, { dal: args.dal, al: args.al, live: args.live, secret: env.ARTYOU_INTEGRATION_SECRET || "",
      showReceipts: require("../lib/show-receipts").showReceipts }));
    if (want("F6")) {
      if (!env.GESTIONALE_DATABASE_URL) findings.push({ id: "F6.0", flusso: "F6", livello: "AVVISO", titolo: "Controlli sul gestionale non eseguiti",
        perche: "Imposta GESTIONALE_DATABASE_URL (sola lettura) per verificare corsi, iscrizioni, quote e spese.", n: 1, esempi: [] });
      else {
        const state = await loadGestionaleState(env.GESTIONALE_DATABASE_URL, env);
        let teachers = null;
        try { teachers = new Set((await q("SELECT LOWER(email) AS e FROM users WHERE active=1")).map((r) => r.e)); } catch (_) { teachers = null; }
        findings.push(...checkGestionaleState(state, { siteTeacherEmails: teachers }));
      }
    }
  } finally { if (db && db.getPool) { try { await db.getPool().end(); } catch (_) {} } }

  findings.sort((a, b) => a.id.localeCompare(b.id, "it", { numeric: true }));
  const s = summarize(findings);
  if (args.json) console.log(JSON.stringify({ generato: new Date().toISOString(), riepilogo: s, controlli: findings }, null, 2));
  else console.log(render(findings, { verbose: args.verbose }));
  return s.errori ? 1 : 0;
}

if (require.main === module) {
  main().then((code) => process.exit(code), (err) => { console.error("Impossibile eseguire i controlli: " + String(err && err.message || err)); process.exit(2); });
}

module.exports = { SQL_CHECKS, runSqlChecks, checkReceiptsFeed, checkGestionaleState, summarize, render, parseArgs, main };
