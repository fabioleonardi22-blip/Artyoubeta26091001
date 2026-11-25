import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

// QA: ogni immagine pubblicata deve avere fonte, credito e copertina non duplicata.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "blog", "articles.json"), "utf8"));
const articles = data.articles || [];

test("ogni articolo pubblicato ha una copertina editoriale completa", () => {
  assert.ok(articles.length > 0, "archivio articoli vuoto");
  for (const article of articles) {
    assert.match(article.image || "", /^https:\/\//, article.slug + ": immagine assente o non HTTPS");
    assert.match(article.imageThumb || "", /^https:\/\//, article.slug + ": thumbnail assente o non HTTPS");
    assert.ok(article.imageAlt && article.imageAlt.trim().length > 8, article.slug + ": testo alternativo assente");
    assert.ok(article.imageCredit?.name, article.slug + ": autore/credito assente");
    assert.match(article.imageCredit?.url || "", /^https:\/\//, article.slug + ": link credito assente");
    assert.match(article.imageSourceUrl || "", /^https:\/\//, article.slug + ": fonte immagine assente");
    if (/commons\.wikimedia\.org|unsplash\.com/.test(article.imageSourceUrl || "")) assert.ok(article.imageLicense, article.slug + ": licenza immagine assente");
    assert.ok(!/theatre-fallback\.svg/.test(article.image), article.slug + ": immagine generica/fallback");
  }
});

test("nessuna copertina viene riutilizzata da più articoli", () => {
  const used = new Map();
  for (const article of articles) {
    const key = String(article.image || "").split("?")[0];
    assert.ok(!used.has(key), article.slug + " riutilizza la copertina di " + used.get(key));
    used.set(key, article.slug);
  }
});
