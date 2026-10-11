// Prenotazioni di una persona, cercate per email. Usato dal gestionale scuola (area socio)
// attraverso /api/integrazione-prenotazioni: restituisce solo i campi utili all'allievo.
const { query } = require("./db");

const VISIBLE_STATUSES = ["RISERVATO", "PAGATO", "ANNULLATO"];
const STATUS_LABELS = { RISERVATO: "Prenotato", PAGATO: "Pagato", ANNULLATO: "Annullato" };

function toIso(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(String(value).replace(" ", "T"));
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

function mapBooking(r) {
  const active = r.status === "RISERVATO" || r.status === "PAGATO";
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
    checkedIn: !!r.checked_in_at
  };
}

async function bookingsForEmail(email, run = query) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return [];
  const placeholders = VISIBLE_STATUSES.map(function() { return "?"; }).join(",");
  const rows = await run(
    `SELECT b.public_id,b.seats,b.status,b.checkin_code,b.checked_in_at,
            e.title,e.venue,e.address,
            COALESCE(d.starts_at,
              (SELECT MIN(d2.starts_at) FROM event_dates d2 WHERE d2.event_id=e.id AND d2.active=1)) AS starts_at,
            d.date_label
       FROM bookings b
       JOIN events e ON e.id=b.event_id
       LEFT JOIN event_dates d ON d.id=b.event_date_id
      WHERE LOWER(b.email)=? AND b.status IN (${placeholders})
      ORDER BY COALESCE(d.starts_at,b.created_at) DESC
      LIMIT 200`,
    [normalized].concat(VISIBLE_STATUSES)
  );
  return (rows || []).map(mapBooking);
}

module.exports = { bookingsForEmail, mapBooking, VISIBLE_STATUSES };
