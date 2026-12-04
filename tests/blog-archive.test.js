"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const data = require("../blog/articles.json");
const client = fs.readFileSync(path.join(root, "blog/blog.js"), "utf8");
const radar = fs.readFileSync(path.join(root, "api/improv-festivals.js"), "utf8");

test("blog articles have unique slugs and URLs", () => {
  assert.ok(Array.isArray(data.articles));
  assert.ok(data.articles.length > 0);
  const slugs = data.articles.map((a) => a.slug);
  const urls = data.articles.map((a) => a.url);
  assert.equal(new Set(slugs).size, slugs.length, "duplicate article slug");
  assert.equal(new Set(urls).size, urls.length, "duplicate article URL");
});

test("every article has valid metadata and a published page", () => {
  const categories = new Set([
    "Improv around the world",
    "Festival Radar",
    "Impro People",
    "Dentro l'improv",
  ]);
  for (const article of data.articles) {
    assert.ok(article.title && article.excerpt, `missing text: ${article.slug}`);
    assert.ok(categories.has(article.category), `unknown category: ${article.slug}`);
    assert.match(article.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(article.url.startsWith("/la-finestra-sul-cortile/"), `unexpected URL: ${article.slug}`);
    const page = path.join(root, article.url.replace(/^\/+|\/+$/g, ""), "index.html");
    assert.ok(fs.existsSync(page), `article page missing: ${article.slug}`);
  }
});

test("archive filters count only cards actually shown and do not repeat the featured article", () => {
  assert.match(client, /all\.filter\(function\(a,i\)\{return i>0&&\(filter==="all"\|\|a\.category===filter\)\}\)/);
  assert.match(client, /textContent=list\.length\+/);
  assert.doesNotMatch(client, /filter==="all"\?all\.length:list\.length/);
});

test("article feed failure produces a clear state and does not stop Festival Radar", () => {
  assert.match(client, /Archivio momentaneamente non disponibile/);
  assert.match(client, /loadFestivalRadar\(\);\s*render\(\);\s*\}\);/);
});

test("Festival Radar does not ship hard-coded expired fallback events", () => {
  assert.match(radar, /const FALLBACK = \[\]/);
  assert.match(radar, /fallback:true,items:FALLBACK/);
  assert.doesNotMatch(radar, /New Zealand Improv Festival|Improv Fest Ireland/);
});

test("article images do not depend on the optional image proxy and have a local fallback", () => {
  // 1 articolo = 1 immagine editoriale: nessuna foto generica riassegnata ad altri articoli.
  assert.doesNotMatch(client, /fallbackFor\(/);
  // Senza immagine propria si usa l'illustrazione neutra locale.
  assert.match(client, /var src=\(thumb&&a\.imageThumb\)\|\|a\.image\|\|"\/img\/blog\/theatre-fallback\.svg";/);
  // Se il proxy /api/blog-image fallisce, si prova la foto originale e poi l'illustrazione locale.
  assert.match(client, /var remote=\/\^\\\/api\\\/blog-image\\\?\/\.test\(original\);/);
  assert.match(client, /candidates\.push\("\/img\/blog\/theatre-fallback\.svg"\)/);
  assert.match(client, /document\.addEventListener\("error",function\(e\)\{/);
  assert.doesNotMatch(client, /return match\?"\/api\/blog-image/);
});
