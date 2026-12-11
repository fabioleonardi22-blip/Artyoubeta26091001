// Endpoint server-to-server per il rendiconto delle raccolte fondi di /sostienici/.
// Gira solo con la chiave condivisa ARTYOU_INTEGRATION_SECRET e restituisce dati contabili aggregati:
// nessun nome, telefono o email degli offerenti.
const { rateLimit, applyRateLimitHeaders, rejectRateLimited, setSecurityHeaders, constantTimeEqual } = require("../lib/security");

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
  const limit = rateLimit(req, { key: "integrazione-raccolte", limit: 60, windowMs: 60000 });
  applyRateLimitHeaders(res, limit);
  if (!limit.ok) return rejectRateLimited(res, limit);
  const secret = String(env.ARTYOU_INTEGRATION_SECRET || "");
  if (!secret) return res.status(503).json({ ok: false, error: "integration_not_configured" });
  if (!authorized(req, secret)) return res.status(401).json({ ok: false, error: "unauthorized" });
  const proxySecret = String(env.ARTYOU_MERCH_PROXY_SECRET || "").trim();
  if (!proxySecret) return res.status(503).json({ ok: false, error: "merch_not_configured" });
  const origin = String(env.ARTYOU_MERCH_API_URL || "https://artyou-merch-api-production.up.railway.app").replace(/\/$/, "");
  try {
    const upstream = await (deps.fetch || fetch)(origin + "/raccolte-feed", {
      method: "GET", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/json", "X-Artyou-Proxy-Secret": proxySecret }
    });
    const data = await upstream.json();
    if (!upstream.ok || !data || data.ok !== true || data.source !== "artyou-fundraising-orders" || !Array.isArray(data.orders))
      return res.status(503).json({ ok: false, error: "finance_source_unavailable" });
    return res.status(200).json(data);
  } catch (error) {
    console.error("INTEGRAZIONE_RACCOLTE_ERROR", String(error && error.message || error));
    return res.status(503).json({ ok: false, error: "finance_source_unavailable" });
  }
}
module.exports = function(req, res) { return handler(req, res); };
module.exports.handler = handler;
