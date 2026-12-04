(function(){
"use strict";
var endpoint="/api/admin-dashboard";
var data=[],filtered=[];
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function getJSON(url){return fetch(url,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json()})}
function statusFor(free,cap){if(free<=0)return{label:"Sold out",cls:"full"};if(cap>0&&free/cap<=.2)return{label:"Quasi pieno",cls:"warn"};return{label:"Aperto",cls:"ok"}}
var WORKSHOW_CATALOG=[
 {ids:["tra-fiaba-horror-un-confine-sottile-con-niko-di-felice"],words:["tra fiaba","horror","niko di felice"]},
 {ids:["from-text-to-next-con-federica-forbicioni","from-text-to-next"],words:["from text to next","federica forbicioni"]},
 {ids:["thriller-con-cinzia-zadro","thriller"],words:["thriller","cinzia zadro"]},
 {ids:["laboratorio-avanzati-con-antonio-vulpio","laboratorio-avanzati"],words:["laboratorio avanzati","antonio vulpio","vulpio"]},
 {ids:["human-comedy-con-fabio-mangolini","human-comedy"],words:["human comedy","fabio mangolini","maschera"]},
 {ids:["improv-di-una-notte-di-mezza-primavera-con-pierpaolo-buzza","improv-di-una-notte-di-mezza-primavera"],words:["mezza primavera","shakespeare","pierpaolo buzza"]}
];
function isWorkshow(title,id){var iid=String(id||"").toLowerCase(),hay=(String(id||"")+" "+String(title||"")).toLowerCase();if(hay.indexOf("workshow")>=0)return true;for(var i=0;i<WORKSHOW_CATALOG.length;i++){var w=WORKSHOW_CATALOG[i];if(w.ids.indexOf(iid)>=0)return true;for(var j=0;j<w.words.length;j++)if(hay.indexOf(w.words[j])>=0)return true}return false}
function categoryOf(title,id,tipo){var t=(String(id||"")+" "+String(title||"")).toLowerCase(),bt=String(tipo||"").trim().toLowerCase();if(isWorkshow(title,id)||bt==="workshow")return"WorkshoW";if(t.indexOf("yep")>=0)return"YEP";if(t.indexOf("festival")>=0||t.indexOf("rif")>=0)return"Festival";if(bt==="workshop")return"Workshop";return"Spettacoli"}
function normDate(v){var s=String(v||"").trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;var m=s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);if(m)return m[3]+"-"+String(m[2]).padStart(2,"0")+"-"+String(m[1]).padStart(2,"0");return""}
function populateEvents(){var sel=$("eventFilter"),keep=sel.value;sel.innerHTML='<option value="all">Tutti gli eventi</option>';data.forEach(function(x){var o=document.createElement("option");o.value=x.id;o.textContent=x.title;sel.appendChild(o)});if([].slice.call(sel.options).some(function(o){return o.value===keep}))sel.value=keep}
function applyFilters(){
 var event=$("eventFilter").value,type=$("typeFilter").value,status=$("statusFilter").value,q=$("search").value.trim().toLowerCase(),from=$("fromDate").value,to=$("toDate").value;
 filtered=data.filter(function(x){
   var st=statusFor(x.free,x.cap).label,d=x.sortDate||normDate(x.date);
   if(event!=="all"&&x.id!==event)return false;
   if(type!=="all"&&x.category!==type)return false;
   if(status!=="all"&&st!==status)return false;
   if(q&&(x.title+" "+x.category+" "+x.date).toLowerCase().indexOf(q)<0)return false;
   if(from&&d&&d<from)return false;if(to&&d&&d>to)return false;
   return true;
 });
 render();
}
function render(){
 var tb=$("rows"),cards=$("cards");tb.innerHTML="";cards.innerHTML="";
 if(!filtered.length){tb.innerHTML='<tr><td colspan="9" class="empty">Nessun evento corrisponde ai filtri.</td></tr>';cards.innerHTML='<div class="empty">Nessun evento corrisponde ai filtri.</div>';return}
 filtered.forEach(function(x){
   var pct=x.cap>0?Math.round((x.booked/x.cap)*100):0,st=statusFor(x.free,x.cap),tr=document.createElement("tr");
   tr.innerHTML='<td>'+esc(x.date||"—")+'</td><td><b>'+esc(x.title)+'</b></td><td>'+esc(x.category)+'</td><td class="center">'+x.cap+'</td><td class="center"><b>'+x.booked+'</b></td><td class="center">'+x.free+'</td><td>'+pct+'%</td><td><span class="badge '+st.cls+'">'+st.label+'</span></td><td class="no-print"><div class="action-set"><button class="icon-btn" data-booking-event="'+esc(x.id)+'" title="Elenco prenotazioni" aria-label="Elenco prenotazioni di '+esc(x.title)+'">👥</button><a class="icon-btn edit" title="Modifica" href="/gestionale/?sezione=eventi" style="display:grid;place-items:center">✎</a></div></td>';
   tb.appendChild(tr);
   var c=document.createElement("div");c.className="mcard";c.innerHTML='<div class="mhead"><div><b>'+esc(x.title)+'</b><div class="muted">'+esc(x.date)+'</div></div><span class="badge '+st.cls+'">'+st.label+'</span></div><div class="mgrid"><div class="mini"><b>'+x.booked+'</b><span>Prenotati</span></div><div class="mini"><b>'+x.free+'</b><span>Liberi</span></div><div class="mini"><b>'+x.cap+'</b><span>Capienza</span></div></div>';var open=document.createElement("button");open.className="btn btn-primary booking-open";open.textContent="Elenco prenotazioni";open.setAttribute("data-booking-event",x.id);c.appendChild(open);cards.appendChild(c)
 });
}
function updateStats(){
 var booked=data.reduce(function(s,x){return s+x.booked},0),available=data.reduce(function(s,x){return s+x.free},0),sold=data.filter(function(x){return x.free<=0}).length;
 $("sBooked").textContent=booked;$("sFree").textContent=available;$("sEvents").textContent=data.length;$("sSold").textContent=sold
}
function refresh(){
 $("rows").innerHTML='<tr><td colspan="9" class="empty">Caricamento…</td></tr>';
 getJSON(endpoint+"?_="+Date.now()).then(function(r){
   if(!r.ok)throw new Error(r.errore||"Errore dati");
   var events=r.eventi||{},free=r.disponibilita||{};
   data=Object.keys(events).map(function(id){var e=events[id]||{},cap=Math.max(0,parseInt(e.capienza||0,10)||0),f=Math.max(0,parseInt(free[id]||0,10)||0),sortDate=String(e.dataInput||normDate(e.data)||""),sortTime=String(e.oraInput||e.ora||"");return{id:id,title:e.titolo||id,date:e.data||"",cap:cap,free:f,booked:Math.max(0,cap-f),category:categoryOf(e.titolo||id,id,e.tipo),sortDate:sortDate,sortTime:sortTime}}).sort(function(a,b){var da=a.sortDate||"9999-12-31",db=b.sortDate||"9999-12-31";if(da!==db)return da.localeCompare(db);return(a.sortTime||"").localeCompare(b.sortTime||"")});
   updateStats();populateEvents();$("updated").value="Aggiornato "+new Date().toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit",second:"2-digit"});applyFilters()
 }).catch(function(err){$("rows").innerHTML='<tr><td colspan="9" class="error">Impossibile caricare i dati: '+esc(err.message)+'</td></tr>'})
}
function xlsEsc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}
function exportExcel(){
 var rows=[["Data","Evento","Tipo","Capienza","Prenotati","Disponibili","Riempimento","Stato"]];
 filtered.forEach(function(x){var pct=x.cap>0?Math.round(x.booked/x.cap*100):0,st=statusFor(x.free,x.cap).label;rows.push([x.date,x.title,x.category,x.cap,x.booked,x.free,pct+"%",st])});
 var xml='<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Prenotazioni"><Table>'+rows.map(function(r){return"<Row>"+r.map(function(v){return'<Cell><Data ss:Type="String">'+xlsEsc(v)+'</Data></Cell>'}).join("")+"</Row>"}).join("")+'</Table></Worksheet></Workbook>';
 var blob=new Blob([xml],{type:"application/vnd.ms-excel;charset=utf-8"}),a=document.createElement("a"),d=new Date().toISOString().slice(0,10);a.href=URL.createObjectURL(blob);a.download="Prenotazioni_ArtyouRoma_"+d+".xls";document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},100)
}

