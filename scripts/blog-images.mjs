// Foto per "La finestra sul cortile" da Unsplash (gratuite, con citazione dell'autore).
// Regole Unsplash rispettate: l'immagine resta ospitata su Unsplash (hotlink),
// si segnala il download e si cita il fotografo con il link a Unsplash.
//
// Uso:
//   import { findImage } from "./blog-images.mjs"  → usato da generate-blog.mjs
//   node scripts/blog-images.mjs                    → aggiunge la foto agli articoli che non ce l'hanno
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const UTM = "utm_source=artyou_roma&utm_medium=referral";

// ricerca di riserva per rubrica, se l'articolo non suggerisce parole chiave
export const QUERY_RUBRICA = {
  "Improv around the world": "theatre stage city night",
  "Festival Radar": "theatre festival audience",
  "Impro People": "actor on stage spotlight",
  "Dentro l'improv": "theatre rehearsal actors"
};

const STOPWORDS = new Set(["the","and","for","with","from","into","about","stage","photo","image","show","event","festival"]);
function parole(value) {
  return String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\\s+/)
    .filter(word => word.length > 2 && !STOPWORDS.has(word));
}
function scegli(results, seed, query, describe) {
  if (!results.length) return null;
  const wanted = [...new Set(parole(query))];
  if (!wanted.length) return null;
  const ranked = results.map(item => {
    const haystack = new Set(parole(describe(item)));
    const score = wanted.reduce((sum, word) => sum + (haystack.has(word) ? 1 : 0), 0);
    return {item, score};
  }).sort((a, b) => b.score - a.score);
  const minimum = wanted.length <= 2 ? 1 : 2;
  if (!ranked.length || ranked[0].score < minimum) return null;
  const best = ranked.filter(x => x.score >= ranked[0].score - 1).slice(0, 4);
  let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return best[h % best.length].item;
}

async function findWikimediaImage(query, seed, exclude = []) {
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: "filetype:bitmap " + query,
    gsrnamespace: "6",
    gsrlimit: "12",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "1600",
    format: "json",
    origin: "*"
  });
  const response = await fetch(url, {headers: {"User-Agent": "ArtyouBlogBot/1.0 (https://artyouroma.it; blog image attribution)"}});
  if (!response.ok) throw new Error("Wikimedia Commons: " + response.status);
  const data = await response.json();
  const blocked = new Set(exclude.map(u => String(u || "").split("?")[0]));
  const pages = Object.values(data.query?.pages || {}).filter(page => page.imageinfo?.[0]?.thumburl && !blocked.has(String(page.imageinfo[0].thumburl).split("?")[0]));
  const p = scegli(pages, seed, query, page => page.title + " " + (page.imageinfo?.[0]?.extmetadata?.ImageDescription?.value || ""));
  if (!p) return null;
  const info = p.imageinfo[0];
  const metadata = info.extmetadata || {};
  const strip = value => String(value || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#0*39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  const artist = strip(metadata.Artist?.value) || "Autore su Wikimedia Commons";
  const pageUrl = info.descriptionurl || p.canonicalurl || "https://commons.wikimedia.org/";
  return {
    image: info.thumburl,
    imageThumb: info.thumburl,
    imageAlt: p.title?.replace(/^File:/, "").replace(/\.[^.]+$/, "").replace(/_/g, " ") || query,
    imageCredit: {name: artist, url: pageUrl},
    imageSourceUrl: pageUrl,
    imageLicense: strip(metadata.LicenseShortName?.value || metadata.License?.value)
  };
}

export async function findImage(query, { key = process.env.UNSPLASH_ACCESS_KEY, seed = query, exclude = [] } = {}) {
  if (!query) return null;
  if (key) {
    const url = "https://api.unsplash.com/search/photos?" + new URLSearchParams({
      query, orientation: "landscape", per_page: "10", content_filter: "high"
    });
    try {
      const r = await fetch(url, { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } });
      if (r.ok) {
        const data = await r.json();
        const blocked = new Set(exclude.map(u => String(u || "").split("?")[0]));
        const candidates = (data.results || []).filter(item => !blocked.has(String(item.urls?.raw || "").split("?")[0]));
        const p = scegli(candidates, seed, query, item => [item.alt_description, item.description, ...(item.tags || []).map(tag => tag.title)].filter(Boolean).join(" "));
        if (p) {
          try { await fetch(p.links.download_location, { headers: { Authorization: `Client-ID ${key}` } }); } catch (e) {}
          const base = p.urls.raw + (p.urls.raw.includes("?") ? "&" : "?");
          return {
            image: base + "w=1600&q=75&fm=jpg&fit=crop&ar=16:9",
            imageThumb: base + "w=720&q=70&fm=jpg&fit=crop&ar=16:9",
            imageAlt: p.alt_description || p.description || "",
            imageCredit: { name: p.user?.name || "Unsplash", url: `${p.user?.links?.html || "https://unsplash.com"}?${UTM}` },
            imageSourceUrl: `https://unsplash.com/photos/${p.slug || ""}`.replace(/\\/$/, "") || `https://unsplash.com/?${UTM}`,
            imageLicense: "Unsplash License"
          };
        }
        console.log("Unsplash: nessuna foto per", query);
      } else {
        console.log("Unsplash non disponibile (" + r.status + "), provo Wikimedia Commons.");
      }
    } catch (e) {
      console.log("Unsplash errore, provo Wikimedia Commons:", String(e));
    }
  } else {
    console.log("UNSPLASH_ACCESS_KEY assente: uso Wikimedia Commons.");
  }
  try {
    return await findWikimediaImage(query, seed, exclude);
  } catch (e) {
    console.log("Wikimedia Commons non disponibile:", String(e));
    return null;
  }
}

// Esecuzione diretta: solo audit. Le copertine non vengono più assegnate
// automaticamente agli articoli esistenti: la selezione è editoriale e verificata.
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const dataPath = path.join(root, "blog", "articles.json");
  const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const missing = (data.articles || []).filter(article => !article.image);
  console.log("Assegnazione automatica disattivata: usare copertine selezionate e approvate editorialmente.");
  console.log("Articoli senza copertina:", missing.length);
  if (missing.length) process.exitCode = 1;
}
