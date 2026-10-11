// Collegamento sito → gestionale scuola. Il gestionale chiede le prenotazioni dell'email
// del socio collegato, autenticandosi con la chiave condivisa ARTYOU_INTEGRATION_SECRET.
// Nessun accesso dal browser: la chiave esiste solo sui due server.
const {
  rateLimit, applyRateLimitHeaders, rejectRateLimited, setSecurityHeaders, constantTimeEqual
} = require("../lib/security");

function authorized(req, secret) {
  if (!secret || secret.length < 32) return false;
  const header = String((req.headers && req.headers.authorization) || "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return constantTimeEqual(token, secret);
}

async function handler(req, res, deps) {
  deps = deps || {};
  const env = deps.env || process.env;
  setSecurityHeaders(res);
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ ok:false, errore:"method_not_allowed" }); }

  const limit = rateLimit(req, { key:"integrazione-prenotazioni", limit:120, windowMs:60 * 1000 });
  applyRateLimitHeaders(res, limit);
  if (!limit.ok) return rejectRateLimited(res, limit);

  const secret = String(env.ARTYOU_INTEGRATION_SECRET || "");
  if (!secret) return res.status(503).json({ ok:false, errore:"integrazione_non_configurata" });
  if (!authorized(req, secret)) return res.status(401).json({ ok:false, errore:"non_autorizzato" });

  let body = req.body || {};
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > 4 * 1024) return res.status(413).json({ ok:false, errore:"payload_too_large" });
    try { body = JSON.parse(body); } catch (_) { return res.status(400).json({ ok:false, errore:"json_non_valido" }); }
  }
  const email = String(body.email || "").trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ ok:false, errore:"email_non_valida" });

  try {
    const bookingsForEmail = deps.bookingsForEmail || require("../lib/student-bookings").bookingsForEmail;
    return res.status(200).json({ ok:true, bookings: await bookingsForEmail(email) });
  } catch (err) {
    console.error("INTEGRAZIONE_PRENOTAZIONI_ERROR", String(err && err.message || err));
    return res.status(503).json({ ok:false, errore:"mysql_unavailable" });
  }
}

module.exports = function(req, res) { return handler(req, res); };
module.exports.handler = handler;
