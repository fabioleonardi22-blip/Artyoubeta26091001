(function(){
"use strict";
var section="stock",variants=[],orders=[],openProducts=new Set(),openOrders=new Set();
var content=document.getElementById("shopContent"),status=document.getElementById("shopStatus");
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function eur(v){return new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR"}).format(Number(v)||0);}
function msg(s,err){status.textContent=s;status.className="shop-message "+(err?"err":"ok");}
async function api(section,body){
 var r=await fetch("/api/negozio-admin?section="+section,{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
 var j=await r.json();if(!r.ok||!j.ok)throw new Error(j.errore||"errore");return j;
}
function render(){
 content.querySelectorAll("details[data-product]").forEach(function(el){if(el.open)openProducts.add(el.dataset.product);else openProducts.delete(el.dataset.product);});
 content.querySelectorAll("details[data-order]").forEach(function(el){if(el.open)openOrders.add(el.dataset.order);else openOrders.delete(el.dataset.order);});
 var q=document.getElementById("shopSearch").value.trim().toLowerCase();
 if(section==="stock"){
  var groups={};variants.filter(function(v){return (v.name+" "+v.product_code+" "+v.color+" "+v.size).toLowerCase().includes(q);}).forEach(function(v){(groups[v.product_id]||(groups[v.product_id]=[])).push(v);});
  content.innerHTML=Object.keys(groups).map(function(id){var rows=groups[id];return '<details class="shop-card shop-dropdown" data-product="'+id+'"'+(q||openProducts.has(id)?' open':'')+'><summary><h2>'+esc(rows[0].name)+'</h2><span class="shop-summary-meta">'+rows.length+' varianti · '+rows.reduce(function(n,v){return n+Number(v.stock_qty||0);},0)+' pezzi</span></summary><div class="shop-dropdown-body"><p class="shop-note">'+esc(rows[0].product_code)+(rows[0].product_active?'':' · Prodotto disattivato')+'</p><div class="shop-scroll"><table class="shop-table"><thead><tr><th>Colore</th><th>Taglia</th><th>Disponibili</th><th>Prezzo €</th><th>Attiva</th><th>Azione</th></tr></thead><tbody>'+rows.map(function(v){return '<tr data-variant="'+Number(v.id)+'"><td>'+esc(v.color)+'</td><td>'+esc(v.size)+'</td><td><input data-field="qty" aria-label="Quantità '+esc(v.name+" "+v.color+" "+v.size)+'" type="number" min="0" max="100000" step="1" value="'+Number(v.stock_qty)+'"></td><td><input data-field="price" aria-label="Prezzo '+esc(v.name+" "+v.color+" "+v.size)+'" type="number" min="0" max="100000" step="0.01" value="'+Number(v.price)+'"></td><td><input data-field="active" aria-label="Variante attiva '+esc(v.name+" "+v.color+" "+v.size)+'" type="checkbox" '+(v.active?'checked':'')+'></td><td><button class="btn btn-primary" type="button" data-save="'+Number(v.id)+'">Salva</button></td></tr>';}).join("")+'</tbody></table></div></div></details>';}).join("")||'<p>Nessun prodotto trovato.</p>';
 }else{
  content.innerHTML=orders.filter(function(o){return [o.order_code,o.customer_name,o.email,o.phone,o.status].join(" ").toLowerCase().includes(q);}).map(function(o){
   var closed=/annullato|scaduto/i.test(o.status),blocked=/pagato|paid|consegnato|completed|ritirato|rimborsato|reso/i.test(o.status);
   return '<details class="shop-card shop-dropdown" data-order="'+Number(o.id)+'"'+(q||openOrders.has(String(o.id))?' open':'')+'><summary><h2>'+esc(o.order_code)+'</h2><span class="shop-summary-meta">'+esc(o.customer_name)+' · '+esc(o.status)+' · '+eur(o.total)+'</span></summary><div class="shop-dropdown-body"><div class="shop-meta"><strong>'+esc(o.customer_name)+'</strong> · '+esc(o.status)+'<br>'+esc(o.email)+' · '+esc(o.phone)+'<br>Ritiro: '+esc(o.venue)+' · '+esc(o.payment_method)+' · <strong>'+eur(o.total)+'</strong><br>'+esc(new Date(o.ordered_at).toLocaleString("it-IT"))+'</div><ul>'+o.items.map(function(it){return '<li>'+esc(it.description)+' · '+eur(Number(it.unit_price)*Number(it.quantity))+'</li>';}).join("")+'</ul>'+(o.notes?'<p>'+esc(o.notes)+'</p>':'')+(closed?'<p>Ordine chiuso: i pezzi non vengono restituiti una seconda volta.</p>':blocked?'<p class="shop-note">Ordine pagato o consegnato: gestisci prima il rimborso o il reso. Questa pagina non esegue rimborsi.</p>':'<p class="shop-pay"><label>Incassato con <select data-pay-method="'+Number(o.id)+'"><option>Contanti</option><option>Carta</option><option>PayPal</option><option>Bonifico</option></select></label> <button type="button" class="btn btn-primary" data-paid="'+Number(o.id)+'">Segna pagato</button></p><button type="button" class="btn shop-cancel" data-cancel="'+Number(o.id)+'">Annulla ordine</button>')+'</div></details>';
  }).join("")||'<p>Nessun ordine trovato.</p>';
 }
}
function error(e){var map={google_login_required:"Accedi con Google per aprire Negozio.",permesso_insufficiente:"Negozio è riservato agli amministratori.",ordine_non_annullabile:"Ordine già pagato o consegnato: annullamento non eseguito.",ordine_non_pagabile:"Ordine annullato o scaduto: non si può registrare l'incasso.",negozio_temporaneamente_non_disponibile:"Negozio temporaneamente non disponibile. Riprova.",dati_non_validi:"Controlla quantità e prezzo."};msg(map[e.message]||"Operazione non riuscita: "+e.message,true);}
async function load(){msg("Caricamento…");try{var j=await api(section);if(section==="stock")variants=j.varianti;else orders=j.ordini;render();msg(section==="stock"?"Quantità disponibili per la vendita. Salva ogni variante dopo le modifiche.":"Ultimi 300 ordini. Annullare restituisce i pezzi al magazzino e conserva lo storico.");}catch(e){error(e);}}
document.querySelectorAll("[data-section]").forEach(function(b){b.addEventListener("click",function(){section=b.dataset.section;document.querySelectorAll("[data-section]").forEach(function(x){x.className="btn "+(x===b?"btn-primary":"btn-soft");});load();});});
document.getElementById("shopRefresh").addEventListener("click",load);
document.getElementById("shopSearch").addEventListener("input",render);
content.addEventListener("click",async function(e){
 var b=e.target.closest("[data-save],[data-cancel],[data-paid]");if(!b)return;
 if(b.dataset.cancel&&!confirm("Annullare questo ordine? I pezzi torneranno disponibili in magazzino. Non viene eseguito alcun rimborso."))return;
 b.disabled=true;
 try{
  if(b.dataset.save){var tr=b.closest("tr");await api("stock",{action:"update_variant",id:Number(b.dataset.save),qty:Number(tr.querySelector('[data-field="qty"]').value),price:Number(tr.querySelector('[data-field="price"]').value),active:tr.querySelector('[data-field="active"]').checked});}
  else if(b.dataset.paid)await api("orders",{action:"mark_paid",id:Number(b.dataset.paid),method:b.closest(".shop-pay").querySelector("select").value});
  else await api("orders",{action:"cancel_order",id:Number(b.dataset.cancel)});
  await load();msg(b.dataset.save?"Variante salvata.":b.dataset.paid?"Incasso registrato: l'offerta entra nel rendiconto della raccolta.":"Ordine annullato. Pezzi restituiti al magazzino.");
 }catch(e){error(e);b.disabled=false;}
});
ArtyouGoogleAuth.init({buttonId:"googleLoginButton",statusId:"loginStatus",roles:["admin"],onAuthorized:function(){document.getElementById("authGate").classList.add("hidden");load();}});
})();