const test = require("node:test");
const assert = require("node:assert");
const { handler } = require("../api/integrazione-prenotazioni");
const { bookingsForEmail } = require("../lib/student-bookings");

const SECRET = "s".repeat(40);
function res() {
  const r = { code: 0, body: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}
function req(auth, body, method = "POST") {
  return { method, headers: { authorization: auth, "x-forwarded-for": "10.0.0." + Math.floor(Math.random() * 250) }, body };
}
const deps = (extra) => Object.assign({ env: { ARTYOU_INTEGRATION_SECRET: SECRET }, bookingsForEmail: async (e) => [{ id: "b", email: e }] }, extra);

test("senza chiave configurata risponde 503", async () => {
  const r = res(); await handler(req("Bearer " + SECRET, { email: "a@b.it" }), r, deps({ env: {} }));
  assert.equal(r.code, 503);
});

test("chiave sbagliata o assente: 401 e nessuna lettura", async () => {
  let read = false;
  const d = deps({ bookingsForEmail: async () => { read = true; return []; } });
  for (const auth of ["Bearer sbagliata", "", SECRET]) {
    const r = res(); await handler(req(auth, { email: "a@b.it" }), r, d);
    assert.equal(r.code, 401);
  }
  assert.equal(read, false);
});

test("solo POST ed email valida", async () => {
  const g = res(); await handler(req("Bearer " + SECRET, {}, "GET"), g, deps());
  assert.equal(g.code, 405);
  const r = res(); await handler(req("Bearer " + SECRET, { email: "non-email" }), r, deps());
  assert.equal(r.code, 400);
});

test("chiave giusta: prenotazioni dell'email normalizzata", async () => {
  const r = res(); await handler(req("Bearer " + SECRET, JSON.stringify({ email: " Socio@Example.TEST " })), r, deps());
  assert.equal(r.code, 200);
  assert.deepEqual(r.body, { ok: true, bookings: [{ id: "b", email: "socio@example.test" }] });
});

test("la query filtra per email e stati visibili, codice solo se attiva", async () => {
  let sql, params;
  const rows = await bookingsForEmail("X@Y.it", async (s, p) => { sql = s; params = p; return [
    { public_id: "1", status: "PAGATO", checkin_code: "ART-A", seats: 2, title: "Show", starts_at: "2026-11-01 21:00:00" },
    { public_id: "2", status: "ANNULLATO", checkin_code: "ART-B", seats: 1, title: "Show" }
  ]; });
  assert.match(sql, /LOWER\(b\.email\)=\?/);
  assert.deepEqual(params, ["x@y.it", "RISERVATO", "PAGATO", "ANNULLATO"]);
  assert.equal(rows[0].checkinCode, "ART-A");
  assert.equal(rows[1].checkinCode, "");
  assert.deepEqual(await bookingsForEmail("", async () => { throw new Error("non chiamare"); }), []);
});

test("restituisce importo e riferimenti solo per pagamenti verificati o conferme in cassa", async () => {
  let sql;
  const rows = await bookingsForEmail("x@y.it", async (s) => {
    sql = s;
    return [
      { public_id: "stripe", status: "PAGATO", payment_method: "Stripe (carta)", payment_id: 7, payment_status: "paid", payment_provider: "stripe", payment_reference: "cs_test_123", payment_amount: "30.00", payment_currency: "EUR", payment_created_at: "2026-11-20 10:00:00", declared_amount: "30.00" },
      { public_id: "cash", status: "PAGATO", payment_method: "In cassa", declared_amount: "15.00", updated_at: "2026-11-20 11:00:00" },
      { public_id: "unverified", status: "PAGATO", payment_method: "PayPal (online)", declared_amount: "15.00" },
      { public_id: "reserved", status: "RISERVATO", payment_method: "In cassa", declared_amount: "15.00" }
    ];
  });
  assert.match(sql, /p2\.status='paid'/);
  assert.equal(rows[0].amount, 30);
  assert.equal(rows[0].paymentStatus, "verified");
  assert.equal(rows[0].paymentProvider, "stripe");
  assert.equal(rows[0].paymentReference, "cs_test_123");
  assert.equal(rows[1].amount, 15);
  assert.equal(rows[1].paymentStatus, "manual_confirmed");
  assert.equal(rows[2].amount, null);
  assert.equal(rows[2].paymentStatus, "missing");
  assert.equal(rows[3].amount, null);
  assert.equal(rows[3].paymentStatus, "not_paid");
});
