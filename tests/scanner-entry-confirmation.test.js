// Scanner (11/10/2026): la scansione registra subito l'ingresso con una sola chiamata "checkin"
// e la conferma compare sotto i dati del biglietto. Annullati, già entrati e codici inesistenti
// non vengono registrati e mostrano l'avviso; una seconda scansione durante l'attesa è ignorata.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const elements={};function el(id){return elements[id]||(elements[id]={style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(){},scrollIntoView(){},value:'',textContent:'',innerHTML:'',hidden:false,disabled:false})}
const P={codice:'ART-20261011-TEST',nome:'Fabio',cognome:'Leonardi',titolo:'ShortYou',posti:2,evento:'event'};
let calls=[],answer=null,release=null;
const context={document:{getElementById:el,addEventListener(){}},window:{addEventListener(){},matchMedia:()=>({matches:false}),navigator:{}},navigator:{userAgent:'test',platform:'test'},setTimeout(){},console,ArtyouGoogleAuth:{init(){},authHeaders:x=>x,clear(){}},
  fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push(body);
    if(body.action==='stats')return{status:200,ok:true,json:async()=>({ok:true})};
    if(body.action==='checkin'){if(release)await new Promise(r=>{release.resolve=r});if(answer instanceof Error)throw answer;return{status:200,ok:true,json:async()=>answer}}
    throw new Error('azione inattesa '+body.action)}};
let source=fs.readFileSync(require('node:path').join(__dirname,'../js/scanner-app.js'),'utf8');
source+='\nglobalThis.hooks={lookup,scanAnother,manualLookup,current:()=>current};';
vm.createContext(context);vm.runInContext(source,context);
const checkins=()=>calls.filter(c=>c.action==='checkin').length;
(async()=>{
  // 1. biglietto valido: una sola chiamata, nessuna "lookup", conferma sotto i dati
  answer={ok:true,prenotazione:{...P,stato:'PRESENTE',checkin:'11/10/2026 01:30'}};
  await context.hooks.lookup('ART-20261011-TEST');
  assert.equal(checkins(),1);assert.equal(calls.filter(c=>c.action==='lookup').length,0);
  const html=el('result').innerHTML;
  assert.match(html,/INGRESSO CONFERMATO/);assert.match(html,/11\/10\/2026 01:30/);assert.match(html,/2 persone/);
  assert.ok(html.indexOf('Fabio')<html.indexOf('INGRESSO CONFERMATO'),'la conferma deve stare sotto i dati');
  assert.equal(el('checkinBtn').style.display,'none');assert.equal(el('nextBtn').style.display,'block');

  // 2. già entrato: avviso, nessun secondo ingresso
  answer={ok:false,errore:'gia_presente',prenotazione:{...P,stato:'PRESENTE',checkin:'10/10/2026 21:00'}};
  await context.hooks.lookup('ART-20261011-TEST');
  assert.match(el('result').innerHTML,/GIÀ CONFERMATO/);assert.match(el('result').className,/warn/);

  // 3. annullata
  answer={ok:false,errore:'prenotazione_annullata',prenotazione:{...P,stato:'ANNULLATA'}};
  await context.hooks.lookup('ART-20261011-TEST');
  assert.match(el('result').innerHTML,/ANNULLATA/);assert.match(el('result').className,/bad/);

  // 4. non trovata: nessun biglietto corrente
  answer={ok:false,errore:'prenotazione_non_trovata'};
  await context.hooks.lookup('ART-20261011-MISSING');
  assert.match(el('result').innerHTML,/NON TROVATA/);assert.equal(context.hooks.current(),null);

  // 5. errore di rete: stato precedente cancellato
  answer=new Error('network');
  await context.hooks.lookup('ART-20261011-TEST');
  assert.match(el('result').innerHTML,/INGRESSO NON REGISTRATO/);assert.equal(context.hooks.current(),null);

  // 6. doppia lettura dello stesso QR mentre la prima è in corso: una sola registrazione
  const before=checkins();answer={ok:true,prenotazione:{...P,stato:'PRESENTE',checkin:'11/10/2026 01:31'}};release={};
  el('manualCode').value='ART-20261011-TEST';
  context.hooks.manualLookup();await Promise.resolve();context.hooks.manualLookup();
  release.resolve();await new Promise(r=>setImmediate(r));release=null;
  assert.equal(checkins()-before,1);

  console.log('Scanner verificato: ingresso registrato subito con una chiamata, conferma sotto i dati, già entrati/annullati/non trovati esclusi, doppia lettura ignorata.');
})().catch(e=>{console.error(e);process.exit(1)});
