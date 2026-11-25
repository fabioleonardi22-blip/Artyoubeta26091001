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

test("ogni pagina articolo pubblica la stessa copertina nell'HTML, in Open Graph e nel JSON-LD", () => {
  for (const article of articles) {
    const file = path.join(root, "la-finestra-sul-cortile", article.slug, "index.html");
    assert.ok(fs.existsSync(file), article.slug + ": pagina HTML assente");
    const html = fs.readFileSync(file, "utf8");
    const escapedImage = article.image.replace(/&/g, "&amp;");
    assert.ok(html.includes('src="' + escapedImage + '"'), article.slug + ": copertina non incorporata nell'HTML");
    assert.ok(html.includes('<meta property="og:image" content="' + escapedImage + '">'), article.slug + ": og:image non aggiornato");
    const match = html.match(/<script type="application\\/ld\\+json">([\\s\\S]*?)<\\/script>/);
    assert.ok(match, article.slug + ": JSON-LD assente");
    assert.equal(JSON.parse(match[1]).image, article.image, article.slug + ": BlogPosting.image non coerente");
  }
});
