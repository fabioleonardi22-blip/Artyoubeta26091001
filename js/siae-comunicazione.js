// Dichiarazione di responsabilità SIAE per spettacoli ed eventi (modello SIAE Roma).
// Usato da Gestionale Eventi (/gestionale/?sezione=eventi) e Piano Operativo (/calendario-docenti/).
// Apre il modulo vuoto, precompilato solo con i dati dell'evento: si completa, si stampa/salva in PDF
// per la firma e si prepara l'email per il Front Office SIAE di Roma.
// I dati personali (firmatario, legale rappresentante) NON sono nel codice: restano solo nel browser di chi compila.
(function (root) {
  "use strict";

  var SIAE_ROMA_EMAIL = "FrontOffice.Roma@siae.it";
  var STORE_KEY = "artyou-siae-dichiarazione-v2";
  var EVENT_TYPES = ["Spettacolo", "Workshop", "WorkshoW", "Festival", "YEP", "SAGGI"];
  var MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

  // Campi del modulo (stesso ordine del modello cartaceo).
  var PERSON_FIELDS = ["signerName", "signerBirthPlace", "signerBirthDate", "signerCity", "signerStreet", "signerRole",
    "assocName", "assocCity", "assocStreet", "assocTaxCode",
    "repSame", "repName", "repBirthDate", "repBirthPlace", "repCity", "repStreet", "phone", "to"];

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function formatDate(value) {
    var s = String(value || "").trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
    if (!m) return s;
    var out = Number(m[3]) + " " + MESI[Number(m[2]) - 1] + " " + m[1];
    if (m[4]) out += ", ore " + m[4] + ":" + m[5];
    return out;
  }

  // Separa giorni e orari: "2026-12-12T21:00" -> giorno "12/12/2026", orario "21:00".
  function splitDates(list) {
    var days = [], times = [];
    (list || []).forEach(function (v) {
      var s = String(v || "").trim();
      if (!s) return;
      var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
      if (m) {
        days.push(m[3] + "/" + m[2] + "/" + m[1]);
        if (m[4]) times.push(m[4] + ":" + m[5]);
      } else {
        days.push(s);
      }
    });
    var uniq = function (a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); };
    return { days: days.join(", "), times: uniq(times).join(", ") };
  }

  function todayIt(d) {
    d = d || new Date();
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear();
  }

  function rep(d) {
    if (d.repSame !== false) {
      return { name: d.signerName, birthDate: d.signerBirthDate, birthPlace: d.signerBirthPlace, city: d.signerCity, street: d.signerStreet };
    }
    return { name: d.repName, birthDate: d.repBirthDate, birthPlace: d.repBirthPlace, city: d.repCity, street: d.repStreet };
  }

  function v(x) { return String(x == null ? "" : x).trim() || "____"; }

  function buildDeclarationText(d) {
    var r = rep(d);
    var L = [];
    L.push("DICHIARAZIONE DI RESPONSABILITÀ");
    L.push("");
    L.push("Il sottoscritto " + v(d.signerName) + ", nato a " + v(d.signerBirthPlace) + " il " + v(d.signerBirthDate) +
      ", residente in " + v(d.signerCity) + ", via/p.zza " + v(d.signerStreet) + ", in qualità di " + v(d.signerRole) +
      " del/della " + v(d.assocName) + ", con sede in " + v(d.assocCity) + ", via/p.zza " + v(d.assocStreet) +
      ", p.iva/cod. fiscale " + v(d.assocTaxCode) + ",");
    L.push("legale rappresentante " + v(r.name) + ", nato il " + v(r.birthDate) + " a " + v(r.birthPlace) +
      ", residente " + v(r.city) + ", via/piazza " + v(r.street) + ",");
    L.push("");
    L.push("DICHIARO");
    L.push("");
    L.push("di assumermi ogni e qualsiasi responsabilità in ordine ad eventuali azioni e/o ragioni da parte di eventuali aventi diritto sull'opera:");
    L.push("");
    L.push("Titolo: " + v(d.title));
    L.push("Autore: " + v(d.author));
    L.push("Traduttore: " + v(d.translator));
    L.push("Compagnia: " + v(d.company) + " – tipo: " + (d.companyType === "professionale" ? "professionale" : "amatoriale"));
    L.push("che verrà rappresentata presso il Teatro " + v(d.theatre) + ", sito in via/p.zza " + v(d.theatreAddress));
    L.push("nei seguenti giorni: " + v(d.days));
    L.push("nei seguenti orari: " + v(d.times));
    L.push("Lo spettacolo sarà: " + (d.paid === "gratuito" ? "gratuito" : "a pagamento") +
      (d.paid === "gratuito" ? "" : " – i prezzi saranno i seguenti: " + v(d.prices)));
    L.push("Musiche di scena: " + (d.music === "si" ? "sì" : "no"));
    if (d.music === "si" && d.tracks) L.push("Brani: " + d.tracks);
    if (d.notes) L.push("Note: " + d.notes);
    L.push("");
    L.push("Roma, lì " + v(d.placeDate));
    L.push("Recapito telefonico: " + v(d.phone));
    return L.join("\n");
  }

  function buildSubject(d) {
    return "Dichiarazione di responsabilità – " + (d.title || "[titolo]") + (d.days ? " – " + d.days : "");
  }

  function buildBody(d) {
    var L = [];
    L.push("Spett.le SIAE – Front Office Roma,");
    L.push("");
    L.push("vi inviamo la dichiarazione di responsabilità per lo spettacolo \"" + (d.title || "[titolo]") + "\"" +
      (d.theatre ? " presso il Teatro " + d.theatre : "") + (d.days ? " (" + d.days + ")" : "") + ".");
    L.push("Si tratta di uno spettacolo di improvvisazione teatrale: non esiste un copione né un'opera preesistente, scene e dialoghi vengono creati sul momento dagli attori." +
      (d.music === "si" ? "" : " Non sono previste musiche di scena."));
    L.push("");
    L.push("In allegato la dichiarazione firmata. Di seguito il contenuto:");
    L.push("");
    L.push(buildDeclarationText(d));
    L.push("");
    L.push("Restiamo a disposizione per qualsiasi informazione.");
    L.push("Cordiali saluti,");
    L.push(d.signerName || "");
    L.push(d.assocName || "");
    if (d.phone) L.push(d.phone);
    return L.join("\n");
  }

  function mailtoUrl(to, subject, body) {
    return "mailto:" + encodeURIComponent(to).replace(/%40/g, "@") +
      "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  var api = {
    SIAE_ROMA_EMAIL: SIAE_ROMA_EMAIL, EVENT_TYPES: EVENT_TYPES, formatDate: formatDate, splitDates: splitDates,
    buildDeclarationText: buildDeclarationText, buildSubject: buildSubject, buildBody: buildBody, mailtoUrl: mailtoUrl
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  // ---------- Interfaccia ----------
  var CSS =
    ".siae-wrap{position:fixed;inset:0;background:rgba(10,14,17,.62);display:none;align-items:center;justify-content:center;padding:16px;z-index:120}" +
    ".siae-wrap.open{display:flex}.siae-modal{width:min(820px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:14px;padding:22px;box-shadow:0 26px 70px rgba(0,0,0,.35);font-size:14px;color:#17202A}" +
    ".siae-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.siae-head h2{margin:0;font-size:21px}" +
    ".siae-close{border:0;background:#F1F2F3;border-radius:50%;width:38px;height:38px;font-size:22px;cursor:pointer}" +
    ".siae-modal fieldset{border:1px solid #E3E7EA;border-radius:10px;padding:12px 14px;margin:14px 0 0}.siae-modal legend{font-weight:800;padding:0 6px}" +
    ".siae-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.siae-grid .wide{grid-column:1/-1}" +
    ".siae-modal label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:12px}" +
    ".siae-modal label.siae-check{flex-direction:row;align-items:center;gap:8px;font-size:13px}.siae-modal label.siae-check input{width:auto}" +
    ".siae-modal input,.siae-modal select,.siae-modal textarea{font:inherit;font-weight:400;border:1px solid #CCD3D9;border-radius:8px;padding:9px 10px;width:100%;box-sizing:border-box}" +
    ".siae-modal textarea{min-height:70px;resize:vertical}#siaeBody{min-height:280px;line-height:1.45}" +
    ".siae-note{font-size:12px;color:#5B6670;margin:6px 0 0}.siae-warn{background:#FFF4E0;border:1px solid #F0C36D;border-radius:8px;padding:8px 10px;font-size:12.5px;margin-top:10px}" +
    ".siae-steps{margin:8px 0 0;padding-left:20px;font-size:13px;color:#33404B}" +
    ".siae-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:16px}" +
    ".siae-actions button{border:0;border-radius:8px;padding:11px 14px;font-weight:800;cursor:pointer;font-size:13px}" +
    ".siae-primary{background:#0B74E5;color:#fff}.siae-dark{background:#17202A;color:#fff}.siae-soft{background:#EEF2F5;color:#17202A;border:1px solid #D7DEE4!important}" +
    ".siae-link{background:none!important;color:#5B6670;text-decoration:underline;font-weight:600!important}" +
    ".siae-status{font-size:12.5px;margin-top:8px;min-height:1em}" +
    "#siaePrint{display:none}" +
    "@media(max-width:640px){.siae-grid{grid-template-columns:1fr}.siae-modal{padding:16px}.siae-actions button{flex:1 1 100%}}" +
    // Stampa: solo la dichiarazione, formato A4 come il modello SIAE.
    "@media print{@page{size:A4;margin:16mm 18mm}html.siae-printing body>*:not(#siaePrint){display:none!important}" +
    "html.siae-printing #siaePrint{display:block!important}html.siae-printing body{background:#fff!important;margin:0!important;padding:0!important}}" +
    "#siaePrint{font-family:Calibri,Arial,sans-serif;color:#000;font-size:11.5pt;line-height:1.25}" +
    "#siaePrint h1{text-align:center;font-size:12.5pt;text-decoration:underline;margin:0 0 14pt}" +
    "#siaePrint h2{text-align:center;font-size:12pt;text-decoration:underline;margin:12pt 0 8pt}" +
    "#siaePrint .row{display:flex;align-items:flex-end;gap:4pt;margin:0 0 10pt;flex-wrap:nowrap}" +
    "#siaePrint .row span.l{white-space:nowrap}" +
    "#siaePrint .row span.f{flex:1;border-bottom:1px solid #000;min-height:14pt;padding:0 4pt;font-family:'Segoe Print','Bradley Hand',cursive,Arial;font-size:11.5pt}" +
    "#siaePrint .row span.f.s{flex:0 0 32%}" +
    "#siaePrint p{margin:0 0 10pt}" +
    "#siaePrint .box{display:inline-block;border:1px solid #000;padding:2pt 14pt;position:relative;margin:0 3pt;min-width:24pt;text-align:center}" +
    "#siaePrint .box.x::before,#siaePrint .box.x::after{content:'';position:absolute;left:0;right:0;top:50%;border-top:1.5px solid #000}" +
    "#siaePrint .box.x::before{transform:rotate(16deg)}#siaePrint .box.x::after{transform:rotate(-16deg)}" +
    "#siaePrint .hint{font-size:9.5pt;margin-left:6pt}" +
    "#siaePrint .sign{display:flex;justify-content:space-between;align-items:flex-end;margin-top:26pt}" +
    "#siaePrint .sign .firma{width:42%;border-bottom:1px solid #000;height:34pt;text-align:center;font-size:9pt;position:relative}" +
    "#siaePrint .sign .firma em{position:absolute;bottom:-14pt;left:0;right:0;font-style:normal}";

  var built = false, bodyEdited = false, subjectEdited = false;
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function field(id, label, o) {
    o = o || {};
    var cls = o.wide ? " class=\"wide\"" : "";
    if (o.textarea) return "<label" + cls + ">" + label + "<textarea id=\"" + id + "\"" + (o.ph ? " placeholder=\"" + esc(o.ph) + "\"" : "") + "></textarea></label>";
    if (o.options) return "<label" + cls + ">" + label + "<select id=\"" + id + "\">" + o.options.map(function (p) { return "<option value=\"" + p[0] + "\">" + p[1] + "</option>"; }).join("") + "</select></label>";
    return "<label" + cls + ">" + label + "<input id=\"" + id + "\" type=\"" + (o.type || "text") + "\"" + (o.ph ? " placeholder=\"" + esc(o.ph) + "\"" : "") + " autocomplete=\"off\"></label>";
  }

  var IDS = {
    to: "siaeTo",
    signerName: "siaeSignerName", signerBirthPlace: "siaeSignerBirthPlace", signerBirthDate: "siaeSignerBirthDate",
    signerCity: "siaeSignerCity", signerStreet: "siaeSignerStreet", signerRole: "siaeSignerRole",
    assocName: "siaeAssocName", assocCity: "siaeAssocCity", assocStreet: "siaeAssocStreet", assocTaxCode: "siaeAssocTax",
    repName: "siaeRepName", repBirthDate: "siaeRepBirthDate", repBirthPlace: "siaeRepBirthPlace", repCity: "siaeRepCity", repStreet: "siaeRepStreet",
    title: "siaeTitle", author: "siaeAuthor", translator: "siaeTranslator", company: "siaeCompany", companyType: "siaeCompanyType",
    theatre: "siaeTheatre", theatreAddress: "siaeTheatreAddr", days: "siaeDays", times: "siaeTimes",
    paid: "siaePaid", prices: "siaePrices", music: "siaeMusic", tracks: "siaeTracks", notes: "siaeNotes",
    placeDate: "siaePlaceDate", phone: "siaePhone"
  };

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
      "<div class=\"siae-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"siaeHeading\">" +
      "<div class=\"siae-head\"><h2 id=\"siaeHeading\">Dichiarazione di responsabilità SIAE</h2><button type=\"button\" class=\"siae-close\" id=\"siaeClose\" aria-label=\"Chiudi\">×</button></div>" +
      "<ol class=\"siae-steps\"><li>Completa il modulo (i dati dell'evento sono già inseriti).</li><li><b>Stampa / Salva PDF</b> e fai firmare la dichiarazione al legale rappresentante.</li><li><b>Prepara email</b>: allega il PDF firmato e invia al Front Office SIAE di Roma.</li></ol>" +

      "<fieldset><legend>Il sottoscritto</legend><div class=\"siae-grid\">" +
      field(IDS.signerName, "Nome e cognome", { wide: true }) +
      field(IDS.signerBirthPlace, "Nato a") + field(IDS.signerBirthDate, "Il (gg/mm/aaaa)", { ph: "gg/mm/aaaa" }) +
      field(IDS.signerCity, "Residente in") + field(IDS.signerStreet, "Via / p.zza e n°") +
      field(IDS.signerRole, "In qualità di", { wide: true, ph: "Presidente – legale rappresentante" }) +
      "</div></fieldset>" +

      "<fieldset><legend>Associazione</legend><div class=\"siae-grid\">" +
      field(IDS.assocName, "Del / della", { wide: true }) +
      field(IDS.assocCity, "Con sede in") + field(IDS.assocStreet, "Via / p.zza e n°") +
      field(IDS.assocTaxCode, "P.IVA / codice fiscale") + field(IDS.phone, "Recapito telefonico", { type: "tel" }) +
      "</div></fieldset>" +

      "<fieldset><legend>Legale rappresentante</legend>" +
      "<label class=\"siae-check\"><input type=\"checkbox\" id=\"siaeRepSame\" checked> È la stessa persona del sottoscritto</label>" +
      "<div class=\"siae-grid\" id=\"siaeRepFields\" hidden style=\"margin-top:10px\">" +
      field(IDS.repName, "Nome e cognome", { wide: true }) +
      field(IDS.repBirthPlace, "Nato a") + field(IDS.repBirthDate, "Nato il (gg/mm/aaaa)", { ph: "gg/mm/aaaa" }) +
      field(IDS.repCity, "Residente") + field(IDS.repStreet, "Via / piazza e n°") +
      "</div><p class=\"siae-note\">I dati del sottoscritto, dell'associazione e del legale rappresentante restano salvati solo in questo browser, non sul sito. <button type=\"button\" class=\"siae-link\" id=\"siaeForget\">Cancella i dati salvati</button></p></fieldset>" +

      "<fieldset><legend>Opera</legend><div class=\"siae-grid\">" +
      field(IDS.title, "Titolo", { wide: true }) +
      field(IDS.author, "Autore") + field(IDS.translator, "Traduttore") +
      field(IDS.company, "Compagnia") + field(IDS.companyType, "Tipo", { options: [["amatoriale", "Amatoriale"], ["professionale", "Professionale"]] }) +
      field(IDS.theatre, "Teatro") + field(IDS.theatreAddress, "Sito in via / p.zza") +
      field(IDS.days, "Nei seguenti giorni") + field(IDS.times, "Nei seguenti orari") +
      field(IDS.paid, "Lo spettacolo sarà", { options: [["pagamento", "A pagamento"], ["gratuito", "Gratuito"]] }) + field(IDS.prices, "Prezzi") +
      field(IDS.music, "Musiche di scena", { options: [["no", "No"], ["si", "Sì"]] }) +
      "<label id=\"siaeTracksWrap\" hidden>Brani (titolo – autore)<input id=\"" + IDS.tracks + "\" type=\"text\"></label>" +
      field(IDS.notes, "Note", { textarea: true, wide: true }) +
      field(IDS.placeDate, "Roma, lì") +
      "</div><p class=\"siae-warn\" id=\"siaeMusicWarn\" hidden>Con musiche di scena il compenso SIAE per i brani è dovuto: indica i brani nelle note o nel campo dedicato.</p></fieldset>" +

      "<fieldset><legend>Email</legend><div class=\"siae-grid\">" +
      field(IDS.to, "Destinatario", { type: "email", wide: true }) +
      field("siaeSubject", "Oggetto", { wide: true }) +
      field("siaeBody", "Testo", { textarea: true, wide: true }) +
      "</div><p class=\"siae-note\">Il testo si aggiorna dai campi finché non lo modifichi a mano. “Rigenera testo” riparte dai campi.</p></fieldset>" +

      "<div class=\"siae-warn\" id=\"siaeWarn\" hidden></div>" +
      "<div class=\"siae-actions\"><button type=\"button\" class=\"siae-soft\" id=\"siaeRegen\">Rigenera testo</button><button type=\"button\" class=\"siae-soft\" id=\"siaeCopy\">Copia testo</button><button type=\"button\" class=\"siae-soft\" id=\"siaeCancel\">Chiudi</button><button type=\"button\" class=\"siae-dark\" id=\"siaePrintBtn\">Stampa / Salva PDF</button><button type=\"button\" class=\"siae-primary\" id=\"siaeSend\">Prepara email SIAE</button></div>" +
      "<p class=\"siae-status\" id=\"siaeStatus\" role=\"status\"></p></div>";
    document.body.appendChild(wrap);

    var print = document.createElement("div");
    print.id = "siaePrint";
    print.setAttribute("aria-hidden", "true");
    document.body.appendChild(print);

    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    el("siaeClose").onclick = close;
    el("siaeCancel").onclick = close;
    el("siaeRegen").onclick = function () { bodyEdited = false; subjectEdited = false; regenerate(); };
    el("siaeCopy").onclick = copyText;
    el("siaeSend").onclick = send;
    el("siaePrintBtn").onclick = printDeclaration;
    el("siaeForget").onclick = forget;
    el("siaeBody").addEventListener("input", function () { bodyEdited = true; });
    el("siaeSubject").addEventListener("input", function () { subjectEdited = true; });
    el("siaeRepSame").addEventListener("change", function () { el("siaeRepFields").hidden = el("siaeRepSame").checked; regenerate(); });
    Object.keys(IDS).forEach(function (k) {
      var node = el(IDS[k]);
      node.addEventListener(node.tagName === "SELECT" ? "change" : "input", regenerate);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && wrap.classList.contains("open")) close(); });
    window.addEventListener("afterprint", function () { document.documentElement.classList.remove("siae-printing"); });
  }

  function readForm() {
    var d = {};
    Object.keys(IDS).forEach(function (k) { d[k] = el(IDS[k]).value.trim(); });
    d.repSame = el("siaeRepSame").checked;
    return d;
  }

  function regenerate() {
    var d = readForm();
    el("siaeTracksWrap").hidden = d.music !== "si";
    el("siaeMusicWarn").hidden = d.music !== "si";
    el(IDS.prices).disabled = d.paid === "gratuito";
    if (!subjectEdited) el("siaeSubject").value = buildSubject(d);
    if (!bodyEdited) el("siaeBody").value = buildBody(d);
  }

  function status(msg) { el("siaeStatus").textContent = msg || ""; }

  function loadSaved() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch (e) { return {}; }
  }

  function save(d) {
    try {
      var keep = {};
      PERSON_FIELDS.forEach(function (k) { keep[k] = d[k]; });
      localStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch (e) { /* storage non disponibile */ }
  }

  function forget() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignora */ }
    ["signerName", "signerBirthPlace", "signerBirthDate", "signerCity", "signerStreet", "signerRole", "assocName", "assocCity",
      "assocStreet", "assocTaxCode", "repName", "repBirthDate", "repBirthPlace", "repCity", "repStreet", "phone"].forEach(function (k) { el(IDS[k]).value = ""; });
    el(IDS.to).value = SIAE_ROMA_EMAIL;
    el("siaeRepSame").checked = true; el("siaeRepFields").hidden = true;
    regenerate();
    status("Dati salvati cancellati da questo browser.");
  }

  function priceText(p) {
    if (p === "" || p == null || isNaN(Number(p))) return "";
    return Number(p).toFixed(2).replace(".", ",").replace(",00", "") + " €";
  }

  function open(ev) {
    build();
    ev = ev || {};
    var s = loadSaved();
    bodyEdited = false; subjectEdited = false;
    Object.keys(IDS).forEach(function (k) { var n = el(IDS[k]); if (n.tagName !== "SELECT") n.value = ""; });
    ["signerName", "signerBirthPlace", "signerBirthDate", "signerCity", "signerStreet", "signerRole", "assocName", "assocCity",
      "assocStreet", "assocTaxCode", "repName", "repBirthDate", "repBirthPlace", "repCity", "repStreet", "phone"].forEach(function (k) { el(IDS[k]).value = s[k] || ""; });
    el(IDS.to).value = s.to || SIAE_ROMA_EMAIL;
    el("siaeRepSame").checked = s.repSame !== false;
    el("siaeRepFields").hidden = el("siaeRepSame").checked;

    var when = splitDates(ev.dates);
    el(IDS.title).value = ev.title || "";
    el(IDS.author).value = "Spettacolo di improvvisazione teatrale";
    el(IDS.translator).value = "//";
    el(IDS.company).value = "Artyou";
    el(IDS.companyType).value = "amatoriale";
    el(IDS.theatre).value = ev.venue || "";
    el(IDS.theatreAddress).value = ev.address || "";
    el(IDS.days).value = when.days;
    el(IDS.times).value = when.times;
    var p = priceText(ev.price);
    el(IDS.paid).value = (ev.price === 0 || ev.price === "0") ? "gratuito" : "pagamento";
    el(IDS.prices).value = p;
    el(IDS.music).value = "no";
    el(IDS.placeDate).value = todayIt();

    el("siaeWarn").hidden = true;
    status("");
    regenerate();
    el("siaeWrap").classList.add("open");
    setTimeout(function () { (s.signerName ? el(IDS.title) : el(IDS.signerName)).focus(); }, 30);
  }

  function close() { var w = el("siaeWrap"); if (w) w.classList.remove("open"); }

  function row(parts) {
    return "<div class=\"row\">" + parts.map(function (p) {
      return p.l != null ? "<span class=\"l\">" + esc(p.l) + "</span>" : "<span class=\"f" + (p.s ? " s" : "") + "\">" + esc(p.f || "") + "</span>";
    }).join("") + "</div>";
  }
  function box(label, crossed) { return "<span class=\"box" + (crossed ? " x" : "") + "\">" + esc(label) + "</span>"; }

  // Sul modello SIAE si "barra la casella che interessa": la casella scelta è quella con la X.
  function renderPrint(d) {
    var r = rep(d);
    var musicSi = d.music === "si";
    var html = "<h1>DICHIARAZIONE DI RESPONSABILITA’</h1>" +
      row([{ l: "Il sottoscritto" }, { f: d.signerName }]) +
      row([{ l: "Nato" }, { f: d.signerBirthPlace, s: 1 }, { l: "il" }, { f: d.signerBirthDate, s: 1 }, { l: "residente in" }, { f: d.signerCity }]) +
      row([{ l: "Via/p.zza" }, { f: d.signerStreet }, { l: "in qualità di" }, { f: d.signerRole }]) +
      row([{ l: "del/della" }, { f: d.assocName }, { l: "con sede in" }, { f: d.assocCity }]) +
      row([{ l: "via/p.zza" }, { f: d.assocStreet }]) +
      row([{ l: "p.iva/cod.fiscale" }, { f: d.assocTaxCode }]) +
      row([{ l: "legale rappresentante" }, { f: r.name }, { l: "nato il" }, { f: r.birthDate, s: 1 }]) +
      row([{ l: "nato a" }, { f: r.birthPlace }, { l: "residente" }, { f: r.city }]) +
      row([{ l: "via/piazza" }, { f: r.street }]) +
      "<h2>DICHIARO</h2>" +
      "<p>di assumermi ogni e qualsiasi responsabilità in ordine ed eventuali azioni e/o ragioni da parte di eventuali aventi diritto sull’opera:</p>" +
      row([{ l: "Titolo" }, { f: d.title }]) +
      row([{ l: "Autore" }, { f: d.author }]) +
      row([{ l: "Traduttore" }, { f: d.translator }]) +
      "<div class=\"row\"><span class=\"l\">Compagnia</span><span class=\"f\">" + esc(d.company) + "</span><span class=\"l\">tipo " +
      box("amatoriale", d.companyType !== "professionale") + box("professionale", d.companyType === "professionale") + "</span></div>" +
      row([{ l: "che verrà rappresentata presso il Teatro" }, { f: d.theatre }]) +
      row([{ l: "sito in via/p.zza" }, { f: d.theatreAddress }]) +
      row([{ l: "nei seguenti giorni" }, { f: d.days }]) +
      row([{ l: "nei seguenti orari" }, { f: d.times }]) +
      "<div class=\"row\"><span class=\"l\">Lo spettacolo sarà: " + box("a pagamento", d.paid !== "gratuito") + box("gratuito", d.paid === "gratuito") +
      " i prezzi saranno i seguenti</span><span class=\"f\">" + esc(d.paid === "gratuito" ? "" : d.prices) + "</span></div>" +
      "<div class=\"row\"><span class=\"l\">Musiche di scena " + box("si", musicSi) + box("no", !musicSi) + "<span class=\"hint\">(barrare la casella che interessa)</span></span></div>" +
      row([{ l: "Note:" }, { f: [musicSi && d.tracks ? "Brani: " + d.tracks : "", d.notes].filter(Boolean).join(" · ") }]) +
      row([{ f: "" }]) +
      "<div class=\"sign\"><div>" + row([{ l: "Roma, lì" }, { f: d.placeDate, s: 1 }]) + row([{ l: "Recapito telefonico" }, { f: d.phone }]) +
      "</div><div class=\"firma\"><em>Firma</em></div></div>";
    el("siaePrint").innerHTML = html;
  }

  function printDeclaration() {
    var d = readForm();
    save(d);
    renderPrint(d);
    document.documentElement.classList.add("siae-printing");
    status("Nella finestra di stampa scegli “Salva come PDF” per avere il file da firmare e allegare.");
    setTimeout(function () {
      window.print();
      setTimeout(function () { document.documentElement.classList.remove("siae-printing"); }, 500);
    }, 50);
  }

  function missing(d) {
    var out = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.to)) out.push("email del destinatario");
    if (!d.signerName) out.push("nome del sottoscritto");
    if (!d.assocName) out.push("associazione");
    if (!d.assocTaxCode) out.push("p.iva/codice fiscale");
    if (!d.title) out.push("titolo");
    if (!d.theatre) out.push("teatro");
    if (!d.days) out.push("giorni");
    if (!d.phone) out.push("recapito telefonico");
    return out;
  }

  function send() {
    var d = readForm();
    var miss = missing(d);
    var w = el("siaeWarn");
    if (miss.length) { w.textContent = "Prima di preparare l'email completa: " + miss.join(", ") + "."; w.hidden = false; return; }
    w.hidden = true;
    save(d);
    var url = mailtoUrl(d.to, el("siaeSubject").value.trim(), el("siaeBody").value);
    status("Email aperta nel tuo programma di posta: allega il PDF firmato e premi Invia." +
      (url.length > 1900 ? " Se il testo risulta tagliato, usa “Copia testo” e incollalo." : ""));
    window.location.href = url;
  }

  function copyText() {
    var t = "A: " + el(IDS.to).value.trim() + "\nOggetto: " + el("siaeSubject").value.trim() + "\n\n" + el("siaeBody").value;
    var done = function () { status("Testo copiato negli appunti."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); done(); });
    else { fallbackCopy(t); done(); }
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
