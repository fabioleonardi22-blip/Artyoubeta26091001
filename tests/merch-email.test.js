const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
function load(key,fetch){
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync('railway-merch-server.js','utf8'),{
  module,require:n=>n==='mysql2/promise'?{createPool:()=>({})}:require(n),
  process:{env:{RESEND_API_KEY:key}},Buffer,URL,URLSearchParams,AbortSignal,console,fetch,
  setTimeout,setInterval
 });return module.exports;
}
const order={id:'TEST-ORDER',nome:'Test',email:'test@artyouroma.it',telefono:'000',sede:'Eroi',totale:10,righe:['1 prodotto'],pagamento:'In sede'};
test('missing key reports failure for both recipients',async()=>{
 const out=await load('',()=>{throw Error('must not send')}).sendOrderEmails(order);
 assert.equal(out.emailAdmin.ok,false);assert.equal(out.emailUtente.ok,false);
});
test('admin failure does not prevent customer notification',async()=>{
 const calls=[];
 const out=await load('test',async(url,options)=>{
  calls.push(options);return {ok:calls.length===2,status:calls.length===2?200:429,json:async()=>calls.length===2?{id:'accepted'}:{}};
 }).sendOrderEmails(order);
 assert.equal(calls.length,2);assert.equal(out.emailAdmin.ok,false);assert.equal(out.emailUtente.ok,true);
 assert.equal(calls[1].headers['Idempotency-Key'],'artyou-order/TEST-ORDER/emailUtente');
});
test('retry preserves accepted recipient and only retries failed one',async()=>{
 let calls=0;
 const out=await load('test',async()=>{calls++;return {ok:true,status:200,json:async()=>({id:'new'})}}).sendOrderEmails({...order,previous:{emailAdmin:{ok:true,id:'old'}}});
 assert.equal(calls,1);assert.equal(out.emailAdmin.id,'old');assert.equal(out.emailUtente.id,'new');
});
