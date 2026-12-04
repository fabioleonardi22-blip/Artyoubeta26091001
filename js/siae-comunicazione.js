// Comunicazione SIAE per spettacoli ed eventi senza opere tutelate (improvvisazione).
// Usato da Gestionale Eventi (/gestionale/?sezione=eventi) e Piano Operativo (/calendario-docenti/).
// Apre un modulo modificabile precompilato con i dati dell'evento; "Invia" apre l'email pronta
// verso l'indirizzo SIAE di Roma nel programma di posta di chi è collegato.
(function (root) {
  "use strict";

  // Indirizzo SIAE di Roma usato come destinatario predefinito.
  // Si può cambiare dal modulo: il valore inserito resta salvato in questo browser.
  var SIAE_ROMA_EMAIL = "";
  var STORE_KEY = "artyou-siae-mittente-v1";
  var EVENT_TYPES = ["Spettacolo", "Workshop", "WorkshoW", "Festival", "YEP", "SAGGI"];

  var MUSIC = {
    none: "Durante l'evento non sarà diffusa musica di alcun tipo, né dal vivo né registrata.",
    live: "Eventuali accompagnamenti musicali saranno improvvisati dal vivo da musicisti della compagnia, senza esecuzione di brani preesistenti.",
    recorded: "Durante l'evento saranno diffusi i seguenti brani registrati, per i quali resta dovuto il relativo compenso: "
  };

  var MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

  function formatDate(value) {
    var s = String(value || "").trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
    if (!m) return s;
    var out = Number(m[3]) + " " + MESI[Number(m[2]) - 1] + " " + m[1];
    if (m[4]) out += ", ore " + m[4] + ":" + m[5];
    return out;
  }

  function defaults() {
    return {
      to: SIAE_ROMA_EMAIL,
      association: "Associazione Artyou Roma",
      seat: "",
      taxCode: "",
      signer: "",
      role: "Legale rappresentante",
      phone: "",
      email: "info@artyouroma.it"
    };
  }

  function loadSender() {
    var d = defaults();
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      Object.keys(d).forEach(function (k) { if (saved[k]) d[k] = saved[k]; });
    } catch (e) { /* storage non disponibile: si usano i valori predefiniti */ }
    return d;
  }

  function saveSender(data) {
    try {
      var keep = {};
      Object.keys(defaults()).forEach(function (k) { keep[k] = data[k] || ""; });
      localStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch (e) { /* ignora */ }
  }

  function buildSubject(d) {
    var first = (d.dates && d.dates[0]) ? formatDate(d.dates[0]) : "";
    return "Comunicazione spettacolo di improvvisazione teatrale – " + (d.title || "[titolo]") + (first ? " – " + first : "");
  }

  function buildBody(d) {
    var dates = (d.dates || []).map(formatDate).filter(Boolean);
    var lines = [];
    lines.push("Spett.le SIAE – Roma,");
    lines.push("");
    lines.push("con la presente, in qualità di " + (d.role || "legale rappresentante").toLowerCase() + " di " + (d.association || "[associazione]") +
      (d.seat ? ", con sede in " + d.seat : "") + (d.taxCode ? ", C.F./P.IVA " + d.taxCode : "") + ", comunichiamo lo svolgimento del seguente evento:");
    lines.push("");
    lines.push("- Titolo: " + (d.title || "[titolo]"));
    if (d.eventType) lines.push("- Tipo: " + d.eventType);
    lines.push("- " + (dates.length > 1 ? "Date: " : "Data: ") + (dates.length ? dates.join("; ") : "[data e orario]"));
    lines.push("- Luogo: " + ([d.venue, d.address].filter(Boolean).join(", ") || "[luogo e indirizzo]"));
    lines.push("- Ingresso: " + (d.entry || "[ingresso]"));
    if (d.capacity) lines.push("- Capienza prevista: " + d.capacity + " spettatori");
    lines.push("");
    lines.push("Lo spettacolo è di improvvisazione teatrale: non si basa su alcun copione, testo drammatico o opera preesistente. Scene, dialoghi e personaggi vengono creati dagli attori sul momento, a partire dagli spunti forniti dal pubblico.");
    lines.push("");
    if (d.music === "recorded") {
      lines.push("Durante l'evento non saranno rappresentati testi tutelati dal repertorio SIAE. " + MUSIC.recorded + (d.tracks || "[elenco brani]") + ".");
      lines.push("");
      lines.push("Vi chiediamo pertanto di indicarci il compenso dovuto per la sola parte musicale e le modalità di pagamento.");
    } else {
      lines.push("Dichiariamo inoltre che durante l'evento non saranno utilizzate opere tutelate dal repertorio SIAE, né testi né musiche. " + (MUSIC[d.music] || MUSIC.none));
      lines.push("");
      lines.push("Riteniamo pertanto che per l'evento non sia dovuto alcun compenso per diritto d'autore. Restiamo comunque a disposizione per fornire ulteriori informazioni o documentazione e vi chiediamo cortesemente di segnalarci se fossero necessari adempimenti ulteriori.");
    }
    if (d.extra) { lines.push(""); lines.push(d.extra); }
    lines.push("");
    lines.push("Cordiali saluti,");
    lines.push("");
    lines.push(d.signer || "[Nome e cognome]");
    if (d.role) lines.push(d.role);
    lines.push(d.association || "");
    var contacts = [d.phone, d.email].filter(Boolean).join(" – ");
    if (contacts) lines.push(contacts);
    return lines.join("\n");
  }

  function mailtoUrl(to, subject, body) {
    return "mailto:" + encodeURIComponent(to).replace(/%40/g, "@") +
      "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  var api = { EVENT_TYPES: EVENT_TYPES, formatDate: formatDate, buildSubject: buildSubject, buildBody: buildBody, mailtoUrl: mailtoUrl };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  // ---------- Interfaccia ----------
  var CSS = ".siae-wrap{position:fixed;inset:0;background:rgba(10,14,17,.62);display:none;align-items:center;justify-content:center;padding:16px;z-index:120}" +
    ".siae-wrap.open{display:flex}.siae-modal{width:min(780px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:14px;padding:22px;box-shadow:0 26px 70px rgba(0,0,0,.35);font-size:14px;color:#17202A}" +
    ".siae-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.siae-head h2{margin:0;font-size:21px}" +
    ".siae-close{border:0;background:#F1F2F3;border-radius:50%;width:38px;height:38px;font-size:22px;cursor:pointer}" +
    ".siae-modal fieldset{border:1px solid #E3E7EA;border-radius:10px;padding:12px 14px;margin:14px 0 0}.siae-modal legend{font-weight:800;padding:0 6px}" +
    ".siae-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.siae-grid .wide{grid-column:1/-1}" +
    ".siae-modal label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:12px}" +
    ".siae-modal input,.siae-modal select,.siae-modal textarea{font:inherit;font-weight:400;border:1px solid #CCD3D9;border-radius:8px;padding:9px 10px;width:100%;box-sizing:border-box}" +
    ".siae-modal textarea{min-height:90px;resize:vertical}#siaeBody{min-height:320px;font-family:inherit;line-height:1.45}" +
    ".siae-note{font-size:12px;color:#5B6670;margin:6px 0 0}.siae-warn{background:#FFF4E0;border:1px solid #F0C36D;border-radius:8px;padding:8px 10px;font-size:12.5px;margin-top:10px}" +
    ".siae-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:16px}" +
    ".siae-actions button{border:0;border-radius:8px;padding:11px 14px;font-weight:800;cursor:pointer;font-size:13px}" +
    ".siae-primary{background:#0B74E5;color:#fff}.siae-soft{background:#EEF2F5;color:#17202A;border:1px solid #D7DEE4!important}" +
    ".siae-status{font-size:12.5px;margin-top:8px;min-height:1em}" +
    ".siae-trigger{display:inline-flex;align-items:center;gap:6px}" +
    "@media(max-width:640px){.siae-grid{grid-template-columns:1fr}.siae-modal{padding:16px}.siae-actions button{flex:1 1 100%}}";

  var built = false, current = {};
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function field(id, label, opts) {
    opts = opts || {};
    var cls = opts.wide ? " class=\"wide\"" : "";
    if (opts.textarea) return "<label" + cls + ">" + label + "<textarea id=\"" + id + "\"" + (opts.ph ? " placeholder=\"" + esc(opts.ph) + "\"" : "") + "></textarea></label>";
    return "<label" + cls + ">" + label + "<input id=\"" + id + "\" type=\"" + (opts.type || "text") + "\"" + (opts.ph ? " placeholder=\"" + esc(opts.ph) + "\"" : "") + "></label>";
  }

  function build() {
    if (built) return;
    built = true;
    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    var wrap = document.createElement("div");
    wrap.className = "siae-wrap";
    wrap.id = "siaeWrap";
    wrap.innerHTML =
      "<div class=\"siae-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"siaeTitle\">" +
      "<div class=\"siae-head\"><h2 id=\"siaeTitle\">Comunicazione SIAE</h2><button type=\"button\" class=\"siae-close\" id=\"siaeClose\" aria-label=\"Chiudi\">×</button></div>" +
      "<p class=\"siae-note\">Modulo precompilato con i dati dell'evento. Puoi modificare tutto: i campi aggiornano il testo dell'email, che puoi poi ritoccare a mano.</p>" +
      "<fieldset><legend>Destinatario</legend><div class=\"siae-grid\">" +
      field("siaeTo", "Email SIAE di Roma *", { type: "email", wide: true, ph: "indirizzo dell'ufficio SIAE competente" }) +
      "</div><p class=\"siae-note\">L'indirizzo resta salvato in questo browser per le prossime comunicazioni.</p></fieldset>" +
      "<fieldset><legend>Evento</legend><div class=\"siae-grid\">" +
      field("siaeEvTitle", "Titolo") + field("siaeEvType", "Tipo evento") +
      field("siaeEvDates", "Date e orari (una per riga)", { textarea: true, wide: true }) +
      field("siaeEvVenue", "Luogo") + field("siaeEvAddr", "Indirizzo") +
      field("siaeEvEntry", "Ingresso") + field("siaeEvCap", "Capienza prevista", { type: "number" }) +
      "<label class=\"wide\">Musica durante l'evento<select id=\"siaeMusic\"><option value=\"none\">Nessuna musica</option><option value=\"live\">Solo musica improvvisata dal vivo</option><option value=\"recorded\">Brani registrati o preesistenti (compenso dovuto)</option></select></label>" +
      "<label class=\"wide\" id=\"siaeTracksWrap\" hidden>Elenco brani (titolo – autore)<textarea id=\"siaeTracks\"></textarea></label>" +
      field("siaeExtra", "Note aggiuntive (facoltative)", { textarea: true, wide: true }) +
      "</div></fieldset>" +
      "<fieldset><legend>Mittente</legend><div class=\"siae-grid\">" +
      field("siaeAssoc", "Associazione") + field("siaeTax", "C.F. / P.IVA") +
      field("siaeSeat", "Sede (indirizzo)", { wide: true }) +
      field("siaeSigner", "Nome e cognome firmatario") + field("siaeRole", "Ruolo") +
      field("siaePhone", "Telefono", { type: "tel" }) + field("siaeMail", "Email di risposta", { type: "email" }) +
      "</div><p class=\"siae-note\">I dati del mittente restano salvati in questo browser.</p></fieldset>" +
      "<fieldset><legend>Email</legend><div class=\"siae-grid\">" +
      field("siaeSubject", "Oggetto", { wide: true }) +
      field("siaeBody", "Testo", { textarea: true, wide: true }) +
      "</div><p class=\"siae-note\">Se modifichi a mano il testo, i campi sopra non lo sovrascrivono più. Usa “Rigenera testo” per ripartire dai campi.</p></fieldset>" +
      "<div class=\"siae-warn\" id=\"siaeWarn\" hidden></div>" +
      "<div class=\"siae-actions\"><button type=\"button\" class=\"siae-soft\" id=\"siaeRegen\">Rigenera testo</button><button type=\"button\" class=\"siae-soft\" id=\"siaeCopy\">Copia testo</button><button type=\"button\" class=\"siae-soft\" id=\"siaeCancel\">Annulla</button><button type=\"button\" class=\"siae-primary\" id=\"siaeSend\">Invia alla SIAE</button></div>" +
      "<p class=\"siae-status\" id=\"siaeStatus\" role=\"status\"></p>" +
      "</div>";
    document.body.appendChild(wrap);

    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    el("siaeClose").onclick = close;
    el("siaeCancel").onclick = close;
    el("siaeRegen").onclick = function () { bodyEdited = false; regenerate(); };
    el("siaeCopy").onclick = copyText;
    el("siaeSend").onclick = send;
    el("siaeBody").addEventListener("input", function () { bodyEdited = true; });
    el("siaeSubject").addEventListener("input", function () { subjectEdited = true; });
    el("siaeMusic").addEventListener("change", function () { el("siaeTracksWrap").hidden = el("siaeMusic").value !== "recorded"; regenerate(); });
    ["siaeEvTitle", "siaeEvType", "siaeEvDates", "siaeEvVenue", "siaeEvAddr", "siaeEvEntry", "siaeEvCap", "siaeTracks", "siaeExtra",
      "siaeAssoc", "siaeTax", "siaeSeat", "siaeSigner", "siaeRole", "siaePhone", "siaeMail"].forEach(function (id) {
      el(id).addEventListener("input", regenerate);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && wrap.classList.contains("open")) close(); });
  }

  var bodyEdited = false, subjectEdited = false;

  function readForm() {
    return {
      to: el("siaeTo").value.trim(),
      title: el("siaeEvTitle").value.trim(),
      eventType: el("siaeEvType").value.trim(),
      dates: el("siaeEvDates").value.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean),
      venue: el("siaeEvVenue").value.trim(),
      address: el("siaeEvAddr").value.trim(),
      entry: el("siaeEvEntry").value.trim(),
      capacity: el("siaeEvCap").value.trim(),
      music: el("siaeMusic").value,
      tracks: el("siaeTracks").value.trim().replace(/\n+/g, "; "),
      extra: el("siaeExtra").value.trim(),
      association: el("siaeAssoc").value.trim(),
      taxCode: el("siaeTax").value.trim(),
      seat: el("siaeSeat").value.trim(),
      signer: el("siaeSigner").value.trim(),
      role: el("siaeRole").value.trim(),
      phone: el("siaePhone").value.trim(),
      email: el("siaeMail").value.trim()
    };
  }

  function regenerate() {
    var d = readForm();
    if (!subjectEdited) el("siaeSubject").value = buildSubject(d);
    if (!bodyEdited) el("siaeBody").value = buildBody(d);
  }

  function status(msg) { el("siaeStatus").textContent = msg || ""; }

  function entryText(ev) {
    if (ev.entry) return ev.entry;
    var p = ev.price;
    if (p === 0 || p === "0") return "gratuito, riservato ai soci";
    if (p !== "" && p != null && !isNaN(Number(p))) return "riservato ai soci, contributo associativo di € " + Number(p).toFixed(2).replace(".", ",");
    return "riservato ai soci, con contributo associativo";
  }

  function open(ev) {
    build();
    ev = ev || {};
    current = ev;
    var s = loadSender();
    bodyEdited = false; subjectEdited = false;
    el("siaeTo").value = s.to;
    el("siaeEvTitle").value = ev.title || "";
    el("siaeEvType").value = ev.eventType || "Spettacolo";
    el("siaeEvDates").value = (ev.dates || []).map(formatDate).filter(Boolean).join("\n");
    el("siaeEvVenue").value = ev.venue || "";
    el("siaeEvAddr").value = ev.address || "";
    el("siaeEvEntry").value = entryText(ev);
    el("siaeEvCap").value = ev.capacity == null ? "" : ev.capacity;
    el("siaeMusic").value = "none";
    el("siaeTracksWrap").hidden = true;
    el("siaeTracks").value = "";
    el("siaeExtra").value = "";
    el("siaeAssoc").value = s.association;
    el("siaeTax").value = s.taxCode;
    el("siaeSeat").value = s.seat;
    el("siaeSigner").value = s.signer;
    el("siaeRole").value = s.role;
    el("siaePhone").value = s.phone;
    el("siaeMail").value = s.email;
    el("siaeWarn").hidden = true;
    status("");
    regenerate();
    el("siaeWrap").classList.add("open");
    setTimeout(function () { (s.to ? el("siaeEvTitle") : el("siaeTo")).focus(); }, 30);
  }

  function close() { var w = el("siaeWrap"); if (w) w.classList.remove("open"); }

  function missing(d) {
    var out = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.to)) out.push("email SIAE di Roma");
    if (!d.title) out.push("titolo");
    if (!d.dates.length) out.push("data");
    if (!d.venue) out.push("luogo");
    if (!d.signer) out.push("nome del firmatario");
    if (d.music === "recorded" && !d.tracks) out.push("elenco brani");
    var body = el("siaeBody").value;
    if (/\[[^\]]+\]/.test(body)) out.push("segnaposto tra parentesi quadre nel testo");
    return out;
  }

  function send() {
    var d = readForm();
    var miss = missing(d);
    var w = el("siaeWarn");
    if (miss.length) {
      w.textContent = "Prima di inviare completa: " + miss.join(", ") + ".";
      w.hidden = false;
      return;
    }
    w.hidden = true;
    saveSender(d);
    var url = mailtoUrl(d.to, el("siaeSubject").value.trim(), el("siaeBody").value);
    if (url.length > 1900) status("Testo lungo: se il programma di posta lo tronca, usa “Copia testo” e incollalo nell'email.");
    else status("Email aperta nel tuo programma di posta: controlla e premi Invia.");
    window.location.href = url;
  }

  function copyText() {
    var t = "A: " + el("siaeTo").value.trim() + "\nOggetto: " + el("siaeSubject").value.trim() + "\n\n" + el("siaeBody").value;
    var done = function () { status("Testo copiato negli appunti."); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); done(); });
    } else { fallbackCopy(t); done(); }
  }

  function fallbackCopy(t) {
    var ta = document.createElement("textarea");
    ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignora */ }
    ta.remove();
  }

  api.open = open;
  api.close = close;
  root.ArtyouSiae = api;
})(typeof window !== "undefined" ? window : globalThis);
