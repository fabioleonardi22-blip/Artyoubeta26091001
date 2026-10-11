const articles = require("../blog/articles.json").articles;
const allowed = new Set(articles.map(a => {
  try { return new URL(a.image).pathname.split("/").pop(); } catch { return ""; }
}).filter(Boolean));

module.exports = async function handler(req, res) {
  const photo = typeof req.query.photo === "string" ? req.query.photo : "";
  if (!allowed.has(photo)) return res.status(404).end();
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();
  const width = req.query.size === "thumb" ? 700 : 1600;
  try {
    const upstream = await fetch("https://images.unsplash.com/" + photo + "?auto=format&fit=crop&fm=jpg&w=" + width + "&q=82", {
      signal: AbortSignal.timeout(10000), redirect: "error"
    });
    if (!upstream.ok || !String(upstream.headers.get("content-type")).startsWith("image/")) throw new Error("Image unavailable");
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > 8000000) throw new Error("Image too large");
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(req.method === "HEAD" ? undefined : bytes);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).end();
  }
};
