"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const v = require("../scripts/verifica-flussi");

test("runSqlChecks: nessuna riga = a posto, righe = problema con esempi", async () => {
  const q = async (sql) => (sql.includes("PAGATO senza") || sql.includes("b.status='PAGATO'\n             AND NOT EXISTS") ? [{ rif: "A1", posti: 2 }] : []);
  const res = await v.runSqlChecks(q, new Set(["F1"]));
  assert.equal(res.length, v.SQL_CHECKS.filter((c) => c.flusso === "F1").length);
  const f11 = res.find((r) => r.id === "F1.1");
  assert.equal(f11.n, 1);
  assert.equal(f11.livello, "ERRORE");
  assert.equal(res.find((r) => r.id === "F1.2").n, 0);
});

test("runSqlChecks: un errore SQL diventa un avviso, non blocca gli altri controlli", async () => {
  let n = 0;
  const q = async () => { if (n++ === 0) throw new Error("tabella mancante"); return []; };
  const res = await v.runSqlChecks(q, new Set(["F5"]));
  assert.equal(res[0].nonEseguito, true);
  assert.equal(res[0].livello, "AVVISO");
  assert.equal(res.length, v.SQL_CHECKS.filter((c) => c.flusso === "F5").length);
});

test("tutti i controlli hanno id univoco, flusso, livello e SQL di sola lettura", () => {
  const ids = new Set();
  for (const c of v.SQL_CHECKS) {
    assert.ok(!ids.has(c.id)); ids.add(c.id);
    assert.match(c.flusso, /^F[1-6]$/);
    assert.ok(["ERRORE", "AVVISO", "INFO"].includes(c.livello));
    assert.match(c.sql.trim(), /^SELECT/i);
    assert.doesNotMatch(c.sql, /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/i);
  }
});

test("feed incassi: coincide con il ricalcolo → informazione; differenza → errore", async () => {
  const receipts = [{ id: "show-booking:A", amount: 12 }, { id: "show-booking:B", amount: 24 }];
  const showReceipts = async () => ({ ok: true, receipts, count: 2 });
  const good = async () => [{ public_id: "A", amount: "12.00", kind: "online" }, { public_id: "B", amount: "24", kind: "cash" }];
  let out = await v.checkReceiptsFeed(good, { showReceipts });
  assert.equal(out.find((f) => f.id === "F2.2").n, 0);
  const bad = async () => [{ public_id: "A", amount: "12.00" }, { public_id: "B", amount: "24" }, { public_id: "C", amount: "12" }];
  out = await v.checkReceiptsFeed(bad, { showReceipts });
  const f = out.find((x) => x.id === "F2.2");
  assert.equal(f.livello, "ERRORE");
  assert.equal(f.n, 1);
  const invalid = async () => [{ public_id: "A", amount: "12" }, { public_id: "B", amount: "24" }, { public_id: "X", amount: null }];
  out = await v.checkReceiptsFeed(invalid, { showReceipts });
  assert.equal(out.find((x) => x.id === "F2.3").n, 1);
});

test("feed incassi: duplicati nel feed e confronto con endpoint pubblicato", async () => {
  const showReceipts = async () => ({ ok: true, receipts: [{ id: "x", amount: 12 }, { id: "x", amount: 12 }], count: 2 });
  const q = async () => [{ amount: "12" }, { amount: "12" }];
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, count: 2, total: "24.00" }) });
  const out = await v.checkReceiptsFeed(q, { showReceipts, live: "https://sito.example/", secret: "s".repeat(40), fetchImpl });
  assert.equal(out.find((f) => f.id === "F2.1").livello, "ERRORE");
  assert.equal(out.find((f) => f.id === "F2.4").n, 0);
  const diff = await v.checkReceiptsFeed(q, { showReceipts, live: "https://sito.example", secret: "s".repeat(40),
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ ok: true, count: 1, total: "12.00" }) }) });
  assert.equal(diff.find((f) => f.id === "F2.4").livello, "ERRORE");
  const nosecret = await v.checkReceiptsFeed(q, { showReceipts, live: "https://sito.example" });
  assert.equal(nosecret.find((f) => f.id === "F2.4").livello, "AVVISO");
});

