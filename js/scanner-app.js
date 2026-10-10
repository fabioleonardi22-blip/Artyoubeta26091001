// Estratto da scanner.html (audit 10/10/2026): niente script inline, così la CSP delle aree riservate può escludere unsafe-inline.
let qr=null, active=false, busy=false, current=null;
let deferredInstallPrompt=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function isIOS(){
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
}
function isStandalone(){
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone===true;
}
function updateInstallUI(){
  const btn=$("installBtn"),help=$("iosHelp");
  if(!btn||!help)return;
  if(isStandalone()){
    btn.textContent="Installata";
    btn.disabled=true;
    btn.style.opacity=".55";
    help.classList.remove("show");
    return;
  }
  if(isIOS()){
    btn.textContent="Come installare";
  }else if(deferredInstallPrompt){
    btn.textContent="Installa";
  }else{
    btn.textContent="Aggiungi alla Home";
  }
}
window.addEventListener("beforeinstallprompt",function(e){
  e.preventDefault();
  deferredInstallPrompt=e;
  updateInstallUI();
});
window.addEventListener("appinstalled",function(){
  deferredInstallPrompt=null;
  updateInstallUI();
  flash("Artyou Scanner installato sulla schermata Home.");
});
async function installScannerApp(){
  const help=$("iosHelp");
  if(isStandalone())return;
  if(isIOS()){
    help.classList.toggle("show");
    return;
  }
  if(deferredInstallPrompt){
    deferredInstallPrompt.prompt();
    try{await deferredInstallPrompt.userChoice}catch(e){}
    deferredInstallPrompt=null;
    updateInstallUI();
    return;
  }
  help.innerHTML='Su Android: apri il menu di Chrome <strong>⋮</strong> e scegli <strong>Installa app</strong> oppure <strong>Aggiungi a schermata Home</strong>.';
  help.classList.toggle("show");
}
$("installBtn").addEventListener("click",installScannerApp);
updateInstallUI();
if("serviceWorker" in navigator){
  window.addEventListener("load",function(){
    navigator.serviceWorker.register("/scanner-sw.js").catch(function(){});
  });
}
function flash(t){$('flash').textContent=t;$('flash').classList.add('show');setTimeout(()=>$('flash').classList.remove('show'),3500)}
async function api(action,code,event){
  const r=await fetch('/api/checkin',{method:'POST',credentials:'same-origin',headers:ArtyouGoogleAuth.authHeaders({'content-type':'application/json'}),body:JSON.stringify({action,code,event})});
  const data=await r.json().catch(()=>({ok:false,errore:'risposta_non_valida'}));
  if(r.status===401||r.status===403){ArtyouGoogleAuth.clear();$('loginOverlay').classList.add('show');throw new Error('Accesso non autorizzato')}
  if(!r.ok&&!data.ok) throw new Error(data.errore||'Errore server');
  return data;
}
async function loadStats(event){
  try{
    const r=await api('stats','',event||'');
    if(r&&r.ok&&r.stats){
      $('statsEvent').textContent=r.stats.titolo||r.stats.evento||'Evento';
      $('statsCount').textContent=String(r.stats.presenti)+' / '+String(r.stats.capienza);
    }
  }catch(e){}
}

async function startScanner(){
  if(active||busy)return;
  if(typeof Html5Qrcode==='undefined'){flash('Lettore QR non caricato. Controlla la connessione.');return}
  try{
    qr=new Html5Qrcode('reader');
    await qr.start(
      {facingMode:'environment'},
      {
        fps:12,
        qrbox:(w,h)=>{
          const d=Math.floor(Math.min(w,h)*.72);
          return {width:d,height:d};
        },
        disableFlip:true
      },
      onScan,
      ()=>{}
    );
    active=true;$('status').textContent='Fotocamera attiva · inquadra il QR';
  }catch(e){flash('Fotocamera non disponibile. Controlla i permessi di Safari/Chrome.');$('status').textContent='Fotocamera non disponibile'}
}
async function stopScanner(){
  try{if(qr&&active)await qr.stop()}catch(e){}
  try{if(qr)qr.clear()}catch(e){}
  qr=null;active=false;$('status').textContent='Scanner fermo';
}
async function onScan(text){
  if(busy)return;
  const code=(text||'').trim(); if(!code)return;
  busy=true;if(navigator.vibrate)navigator.vibrate(80);
  pauseScannerForResult();
  await lookup(code);
}
function manualLookup(){
  if(busy)return;
  const c=$('manualCode').value.trim();
  if(!c)return flash('Inserisci il codice prenotazione.');
  busy=true;
  pauseScannerForResult();
  lookup(c);
}

