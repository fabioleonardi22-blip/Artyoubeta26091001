// Prenotazioni di una persona, cercate per email. Usato dal gestionale scuola (area socio)
// attraverso /api/integrazione-prenotazioni: restituisce solo i campi utili all'allievo.
const { query } = require("./db");

const VISIBLE_STATUSES = ["RISERVATO", "PAGATO", "ANNULLATO"];
const STATUS_LABELS = { RISERVATO: "Prenotato", PAGATO: "Pagato", ANNULLATO: "Annullato" };

function toIso(value) {
  if (!value) return "";
  // Le date del database sono UTC: una stringa senza fuso non deve dipendere dal fuso del server.
  const raw = String(value);
  const d = value instanceof Date ? value : new Date(raw.replace(" ", "T") + (/(Z|[+-]\d\d:?\d\d)$/.test(raw) ? "" : "Z"));
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

function mapBooking(r) {
  const active = r.status === "RISERVATO" || r.status === "PAGATO";
  const method = String(r.payment_method || "");
  const provider = String(r.payment_provider || "");
  const hasVerifiedPayment = r.payment_id != null && r.payment_status === "paid";
  const cashConfirmed = r.status === "PAGATO" && /^(in cassa|contanti|cash)$/i.test(method);
  const amount = hasVerifiedPayment ? Number(r.payment_amount) : (cashConfirmed ? Number(r.declared_amount) : NaN);
  return {
    id: String(r.public_id || ""),
    event: String(r.title || ""),
    venue: String(r.venue || ""),
    address: String(r.address || ""),
    startsAt: toIso(r.starts_at),
    dateLabel: String(r.date_label || ""),
    seats: Number(r.seats || 1),
    status: String(r.status || ""),
    statusLabel: STATUS_LABELS[r.status] || String(r.status || ""),
    checkinCode: active ? String(r.checkin_code || "") : "",
    checkedIn: !!r.checked_in_at,
    amount: Number.isFinite(amount) ? Number(amount.toFixed(2)) : null,
    currency: hasVerifiedPayment || cashConfirmed ? String(r.payment_currency || "EUR") : "",
    paymentMethod: method,
    paymentProvider: provider,
    paymentReference: hasVerifiedPayment ? String(r.payment_reference || "") : "",
    paymentDate: hasVerifiedPayment ? toIso(r.payment_created_at) : (cashConfirmed ? toIso(r.updated_at) : ""),
    paymentStatus: hasVerifiedPayment ? "verified" : (cashConfirmed ? "manual_confirmed" : (r.status === "PAGATO" ? "missing" : "not_paid"))
  };
}

async function bookingsForEmail(email, run = query) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return [];
  const placeholders = VISIBLE_STATUSES.map(function() { return "?"; }).join(",");
  const rows = await run(
    `SELECT b.public_id,b.seats,b.status,b.checkin_code,b.checked_in_at,b.updated_at,
            JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.importo')) AS declared_amount,
            JSON_UNQUOTE(JSON_EXTRACT(b.metadata,'$.pagamento')) AS payment_method,
            p.id AS payment_id,p.provider AS payment_provider,p.provider_reference AS payment_reference,
            p.amount AS payment_amount,p.currency AS payment_currency,p.status AS payment_status,
            p.created_at AS payment_created_at,
            e.title,e.venue,e.address,
            COALESCE(d.starts_at,
              (SELECT MIN(d2.starts_at) FROM event_dates d2 WHERE d2.event_id=e.id AND d2.active=1)) AS starts_at,
            d.date_label
       FROM bookings b
       JOIN events e ON e.id=b.event_id
       LEFT JOIN event_dates d ON d.id=b.event_date_id
       LEFT JOIN payments p ON p.id=(
         SELECT p2.id FROM payments p2
          WHERE p2.booking_id=b.id AND p2.status='paid'
          ORDER BY p2.created_at DESC,p2.id DESC LIMIT 1
       )
      WHERE LOWER(b.email)=? AND b.status IN (${placeholders})
      ORDER BY COALESCE(d.starts_at,b.created_at) DESC
      LIMIT 200`,
    [normalized].concat(VISIBLE_STATUSES)
  );
  return (rows || []).map(mapBooking);
}

module.exports = { bookingsForEmail, mapBooking, VISIBLE_STATUSES };
