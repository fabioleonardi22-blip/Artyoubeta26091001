const { test } = require("node:test");
const assert = require("node:assert/strict");
process.env.MYSQLHOST = "localhost";
const { mapFundraisingOrder, campaignOf, fundraisingFeed, adminMarkPaid } = require("../railway-merch-server");
const { handler } = require("../api/integrazione-raccolte");

const row = (over = {}) => ({ order_code: "MERCH-1", ordered_at: "2026-12-21 10:00:00", total: "30.00", status: "Riservato", payment_method: "In sede", notes: "[Raccolta fondi di Natale] ciao", pieces: 1, metadata: null, ...over });

test("la campagna viene dal prefisso delle note, altrimenti dalla data", () => {
  assert.equal(campaignOf("[Raccolta fondi di Natale] x", "2027-05-01").nome, "Raccolta fondi di Natale");
  assert.equal(campaignOf("", "2027-01-03 12:00:00").nome, "Raccolta fondi della Befana");
  assert.equal(campaignOf("", "2026-06-01"), null);
});

test("ordine mappato senza dati personali; pagato solo con stato di incasso", () => {
  const open = mapFundraisingOrder(row());
  assert.equal(open.paid, false);
  assert.equal(open.campaignStart, "2026-12-20");
  assert.deepEqual(Object.keys(open).sort(), ["amount","campaign","campaignEnd","campaignStart","currency","id","method","orderedAt","paid","paidAt","pieces"]);
  const paid = mapFundraisingOrder(row({ status: "Pagato", metadata: JSON.stringify({ paidMethod: "Contanti", paidAt: "2026-12-22T09:00:00.000Z" }) }));
  assert.equal(paid.paid, true);
  assert.equal(paid.method, "Contanti");
  assert.equal(paid.paidAt, "2026-12-22");
  assert.equal(mapFundraisingOrder(row({ status: "Annullato" })), null);
  assert.equal(mapFundraisingOrder(row({ status: "Scaduto" })), null);
  assert.equal(mapFundraisingOrder(row({ payment_method: "PayPal" })).method, "PayPal");
});

test("il feed salta gli ordini chiusi", async () => {
  const db = { async execute() { return [[row(), row({ order_code: "MERCH-2", status: "Annullato" })]]; } };
  const feed = await fundraisingFeed(db);
  assert.equal(feed.count, 1);
  assert.equal(feed.orders[0].id, "merch-order:MERCH-1");
});

function markDb(status) {
  const log = [];
  const conn = { async beginTransaction() {}, async commit() { log.push("COMMIT"); }, async rollback() {}, release() {},
    async execute(sql, p) { log.push(sql.split(" ")[0]); if (sql.startsWith("SELECT")) return [[status ? { id: 1, status } : undefined]]; return [{}]; } };
  return { log, async getConnection() { return conn; } };
}
test("segna pagato: ordini aperti sì, annullati no, doppio click innocuo", async () => {
  const db = markDb("Riservato");
  assert.deepEqual(await adminMarkPaid({ id: 1, method: "Contanti" }, db), { ok: true });
  assert.ok(db.log.includes("UPDATE"));
  assert.equal((await adminMarkPaid({ id: 1, method: "Carta" }, markDb("Pagato"))).gia_pagato, true);
  await assert.rejects(adminMarkPaid({ id: 1, method: "Carta" }, markDb("Annullato")), /ordine_non_pagabile/);
  await assert.rejects(adminMarkPaid({ id: 1, method: "Assegno" }, markDb("Riservato")), /dati_non_validi/);
});

function res() { const r = { headers: {}, setHeader(k, v) { r.headers[k] = v; }, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; }, end() { return r; } }; return r; }
const SECRET = "s".repeat(40);
test("endpoint: richiede la chiave e restituisce il feed", async () => {
  const feed = { ok: true, source: "artyou-fundraising-orders", orders: [], count: 0 };
  const deps = { env: { ARTYOU_INTEGRATION_SECRET: SECRET, ARTYOU_MERCH_PROXY_SECRET: "p" }, fetch: async () => ({ ok: true, json: async () => feed }) };
  const noAuth = res(); await handler({ method: "POST", headers: {}, socket: {} }, noAuth, deps); assert.equal(noAuth.code, 401);
  const get = res(); await handler({ method: "GET", headers: {}, socket: {} }, get, deps); assert.equal(get.code, 405);
  const ok = res(); await handler({ method: "POST", headers: { authorization: "Bearer " + SECRET }, socket: {} }, ok, deps); assert.equal(ok.code, 200); assert.equal(ok.body.source, "artyou-fundraising-orders");
  const bad = res(); await handler({ method: "POST", headers: { authorization: "Bearer " + SECRET }, socket: {} }, bad, { ...deps, fetch: async () => ({ ok: false, json: async () => ({}) }) }); assert.equal(bad.code, 503);
});