function pauseScannerForResult(){
  try{
    if(qr && active){
      qr.pause(true);
      $('status').textContent='Scansione in pausa';
    }
  }catch(e){}
}
// 11/10/2026: la scansione registra subito l'ingresso (una sola chiamata scanner_checkin).
// Lo Script Google rifiuta da solo i biglietti annullati, già entrati o inesistenti
// e in quei casi restituisce i dati del biglietto, che vengono mostrati con l'avviso.
async function lookup(code){
  current=null;$('checkinBtn').style.display='none';$('entryActions').hidden=false;$('nextBtn').style.display='none';
  $('entryHint').textContent='';
  const el=$('result');el.className='result show';el.innerHTML='<div class="state">⏳ REGISTRO L\'INGRESSO…</div><div class="code">'+esc(code)+'</div>';try{el.scrollIntoView({behavior:'smooth',block:'center'})}catch(_){}
  $('status').textContent='Registro ingresso…';
  try{
    const r=await api('checkin',code);
    if(r.ok&&r.prenotazione){
      current=r.prenotazione;
      renderEntry(current,'ok','✅ INGRESSO CONFERMATO');
      $('entryHint').textContent='Ingresso salvato. Puoi scansionare il prossimo biglietto.';
      $('status').textContent='Ingresso confermato';
      if(navigator.vibrate)navigator.vibrate([100,60,100]);
      loadStats(current.evento);
    }else if(r.prenotazione){
      current=r.prenotazione;
      const err=String(r.errore||'');
      if(err==='gia_presente'){
        renderEntry(current,'warn','⚠️ INGRESSO GIÀ CONFERMATO IN PRECEDENZA');
        $('entryHint').textContent='Questo biglietto era già stato usato: non viene registrato un secondo ingresso.';
      }else{
        renderEntry(current,'bad',err==='prenotazione_annullata'?'❌ PRENOTAZIONE ANNULLATA · NON FAR ENTRARE':'❌ INGRESSO NON REGISTRATO');
        $('entryHint').textContent='Ingresso non registrato.';
      }
      if(navigator.vibrate)navigator.vibrate([300]);
      $('status').textContent='Ingresso non registrato';
      loadStats(current.evento);
    }else{
      renderBad(r.errore==='prenotazione_non_trovata'?'❌ PRENOTAZIONE NON TROVATA · NON FAR ENTRARE':'❌ INGRESSO NON REGISTRATO',code);
      if(navigator.vibrate)navigator.vibrate([300]);
      $('status').textContent='Ingresso non registrato';
    }
  }catch(e){
    renderBad('❌ ERRORE · INGRESSO NON REGISTRATO',e.message);
    $('status').textContent='Errore';
  }
  $('nextBtn').style.display='block';
  try{$('result').scrollIntoView({behavior:'smooth',block:'center'})}catch(_){}
  busy=false;
}
function renderEntry(p,cls,state){
  const el=$('result');el.className='result show '+cls;
  const persone=Number(p.posti)===1?'persona':'persone';
  el.innerHTML='<div class="name">'+esc(p.nome)+' '+esc(p.cognome)+'</div><div class="event"><strong>'+esc(p.titolo)+'</strong><br>'+esc(p.dataEvento)+(p.oraEvento?' · '+esc(p.oraEvento):'')+'</div><div class="meta"><div>Ingressi: <strong>'+esc(p.posti)+' '+persone+'</strong></div><div>Stato: <strong>'+esc(p.stato)+'</strong></div>'+(p.checkin?'<div>Check-in: <strong>'+esc(p.checkin)+'</strong></div>':'')+'</div><div class="code">'+esc(p.codice)+'</div><div class="state entry-confirm">'+state+'</div>';
}
function renderBad(title,text){current=null;$('checkinBtn').style.display='none';$('entryActions').hidden=false;$('entryHint').textContent='Ingresso non registrato. Verifica il biglietto prima di far entrare.';const el=$('result');el.className='result show bad';el.innerHTML='<div class="event">'+esc(text||'')+'</div><div class="state entry-confirm">'+esc(title)+'</div>'}
async function scanAnother(){
  if(busy)return;
  current=null;
  busy=false;
  $('manualCode').value='';
  $('checkinBtn').style.display='none';
  $('nextBtn').style.display='none';
  $('result').className='result';
  $('result').innerHTML='';$('entryActions').hidden=true;
  try{
    if(qr && active){
      qr.resume();
      $('status').textContent='Fotocamera attiva · inquadra il QR';
      return;
    }
  }catch(e){}
  $('status').textContent='Avvio nuova scansione…';
  await startScanner();
}
window.addEventListener('beforeunload',stopScanner);
ArtyouGoogleAuth.init({
  buttonId:'googleLoginButton',
  statusId:'loginStatus',
  roles:['admin','staff','teacher'],
  onAuthorized:function(){
    $('loginOverlay').classList.remove('show');
    setTimeout(async()=>{await loadStats();await startScanner();},250);
  }
});

// Pulsanti collegati qui invece che con onclick="" (consentito dalla CSP senza unsafe-inline).
document.addEventListener("click",function(e){var b=e.target.closest("[data-action]");if(!b)return;var fn={startScanner:startScanner,stopScanner:stopScanner,scanAnother:scanAnother,manualLookup:manualLookup}[b.dataset.action];if(fn)fn();});

