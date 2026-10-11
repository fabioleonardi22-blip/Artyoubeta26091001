const feedHandler = require("./instagram-feed");
let cachedPosts = [];
let expires = 0;
let pending;
async function posts() {
  if (Date.now() < expires) return cachedPosts;
  if (!pending) pending = (async () => {
    let payload;
    await feedHandler({ method: "GET" }, {
      setHeader() {}, status() { return this; }, json(data) { payload = data; }
    });
    if (!payload || !payload.ok) throw new Error("feed_unavailable");
    cachedPosts = payload.posts;
    expires = Date.now() + 60000;
    return cachedPosts;
  })().finally(() => { pending = null; });
  return pending;
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  const id = String(req.query.id || "");
  if (!/^\d{5,30}$/.test(id)) return res.status(400).end();
  try {
    const post = (await posts()).find(item => item.id === id);
    if (!post) return res.status(404).end();
    const url = new URL(post.image_url);
    if (url.protocol !== "https:" || !/(^|\.)cdninstagram\.com$|(^|\.)fbcdn\.net$/.test(url.hostname)) return res.status(502).end();
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
    const type = response.headers.get("content-type") || "";
    if (!response.ok || !/^image\/(jpeg|png|webp|avif)/i.test(type)) return res.status(502).end();
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 8 * 1024 * 1024) return res.status(502).end();
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(bytes);
  } catch (_) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).end();
  }
};
