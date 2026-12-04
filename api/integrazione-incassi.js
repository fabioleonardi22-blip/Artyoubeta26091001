// Endpoint server-to-server per il rendiconto aggregato degli spettacoli.
// Restituisce solo dati contabili; nessuna email, nome, telefono o codice check-in.
const { rateLimit, applyRateLimitHeaders, rejectRateLimited, setSecurityHeaders, constantTimeEqual } = require("../lib/security");
const { showReceipts } = require("../lib/show-receipts");

function authorized(req, secret) {
  const header = String((req.headers && req.headers.authorization) || "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return !!secret && secret.length >= 32 && constantTimeEqual(token, secret);
}

async function handler(req, res, deps = {}) {
  const env = deps.env || process.env;
  setSecurityHeaders(res);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ ok: false, error: "method_not_allowed" }); }
  const limit = rateLimit(req, { key: "integrazione-incassi-spettacoli", limit: 60, windowMs: 60000 });
  applyRateLimitHeaders(res, limit);
  if (!limit.ok) return rejectRateLimited(res, limit);
  const secret = String(env.ARTYOU_INTEGRATION_SECRET || "");
  if (!secret) return res.status(503).json({ ok: false, error: "integration_not_configured" });
  if (!authorized(req, secret)) return res.status(401).json({ ok: false, error: "unauthorized" });
  let body = req.body || {};
  if (typeof body === "string") {
    if (Buffer.byteLength(body, "utf8") > 4096) return res.status(413).json({ ok: false, error: "payload_too_large" });
    try { body = JSON.parse(body); } catch (_) { return res.status(400).json({ ok: false, error: "invalid_json" }); }
  }
  try {
    const result = await (deps.showReceipts || showReceipts)({ from: String(body.from || ""), to: String(body.to || "") });
    return res.status(200).json(result);
  } catch (error) {
    console.error("INTEGRAZIONE_INCASSI_ERROR", String(error && error.message || error));
    return res.status(503).json({ ok: false, error: "finance_source_unavailable" });
  }
}
module.exports = function(req, res) { return handler(req, res); };
module.exports.handler = handler;
