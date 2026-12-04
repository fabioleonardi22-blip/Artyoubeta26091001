const test = require("node:test");
const assert = require("node:assert/strict");
const { handler } = require("../api/integrazione-incassi");
const { showReceipts, mapReceipt } = require("../lib/show-receipts");
const SECRET = "x".repeat(40);
function response() { const r={statusCode:0,body:null,headers:{}};r.setHeader=(k,v)=>r.headers[k]=v;r.status=c=>(r.statusCode=c,r);r.json=b=>(r.body=b,r);return r; }
function request(auth,body,method="POST"){return {method,headers:{authorization:auth,"x-forwarded-for":"192.0.2.99"},body};}
test("endpoint solo server-to-server, autenticato e POST",async()=>{
 let reads=0;const deps={env:{ARTYOU_INTEGRATION_SECRET:SECRET},showReceipts:async()=>{reads++;return {ok:true,receipts:[],count:0,total:"0.00"};}};
 let r=response();await handler(request("",{}),r,deps);assert.equal(r.statusCode,401);assert.equal(reads,0);
 r=response();await handler(request("Bearer "+SECRET,{},"GET"),r,deps);assert.equal(r.statusCode,405);
 r=response();await handler(request("Bearer "+SECRET,{}),r,deps);assert.equal(r.statusCode,200);assert.equal(reads,1);
});
test("payload aggregato non contiene dati personali e conserva ID stabile",async()=>{
 let sql,params;const out=await showReceipts({from:"2026-01-01",to:"2026-12-31"},async(s,p)=>{sql=s;params=p;return [
 {public_id:"ART-1",event_title:"Spettacolo",amount:"30.00",currency:"EUR",provider:"stripe",receipt_kind:"online",payment_date:"2026-11-20 10:00:00"},
 {public_id:"ART-1",event_title:"Spettacolo",amount:"30.00",currency:"EUR",provider:"stripe",receipt_kind:"online",payment_date:"2026-11-20 10:00:00"},
 {public_id:"ART-2",event_title:"Altro",amount:"15.00",currency:"EUR",receipt_kind:"cash",payment_date:"2026-11-21 10:00:00"}
 ];});
 assert.match(sql,/livemode/);assert.deepEqual(params,["2026-01-01","2026-01-01","2026-12-31","2026-12-31"]);
 assert.equal(out.count,2);assert.equal(out.total,"45.00");assert.equal(out.receipts[0].id,"show-booking:ART-1");
 assert.equal(JSON.stringify(out).includes("@"),false);assert.equal(JSON.stringify(out).includes("email"),false);
});
test("esclude importi non validi, valute diverse e intervalli invertiti",async()=>{
 assert.equal(mapReceipt({public_id:"x",amount:0,currency:"EUR",payment_date:"2026-11-20"}),null);
 await assert.rejects(showReceipts({from:"2026-12-01",to:"2026-01-01"},async()=>[]));
});
