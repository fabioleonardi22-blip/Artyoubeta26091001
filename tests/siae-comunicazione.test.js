const test = require("node:test");
const assert = require("node:assert");
const siae = require("../js/siae-comunicazione.js");

const base = {
  signerName: "Mario Rossi", signerBirthPlace: "Roma", signerBirthDate: "01/01/1980", signerCity: "Roma", signerStreet: "Via Esempio 1",
  signerRole: "Presidente – legale rappresentante", assocName: "Ass. culturale Esempio", assocCity: "Roma", assocStreet: "Via Esempio 1",
  assocTaxCode: "00000000000", repSame: true, title: "ShortYou", author: "Spettacolo di improvvisazione teatrale", translator: "//",
  company: "Artyou", companyType: "amatoriale", theatre: "Le Maschere", theatreAddress: "Via Aurelio Saliceti 1/3, Roma",
  days: "12/12/2026", times: "21:00", paid: "pagamento", prices: "12 €", music: "no", placeDate: "04/12/2026", phone: "3330000000"
};

test("destinatario predefinito SIAE Roma", () => {
  assert.strictEqual(siae.SIAE_ROMA_EMAIL, "FrontOffice.Roma@siae.it");
});

test("separa giorni e orari", () => {
  assert.deepStrictEqual(siae.splitDates(["2026-12-12T21:00", "2026-12-13T21:00"]), { days: "12/12/2026, 13/12/2026", times: "21:00" });
  assert.deepStrictEqual(siae.splitDates(["Sab 13 dicembre ore 21"]), { days: "Sab 13 dicembre ore 21", times: "" });
});

test("dichiarazione segue il modello SIAE", () => {
  const t = siae.buildDeclarationText(base);
  assert.match(t, /DICHIARAZIONE DI RESPONSABILITÀ/);
  assert.match(t, /legale rappresentante Mario Rossi, nato il 01\/01\/1980 a Roma/);
  assert.match(t, /Teatro Le Maschere/);
  assert.match(t, /a pagamento – i prezzi saranno i seguenti: 12 €/);
  assert.match(t, /Musiche di scena: no/);
});

test("legale rappresentante diverso e campi vuoti", () => {
  const t = siae.buildDeclarationText({ ...base, repSame: false, repName: "Anna Bianchi", paid: "gratuito", signerBirthDate: "" });
  assert.match(t, /legale rappresentante Anna Bianchi/);
  assert.match(t, /Lo spettacolo sarà: gratuito\n/);
  assert.match(t, /il ____/);
});

test("email con oggetto e mailto", () => {
  assert.strictEqual(siae.buildSubject(base), "Dichiarazione di responsabilità – ShortYou – 12/12/2026");
  const body = siae.buildBody(base);
  assert.match(body, /In allegato la dichiarazione firmata/);
  assert.match(body, /Non sono previste musiche di scena/);
  const url = siae.mailtoUrl(siae.SIAE_ROMA_EMAIL, "Ogg", "Riga 1\nRiga 2");
  assert.ok(url.startsWith("mailto:FrontOffice.Roma@siae.it?subject=Ogg&body=Riga%201%0ARiga%202"));
});