const GOOD = {
  users: [{ id: "u1", nome: "Anna", email: "anna@x.it", ruolo: "Allievo" }, { id: "d1", nome: "Dario", email: "dario@x.it", ruolo: "Docente" }],
  courses: [{ id: "c1", nome: "Impro 1", docente: "d1", posti: 2 }],
  memberships: [{ id: "m1", utente: "u1", numero: "001" }],
  enrollments: [{ id: "e1", utente: "u1", corso: "c1" }],
  payments: [{ id: "p1", iscrizione: "e1", importo: 100, data: "2026-11-01", stripeSession: "cs_1" }],
  membershipPayments: [{ id: "mp1", tessera: "m1", importo: 12, data: "2026-11-01" }],
  expenses: [{ id: "x1", importo: 50, data: "2026-11-02" }], refunds: [], transfers: [{ id: "t1", docente: "d1", importo: 200, data: "2026-11-30" }],
  otherMovements: [], ledger: [{ id: "l1", importo: 100, data: "2026-11-01", corso: "c1" }]
};

test("gestionale: dati coerenti → nessun errore", () => {
  const res = v.checkGestionaleState(GOOD, { siteTeacherEmails: new Set(["dario@x.it"]) });
  assert.equal(v.summarize(res).errori, 0);
  assert.equal(v.summarize(res).avvisi, 0);
});

test("gestionale: trova pagamenti orfani, duplicati, importi e date errate, docenti mancanti", () => {
  const s = JSON.parse(JSON.stringify(GOOD));
  s.payments.push({ id: "p2", iscrizione: "nessuna", importo: 10, data: "2026-11-05", stripeSession: "cs_1" });
  s.payments.push({ id: "p3", iscrizione: "e1", importo: -5, data: "ieri" });
  s.membershipPayments.push({ id: "mp2", tessera: "zzz", importo: 12, data: "2026-11-01" });
  s.transfers.push({ id: "t2", docente: "fantasma", importo: 10, data: "2026-12-01" });
  s.enrollments.push({ id: "e2", utente: "u1", corso: "c1" }, { id: "e3", utente: "u1", corso: "c1" });
  s.users.push({ id: "u9", nome: "Anna bis", email: "ANNA@x.it", ruolo: "Allievo" });
  const res = v.checkGestionaleState(s, { siteTeacherEmails: new Set() });
  const n = (id) => res.find((f) => f.id === id).n;
  assert.equal(n("F6.1"), 1);
  assert.equal(n("F6.2"), 1);
  assert.equal(n("F6.3"), 1);
  assert.equal(n("F6.5"), 1);
  assert.equal(n("F6.8"), 1);
  assert.equal(n("F6.11"), 1);
  assert.equal(n("F6.14"), 1);
  assert.equal(n("F6.15"), 1);
  assert.ok(v.summarize(res).errori >= 6);
});

test("opzioni e report", () => {
  const a = v.parseArgs(["--flusso=f1,f4", "--json", "--dal=2026-01-01"]);
  assert.deepEqual([...a.flussi], ["F1", "F4"]);
  assert.equal(a.json, true);
  assert.throws(() => v.parseArgs(["--boh"]));
  assert.throws(() => v.parseArgs(["--dal=ieri"]));
  const text = v.render([{ id: "F1.1", flusso: "F1", livello: "ERRORE", titolo: "T", perche: "P", n: 1, esempi: [{ rif: "A" }] },
    { id: "F1.2", flusso: "F1", livello: "ERRORE", titolo: "T2", perche: "", n: 0, esempi: [] }]);
  assert.match(text, /✗ F1\.1/);
  assert.match(text, /✓ F1\.2/);
  assert.match(text, /1 errori/);
});
