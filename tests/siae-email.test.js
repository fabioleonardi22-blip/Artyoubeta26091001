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
const pdf=Buffer.from('%PDF-1.4\n%test\n').toString('base64');
const base={subject:'Dichiarazione di responsabilità – ShortYou',text:'Testo\nriga 2',requestId:'siae_abc',senderEmail:'docente@example.com',
 attachment:{name:'Dichiarazione firmata.pdf',type:'application/pdf',content:pdf}};

test('richiesta valida: destinatario SIAE, copia ad Artyou e al mittente, allegato',()=>{
 const m=load('k',()=>{}).siaeMailRequest(base);
 assert.equal(m.to,'FrontOffice.Roma@siae.it');
 assert.deepEqual([...m.cc],['info@artyouroma.it','docente@example.com']);
 assert.equal(m.replyTo,'info@artyouroma.it');
 assert.equal(m.attachments[0].filename,'Dichiarazione firmata.pdf');
 assert.equal(m.idempotencyKey,'artyou-siae/siae_abc');
 assert.match(m.html,/Testo<br>riga 2/);
});
test('rifiuta destinatari fuori da @siae.it',()=>{
 assert.throws(()=>load('k',()=>{}).siaeMailRequest({...base,to:'qualcuno@gmail.com'}),/destinatario_non_consentito/);
});
test('rifiuta allegati mancanti, finti o troppo grandi',()=>{
 const api=load('k',()=>{});
 assert.throws(()=>api.siaeMailRequest({...base,attachment:null}),/allegato_mancante/);
 assert.throws(()=>api.siaeMailRequest({...base,attachment:{...base.attachment,content:Buffer.from('ciao').toString('base64')}}),/allegato_non_valido/);
 assert.throws(()=>api.siaeMailRequest({...base,attachment:{...base.attachment,type:'text/html'}}),/allegato_non_valido/);
 const big=Buffer.concat([Buffer.from('%PDF'),Buffer.alloc(3*1024*1024)]).toString('base64');
 assert.throws(()=>api.siaeMailRequest({...base,attachment:{...base.attachment,content:big}}),/allegato_troppo_grande/);
});
test('invio tramite Resend con allegato',async()=>{
 const calls=[];
 const out=await load('key',async(url,opt)=>{calls.push({url,body:JSON.parse(opt.body),headers:opt.headers});return{ok:true,json:async()=>({id:'re_1'})}}).sendSiaeEmail(base);
 assert.equal(out.ok,true);assert.equal(out.id,'re_1');
 assert.equal(calls[0].url,'https://api.resend.com/emails');
 assert.deepEqual([...calls[0].body.to],['FrontOffice.Roma@siae.it']);
 assert.equal(calls[0].body.attachments[0].content,pdf);
 assert.equal(calls[0].headers['Idempotency-Key'],'artyou-siae/siae_abc');
});
test('senza chiave Resend segnala mail non configurata',async()=>{
 await assert.rejects(load('',()=>{throw Error('no')}).sendSiaeEmail(base),/mail_non_configurata/);
});
