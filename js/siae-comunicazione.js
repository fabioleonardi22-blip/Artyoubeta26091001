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
    if (d.presSign === "si") L.push("Firma della Presidente: Giulia Scarpino");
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

  // ---------- Interfaccia: la scheda ha lo stesso schema del modulo SIAE cartaceo ----------
  var CSS =
    ".siae-wrap{position:fixed;inset:0;background:rgba(10,14,17,.62);display:none;align-items:flex-start;justify-content:center;padding:16px;z-index:120;overflow:auto}" +
    ".siae-wrap.open{display:flex}" +
    ".siae-shell{width:min(860px,100%);display:flex;flex-direction:column;gap:12px;margin:auto 0}" +
    ".siae-bar{background:#fff;border-radius:12px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:12px;box-shadow:0 10px 30px rgba(0,0,0,.25)}" +
    ".siae-bar h2{margin:0;font-size:17px;color:#17202A}.siae-bar p{margin:2px 0 0;font-size:12px;color:#5B6670}" +
    ".siae-close{border:0;background:#F1F2F3;border-radius:50%;width:38px;height:38px;font-size:22px;cursor:pointer;flex:0 0 auto}" +
    // Foglio
    ".siae-sheet,#siaePrint{background:#fff;color:#000;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.3}" +
    ".siae-sheet{padding:44px 52px;box-shadow:0 26px 70px rgba(0,0,0,.35);border-radius:4px}" +
    ".siae-sheet h3,#siaePrint h3{text-align:center;font-size:15px;font-weight:700;text-decoration:underline;margin:0 0 22px;letter-spacing:.2px}" +
    ".siae-sheet h3.mid,#siaePrint h3.mid{margin:18px 0 12px}" +
    ".siae-row{display:flex;align-items:flex-end;gap:6px;margin:0 0 13px;flex-wrap:nowrap}" +
    ".siae-row>span{white-space:nowrap}" +
    ".siae-in{flex:1 1 0;min-width:40px;border:0;border-bottom:1px solid #000;border-radius:0;background:transparent;padding:1px 4px;font:inherit;font-family:'Segoe Print','Bradley Hand','Comic Sans MS',cursive,Arial;font-size:14px;color:#0B2A6B;outline:none}" +
    ".siae-in:focus{background:#EEF5FF;border-bottom-color:#0B74E5}" +
    ".siae-in.w2{flex-grow:2}.siae-in.sm{flex:0 1 120px}" +
    ".siae-in.miss{background:#FFF1E6;border-bottom-color:#D9822B}" +
    ".siae-sheet p,#siaePrint p{margin:0 0 14px}" +
    ".siae-box{display:inline-block;border:1px solid #000;background:#fff;padding:3px 16px;margin:0 4px;font:inherit;font-size:14px;position:relative;cursor:pointer;color:#000;line-height:1.2}" +
    ".siae-box:hover{background:#F5F7F9}.siae-box:focus-visible{outline:2px solid #0B74E5;outline-offset:2px}" +
    ".siae-box.x::before,.siae-box.x::after{content:'';position:absolute;left:-2px;right:-2px;top:50%;border-top:2px solid #0B2A6B}" +
    ".siae-box.x::before{transform:rotate(18deg)}.siae-box.x::after{transform:rotate(-18deg)}" +
    ".siae-hint{display:block;font-size:11px;margin:2px 0 0 6px}" +
    ".siae-mini{border:0;background:#EEF2F5;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;margin-left:6px;color:#17202A}" +
    ".siae-sign{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;margin-top:30px}" +
    ".siae-firma .siae-pres{font-family:'Segoe Print','Bradley Hand','Comic Sans MS',cursive,Arial;font-size:20px;color:#0B2A6B;line-height:36px;height:36px;text-align:center}" +
    ".siae-sign .left{flex:1}.siae-firma{width:40%;text-align:center;font-size:11px}.siae-firma div{border-bottom:1px solid #000;height:36px;margin-bottom:4px}" +
    // Pannello email e azioni
    ".siae-panel{background:#fff;border-radius:12px;padding:14px 16px;box-shadow:0 10px 30px rgba(0,0,0,.25);font-size:14px;color:#17202A}" +
    ".siae-panel label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:12px;margin-top:10px}" +
    ".siae-panel input,.siae-panel textarea{font:inherit;font-weight:400;border:1px solid #CCD3D9;border-radius:8px;padding:9px 10px;width:100%;box-sizing:border-box}" +
    ".siae-panel textarea{min-height:200px;resize:vertical;line-height:1.45}" +
    ".siae-panel summary{cursor:pointer;font-weight:800}" +
    ".siae-note{font-size:12px;color:#5B6670;margin:6px 0 0}" +
    ".siae-warn{background:#FFF4E0;border:1px solid #F0C36D;border-radius:8px;padding:8px 10px;font-size:12.5px;margin-top:10px}" +
    ".siae-link{border:0;background:none;color:#5B6670;text-decoration:underline;font-weight:600;cursor:pointer;padding:0;font-size:12px}" +
    ".siae-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px}" +
    ".siae-actions button{border:0;border-radius:8px;padding:11px 14px;font-weight:800;cursor:pointer;font-size:13px}" +
    ".siae-primary{background:#0B74E5;color:#fff}.siae-dark{background:#17202A;color:#fff}.siae-soft{background:#EEF2F5;color:#17202A;border:1px solid #D7DEE4!important}" +
    ".siae-status{font-size:12.5px;margin:8px 0 0;min-height:1em}" +
    "#siaePrint{display:none}" +
    "@media(max-width:700px){.siae-wrap{padding:8px}.siae-sheet{padding:22px 16px}.siae-row{flex-wrap:wrap}.siae-in,.siae-in.sm{flex:1 1 60%}.siae-sign{flex-direction:column;align-items:stretch}.siae-firma{width:100%}.siae-actions button{flex:1 1 100%}}" +
    // Stampa: solo il foglio, A4
    "@media print{@page{size:A4;margin:16mm 18mm}html.siae-printing body>*:not(#siaePrint){display:none!important}" +
    "html.siae-printing #siaePrint{display:block!important}html.siae-printing body{background:#fff!important;margin:0!important;padding:0!important}" +
    "#siaePrint .siae-row{margin-bottom:12px}#siaePrint .siae-val{flex:1 1 0;border-bottom:1px solid #000;min-height:17px;padding:0 4px;font-family:'Segoe Print','Bradley Hand','Comic Sans MS',cursive,Arial;color:#0B2A6B}" +
    "#siaePrint .siae-val.w2{flex-grow:2}#siaePrint .siae-val.sm{flex:0 1 120px}#siaePrint .siae-box{cursor:default}" +
    "#siaePrint .siae-box.x::before,#siaePrint .siae-box.x::after{-webkit-print-color-adjust:exact;print-color-adjust:exact}}";

  var built = false, bodyEdited = false, subjectEdited = false;
  var choice = { companyType: "amatoriale", paid: "pagamento", music: "no", presSign: "no" };
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var TEXT_KEYS = ["signerName", "signerBirthPlace", "signerBirthDate", "signerCity", "signerStreet", "signerRole",
    "assocName", "assocCity", "assocStreet", "assocTaxCode", "repName", "repBirthDate", "repBirthPlace", "repCity", "repStreet",
    "title", "author", "translator", "company", "theatre", "theatreAddress", "days", "times", "prices", "notes", "notes2", "placeDate", "phone"];
  var PERSONAL = ["signerName", "signerBirthPlace", "signerBirthDate", "signerCity", "signerStreet", "signerRole",
    "assocName", "assocCity", "assocStreet", "assocTaxCode", "repName", "repBirthDate", "repBirthPlace", "repCity", "repStreet", "phone"];
  var LABELS = { signerName: "sottoscritto", assocName: "associazione", assocTaxCode: "p.iva/cod.fiscale", repName: "legale rappresentante",
    title: "titolo", theatre: "teatro", days: "giorni", phone: "recapito telefonico" };

  // Una riga del modulo. parts: stringa = etichetta; {k, c} = campo (c: "w2" più largo, "sm" corto).
  // mode "edit" produce input, "print" produce i valori sottolineati.
  function line(parts, mode, d) {
    return "<div class=\"siae-row\">" + parts.map(function (p) {
      if (typeof p === "string") return "<span>" + p + "</span>";
      if (p.html) return p.html;
      var cls = p.c ? " " + p.c : "";
      if (mode === "print") return "<span class=\"siae-val" + cls + "\">" + esc(d[p.k]) + "</span>";
      return "<input class=\"siae-in" + cls + "\" id=\"siae_" + p.k + "\" data-k=\"" + p.k + "\" type=\"text\" autocomplete=\"off\" aria-label=\"" + esc(p.a || p.k) + "\">";
    }).join("") + "</div>";
  }
  function boxes(group, opts, mode, d) {
    return opts.map(function (o) {
      var on = (mode === "print" ? d[group] : choice[group]) === o[0];
      if (mode === "print") return "<span class=\"siae-box" + (on ? " x" : "") + "\">" + o[1] + "</span>";
      return "<button type=\"button\" class=\"siae-box" + (on ? " x" : "") + "\" data-group=\"" + group + "\" data-value=\"" + o[0] + "\" aria-pressed=\"" + on + "\">" + o[1] + "</button>";
    }).join("");
  }

  function sheetHtml(mode, d) {
    d = d || {};
    var edit = mode !== "print";
    var copyBtn = edit ? "<button type=\"button\" class=\"siae-mini\" id=\"siaeCopyRep\" title=\"Copia i dati del sottoscritto\">= sottoscritto</button>" : "";
    var hint = "<span class=\"siae-hint\">(barrare la casella che interessa)</span>";
    return "<h3>DICHIARAZIONE DI RESPONSABILITA’</h3>" +
      line(["Il sottoscritto", { k: "signerName", a: "Il sottoscritto" }], mode, d) +
      line(["Nato", { k: "signerBirthPlace", a: "Nato a" }, "il", { k: "signerBirthDate", c: "sm", a: "Data di nascita" }, "residente in", { k: "signerCity", a: "Residente in" }], mode, d) +
      line(["Via/p.zza", { k: "signerStreet", a: "Via residenza" }, "in qualità di", { k: "signerRole", a: "In qualità di" }], mode, d) +
      line(["del/della", { k: "assocName", a: "Associazione" }, "con sede in", { k: "assocCity", a: "Sede" }], mode, d) +
      line(["via/p.zza", { k: "assocStreet", a: "Via sede" }], mode, d) +
      line(["p.iva/cod.fiscale", { k: "assocTaxCode", a: "P.IVA o codice fiscale" }], mode, d) +
      line(["legale rappresentante", { k: "repName", c: "w2", a: "Legale rappresentante" }, "nato il", { k: "repBirthDate", c: "sm", a: "Legale rappresentante nato il" }, { html: copyBtn }], mode, d) +
      line(["nato a", { k: "repBirthPlace", a: "Legale rappresentante nato a" }, "residente", { k: "repCity", a: "Legale rappresentante residente" }], mode, d) +
      line(["via/piazza", { k: "repStreet", a: "Legale rappresentante via" }], mode, d) +
      "<h3 class=\"mid\">DICHIARO</h3>" +
      "<p>di assumermi ogni e qualsiasi responsabilità in ordine ed eventuali azioni e/o ragioni da parte di eventuali aventi diritto sull’opera:</p>" +
      line(["Titolo", { k: "title", a: "Titolo" }], mode, d) +
      line(["Autore", { k: "author", a: "Autore" }], mode, d) +
      line(["Traduttore", { k: "translator", a: "Traduttore" }], mode, d) +
      line(["Compagnia", { k: "company", a: "Compagnia" }, { html: "<span>tipo " + boxes("companyType", [["amatoriale", "amatoriale"], ["professionale", "professionale"]], mode, d) + hint + "</span>" }], mode, d) +
      line(["che verrà rappresentata presso il Teatro", { k: "theatre", a: "Teatro" }], mode, d) +
      line(["sito in via/p.zza", { k: "theatreAddress", a: "Indirizzo teatro" }], mode, d) +
      line(["nei seguenti giorni", { k: "days", a: "Giorni" }], mode, d) +
      line(["nei seguenti orari", { k: "times", a: "Orari" }], mode, d) +
      line([{ html: "<span>Lo spettacolo sarà: " + boxes("paid", [["pagamento", "a pagamento"], ["gratuito", "gratuito"]], mode, d) + hint + "</span>" }, "i prezzi saranno i seguenti", { k: "prices", a: "Prezzi" }], mode, d) +
      line([{ html: "<span>Musiche di scena " + boxes("music", [["si", "si"], ["no", "no"]], mode, d) + hint + "</span>" }], mode, d) +
      line(["Note:", { k: "notes", a: "Note" }], mode, d) +
      line([{ k: "notes2", a: "Note, seconda riga" }], mode, d) +
      "<div class=\"siae-sign\"><div class=\"left\">" +
      line(["Roma, lì", { k: "placeDate", c: "sm", a: "Data" }], mode, d) +
      line(["Recapito telefonico", { k: "phone", a: "Recapito telefonico" }], mode, d) +
      "</div><div class=\"siae-firma\"><div></div>Firma</div></div>" +
      "<div class=\"siae-sign\"><div class=\"left\">" + (edit ? "<span>Firma della Presidente Giulia Scarpino: " + boxes("presSign", [["si", "apponi"], ["no", "non apporre"]], mode, d) + "</span>" : "") +
      "</div><div class=\"siae-firma\"><div class=\"siae-pres\">" + (d.presSign === "si" || (edit && choice.presSign === "si") ? "Giulia Scarpino" : "") + "</div>La Presidente</div></div>";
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
      "<div class=\"siae-shell\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"siaeHeading\">" +
      "<div class=\"siae-bar\"><div><h2 id=\"siaeHeading\">Dichiarazione di responsabilità SIAE</h2><p>Compila direttamente sul modulo. Clicca una casella per barrarla.</p></div><button type=\"button\" class=\"siae-close\" id=\"siaeClose\" aria-label=\"Chiudi\">×</button></div>" +
      "<div class=\"siae-sheet\" id=\"siaeSheet\">" + sheetHtml("edit") + "</div>" +
      "<div class=\"siae-panel\">" +
      "<div class=\"siae-warn\" id=\"siaeMusicWarn\" hidden>Con musiche di scena il compenso SIAE per i brani è dovuto: scrivi titoli e autori nelle note.</div>" +
      "<label>Destinatario<input id=\"siaeTo\" type=\"email\" autocomplete=\"off\"></label>" +
      "<label>Dichiarazione firmata da allegare (PDF, JPG o PNG, max 3 MB) *<input id=\"siaeFile\" type=\"file\" accept=\"application/pdf,image/jpeg,image/png\"></label>" +
      "<p class=\"siae-note\">Stampa o salva il PDF, fallo firmare e caricalo qui (va bene anche la scansione o la foto del foglio firmato).</p>" +
      "<details id=\"siaeMailBox\"><summary style=\"margin-top:12px\">Testo dell'email (modificabile)</summary>" +
      "<label>Oggetto<input id=\"siaeSubject\" type=\"text\"></label>" +
      "<label>Testo<textarea id=\"siaeBody\"></textarea></label>" +
      "<p class=\"siae-note\">Il testo segue il modulo finché non lo modifichi a mano. <button type=\"button\" class=\"siae-link\" id=\"siaeRegen\">Rigenera dal modulo</button></p></details>" +
      "<p class=\"siae-note\">I dati personali del modulo restano salvati solo in questo browser, non sul sito. <button type=\"button\" class=\"siae-link\" id=\"siaeForget\">Cancella i dati salvati</button></p>" +
      "<div class=\"siae-warn\" id=\"siaeWarn\" hidden></div>" +
      "<div class=\"siae-actions\"><button type=\"button\" class=\"siae-soft\" id=\"siaeCopy\">Copia testo</button><button type=\"button\" class=\"siae-soft\" id=\"siaeCancel\">Chiudi</button><button type=\"button\" class=\"siae-dark\" id=\"siaePrintBtn\">1 · Stampa / Salva PDF</button><button type=\"button\" class=\"siae-soft\" id=\"siaeSend\">Apri nel programma di posta</button><button type=\"button\" class=\"siae-primary\" id=\"siaeDirect\">2 · Invia alla SIAE</button></div>" +
      "<p class=\"siae-status\" id=\"siaeStatus\" role=\"status\"></p></div></div>";
    document.body.appendChild(wrap);

    var print = document.createElement("div");
    print.id = "siaePrint";
    print.setAttribute("aria-hidden", "true");
    document.body.appendChild(print);

    wrap.addEventListener("click", function (e) {
      if (e.target === wrap) { close(); return; }
      var b = e.target.closest && e.target.closest(".siae-sheet .siae-box");
      if (b) { setChoice(b.dataset.group, b.dataset.value); regenerate(); }
    });
    el("siaeClose").onclick = close;
    el("siaeCancel").onclick = close;
    el("siaeRegen").onclick = function () { bodyEdited = false; subjectEdited = false; regenerate(); };
    el("siaeCopy").onclick = copyText;
    el("siaeSend").onclick = send;
    el("siaeDirect").onclick = sendDirect;
    el("siaeFile").addEventListener("change", function () { resetConfirm(); el("siaeWarn").hidden = true; });
    el("siaePrintBtn").onclick = printDeclaration;
    el("siaeForget").onclick = forget;
    el("siaeCopyRep").onclick = function () {
      [["signerName", "repName"], ["signerBirthDate", "repBirthDate"], ["signerBirthPlace", "repBirthPlace"], ["signerCity", "repCity"], ["signerStreet", "repStreet"]]
        .forEach(function (p) { setVal(p[1], getVal(p[0])); });
      regenerate();
    };
    el("siaeBody").addEventListener("input", function () { bodyEdited = true; });
    el("siaeSubject").addEventListener("input", function () { subjectEdited = true; });
    el("siaeSheet").addEventListener("input", function (e) { if (e.target.classList) e.target.classList.remove("miss"); regenerate(); });
    el("siaeTo").addEventListener("input", regenerate);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && wrap.classList.contains("open")) close(); });
    window.addEventListener("afterprint", function () { document.documentElement.classList.remove("siae-printing"); });
  }

  function getVal(k) { var n = el("siae_" + k); return n ? n.value.trim() : ""; }
  function setVal(k, v) { var n = el("siae_" + k); if (n) n.value = v == null ? "" : v; }
  function setChoice(group, value) {
    choice[group] = value;
    if (group === "presSign") document.querySelectorAll(".siae-sheet .siae-pres").forEach(function (n) { n.textContent = value === "si" ? "Giulia Scarpino" : ""; });
    document.querySelectorAll(".siae-sheet .siae-box[data-group=\"" + group + "\"]").forEach(function (b) {
      var on = b.dataset.value === value;
      b.classList.toggle("x", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  function readForm() {
    var d = {};
    TEXT_KEYS.forEach(function (k) { d[k] = getVal(k); });
    d.notes = [d.notes, d.notes2].filter(Boolean).join(" ");
    d.companyType = choice.companyType; d.paid = choice.paid; d.music = choice.music; d.presSign = choice.presSign;
    d.repSame = false;
    d.to = el("siaeTo").value.trim();
    return d;
  }

  function regenerate() {
    if (confirming) resetConfirm();
    var d = readForm();
    el("siaeMusicWarn").hidden = d.music !== "si";
    if (!subjectEdited) el("siaeSubject").value = buildSubject(d);
    if (!bodyEdited) el("siaeBody").value = buildBody(d);
  }

  function status(msg) { el("siaeStatus").textContent = msg || ""; }
  function loadSaved() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function save(d) {
    try {
      var keep = { to: d.to };
      PERSONAL.forEach(function (k) { keep[k] = d[k]; });
      localStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch (e) { /* storage non disponibile */ }
  }
  function forget() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignora */ }
    PERSONAL.forEach(function (k) { setVal(k, ""); });
    el("siaeTo").value = SIAE_ROMA_EMAIL;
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
    TEXT_KEYS.forEach(function (k) { setVal(k, ""); });
    document.querySelectorAll(".siae-sheet .siae-in").forEach(function (n) { n.classList.remove("miss"); });
    PERSONAL.forEach(function (k) { setVal(k, s[k] || ""); });
    if (s.repSame !== false && !s.repName) { setVal("repName", s.signerName); setVal("repBirthDate", s.signerBirthDate); setVal("repBirthPlace", s.signerBirthPlace); setVal("repCity", s.signerCity); setVal("repStreet", s.signerStreet); }
    el("siaeTo").value = s.to || SIAE_ROMA_EMAIL;
    var when = splitDates(ev.dates);
    setVal("title", ev.title || "");
    setVal("author", "Spettacolo di improvvisazione teatrale");
    setVal("translator", "//");
    setVal("company", "Artyou");
    setVal("theatre", ev.venue || "");
    setVal("theatreAddress", ev.address || "");
    setVal("days", when.days);
    setVal("times", when.times);
    setVal("prices", priceText(ev.price));
    setVal("placeDate", todayIt());
    setChoice("companyType", "amatoriale");
    setChoice("paid", (ev.price === 0 || ev.price === "0") ? "gratuito" : "pagamento");
    setChoice("music", "no");
    el("siaeWarn").hidden = true;
    el("siaeMailBox").open = false;
    el("siaeFile").value = "";
    requestId = "siae_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    sent = false;
    resetConfirm();
    status("");
    regenerate();
    el("siaeWrap").classList.add("open");
    el("siaeWrap").scrollTop = 0;
    setTimeout(function () { el(s.signerName ? "siae_title" : "siae_signerName").focus(); }, 30);
  }

  function close() { var w = el("siaeWrap"); if (w) w.classList.remove("open"); }

  function printDeclaration() {
    var d = readForm();
    save(d);
    el("siaePrint").innerHTML = sheetHtml("print", d);
    document.documentElement.classList.add("siae-printing");
    status("Nella finestra di stampa scegli “Salva come PDF” per avere il file da firmare e allegare.");
    setTimeout(function () {
      window.print();
      setTimeout(function () { document.documentElement.classList.remove("siae-printing"); }, 500);
    }, 50);
  }

  function missing(d) {
    var out = [];
    Object.keys(LABELS).forEach(function (k) {
      if (!d[k]) { out.push(LABELS[k]); var n = el("siae_" + k); if (n) n.classList.add("miss"); }
    });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.to)) out.push("email del destinatario");
    return out;
  }

  function send() {
    var d = readForm();
    var miss = missing(d);
    var w = el("siaeWarn");
    if (miss.length) { w.textContent = "Prima di preparare l'email completa: " + miss.join(", ") + " (evidenziati sul modulo)."; w.hidden = false; return; }
    w.hidden = true;
    save(d);
    var url = mailtoUrl(d.to, el("siaeSubject").value.trim(), el("siaeBody").value);
    status("Email aperta nel tuo programma di posta: allega il PDF firmato e premi Invia." +
      (url.length > 1900 ? " Se il testo risulta tagliato, usa “Copia testo” e incollalo." : ""));
    window.location.href = url;
  }

  var requestId = "", sent = false, confirming = false, sending = false;
  var MAX_FILE = 3 * 1024 * 1024;
  var SEND_ERRORS = {
    google_login_required: "Sessione scaduta: esci e rientra con Google, poi riprova.",
    permesso_insufficiente: "Il tuo account non può inviare comunicazioni alla SIAE.",
    allegato_mancante: "Allega la dichiarazione firmata.",
    allegato_non_valido: "L'allegato deve essere un PDF, JPG o PNG valido.",
    allegato_troppo_grande: "L'allegato supera 3 MB: riducilo o salvalo in PDF più leggero.",
    destinatario_non_consentito: "Si può inviare solo a indirizzi @siae.it.",
    mail_non_configurata: "Invio email non configurato sul server: usa “Apri nel programma di posta”.",
    troppi_tentativi: "Troppi invii ravvicinati: riprova tra un minuto."
  };
  function resetConfirm() {
    confirming = false;
    var b = el("siaeDirect");
    if (b) { b.textContent = sent ? "Inviata ✓" : "2 · Invia alla SIAE"; b.disabled = sent; }
  }
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result || "").replace(/^data:[^,]*,/, "")); };
      r.onerror = function () { reject(new Error("lettura_file")); };
      r.readAsDataURL(file);
    });
  }
  function sendDirect() {
    if (sending || sent) return;
    var d = readForm();
    var miss = missing(d);
    var file = el("siaeFile").files && el("siaeFile").files[0];
    var w = el("siaeWarn");
    if (!file) miss.push("dichiarazione firmata da allegare");
    else if (["application/pdf", "image/jpeg", "image/png"].indexOf(file.type) === -1) miss.push("allegato in formato PDF, JPG o PNG");
    else if (file.size > MAX_FILE) miss.push("allegato più leggero (max 3 MB)");
    if (!/@siae\.it$/i.test(d.to)) miss.push("destinatario @siae.it");
    if (miss.length) { w.textContent = "Prima di inviare completa: " + miss.join(", ") + "."; w.hidden = false; resetConfirm(); return; }
    w.hidden = true;
    if (!confirming) {
      confirming = true;
      el("siaeDirect").textContent = "Conferma invio a " + d.to;
      status("Verrà inviata a " + d.to + " con allegato “" + file.name + "”, in copia a info@artyouroma.it. Premi di nuovo per confermare.");
      return;
    }
    sending = true;
    save(d);
    el("siaeDirect").disabled = true;
    el("siaeDirect").textContent = "Invio in corso…";
    status("");
    readFile(file).then(function (content) {
      return fetch("/api/siae-email", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: d.to, subject: el("siaeSubject").value.trim(), text: el("siaeBody").value, requestId: requestId,
          attachment: { name: file.name, type: file.type, content: content } })
      });
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, errore: "risposta_non_valida" }; });
    }).then(function (res) {
      sending = false;
      if (res && res.ok) {
        sent = true; resetConfirm();
        status("Email inviata a " + (res.to || d.to) + (res.cc && res.cc.length ? ", in copia a " + res.cc.join(", ") : "") + ".");
        return;
      }
      resetConfirm();
      w.textContent = SEND_ERRORS[res && res.errore] || "Invio non riuscito. Riprova, oppure usa “Apri nel programma di posta”.";
      w.hidden = false;
    }).catch(function () {
      sending = false; resetConfirm();
      w.textContent = "Connessione non riuscita. Riprova, oppure usa “Apri nel programma di posta”.";
      w.hidden = false;
    });
  }

  function copyText() {
    var t = "A: " + el("siaeTo").value.trim() + "\nOggetto: " + el("siaeSubject").value.trim() + "\n\n" + el("siaeBody").value;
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
