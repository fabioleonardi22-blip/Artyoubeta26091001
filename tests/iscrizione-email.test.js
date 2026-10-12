const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');

function loadServer(key,fetch){
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync('railway-merch-server.js','utf8'),{
  module,require:n=>n==='mysql2/promise'?{createPool:()=>({})}:require(n),
  process:{env:{RESEND_API_KEY:key}},Buffer,URL,URLSearchParams,AbortSignal,console:{log(){},error(){},warn(){}},fetch,
  setTimeout,setInterval
 });return module.exports;
}
const dati={Corso:'Amatori – Primo anno',Nome:'Mario',Cognome:'Rossi',Email:'mario@example.com',Telefono:'333',Note:'<b>ciao</b>'};

test('Railway: invia solo i destinatari richiesti, con chiave di idempotenza',async()=>{
 const calls=[];
 const out=await loadServer('k',async(url,o)=>{calls.push(JSON.parse(o.body));calls[calls.length-1].key=o.headers['Idempotency-Key'];return {ok:true,status:200,json:async()=>({id:'x'})}})
  .sendEnrollmentEmails({id:'REQ-1',dati,need:{admin:false,utente:true}});
 assert.equal(calls.length,1);assert.deepEqual(calls[0].to,['mario@example.com']);
 assert.equal(calls[0].key,'artyou-iscrizione/REQ-1/emailUtente');
 assert.match(calls[0].subject,/Amatori/);assert.ok(!calls[0].html.includes('<b>ciao</b>'));
 assert.equal(out.emailUtente.ok,true);assert.equal(out.emailAdmin,undefined);
});
test('Railway: email non valida viene rifiutata',async()=>{
 await assert.rejects(loadServer('k',async()=>{throw Error('no')}).sendEnrollmentEmails({dati:{...dati,Email:'x'},need:{utente:true}}),/email_non_valida/);
});

function loadApi(fetchImpl,env){
 const file=path.resolve('api/artyou.js');
 for(const k of Object.keys(require.cache))if(k.startsWith(path.resolve('api'))||k.startsWith(path.resolve('lib')))delete require.cache[k];
 Object.assign(process.env,env);global.fetch=fetchImpl;return require(file);
}
function req(body){return {method:'POST',url:'/api/artyou',headers:{origin:'https://artyoubeta2691001.vercel.app',host:'artyoubeta2691001.vercel.app','x-forwarded-for':'1.2.3.4'},body:JSON.stringify(body),socket:{}}}
function res(){const r={statusCode:200,headers:{},status(c){r.statusCode=c;return r},setHeader(k,v){r.headers[k]=v},json(b){r.body=b;return r},send(b){r.body=b;return r}};return r}

test('Sito: se lo Script non invia la conferma, la invia Resend',async()=>{
 const seen=[];
 const handler=loadApi(async(url,o)=>{seen.push(String(url));
  if(String(url).includes('script.google'))return {ok:true,status:200,headers:{get:()=>'application/json'},text:async()=>JSON.stringify({ok:true,id:'REQ-9',emailAdmin:{ok:true},emailUtente:{ok:false}})};
  const b=JSON.parse(o.body);assert.deepEqual(b.need,{admin:false,utente:true});assert.equal(o.headers['X-Artyou-Proxy-Secret'],'s');
  return {ok:true,status:200,json:async()=>({ok:true,emailUtente:{ok:true}})};
 },{ARTYOU_APPS_SCRIPT_URL:'https://script.google.com/x/exec',ARTYOU_MERCH_PROXY_SECRET:'s',ARTYOU_BOOKING_PRIMARY:'sheet'});
 const r=res();
 await handler(req({action:'richiesta',Corso:'Amatori',Nome:'Mario',Cognome:'Rossi',Email:'mario@example.com',Telefono:'333',Privacy:true}),r);
 if(r.statusCode!==200)return assert.fail('risposta '+r.statusCode+' '+JSON.stringify(r.body));
 assert.equal(r.body.emailUtente.ok,true);assert.equal(r.body.emailFallback,'resend');
 assert.ok(seen.some(u=>u.endsWith('/iscrizione-email')));
});
