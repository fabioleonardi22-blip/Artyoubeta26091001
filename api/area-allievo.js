// Area allievo/socio: dati personali dell'utente collegato.
// Restituisce solo le prenotazioni fatte con l'email Google verificata della sessione:
// nessun altro dato del gestionale è raggiungibile da questo endpoint.
const {
  rateLimit, applyRateLimitHeaders, rejectRateLimited, sameOrigin, setSecurityHeaders
} = require("../lib/security");
const { requireUser, authErrorStatus } = require("../lib/authorization");
const { query } = require("../lib/db");

const VISIBLE_STATUSES = ["RISERVATO", "PAGATO", "ANNULLATO"];
const STATUS_LABELS = { RISERVATO: "Prenotato", PAGATO: "Pagato", ANNULLATO: "Annullato" };

function parseMeta(raw) {
  try { return typeof raw === "string" ? JSON.parse(raw || "{}") : (raw || {}); } catch (_) { return {}; }
}

function toIso(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(String(value).replace(" ", "T"));
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok:false, errore:"method_not_allowed" }); }
  if (!sameOrigin(req)) return res.status(403).json({ ok:false, errore:"origin_non_consentita" });

  const limit = rateLimit(req, { key:"area-allievo", limit:60, windowMs:60 * 1000 });
  applyRateLimitHeaders(res, limit);
  if (!limit.ok) return rejectRateLimited(res, limit);

  let auth;
  try { auth = await requireUser(req, ["user", "admin", "staff", "teacher"]); }
  catch (err) { const code = String(err && err.message || "auth_error"); return res.status(authErrorStatus(code)).json({ ok:false, errore:code }); }

  const email = String(auth.identity && auth.identity.email || "").trim().toLowerCase();
  if (!email) return res.status(403).json({ ok:false, errore:"accesso_non_autorizzato" });

  try {
    const placeholders = VISIBLE_STATUSES.map(function() { return "?"; }).join(",");
    const rows = await query(
      `SELECT b.public_id,b.seats,b.status,b.checkin_code,b.checked_in_at,b.created_at,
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
      [email].concat(VISIBLE_STATUSES)
    );
    const meta = parseMeta(auth.user.metadata);
    const bookings = rows.map(function(r) {
      const active = r.status === "RISERVATO" || r.status === "PAGATO";
      return {
        id:String(r.public_id || ""),
        event:String(r.title || ""),
        venue:String(r.venue || ""),
        address:String(r.address || ""),
        startsAt:toIso(r.starts_at),
        dateLabel:String(r.date_label || ""),
        seats:Number(r.seats || 1),
        status:String(r.status || ""),
        statusLabel:STATUS_LABELS[r.status] || String(r.status || ""),
        checkinCode:active ? String(r.checkin_code || "") : "",
        checkedIn:!!r.checked_in_at
      };
    });
    return res.status(200).json({
      ok:true,
      profile:{
        name:String(auth.user.display_name || auth.identity.name || ""),
        email:email,
        phone:String(meta.phone || "")
      },
      bookings:bookings
    });
  } catch (err) {
    console.error("AREA_ALLIEVO_ERROR", String(err && err.message || err));
    return res.status(503).json({ ok:false, errore:"mysql_unavailable" });
  }
};
