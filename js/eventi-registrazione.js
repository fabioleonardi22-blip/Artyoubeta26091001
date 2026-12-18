/* Registrazione agli eventi dell'associazione (pagina /spettacoli/#eventi).
   Stessa logica dei moduli di prenotazione: POST su /api/artyou con action "prenota"
   (campi Nome, Cognome, Email, Telefono, Posti, Tessera, Privacy).
   Se l'evento non è ancora nel database (evento_non_trovato) la registrazione
   parte come "richiesta", così arriva comunque email a segreteria e utente. */
(function () {
  "use strict";
  var ENDPOINT = window.ARTYOU_BOOKING_ENDPOINT || "/api/artyou";
  var WA = "https://wa.me/393271881956?text=" + encodeURIComponent("Ciao! Ho bisogno di aiuto con una registrazione a un evento Artyou.");

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function msg(form, kind, html) {
    var box = form.querySelector(".evt-msg");
    if (!box) return;
    if (!html) { box.innerHTML = ""; return; }
    var colors = kind === "err"
      ? "background:#fff1f0;border:1px solid #ffccc7;color:#8c1d18;"
      : kind === "ok"
        ? "background:#f6ffed;border:1px solid #b7eb8f;color:#275c14;"
        : "background:#fffbe6;border:1px solid #ffe58f;color:#6b4e00;";
    box.setAttribute("style", "padding:12px 14px;border-radius:10px;font-size:14px;line-height:1.45;" + colors);
    box.setAttribute("role", kind === "err" ? "alert" : "status");
    box.innerHTML = html;
  }
  function f(form, name) { return form.querySelector('[data-f="' + name + '"]'); }
  function val(form, name) { var el = f(form, name); return el ? String(el.value || "").trim() : ""; }

  function collect(form) {
    var art = form.closest(".evt-sec");
    var slug = form.getAttribute("data-slug");
    var titolo = art ? art.getAttribute("data-titolo") : slug;
    var tess = f(form, "tessera");
    return {
      action: "prenota",
      Modulo: "Evento",
      Evento: slug,
      "Titolo evento": titolo,
      Nome: val(form, "nome"),
      Cognome: val(form, "cognome"),
      Telefono: val(form, "tel"),
      Email: val(form, "mail"),
      Posti: parseInt(val(form, "posti"), 10) || 1,
      Pagamento: "In cassa",
      Tessera: tess ? tess.value : "",
      "Ha già la tessera": tess && tess.selectedIndex > 0 ? tess.options[tess.selectedIndex].text : "",
      Privacy: !!(f(form, "privacy") || {}).checked,
      "Privacy accettata": (f(form, "privacy") || {}).checked ? "Sì" : "No",
      _hp: val(form, "hp")
    };
  }
  function validate(form, d) {
    var bad = [];
    function mark(name, ok, label) {
      var el = f(form, name);
      if (el) el.classList.toggle("err", !ok);
      if (!ok) bad.push(label);
    }
    mark("nome", !!d.Nome, "il nome");
    mark("cognome", !!d.Cognome, "il cognome");
    mark("mail", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.Email), "un’email valida");
    mark("tel", d.Telefono.replace(/\D/g, "").length >= 8, "un numero di telefono valido");
    mark("tessera", !!d.Tessera, "se hai già la tessera associativa");
    mark("privacy", d.Privacy, "l’accettazione della privacy policy");
    return bad;
  }
  function post(d) {
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(d)
    }).then(function (r) { return r.json(); });
  }
  function fallbackRequest(d) {
    var r = Object.assign({}, d);
    r.action = "richiesta";
    r.Modulo = "Evento: " + d["Titolo evento"];
    delete r.Evento;
    return post(r);
  }

  /* Locandina mancante: mostra il segnaposto */
  function checkPosters() {
    document.querySelectorAll(".evt-poster").forEach(function (p) {
      var img = p.querySelector("img");
      if (!img) return;
      if (img.complete && !img.naturalWidth) p.classList.add("empty");
      else if (img.naturalWidth) p.classList.remove("empty");
    });
  }
  document.addEventListener("error", function (e) {
    var t = e.target;
    if (t && t.tagName === "IMG" && t.parentNode && t.parentNode.classList.contains("evt-poster")) t.parentNode.classList.add("empty");
  }, true);
  window.addEventListener("load", checkPosters);
  window.addEventListener("hashchange", checkPosters);
  setTimeout(checkPosters, 600);
  setTimeout(checkPosters, 2000);

  document.addEventListener("input", function (e) { if (e.target.classList) e.target.classList.remove("err"); }, true);
  document.addEventListener("change", function (e) { if (e.target.classList) e.target.classList.remove("err"); }, true);

  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form.classList || !form.classList.contains("evt-form")) return;
    e.preventDefault();
    var btn = form.querySelector(".evt-btn");
    if (btn.disabled || btn.getAttribute("data-done") === "1") return;
    var d = collect(form), bad = validate(form, d);
    if (bad.length) { msg(form, "err", "Per inviare manca " + bad.join(", ") + "."); return; }
    btn.disabled = true;
    msg(form, "wait", "Invio in corso…");
    post(d).then(function (res) {
      if (res && res.ok === false && res.errore === "evento_non_trovato") return fallbackRequest(d);
      return res;
    }).then(function (res) {
      if (res && res.ok) {
        var code = res.codice || res.id || "";
        msg(form, "ok", "Registrazione ricevuta" + (code ? ". Codice: <b>" + esc(code) + "</b>" : "") +
          ". Ti abbiamo inviato una email di conferma: controlla anche Spam e Promozioni. Non occorre ripetere l’invio.");
        btn.setAttribute("data-done", "1");
        btn.textContent = "Registrazione inviata";
        return;
      }
      var err = res && res.errore;
      if (err === "controllo_antispam") throw new Error("Il controllo antispam ha bloccato il modulo. Ricarica la pagina e compila di nuovo i campi.");
      if (err === "esaurito" || err === "posti_insufficienti") throw new Error("I posti disponibili sono esauriti o insufficienti" + (res.liberi > 0 ? " (rimasti: " + res.liberi + ")" : "") + ".");
      if (err === "prenotazioni_chiuse") throw new Error("Le registrazioni per questo evento sono chiuse.");
      if (err === "prenotazioni_non_aperte") throw new Error("Le registrazioni per questo evento non sono ancora aperte.");
      throw new Error("Invio non riuscito.");
    }).catch(function (err) {
      msg(form, "err", esc(err && err.message || "Invio non riuscito.") + ' <a href="' + WA + '" target="_blank" rel="noopener">Contattaci su WhatsApp</a>.');
      btn.disabled = false;
    });
  });
})();
