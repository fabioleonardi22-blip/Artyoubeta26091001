// Flusso finanziario aggregato sito → gestionale. Non seleziona né restituisce dati personali.
const { query } = require("./db");

function dateOnly(value) {
  if (!value) return "";
  const raw = String(value);
  const d = value instanceof Date ? value : new Date(raw.replace(" ", "T") + (raw.includes("Z") ? "" : "Z"));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function mapReceipt(row) {
  const amount = Number(row.amount);
  if (!Number.isFinite(amount) || amount <= 0 || row.currency !== "EUR") return null;
  const date = dateOnly(row.payment_date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const cash = row.receipt_kind === "cash";
  return {
    id: "show-booking:" + String(row.public_id),
    event: String(row.event_title || "Spettacolo").slice(0, 255),
    date,
    amount: Number(amount.toFixed(2)),
    currency: "EUR",
    method: cash ? "Contanti" : (row.provider === "stripe" ? "Carta (Stripe)" : "PayPal"),
    provider: cash ? "cash" : String(row.provider),
    reference: String(row.payment_intent || row.provider_reference || "").slice(0, 255),
    status: cash ? "manual_confirmed" : "verified"
  };
}

async function showReceipts({ from = "", to = "" } = {}, run = query) {
  if (from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error("Intervallo data non valido");
  if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error("Intervallo data non valido");
  if (from && to && from > to) throw new Error("Intervallo date invertito");
  const rows = await run(
    \`SELECT b.public_id,e.title AS event_title,
            COALESCE(p.amount, JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.importo'))) AS amount,
            COALESCE(p.currency,'EUR') AS currency,
            p.provider,p.provider_reference,
            JSON_UNQUOTE(JSON_EXTRACT(p.payload,'$.payment_intent')) AS payment_intent,
            CASE WHEN p.id IS NULL THEN 'cash' ELSE 'online' END AS receipt_kind,
            COALESCE(p.created_at,b.updated_at) AS payment_date
       FROM bookings b
       JOIN events e ON e.id=b.event_id
       LEFT JOIN payments p ON p.id=(
         SELECT p2.id FROM payments p2
          WHERE p2.booking_id=b.id AND p2.status='paid'
            AND (
              p2.provider='paypal'
              OR (p2.provider='stripe' AND JSON_EXTRACT(p2.payload,'$.livemode')=TRUE)
            )
          ORDER BY p2.created_at DESC,p2.id DESC LIMIT 1
       )
      WHERE b.status='PAGATO'
        AND (
          p.id IS NOT NULL
          OR LOWER(JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.pagamento'))) IN ('in cassa','contanti','cash')
        )
        AND (?='' OR DATE(COALESCE(p.created_at,b.updated_at))>=?)
        AND (?='' OR DATE(COALESCE(p.created_at,b.updated_at))<=?)
      ORDER BY payment_date,b.public_id
      LIMIT 5000\`,
    [from, from, to, to]
  );
  const seen = new Set(), receipts = [];
  for (const row of rows || []) {
    const receipt = mapReceipt(row);
    if (!receipt || seen.has(receipt.id)) continue;
    seen.add(receipt.id);
    receipts.push(receipt);
  }
  return {
    ok: true,
    source: "artyou-show-bookings",
    receipts,
    count: receipts.length,
    total: (receipts.reduce((sum, r) => sum + Math.round(r.amount * 100), 0) / 100).toFixed(2)
  };
}

module.exports = { showReceipts, mapReceipt, dateOnly };
