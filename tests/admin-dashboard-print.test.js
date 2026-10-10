const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
class Element{
 constructor(tag='div'){this.tag=tag;this.children=[];this.textContent='';this.value='all';this.options=[];this.hidden=false;this.disabled=false;this.open=false;this.events={};this.classList={add(){},remove(){}}}
 set innerHTML(v){this.html=v;this.children=[];for(const m of v.matchAll(/id="([^"]+)"/g))elements[m[1]]=new Element()}
 get innerHTML(){return this.html||''}
 appendChild(e){this.children.push(e);return e} replaceChildren(){this.children=[]} setAttribute(){} addEventListener(n,fn){this.events[n]=fn} querySelectorAll(){return []} showModal(){this.open=true}close(){this.open=false}
}
const elements={};const document={body:new Element('body'),createElement:t=>new Element(t),getElementById:id=>elements[id]||(elements[id]=new Element())};
let queue=[],requests=[],printed=0;
const context={document,window:{addEventListener(){},print(){printed++},confirm(){return false}},ArtyouGoogleAuth:{init(){}},console,setInterval(){},setTimeout(){},URL,Blob,fetch:async url=>{requests.push(url);const data=queue.shift();if(data instanceof Error)throw data;if(!data)throw Error('unexpected request');return{ok:true,json:async()=>data}},Date,Set};
let source=fs.readFileSync(require('node:path').join(__dirname,'../js/admin-dashboard.js'),'utf8');source=source.replace(/\}\)\(\);\s*$/,'globalThis.hooks={openDetails,printBookingList};})();');vm.createContext(context);vm.runInContext(source,context);
const booking=(i,status='RISERVATO')=>({code:'ART-TEST-'+i,firstName:i===1?'<script>alert(1)</script>':'Fabio',lastName:'Leonardi',email:'test@example.com',phone:'123',seats:2,status,active:['RISERVATO','PAGATO'].includes(status)});
async function settle(){for(let i=0;i<10;i++)await Promise.resolve()}
(async()=>{
 queue=[{ok:true,event:{title:'Evento test'},bookings:[booking(1)],nextCursor:null}];context.hooks.openDetails('evento-test');await settle();
 queue=[{ok:true,event:{title:'Evento test'},bookings:Array.from({length:100},(_,i)=>booking(i)),nextCursor:'100'},{ok:true,event:{title:'Evento test'},bookings:[booking(100,'ANNULLATO'),booking(101,'PAGATO'),booking(102,'SCADUTO')],nextCursor:null}];
 await context.hooks.printBookingList();assert.equal(printed,1);assert.match(requests.at(-1),/cursor=100/);
 const printArea=document.body.children.find(e=>e.className==='booking-print');const table=printArea.children.find(e=>e.tag==='table');const tbody=table.children.find(e=>e.tag==='tbody');assert.equal(tbody.children.length,101);assert.equal(tbody.children[1].children[0].textContent,'<script>alert(1)</script>');assert.match(printArea.children[1].textContent,/202 posti/);
 queue=[new Error('network')];await context.hooks.printBookingList();assert.equal(printed,1);assert.equal(printArea.children.length,0);assert.match(elements.bookingDetailStatus.textContent,/Nessuna lista parziale/);
 console.log('Stampa verificata: tutte le pagine, 101 prenotazioni/202 posti, annullate e scadute escluse, testo sicuro, errore senza stampa parziale.');
})().catch(e=>{console.error(e);process.exit(1)});