var detail=document.createElement("dialog");detail.className="booking-detail";
detail.innerHTML='<div class="booking-detail-head"><h2 id="bookingDetailTitle">Prenotazioni</h2><div class="booking-detail-actions"><button type="button" class="btn btn-primary" id="bookingDetailPrint">Stampa lista</button><button type="button" class="btn btn-soft" id="bookingDetailClose" aria-label="Chiudi elenco prenotazioni">Chiudi</button></div></div><p id="bookingDetailStatus" role="status" aria-live="polite"></p><div class="booking-detail-scroll"><table class="booking-detail-table"><thead><tr><th>Nome</th><th>Cognome</th><th>Email</th><th>Telefono</th><th>Posti</th><th>Data</th><th>Codice</th><th>Stato</th><th>Tessera</th><th>Ingresso</th><th>Azioni</th></tr></thead><tbody id="bookingDetailRows"></tbody></table></div><button type="button" class="btn btn-soft" id="bookingDetailMore" hidden>Carica altre prenotazioni</button>';
detail.setAttribute("aria-labelledby","bookingDetailTitle");document.body.appendChild(detail);
var selectedEvent="",detailEventDate="",detailVersion=0,nextCursor=null,cancelling=false,loadingDetails=false,printing=false;
var statusLabels={HOLD:"In attesa di pagamento",RISERVATO:"Riservata",PAGATO:"Pagata",SCADUTO:"Scaduta",ANNULLATO:"Annullata"};
function tesseraLabel(v){return v==='da_fare'?'DA FARE A TEATRO':(v==='si'?'Socio':'')}
function detailMessage(message){$("bookingDetailStatus").textContent=message}
function renderBooking(b){
 var tr=document.createElement("tr");
 [b.firstName,b.lastName,b.email,b.phone,b.seats,b.date||eventDateLabel(),b.code,statusLabels[b.status]||b.status,tesseraLabel(b.tessera),b.checkedInAt?'Confermato · '+new Date(b.checkedInAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'Da registrare'].forEach(function(value){var td=document.createElement("td");td.textContent=value==null||value===""?"—":String(value);tr.appendChild(td)});
 var action=document.createElement("td");
 if(["HOLD","RISERVATO","PAGATO"].indexOf(b.status)>=0){
   var button=document.createElement("button");button.type="button";button.className="btn booking-cancel";button.textContent="Annulla prenotazione";button.setAttribute("aria-label","Annulla prenotazione "+b.code+" di "+b.firstName+" "+b.lastName);button.disabled=cancelling;
   button.onclick=function(){cancelBooking(b)};action.appendChild(button);
 }else{action.textContent=b.status==="ANNULLATO"?"Conservata nello storico":"—"}
 tr.appendChild(action);$("bookingDetailRows").appendChild(tr);
}
async function loadDetails(append){
 if(!selectedEvent)return;
 var event=selectedEvent,version=++detailVersion,cursor=append?nextCursor:null;
 loadingDetails=true;$("bookingDetailMore").disabled=true;
 if(!append)$("bookingDetailRows").replaceChildren();
 detailMessage("Caricamento prenotazioni…");
 try{
   var result=await getJSON(endpoint+"?event="+encodeURIComponent(event)+(cursor?"&cursor="+encodeURIComponent(cursor):""));
   if(version!==detailVersion||event!==selectedEvent)return;
   if(!result.ok)throw new Error("Risposta non valida");
   detailEventDate=result.event&&result.event.date||"";(result.bookings||[]).forEach(renderBooking);nextCursor=result.nextCursor;
   $("bookingDetailMore").hidden=!nextCursor;
   detailMessage($("bookingDetailRows").children.length?"Sono incluse le prenotazioni annullate. Scorri la tabella per vedere tutte le informazioni.":"Nessuna prenotazione per questo evento.");
 }catch(error){
   if(version===detailVersion){detailMessage("Impossibile caricare le prenotazioni. Chiudi e riapri l’elenco per riprovare.");$("bookingDetailMore").hidden=!append;}
 }finally{if(version===detailVersion){loadingDetails=false;$("bookingDetailMore").disabled=false}}
}
function openDetails(event){
 if(cancelling||printing)return;
 selectedEvent=event;detailEventDate="";nextCursor=null;$("bookingDetailMore").hidden=true;
 var item=data.find(function(x){return x.id===event});$("bookingDetailTitle").textContent="Prenotazioni · "+(item?item.title:event);
 if(!detail.open)detail.showModal();loadDetails(false);
}
async function cancelBooking(booking){
 if(cancelling||loadingDetails||printing)return;
 var warning="Annullare la prenotazione "+booking.code+" di "+booking.firstName+" "+booking.lastName+" ("+booking.seats+" posti)? I posti saranno liberati e la prenotazione resterà nello storico.";
 if(booking.status==="PAGATO")warning+=" Il rimborso non viene eseguito automaticamente.";
 if(!window.confirm(warning))return;
 cancelling=true;detail.querySelectorAll(".booking-cancel").forEach(function(button){button.disabled=true});$("bookingDetailMore").disabled=true;
 detailMessage("Annullamento in corso…");
 try{
   var response=await fetch("/api/booking-admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"annulla",id:booking.code})});
   var result=await response.json();
   if(!response.ok||!result.ok)throw new Error(result.errore||"annullamento_non_riuscito");
   cancelling=false;await loadDetails(false);refresh();
   detailMessage("Prenotazione "+booking.code+" annullata. I posti sono stati liberati; la prenotazione resta nello storico.");
 }catch(error){detailMessage("Annullamento non confermato. Riapri l’elenco per verificare lo stato prima di riprovare. Nessun rimborso automatico.")}
 finally{cancelling=false;detail.querySelectorAll(".booking-cancel").forEach(function(button){button.disabled=false});$("bookingDetailMore").disabled=false}
}
function eventDateLabel(){return detailEventDate}
var printArea=document.createElement("section");printArea.className="booking-print";document.body.appendChild(printArea);
function clearPrintList(){document.body.classList.remove("printing-booking-list");printArea.replaceChildren()}
window.addEventListener("afterprint",clearPrintList);
async function printBookingList(){
 if(cancelling||loadingDetails||printing||!selectedEvent)return;
 printing=true;$("bookingDetailPrint").disabled=true;$("bookingDetailMore").disabled=true;
 detail.querySelectorAll(".booking-cancel").forEach(function(button){button.disabled=true});
 detailMessage("Preparazione della lista completa…");
 var event=selectedEvent,cursor=null,seen=new Set(),all=[];
 try{
   do{
     var result=await getJSON(endpoint+"?event="+encodeURIComponent(event)+(cursor?"&cursor="+encodeURIComponent(cursor):""));
     if(!result.ok||!Array.isArray(result.bookings))throw new Error("lista_non_valida");
     all=all.concat(result.bookings);cursor=result.nextCursor;
     if(cursor){if(seen.has(cursor))throw new Error("paginazione_non_valida");seen.add(cursor)}
   }while(cursor);
   var active=all.filter(function(b){return b.active!==false&&["HOLD","RISERVATO","PAGATO"].indexOf(b.status)>=0});
   clearPrintList();
   var heading=document.createElement("h1");heading.textContent="Lista prenotati · "+(result.event&&result.event.title||event);printArea.appendChild(heading);
   var summary=document.createElement("p");summary.textContent=(eventDateLabel()?"Data evento: "+eventDateLabel()+" · ":"")+active.length+" prenotazioni · "+active.reduce(function(total,b){return total+Number(b.seats||0)},0)+" posti · Stampata il "+new Date().toLocaleString("it-IT")+". Annullate e scadute escluse.";printArea.appendChild(summary);
   var table=document.createElement("table"),head=document.createElement("thead"),row=document.createElement("tr");
   ["Nome","Cognome","Email","Telefono","Posti","Data","Codice","Stato","Tessera","Ingresso"].forEach(function(label){var th=document.createElement("th");th.textContent=label;row.appendChild(th)});head.appendChild(row);table.appendChild(head);
   var body=document.createElement("tbody");active.forEach(function(b){var tr=document.createElement("tr");[b.firstName,b.lastName,b.email,b.phone,b.seats,b.date||eventDateLabel(),b.code,statusLabels[b.status]||b.status,tesseraLabel(b.tessera),b.checkedInAt?'Confermato · '+new Date(b.checkedInAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'Da registrare'].forEach(function(value){var td=document.createElement("td");td.textContent=value==null||value===""?"—":String(value);tr.appendChild(td)});body.appendChild(tr)});table.appendChild(body);printArea.appendChild(table);
   if(!active.length){var empty=document.createElement("p");empty.textContent="Nessuna prenotazione attiva per questo evento.";printArea.appendChild(empty)}
   document.body.classList.add("printing-booking-list");window.print();
   detailMessage("Lista completa preparata: "+active.length+" prenotazioni, "+active.reduce(function(total,b){return total+Number(b.seats||0)},0)+" posti. Annullate e scadute escluse.");
 }catch(error){clearPrintList();detailMessage("Impossibile preparare la lista completa. Nessuna lista parziale è stata stampata; riprova.")}
 finally{printing=false;$("bookingDetailPrint").disabled=false;$("bookingDetailMore").disabled=false;detail.querySelectorAll(".booking-cancel").forEach(function(button){button.disabled=false})}
}
$("bookingDetailPrint").onclick=printBookingList;
$("bookingDetailClose").onclick=function(){if(cancelling||printing){detailMessage("Attendi la conclusione dell’operazione.");return}detail.close()};
detail.addEventListener("cancel",function(event){if(cancelling||printing)event.preventDefault()});
detail.addEventListener("close",function(){selectedEvent="";detailVersion++;loadingDetails=false});
$("bookingDetailMore").onclick=function(){if(!loadingDetails&&!cancelling&&!printing)loadDetails(true)};
["rows","cards"].forEach(function(id){$(id).addEventListener("click",function(event){var button=event.target.closest("[data-booking-event]");if(button)openDetails(button.getAttribute("data-booking-event"))})});

$("refresh").onclick=refresh;$("printBtn").onclick=function(){window.print()};$("exportBtn").onclick=exportExcel;
["eventFilter","typeFilter","statusFilter","fromDate","toDate"].forEach(function(id){$(id).addEventListener("change",applyFilters)});$("search").addEventListener("input",applyFilters);
$("clearFilters").onclick=function(){$("eventFilter").value="all";$("typeFilter").value="all";$("statusFilter").value="all";$("fromDate").value="";$("toDate").value="";$("search").value="";applyFilters()};
ArtyouGoogleAuth.init({
  buttonId:"googleLoginButton",
  statusId:"loginStatus",
  roles:["admin","staff"],
    onInsufficientRole:function(session){
      var role=String(session.role||"").toLowerCase();
      if(role==="teacher"||String(session.accessLevel||"").toLowerCase()==="docente"){
        window.location.replace("/calendario-docenti/");
        return true;
      }
      return false;
    },
  onAuthorized:function(){
    $("authGate").classList.add("hidden");
    refresh();
    setInterval(refresh,10000);
  }
});
})();


