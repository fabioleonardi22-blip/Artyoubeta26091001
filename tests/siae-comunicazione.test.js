const test = require("node:test");
const assert = require("node:assert");
const siae = require("../js/siae-comunicazione.js");

const base = {
  title: "ShortYou", eventType: "Spettacolo", dates: ["2026-12-12T21:00"], venue: "Teatro Antigone",
  address: "Via Amerigo Vespucci 42, Roma", entry: "riservato ai soci, contributo associativo di € 12,00", capacity: "60",
  association: "Associazione Artyou Roma", signer: "Fabio Leonardi", role: "Legale rappresentante", email: "info@artyouroma.it"
};

test("formatta le date ISO in italiano", () => {
  assert.strictEqual(siae.formatDate("2026-12-12T21:00"), "12 dicembre 2026, ore 21:00");
  assert.strictEqual(siae.formatDate("2027-03-14"), "14 marzo 2027");
  assert.strictEqual(siae.formatDate("Sab 13 dicembre ore 21"), "Sab 13 dicembre ore 21");
});

test("senza musica dichiara nessun compenso dovuto", () => {
  const body = siae.buildBody({ ...base, music: "none" });
  assert.match(body, /improvvisazione teatrale/);
  assert.match(body, /non sia dovuto alcun compenso/);
  assert.match(body, /12 dicembre 2026, ore 21:00/);
  assert.match(body, /Teatro Antigone, Via Amerigo Vespucci 42, Roma/);
  assert.doesNotMatch(body, /\[/);
});

test("con brani registrati chiede il compenso per la musica", () => {
  const body = siae.buildBody({ ...base, music: "recorded", tracks: "Brano – Autore" });
  assert.match(body, /Brano – Autore/);
  assert.match(body, /compenso dovuto per la sola parte musicale/);
  assert.doesNotMatch(body, /non sia dovuto alcun compenso/);
});

test("oggetto e mailto", () => {
  const subject = siae.buildSubject(base);
  assert.strictEqual(subject, "Comunicazione spettacolo di improvvisazione teatrale – ShortYou – 12 dicembre 2026, ore 21:00");
  const url = siae.mailtoUrl("ufficio@example.it", subject, "Riga 1\nRiga 2");
  assert.ok(url.startsWith("mailto:ufficio@example.it?subject="));
  assert.ok(url.includes("Riga%201%0ARiga%202"));
});
