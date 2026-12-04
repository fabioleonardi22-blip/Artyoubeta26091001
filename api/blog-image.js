const articles = require("../blog/articles.json").articles;
// Proxy only exact image URLs curated in articles.json; never expose an open proxy.
const allowedUrls = new Set(articles.flatMap(a => [a.image, a.imageThumb]).filter(url => {
  try { return new URL(url).protocol === "https:"; } catch { return false; }
}));
const allowedUnsplashPhotos = new Set(articles.map(a => {
  try {
    const url = new URL(a.image);
    return url.hostname === "images.unsplash.com" ? url.pathname.split("/").pop() : "";
  } catch { return ""; }
}).filter(Boolean));

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).end();
  const requestedUrl = typeof req.query.src === "string" ? req.query.src : "";
  const photo = typeof req.query.photo === "string" ? req.query.photo : "";
  let source = "";
  if (requestedUrl && allowedUrls.has(requestedUrl)) source = requestedUrl;
  else if (photo && allowedUnsplashPhotos.has(photo)) {
    const width = req.query.size === "thumb" ? 700 : 1600;
    source = "https://images.unsplash.com/" + photo + "?auto=format&fit=crop&fm=jpg&w=" + width + "&q=82";
  } else return res.status(404).end();
  try {
    const upstream = await fetch(source, {
      signal: AbortSignal.timeout(12000), redirect: "error",
      headers: { "Accept": "image/avif,image/webp,image/*,*/*;q=0.8" }
    });
    if (!upstream.ok || !String(upstream.headers.get("content-type")).startsWith("image/")) throw new Error("Image unavailable");
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > 8000000) throw new Error("Image too large");
    const contentType = String(upstream.headers.get("content-type") || "image/jpeg").split(";")[0];
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(req.method === "HEAD" ? undefined : bytes);
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).end();
  }
};
