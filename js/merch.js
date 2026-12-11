(function(){
"use strict";
/* ===== Catalogo: modifica qui prodotti, prezzi, colori e foto =====
   images: una foto per colore (se un colore non ha foto, usa "default").
   noPhoto: colori senza foto propria (la scheda mostra una nota).
   Un prodotto senza nessuna foto mostra un segnaposto "Foto in arrivo".
   gallery (facoltativo): altre foto del prodotto (retro, dettagli...), es.
   gallery:["/img/merch/tee-actor-retro.webp"]: diventano miniature nella
   pagina prodotto. Per legare una foto extra a un colore:
   gallery:[{src:"/img/merch/foto.webp",color:"Bordeaux"}]. */
const WHATSAPP="393397578967",PAYPAL_EMAIL="info@artyouroma.it";
/* ===== Raccolte fondi (campagne occasionali) =====
   I gadget si ricevono solo durante una delle raccolte qui sotto, ognuna
   legata a una ricorrenza. Fuori da questi periodi la pagina resta visibile
   ma non si possono prenotare gadget (resta possibile la donazione libera).
   Date incluse, ora di Roma. Per l'anno successivo aggiorna le date
   (attenzione a Pasqua, che cambia ogni anno). */
const CAMPAGNE=[
  {nome:"Raccolta fondi di Natale",       inizio:"2026-12-20",fine:"2026-12-27"},
  {nome:"Raccolta fondi della Befana",    inizio:"2027-01-01",fine:"2027-01-06"},
  {nome:"Raccolta fondi di Pasqua",       inizio:"2027-03-22",fine:"2027-03-29"},
  {nome:"Raccolta fondi del 1° Maggio",   inizio:"2027-04-26",fine:"2027-05-02"}
];
const MESI=["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
const dataIt=(iso,anno)=>{const [y,m,d]=iso.split("-").map(Number);return (d===1?"1°":d)+" "+MESI[m-1]+(anno===false?"":" "+y)};
// stesso mese: "20–27 dicembre" (più corto, per la riga di stato in alto)
const periodoBreve=c=>c.inizio.slice(0,7)===c.fine.slice(0,7)?Number(c.inizio.slice(8,10))+"–"+dataIt(c.fine,false):periodoIt(c);
const periodoIt=c=>"dal "+dataIt(c.inizio,c.inizio.slice(0,4)!==c.fine.slice(0,4))+" al "+dataIt(c.fine);
function oggiRoma(now){
  try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(now||new Date())}
  catch(e){return (now||new Date()).toISOString().slice(0,10)}
}
const OGGI=oggiRoma();
const CORRENTE=CAMPAGNE.find(c=>OGGI>=c.inizio&&OGGI<=c.fine)||null;
const PROSSIMA=CAMPAGNE.filter(c=>c.inizio>OGGI).sort((x,y)=>x.inizio<y.inizio?-1:1)[0]||null;
const CAMPAIGN=CORRENTE||PROSSIMA||CAMPAGNE[CAMPAGNE.length-1];
function campaignState(){return CORRENTE?"open":PROSSIMA?"soon":"closed"}
const OPEN=!!CORRENTE;
const CATS=[
  {id:"all",label:"Tutti"},
  {id:"tshirt",label:"T-shirt"},
  {id:"felpe",label:"Felpe"},
  {id:"pantaloni",label:"Pantaloni"},
  {id:"calzini",label:"Calzini"}
];
const SWATCH={Nero:"#111",Bianco:"#F6F3EC",Bordeaux:"#8E2941",Grigio:"#8B8F92","Grigio antracite":"#3B3D40",Arancio:"#F09000",Verde:"#174F39",Blu:"#1F3F9A","Blu notte":"#1D2640",Viola:"#5E4A8C",Cyan:"#12B9D6","Verde petrolio":"#15524F",Azzurro:"#6FA8DC",Rosso:"#C8102E"};
const M="/img/merch/";
/* Guida taglie: misure del capo in cm. VALORI INDICATIVI da sostituire
   con la scheda misure del fornitore. Le colonne si possono cambiare. */
const SIZE_GUIDE={
  tshirt:{note:"Misure del capo steso, in centimetri.",cols:["Larghezza petto","Lunghezza"],rows:{S:[47,70],M:[52,73],L:[56,76],XL:[61,79]},
    how:"Larghezza: da ascella ad ascella, con la maglia stesa. Lunghezza: dal punto più alto della spalla all'orlo."},
  felpe:{note:"Misure del capo steso, in centimetri.",cols:["Larghezza petto","Lunghezza","Manica"],rows:{S:[53,68,61],M:[56,70,62],L:[59,72,63],XL:[62,74,64]},
    how:"Larghezza: da ascella ad ascella, con la zip chiusa. Lunghezza: dalla spalla all'orlo. Manica: dalla spalla al polsino."},
  pantaloni:{note:"Misure del capo steso, in centimetri.",cols:["Vita (rilassata)","Lunghezza esterna"],rows:{S:[34,100],M:[37,102],L:[40,104],XL:[43,106]},
    how:"Vita: metà circonferenza dell'elastico, a riposo. Lunghezza: lungo la cucitura esterna, dalla vita all'orlo."},
  calzini:{note:"Le taglie dei calzini corrispondono al numero di scarpa.",cols:["Numero di scarpa"],rows:{"35-38":["35 – 38"],"39-42":["39 – 42"],"43-46":["43 – 46"]},how:""}
};
const PRODUCTS=[
 {id:"tee-trust-the-play",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"Trust the Play",price:14,
  desc:"Per chi improvvisa: “I’m an improviser · Trust the play” sul petto e il cervello Artyou sulla manica.",
  colors:["Nero","Bordeaux"],sizes:["S","M","L","XL"],images:{Nero:M+"tee-trust-the-play-nero.webp",Bordeaux:M+"tee-trust-the-play-bordeaux.webp",default:M+"tee-trust-the-play-nero.webp"}},
 {id:"tee-learn-to-play",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"Learn to Play",price:14,
  desc:"Per chi improvvisa e non smette di imparare: “I’m an improviser · Learn to play” sul petto e il cervello Artyou sulla manica.",
  colors:["Verde petrolio"],sizes:["S","M","L","XL"],images:{"Verde petrolio":M+"tee-learn-to-play-petrolio.webp",default:M+"tee-learn-to-play-petrolio.webp"}},
 {id:"tee-inspire-the-other",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"Inspire the Other",price:14,
  desc:"Per chi insegna: “I’m a teacher · Inspire the other” sul petto e il vortice Artyou sul fianco.",
  colors:["Blu notte"],sizes:["S","M","L","XL"],images:{"Blu notte":M+"tee-inspire-the-other-blunotte.webp",default:M+"tee-inspire-the-other-blunotte.webp"}},
 {id:"tee-yep-2024",family:"T-shirt Artyou",cat:"tshirt",name:"YEP 2024",price:14,
  desc:"La maglietta di YEP 2024: “Shine a light on someone to make them glow, use your extra power” sul petto, firmata Artyou Roma.",
  colors:["Rosso","Azzurro"],sizes:["S","M","L","XL"],images:{Rosso:M+"tee-yep-2024-rosso.webp",Azzurro:M+"tee-yep-2024-azzurro.webp",default:M+"tee-yep-2024-rosso.webp"}},
 {id:"tee-act-believe",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"Act Believe Improv",price:14,
  desc:"La grafica Artyou · Act · Believe · Improv stampata sul petto, per chi in scena ci crede davvero.",
  colors:["Verde","Blu notte"],sizes:["S","M","L","XL"],
  images:{Verde:M+"tee-act-believe-verde.webp","Blu notte":M+"tee-act-believe-blu.webp",default:M+"tee-act-believe-verde.webp"},gallery:[M+"tee-act-believe-verde-2.webp"]},
 {id:"tee-standup999",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"Standup999",price:14,
  desc:"Per chi sale sul palco con un microfono in mano: scritta Standup999 sul petto e vortice Artyou multicolore sul fianco.",
  colors:["Viola"],sizes:["S","M","L","XL"],images:{Viola:M+"tee-standup999-viola.webp",default:M+"tee-standup999-viola.webp"}},
 {id:"tee-wordcloud",family:"T-shirt Artyou",cat:"tshirt",name:"Improv Wordcloud",price:14,
  desc:"La nuvola di parole dell’improvvisazione (ascolto, status, emozioni, gioco…) stampata sul petto e il vortice Artyou sul fianco.",
  colors:["Verde"],sizes:["S","M","L","XL"],images:{Verde:M+"tee-wordcloud-verde-2.webp",default:M+"tee-wordcloud-verde-2.webp"},gallery:[M+"tee-wordcloud-verde-flat.webp"]},
 {id:"tee-actor",family:"T-shirt Artyou",cat:"tshirt",name:"I’m an Actor",price:14,
  desc:"Per chi in scena c’è, e lo dice. Scritta frontale e vortice Artyou sul fianco.",
  colors:["Nero"],sizes:["S","M","L","XL"],images:{Nero:M+"tee-actor-donna.webp",default:M+"tee-actor-donna.webp"},gallery:[M+"tee-actor-uomo.webp"]},
 {id:"tee-memory",family:"T-shirt Artyou",cat:"tshirt",name:"Improvviso",price:14,
  desc:"“Improvviso perché odio fare la memoria”: la scusa perfetta, stampata sul petto, con il vortice Artyou sul fianco.",
  colors:["Blu","Blu notte"],sizes:["S","M","L","XL"],
  images:{Blu:M+"tee-improvviso-blu.webp","Blu notte":M+"tee-improvviso-blunotte.webp",default:M+"tee-improvviso-blu.webp"}},
 {id:"tee-arte",family:"T-shirt Artyou",cat:"tshirt",name:"Io sono Arte",price:14,
  desc:"Essenziale e diretta: “Io sono Arte” sul petto, vortice Artyou sul fianco.",
  colors:["Nero"],sizes:["S","M","L","XL"],images:{Nero:M+"tee-arte-nero.webp",default:M+"tee-arte-nero.webp"},gallery:[M+"tee-arte-nero-flat.webp"]},
 {id:"tee-its-all-theater",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"It’s All Theater",price:14,
  desc:"Perché alla fine è tutto teatro: “It’s all theater” sul petto e il vortice Artyou sul fianco. Sulla versione bianca la stampa è nera.",
  colors:["Blu notte","Nero","Bianco"],sizes:["S","M","L","XL"],images:{"Blu notte":M+"tee-its-all-theater-blunotte.webp",Nero:M+"tee-its-all-theater-nero.webp",Bianco:M+"tee-its-all-theater-bianco.webp",default:M+"tee-its-all-theater-blunotte.webp"}},
 {id:"tee-im-theatre",nuovo:true,family:"T-shirt Artyou",cat:"tshirt",name:"I’m Theatre",price:14,
  desc:"Corta e chiara: “I’m Theatre” sul petto, il vortice Artyou sul fianco e il cervello Artyou sulla manica.",
  colors:["Nero"],sizes:["S","M","L","XL"],images:{Nero:M+"tee-im-theatre-nero-foto.webp",default:M+"tee-im-theatre-nero-foto.webp"},gallery:[M+"tee-im-theatre-nero.webp"]},
 {id:"hoodie-thinkbig",family:"Felpa Artyou",cat:"felpe",name:"Think Big",price:30,
  desc:"Felpa con zip e cappuccio, logo Artyou sul petto e il manifesto “Think big, believe big, act big” scritto a mano sulla tasca.",
  colors:["Cyan","Nero","Verde","Bordeaux"],sizes:["S","M","L","XL"],
  images:{Cyan:M+"felpa-thinkbig-cyan.webp",Nero:M+"felpa-thinkbig-nero.webp",default:M+"felpa-thinkbig-cyan.webp"},
  noPhoto:["Verde","Bordeaux"]},
 {id:"hoodie-ithink",nuovo:true,family:"Felpa Artyou",cat:"felpe",name:"I Think",price:30,
  desc:"Felpa con zip e cappuccio, logo Artyou sul petto e la frase “I think therefore I am, and I act because I think” sulla tasca.",
  colors:["Nero","Grigio antracite","Verde"],sizes:["S","M","L","XL"],
  images:{Nero:M+"felpa-ithink-nero.webp","Grigio antracite":M+"felpa-ithink-antracite.webp",Verde:M+"felpa-ithink-verde.webp",default:M+"felpa-ithink-nero.webp"}},
 {id:"hoodie-ithink-variant",nuovo:true,family:"Felpa Artyou",cat:"felpe",name:"I Think - Variant Ed.",price:30,
  desc:"L’edizione variant della felpa I Think: logo Artyou a colori sul petto e la frase “I think therefore I am, and I act because I think” sulla tasca.",
  colors:["Bianco","Bordeaux"],sizes:["S","M","L","XL"],
  images:{Bianco:M+"felpa-ithink-variant-bianco.webp",Bordeaux:M+"felpa-ithink-variant-bordeaux.webp",default:M+"felpa-ithink-variant-bianco.webp"},
  gallery:[{src:M+"felpa-ithink-variant-bordeaux-2.webp",color:"Bordeaux"}]},
 {id:"jogger",family:"Pantaloni Artyou",cat:"pantaloni",name:"Jogger",price:20,
  desc:"Pantaloni jogger comodi per le lezioni e per tutto il resto, con il logo Artyou multicolore lungo la gamba.",
  colors:["Nero","Grigio"],sizes:["S","M","L","XL"],images:{Nero:M+"jogger-nero.webp",default:M+"jogger-nero.webp"},noPhoto:["Grigio"]},
 {id:"socks",family:"Calzini antiscivolo",cat:"calzini",name:"Calzini Grip",price:5,
  desc:"Calzini antiscivolo per lavorare in sala in sicurezza, senza scarpe.",
  colors:["Nero","Arancio"],sizes:["35-38","39-42","43-46"],
  images:{Nero:M+"calzini-grip-nero.webp",default:M+"calzini-grip-nero.webp"},noPhoto:["Arancio"]}
];

/* ===== Magazzino (Google Sheet tramite /api/merch) =====
   Se il magazzino non risponde, il sito resta usabile: niente
   disponibilità mostrate e l'ordine parte solo via WhatsApp. */
const API="/api/merch",K_CART="artyou_merch_cart",SHOP_URL="/sostienici/";
const productUrl=(p,color)=>"/sostienici-prodotto.html?id="+encodeURIComponent(p.id)+(color?"&colore="+encodeURIComponent(color):"");
let STOCK=null;
const store={
  get(k,f){try{const v=JSON.parse(localStorage.getItem(k));return v==null?f:v}catch(e){return f}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
const vKey=(id,c,z)=>id+"|"+c+"|"+z;
const live=()=>STOCK!==null;
function qtyOf(p,c,z){if(!live())return null;const v=STOCK[vKey(p.id,c,z)];return v?v.qty:0}
function colorsOf(p){return live()?p.colors.filter(c=>p.sizes.some(z=>STOCK[vKey(p.id,c,z)])):p.colors}
function totalOf(p){return live()?p.colors.reduce((n,c)=>n+p.sizes.reduce((m,z)=>m+(qtyOf(p,c,z)||0),0),0):null}
function isActive(p){return !live()||colorsOf(p).length>0}
function priceOf(p,c,z){
  if(!live())return p.price;
  if(c&&z&&STOCK[vKey(p.id,c,z)])return STOCK[vKey(p.id,c,z)].prezzo||p.price;
  const ps=Object.keys(STOCK).filter(k=>k.indexOf(p.id+"|")===0).map(k=>STOCK[k].prezzo).filter(x=>x>0);
  return ps.length?Math.min.apply(null,ps):p.price;
}
let cart=store.get(K_CART,[]).filter(l=>PRODUCTS.some(p=>p.id===l.id));
function inCart(p,c,z){return cart.filter(l=>l.id===p.id&&l.color===c&&l.size===z).reduce((n,l)=>n+l.qty,0)}
function maxAddable(p,c,z){if(!OPEN)return 0;const q=qtyOf(p,c,z);return q===null?10:Math.max(0,Math.min(10,q-inCart(p,c,z)))}
function fixSel(p,s){
  const cs=colorsOf(p);if(cs.length&&cs.indexOf(s.color)<0)s.color=cs[0];
  if(live()&&!qtyOf(p,s.color,s.size)){const ok=p.sizes.find(z=>qtyOf(p,s.color,z)>0);if(ok)s.size=ok}
}
const sel={};
PRODUCTS.forEach(p=>sel[p.id]={color:p.colors[0],size:p.sizes[Math.min(1,p.sizes.length-1)]});
const onStock=[];
function loadStock(){
  return fetch(API+"?stock=1",{cache:"no-store"}).then(r=>r.json()).then(j=>{
    if(j&&j.ok&&j.varianti){STOCK=j.varianti;PRODUCTS.forEach(p=>fixSel(p,sel[p.id]))}
  }).catch(()=>{}).then(()=>{onStock.forEach(f=>f());renderCart()});
}

/* ===== Utilità ===== */
const $=s=>document.querySelector(s);
const euro=v=>new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR"}).format(v);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const catLabel=id=>(CATS.find(c=>c.id===id)||{}).label||"";
const imgFor=(p,color)=>p.images[color]||p.images.default||"";
const SOCK_SVG='<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path d="M24 6h18v26l-14 18a9 9 0 0 1-14-11l10-12V6Z"/><path d="M24 14h18"/></svg>';
function imgHTML(src,alt,eager){
  if(!src)return '<div class="placeholder">'+SOCK_SVG+'<span>Foto in arrivo</span></div>';
  return '<img src="'+src+'" alt="'+esc(alt)+'"'+(eager?'':' loading="lazy"')+' width="320" height="400">';
}
const mediaHTML=(p,color,eager)=>imgHTML(imgFor(p,color),p.family+" "+p.name+" – "+color,eager);
function badgeHTML(p){
  const t=totalOf(p);
  if(t===0)return '<span class="badge out">Esaurito</span>';
  if(t!==null&&t<=5)return '<span class="badge low">Ultimi pezzi</span>';
  const n=colorsOf(p).length;
  return n>2?'<span class="badge">'+n+' colori</span>':"";
}
const swatchesHTML=(p,cur)=>colorsOf(p).map(c=>'<button type="button" class="swatch" data-color="'+c+'" aria-pressed="'+(c===cur)+'" aria-label="'+c+'" title="'+c+'" style="background:'+SWATCH[c]+'"></button>').join("");
function sizesHTML(p,color,cur){
  return p.sizes.map(z=>{
    const q=qtyOf(p,color,z),out=q===0;
    return '<button type="button" class="size'+(out?' soldout':'')+'" data-size="'+z+'" aria-pressed="'+(z===cur)+'"'+(out?' disabled aria-label="'+z+' esaurita"':'')+'>'+z+'</button>';
  }).join("");
}
function addLabel(p,c,z,qty){
  if(!OPEN)return campaignState()==="soon"?"Prenotabile dal "+dataIt(PROSSIMA.inizio,false):"Raccolte chiuse";
  if(totalOf(p)===0)return "Esaurito";
  if(qtyOf(p,c,z)===0)return "Taglia esaurita";
  if(maxAddable(p,c,z)===0)return "Già tutto nella tua selezione";
  return qty?"Sostieni con "+euro(priceOf(p,c,z)*qty):"Scegli";
}
let tt;function toast(t){const el=$("#toast");el.textContent=t;el.classList.add("show");clearTimeout(tt);tt=setTimeout(()=>el.classList.remove("show"),2600)}

/* ===== Overlay ===== */
let lastFocus=null;
function openOverlay(el){lastFocus=document.activeElement;el.classList.add("open");el.setAttribute("aria-hidden","false");document.body.classList.add("locked");setTimeout(()=>{const f=el.querySelector("[data-close]");f&&f.focus()},30)}
function closeOverlay(el){el.classList.remove("open");el.setAttribute("aria-hidden","true");if(!document.querySelector(".overlay.open"))document.body.classList.remove("locked");lastFocus&&lastFocus.focus&&lastFocus.focus()}
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const o=document.querySelector(".overlay.open");o&&closeOverlay(o)}});


/* Selezione dei gadget ("il tuo sostegno") sempre raggiungibile sotto l'intestazione. */
const cartStyle=document.createElement("style");
cartStyle.textContent=`
#merch-floating-cart{position:fixed;top:100px;right:20px;z-index:900;display:inline-flex!important;align-items:center;justify-content:center;gap:9px;min-height:48px;padding:12px 18px;border:2px solid #FFBC54;border-radius:999px;background:#FF9F16;color:#17130B;font:700 15px 'Instrument Sans',Arial,sans-serif;cursor:pointer;box-shadow:0 6px 20px #0003}
#merch-floating-cart:hover{background:#F09000}
#merch-floating-cart:focus-visible{outline:3px solid #0B74E5;outline-offset:3px}
#merch-floating-cart svg{width:22px;height:22px;flex-shrink:0}
#merch-floating-cart [data-cart-count]{min-width:23px;padding:3px 6px;border-radius:999px;background:#13181D;color:#fff;font-size:12px}
#merch-floating-cart [hidden]{display:none!important}
body.locked #merch-floating-cart{visibility:hidden}
@media(max-width:600px){#merch-floating-cart{min-height:44px;padding:10px 12px;font-size:13px;gap:6px}}
@media print{#merch-floating-cart{display:none!important}}
`;
document.head.appendChild(cartStyle);
document.body.insertAdjacentHTML("beforeend",'<button id="merch-floating-cart" type="button" data-cart-open aria-label="Apri il tuo sostegno" aria-haspopup="dialog" aria-controls="drawer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg><span>Il tuo sostegno</span><span data-cart-count hidden></span></button>');
const cartHeader=document.querySelector("header"),floatingCart=document.getElementById("merch-floating-cart");
function positionCart(){
  const r=cartHeader&&cartHeader.getBoundingClientRect();
  floatingCart.style.top=Math.max(12,(r?r.bottom:72)+12)+"px";
  floatingCart.style.right=Math.max(12,r?innerWidth-r.right+16:20)+"px";
}
positionCart();
addEventListener("resize",positionCart,{passive:true});
addEventListener("scroll",positionCart,{passive:true});
if(cartHeader&&window.ResizeObserver)new ResizeObserver(positionCart).observe(cartHeader);

/* ===== Il tuo sostegno (pannello laterale, uguale su tutte le pagine merch) ===== */
document.body.insertAdjacentHTML("beforeend",`
<div class="overlay" id="drawer" aria-hidden="true">
  <aside class="panel" role="dialog" aria-modal="true" aria-labelledby="cartTitle">
    <div class="panel-head"><h2 id="cartTitle">Il tuo sostegno</h2><button class="close" data-close aria-label="Chiudi">×</button></div>
    <div class="panel-scroll" id="cartItems"></div>
    <form class="checkout" id="checkout" novalidate>
      <div class="total"><span>Totale offerta minima consigliata</span><strong id="cartTotal">€ 0,00</strong></div>
      <div class="fields">
        <label>Nome e cognome<input name="nome" autocomplete="name" required></label>
        <label>Telefono<input name="tel" type="tel" autocomplete="tel" required></label>
        <label class="full">Email<input name="email" type="email" autocomplete="email" required placeholder="Ti mandiamo qui la conferma"></label>
        <label class="full">Sede di ritiro
          <select name="sede" required>
            <option value="">Scegli la sede</option>
            <option>San Giovanni</option><option>Eroi</option><option>Ionio</option>
            <option>Valle Aurelia</option><option>Africano</option><option>Boccea</option>
          </select>
        </label>
        <label class="full">Note (facoltative)<textarea name="note" rows="2" placeholder="Es. corso del martedì, ritiro dopo lezione"></textarea></label>
      </div>
      <fieldset class="pay">
        <legend>Come vuoi versare l’offerta?</legend>
        <label class="pay-opt"><input type="radio" name="pagamento" value="In sede" checked>
          <span class="pay-card"><span class="pay-ico" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 4l9 6.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/></svg></span>
          <span><strong>In sede</strong><small>Contanti o carta al ritiro</small></span></span></label>
        <label class="pay-opt"><input type="radio" name="pagamento" value="PayPal">
          <span class="pay-card"><span class="pay-ico pp" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19"/><path d="M6.5 15h3"/></svg></span>
          <span><strong>Ora con PayPal</strong><small>Versi subito online</small></span></span></label>
      </fieldset>
      <div class="err" id="formErr" role="alert"></div>
      <button type="submit" class="btn btn-orange send">Conferma il tuo sostegno</button>
      <p class="fine" id="payFine">Ti mettiamo da parte i gadget e versi l’offerta al ritiro in sede. L’importo è un’erogazione liberale e il gadget un ringraziamento simbolico: non è una vendita. I dati servono solo a gestire la raccolta (<a href="/privacy-policy/" target="_blank" rel="noopener">privacy</a>).</p>
    </form>
    <div class="done" id="done" hidden>
      <div class="done-icon" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h3>Grazie per il tuo sostegno!</h3>
      <p>La tua prenotazione <strong id="doneId"></strong> è registrata e i gadget sono messi da parte per te.</p>
      <p>Ritiro nella sede <strong id="doneSede"></strong> · offerta <strong id="doneTot"></strong><span id="donePay">, da versare al ritiro</span>. Ti abbiamo mandato la conferma via email e ti scriviamo quando è pronto.</p>
      <a class="btn btn-orange" id="donePaypal" href="#" hidden>Versa ora con PayPal</a>
      <a class="btn-wa" id="doneWa" href="#" target="_blank" rel="noopener">Scrivici su WhatsApp</a>
      <button class="btn more" data-close>Torna alla raccolta</button>
    </div>
  </aside>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`);
const drawer=$("#drawer");
drawer.addEventListener("click",e=>{if(e.target===drawer||e.target.closest("[data-close]"))closeOverlay(drawer)});

function saveCart(){store.set(K_CART,cart)}
function addToCart(p,color,size,qty){
  qty=Math.min(qty,maxAddable(p,color,size));if(qty<1)return false;
  const line=cart.find(l=>l.id===p.id&&l.color===color&&l.size===size);
  if(line)line.qty+=qty;else cart.push({id:p.id,color,size,qty});
  saveCart();renderCart();
  document.querySelectorAll("[data-cart-open]").forEach(b=>{b.classList.remove("bump");void b.offsetWidth;b.classList.add("bump")});
  toast(p.name+" ("+color+", "+size+") aggiunto al tuo sostegno");
  return true;
}
const lineP=l=>PRODUCTS.find(p=>p.id===l.id);
const cartTotal=()=>cart.reduce((a,l)=>a+l.qty*priceOf(lineP(l),l.color,l.size),0);
let step="cart";
function showStep(st){
  step=st;
  $("#cartItems").hidden=st!=="cart";$("#checkout").hidden=st!=="cart"||!cart.length;$("#done").hidden=st!=="done";
}
function renderCart(){
  const n=cart.reduce((a,l)=>a+l.qty,0);
  document.querySelectorAll("[data-cart-count]").forEach(el=>{el.textContent=n;el.hidden=!n});
  document.querySelectorAll("[data-cart-open]").forEach(b=>b.setAttribute("aria-label","Apri il tuo sostegno ("+n+" gadget)"));
  $("#cartTotal").textContent=euro(cartTotal());
  showStep(step==="done"&&!cart.length?"done":"cart");
  $("#cartItems").innerHTML=cart.length?cart.map((l,i)=>{
    const p=lineP(l),src=imgFor(p,l.color),q=qtyOf(p,l.color,l.size),warn=q!==null&&q<l.qty;
    return '<div class="line'+(warn?' warn':'')+'"><a class="thumb" href="'+productUrl(p,l.color)+'">'+(src?'<img src="'+src+'" alt="'+esc(p.family+" "+p.name+" – "+l.color)+'">':'<div class="placeholder" style="gap:0">'+SOCK_SVG+'</div>')+'</a>'+
      '<div><strong>'+esc(p.family+" · "+p.name)+'</strong><small>'+l.color+' · Taglia '+l.size+'</small><br><small>'+euro(priceOf(p,l.color,l.size))+' cad.</small>'+
      (warn?'<br><small class="warn-txt">'+(q===0?'Non più disponibile':'Disponibili solo '+q)+'</small>':'')+'</div>'+
      '<div class="right"><div class="qty"><button type="button" data-i="'+i+'" data-d="-1" aria-label="Diminuisci">−</button><output>'+l.qty+'</output><button type="button" data-i="'+i+'" data-d="1" aria-label="Aumenta"'+(maxAddable(p,l.color,l.size)<1?' disabled':'')+'>+</button></div>'+
      '<button class="remove" data-rm="'+i+'">Rimuovi</button></div></div>';
  }).join(""):'<div class="cart-empty"><p>Non hai ancora scelto nessun gadget.</p><a class="btn btn-orange" href="'+SHOP_URL+'#shop">Guarda i gadget</a><p><a href="'+SHOP_URL+'#dona">Oppure fai una donazione libera</a></p></div>';
}
$("#cartItems").addEventListener("click",e=>{
  const d=e.target.closest("[data-d]"),r=e.target.closest("[data-rm]");
  if(d){const l=cart[+d.dataset.i],p=lineP(l);
    if(+d.dataset.d>0){if(maxAddable(p,l.color,l.size)>0)l.qty++}else{l.qty--;if(l.qty<1)cart.splice(+d.dataset.i,1)}}
  else if(r)cart.splice(+r.dataset.rm,1);
  else return;
  saveCart();renderCart();onStock.forEach(f=>f());
});
document.addEventListener("click",e=>{
  if(e.target.closest("[data-cart-open]")){step="cart";renderCart();openOverlay(drawer)}
  if(e.target.closest("header nav a")){const t=$("#menu-toggle");t&&(t.checked=false)}
});

/* ===== Invio della prenotazione dei gadget ===== */
function waText(lines,extra){return ["Ciao Artyou! Vorrei sostenere la "+CAMPAIGN.nome.replace("Raccolta","raccolta")+" con questi gadget:",""].concat(lines,[""],extra).join("\n")}
function waUrl(t){return "https://wa.me/"+WHATSAPP+"?text="+encodeURIComponent(t)}
function paypalUrl(id,tot){return "https://www.paypal.com/cgi-bin/webscr?cmd=_xclick&business="+encodeURIComponent(PAYPAL_EMAIL)+"&item_name="+encodeURIComponent(CAMPAIGN.nome+" – "+id)+"&invoice="+encodeURIComponent(id)+"&amount="+encodeURIComponent(Number(tot).toFixed(2))+"&currency_code=EUR"}
function sendLabel(){const f=$("#checkout"),pp=(f.querySelector('[name=pagamento]:checked')||{}).value==="PayPal";
  f.querySelector(".send").textContent=pp?"Conferma e versa con PayPal":"Conferma il tuo sostegno";
  $("#payFine").innerHTML=(pp?"Dopo la conferma ti portiamo su PayPal per versare l’offerta: i gadget restano riservati per te.":"Ti mettiamo da parte i gadget e versi l’offerta al ritiro in sede.")+' L’importo è un’erogazione liberale e il gadget un ringraziamento simbolico: non è una vendita. I dati servono solo a gestire la raccolta (<a href="/privacy-policy/" target="_blank" rel="noopener">privacy</a>).'}
$("#checkout").addEventListener("change",e=>{if(e.target.name==="pagamento")sendLabel()});
const ERRORI={campi_mancanti:"Compila nome, telefono, email e sede di ritiro.",email_non_valida:"Controlla l’indirizzo email.",email_mancante:"Per versare con PayPal serve l’email.",telefono_non_valido:"Controlla il numero di telefono.",
  sede_non_valida:"Scegli una sede dall’elenco.",quantita_eccessiva:"Puoi ordinare al massimo 10 pezzi per articolo e 20 in tutto.",
  carrello_vuoto:"Non hai scelto nessun gadget.",raccolta_chiusa:"La raccolta fondi è chiusa: non si possono più prenotare gadget.",server_occupato:"Troppe richieste in questo momento: riprova tra qualche secondo."};
$("#checkout").addEventListener("submit",e=>{
  e.preventDefault();
  const f=e.target,err=$("#formErr"),send=f.querySelector(".send");
  const nome=f.nome.value.trim(),tel=f.tel.value.trim(),sede=f.sede.value,note=f.note.value.trim();
  const email=f.email.value.trim(),pagamento=(f.querySelector('[name=pagamento]:checked')||{}).value||"In sede";
  err.innerHTML="";
  if(!OPEN){err.textContent=ERRORI.raccolta_chiusa;return}
  if(!cart.length){err.textContent=ERRORI.carrello_vuoto;return}
  if(!nome||!tel||!email||!sede){err.textContent=ERRORI.campi_mancanti;(!nome?f.nome:!tel?f.tel:!email?f.email:f.sede).focus();return}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){err.textContent=ERRORI.email_non_valida;f.email.focus();return}
  if(tel.replace(/\D/g,"").length<8){err.textContent=ERRORI.telefono_non_valido;f.tel.focus();return}
  const righe=cart.map(l=>{const p=lineP(l);return "• "+l.qty+"× "+p.family+" "+p.name+" – "+l.color+", taglia "+l.size+" ("+euro(priceOf(p,l.color,l.size)*l.qty)+")"});
  const dati=["Offerta totale: "+euro(cartTotal()),"Nome: "+nome,"Telefono: "+tel,"Email: "+email,"Ritiro: sede "+sede,"Versamento: "+pagamento].concat(note?["Note: "+note]:[]);
  if(!live()){
    window.open(waUrl(waText(righe,dati)),"_blank","noopener");
    cart=[];saveCart();renderCart();f.reset();closeOverlay(drawer);
    toast("Messaggio pronto su WhatsApp: premi invio per mandarlo!");return;
  }
  send.disabled=true;send.textContent="Invio in corso…";
  fetch(API,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({
    action:"ordine",nome,telefono:tel,email,sede,pagamento,
    note:("["+CAMPAIGN.nome+"] "+note).trim(),
    items:cart.map(l=>({id:l.id,colore:l.color,taglia:l.size,qty:l.qty}))
  })}).then(r=>r.json()).then(j=>{
    if(j&&j.ok&&/^MERCH-/.test(j.id||"")){
      const tot=typeof j.totale==="number"?j.totale:cartTotal();
      $("#doneId").textContent=j.id;$("#doneSede").textContent=sede;$("#doneTot").textContent=euro(tot);
      const pp=pagamento==="PayPal"?(j.paypal||paypalUrl(j.id,tot)):"";
      $("#donePay").textContent=pp?", da versare con PayPal":", da versare al ritiro";
      const ppBtn=$("#donePaypal");ppBtn.hidden=!pp;if(pp){ppBtn.href=pp;setTimeout(()=>{location.href=pp},1800)}
      $("#doneWa").href=waUrl("Ciao Artyou! Ho appena confermato il mio sostegno alla raccolta fondi, prenotazione "+j.id+" ("+euro(tot)+"), ritiro nella sede "+sede+". Nome: "+nome+".");
      cart=[];saveCart();f.reset();renderCart();showStep("done");loadStock();return;
    }
    if(j&&j.errore==="non_disponibile"){
      if(j.varianti)STOCK=j.varianti;
      renderCart();onStock.forEach(fn=>fn());
      err.textContent="Nel frattempo alcuni gadget sono finiti: li trovi segnati in rosso. Riduci le quantità o rimuovili e invia di nuovo.";
      return;
    }
    throw new Error((j&&j.errore)||"errore");
  }).catch(x=>{
    const m=ERRORI[x&&x.message];
    if(m){err.textContent=m;return}
    err.innerHTML='Non riusciamo a registrare la prenotazione in questo momento. <a href="'+waUrl(waText(righe,dati))+'" target="_blank" rel="noopener">Inviala su WhatsApp</a> e la registriamo noi.';
  }).finally(()=>{send.disabled=false;sendLabel()});
});
addEventListener("storage",e=>{if(e.key===K_CART){cart=store.get(K_CART,[]);renderCart();onStock.forEach(f=>f())}});

/* ===== Mini-card usata nei caroselli ===== */
function miniHTML(p){
  return '<a class="mini" href="'+productUrl(p)+'"><span class="mini-img">'+mediaHTML(p,colorsOf(p)[0]||p.colors[0])+'</span>'+
    '<span class="mini-name">'+esc(p.name)+'</span><span class="mini-price">Offerta minima consigliata '+euro(priceOf(p))+(totalOf(p)===0?' · <em>esaurito</em>':'')+'</span></a>';
}
function railHTML(title,list,id){
  return '<section class="rail" aria-labelledby="'+id+'"><div class="rail-head"><h2 id="'+id+'">'+esc(title)+'</h2>'+
    '<div class="rail-nav"><button type="button" class="arrow" data-dir="-1" aria-label="Indietro">‹</button><button type="button" class="arrow" data-dir="1" aria-label="Avanti">›</button></div></div>'+
    '<div class="track">'+list.map(miniHTML).join("")+'</div></section>';
}
function wireRails(root){
  root.querySelectorAll(".rail").forEach(r=>{
    const t=r.querySelector(".track"),nav=r.querySelector(".rail-nav"),[prev,next]=r.querySelectorAll(".arrow");
    const upd=()=>{const over=t.scrollWidth>t.clientWidth+4;nav.hidden=!over;prev.disabled=t.scrollLeft<4;next.disabled=t.scrollLeft+t.clientWidth>=t.scrollWidth-4};
    r.addEventListener("click",e=>{const a=e.target.closest(".arrow");if(a)t.scrollBy({left:Number(a.dataset.dir)*t.clientWidth*.85,behavior:"smooth"})});
    t.addEventListener("scroll",upd,{passive:true});addEventListener("resize",upd);upd();
  });
}

/* ======================================================
   PAGINA NEGOZIO (sostienici.html)
   ====================================================== */
const grid=$("#grid");
if(grid){
  let filter="all";
  const tabs=$("#tabs");
  const renderTabs=()=>{
    const vis=PRODUCTS.filter(isActive);
    tabs.innerHTML=CATS.filter(c=>c.id==="all"||vis.some(p=>p.cat===c.id)).map(c=>{
      const n=c.id==="all"?vis.length:vis.filter(p=>p.cat===c.id).length;
      return '<button class="tab" role="tab" data-cat="'+c.id+'" aria-selected="'+(c.id===filter)+'">'+c.label+'<small>'+n+'</small></button>';
    }).join("");
  };
  tabs.addEventListener("click",e=>{
    const b=e.target.closest("[data-cat]");if(!b)return;
    filter=b.dataset.cat;
    tabs.querySelectorAll(".tab").forEach(t=>t.setAttribute("aria-selected",t===b));
    $("#shopTitle").textContent=filter==="all"?"I gadget della raccolta":catLabel(filter);
    renderGrid();
    const top=$("#shop").getBoundingClientRect().top+scrollY-170;
    if(scrollY>top)scrollTo({top,behavior:"smooth"});
  });
  // seconda foto mostrata al passaggio del mouse: foto extra o altro colore
  const hoverImg=(p,color)=>{
    const main=imgFor(p,color);
    const alts=(p.gallery||[]).map(g=>typeof g==="string"?g:g.src).concat(colorsOf(p).map(c=>p.images[c]).filter(Boolean)).filter(x=>x&&x!==main);
    return alts[0]||"";
  };
  const cardHTML=p=>{
    const s=sel[p.id],url=productUrl(p,s.color),t=totalOf(p),alt=hoverImg(p,s.color),cols=colorsOf(p);
    const badges=(t===0?'<span class="badge out">Esaurito</span>':t!==null&&t<=5?'<span class="badge low">Ultimi pezzi</span>':p.nuovo?'<span class="badge new">Nuovo</span>':'');
    const quick=(t===0||!OPEN)?'':'<div class="quick-add" aria-label="Aggiunta veloce, colore '+s.color+'"><span>Aggiungi in taglia</span><div class="qa-sizes">'+
      p.sizes.map(z=>{const out=qtyOf(p,s.color,z)===0||maxAddable(p,s.color,z)===0;return '<button type="button" data-quick="'+z+'"'+(out?' disabled':'')+'>'+z+'</button>'}).join("")+'</div></div>';
    return '<article class="card'+(alt?' has-alt':'')+(t===0?' is-out':'')+'" data-id="'+p.id+'">'+
      '<div class="media">'+
        '<a class="media-link" href="'+url+'" aria-label="'+esc(p.family+" "+p.name)+': vedi il gadget">'+
          '<span class="img-a">'+mediaHTML(p,s.color)+'</span>'+(alt?'<span class="img-b"><img src="'+alt+'" alt="" loading="lazy"></span>':'')+
        '</a>'+badges+quick+
      '</div>'+
      '<div class="card-info">'+
        '<div class="card-line"><h3><a href="'+url+'">'+esc(p.name)+'</a></h3><span class="price"><span class="offer-lbl">Offerta minima consigliata</span>'+euro(priceOf(p))+'</span></div>'+
        '<div class="card-line sub"><span class="cat">'+esc(p.family)+'</span>'+
          (cols.length>1?'<span class="dots">'+cols.map(c=>'<button type="button" class="dot" data-color="'+c+'" aria-pressed="'+(c===s.color)+'" aria-label="Colore '+c+'" title="'+c+'" style="background:'+SWATCH[c]+'"></button>').join("")+'</span>':'<span class="one-color">'+esc(cols[0]||"")+'</span>')+
        '</div>'+
      '</div></article>';
  };
  function renderGrid(){
    const list=PRODUCTS.filter(p=>isActive(p)&&(filter==="all"||p.cat===filter));
    grid.innerHTML=list.length?list.map(cardHTML).join(""):'<p class="empty">Nessun gadget in questa categoria.</p>';
  }
  grid.addEventListener("click",e=>{
    const card=e.target.closest(".card");if(!card)return;
    const p=PRODUCTS.find(x=>x.id===card.dataset.id),s=sel[p.id];
    const c=e.target.closest("[data-color]"),q=e.target.closest("[data-quick]");
    if(c){e.preventDefault();s.color=c.dataset.color;fixSel(p,s);card.outerHTML=cardHTML(p);return}
    if(q){e.preventDefault();if(addToCart(p,s.color,q.dataset.quick,1)){const n=grid.querySelector('[data-id="'+p.id+'"]');n.outerHTML=cardHTML(p)}}
  });
  onStock.push(()=>{renderTabs();renderGrid()});
  renderTabs();renderGrid();
}

/* ======================================================
   PAGINA PRODOTTO (sostienici-prodotto.html?id=...)
   ====================================================== */
const pdp=$("#pdp");
if(pdp){
  const qs=new URLSearchParams(location.search);
  const p=PRODUCTS.find(x=>x.id===qs.get("id"));
  if(!p){
    pdp.innerHTML='<div class="notfound"><h1>Gadget non trovato</h1><p>Forse il link è vecchio o il gadget non è più disponibile.</p><a class="btn btn-orange" href="'+SHOP_URL+'">Torna alla raccolta fondi</a></div>';
    $("#pdpMore")&&($("#pdpMore").hidden=true);
  }else{
    const s={...sel[p.id]};
    if(p.colors.indexOf(qs.get("colore"))>=0)s.color=qs.get("colore");
    let qty=1,mainSrc=imgFor(p,s.color);
    // galleria: foto dei colori + foto extra
    const gal=[];
    p.colors.forEach(c=>{const src=p.images[c];if(src&&!gal.some(g=>g.src===src))gal.push({src,color:c})});
    if(p.images.default&&!gal.some(g=>g.src===p.images.default))gal.unshift({src:p.images.default});
    (p.gallery||[]).forEach(g=>gal.push(typeof g==="string"?{src:g,color:p.galleryColor||p.colors[0]}:g));

    document.title=p.family+" "+p.name+" | Raccolta fondi Artyou Roma";
    const md=document.querySelector('meta[name="description"]');if(md)md.content=p.desc;
    const cn=document.querySelector('link[rel="canonical"]');if(cn)cn.href="https://artyouroma.it"+productUrl(p);
    const og=document.querySelector('meta[property="og:image"]');if(og&&mainSrc)og.content="https://artyouroma.it"+mainSrc;

    const crumbs=$("#pdpCrumbs");
    crumbs.innerHTML='<a href="/">Home</a><span>/</span><a href="'+SHOP_URL+'">Raccolta fondi</a><span>/</span><span>'+esc(p.name)+'</span>';

    pdp.innerHTML=
      '<div class="gallery'+(gal.length>1?'':' single')+'">'+
        '<div class="main-img"></div>'+
      '</div>'+
      '<div class="buy">'+
        '<div class="cat">'+esc(p.family)+'</div>'+
        '<h1>'+esc(p.name)+'</h1>'+
        '<div class="pdp-price" id="pPrice"></div>'+
        '<p class="pdp-desc">'+esc(p.desc)+'</p>'+
        '<div class="opt"><div class="opt-label">Colore: <strong id="pColor"></strong></div><div class="swatches" id="pColors"></div></div>'+
        '<div class="opt"><div class="opt-label opt-row"><span>Taglia: <strong id="pSize"></strong></span>'+(SIZE_GUIDE[p.cat]?'<button type="button" class="guide-link" data-guide><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15 15 3l6 6L9 21l-6-6Z"/><path d="m7 11 2 2M10 8l2 2M13 5l2 2M11 15l-1 1M14 12l-1 1"/></svg>Guida alle taglie</button>':'')+'</div><div class="sizes" id="pSizes"></div></div>'+
        (gal.length>1?'<div class="opt"><div class="opt-label">Foto</div><div class="thumbs" aria-label="Foto del prodotto"></div></div>':'')+
        '<div class="note" id="pNote" hidden></div>'+
        '<div class="buy-box">'+
          '<div class="buy-row"><span class="opt-label">Quantità</span>'+
            '<div class="qty" aria-label="Quantità"><button type="button" data-q="-1" aria-label="Diminuisci">−</button><output id="pQty">1</output><button type="button" data-q="1" aria-label="Aumenta">+</button></div></div>'+
          '<button class="btn btn-orange add-big" id="pAdd" type="button"></button>'+
        '</div>'+
        '<ul class="perks"><li>L’offerta è un’erogazione liberale che sostiene le attività di Artyou Roma APS; il gadget è un ringraziamento simbolico di modico valore</li><li>Versi l’offerta al ritiro in sede o online con PayPal</li><li>Ritiro in tutte le sedi Artyou</li><li>Vuoi sostenerci senza gadget? <a href="'+SHOP_URL+'#dona">Fai una donazione libera</a></li><li>Dubbi sulla taglia? <a href="https://wa.me/'+WHATSAPP+'?text='+encodeURIComponent("Ciao Artyou! Ho una domanda sulla taglia di "+p.family+" "+p.name+".")+'" target="_blank" rel="noopener">Scrivici su WhatsApp</a></li></ul>'+
      '</div>';

    function render(){
      fixSel(p,s);
      const max=maxAddable(p,s.color,s.size);
      qty=Math.max(1,Math.min(qty,max||1));
      
      pdp.querySelector(".main-img").innerHTML=imgHTML(mainSrc,p.family+" "+p.name+" – "+s.color,true)+badgeHTML(p);
      const th=pdp.querySelector(".thumbs");if(th)th.innerHTML=gal.length>1?gal.map((g,i)=>'<button type="button" class="thumb'+(g.src===mainSrc?' on':'')+'" data-g="'+i+'" aria-label="Foto '+(i+1)+(g.color?" – "+g.color:"")+'" aria-pressed="'+(g.src===mainSrc)+'"><img src="'+g.src+'" alt="'+esc(p.family+" "+p.name+(g.color?" – "+g.color:"")+" – foto "+(i+1))+'"></button>').join(""):"";
      $("#pPrice").innerHTML='<span class="offer-lbl">Offerta minima consigliata</span>'+euro(priceOf(p,s.color,s.size));
      $("#pColor").textContent=s.color;$("#pSize").textContent=s.size;
      $("#pColors").innerHTML=swatchesHTML(p,s.color);
      $("#pSizes").innerHTML=sizesHTML(p,s.color,s.size);
      $("#pQty").textContent=qty;
      pdp.querySelector('[data-q="1"]').disabled=qty>=max;pdp.querySelector('[data-q="-1"]').disabled=qty<=1;
      const q=qtyOf(p,s.color,s.size),msgs=[];
      if(Object.keys(p.images).length&&(p.noPhoto||[]).includes(s.color))msgs.push("La foto del colore "+s.color+" è in arrivo: il capo è lo stesso, cambia solo il colore.");
      if(!OPEN)msgs.push(campaignState()==="soon"?"I gadget si prenotano solo durante le raccolte fondi: la prossima è la "+PROSSIMA.nome.replace("Raccolta","raccolta")+", "+periodoIt(PROSSIMA)+". Intanto puoi sostenerci con una donazione libera.":"Le raccolte fondi di quest’anno sono chiuse: puoi ancora sostenerci con una donazione libera.");
      if(q!==null&&q>0&&q<=3)msgs.push("Ne restano solo "+q+" in questa taglia.");
      const note=$("#pNote");note.hidden=!msgs.length;note.textContent=msgs.join(" ");
      const b=$("#pAdd"),narrow=false;b.disabled=max===0;b.innerHTML=(max>0?'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>':'')+esc(addLabel(p,s.color,s.size,qty));
      history.replaceState(null,"",productUrl(p,s.color));
      setLd();
    }
    pdp.addEventListener("click",e=>{
      const c=e.target.closest("#pColors [data-color]"),z=e.target.closest("#pSizes [data-size]"),q=e.target.closest("[data-q]"),g=e.target.closest("[data-g]");
      if(c){s.color=c.dataset.color;mainSrc=p.images[s.color]||mainSrc;render()}
      else if(z){s.size=z.dataset.size;render()}
      else if(q){qty+=Number(q.dataset.q);render()}
      else if(g){const it=gal[+g.dataset.g];mainSrc=it.src;if(it.color&&colorsOf(p).indexOf(it.color)>=0)s.color=it.color;render()}
      else if(e.target.closest("[data-guide]"))openGuide();
      else if(e.target.closest("#pAdd")){if(addToCart(p,s.color,s.size,qty)){sel[p.id]={...s};qty=1;render()}}
    });

    // guida alle taglie
    const G=SIZE_GUIDE[p.cat];
    if(G){
      document.body.insertAdjacentHTML("beforeend",'<div class="overlay" id="guide" aria-hidden="true"><div class="guide" role="dialog" aria-modal="true" aria-labelledby="guideTitle">'+
        '<div class="guide-head"><h2 id="guideTitle">Guida alle taglie</h2><button class="close" data-close aria-label="Chiudi">×</button></div>'+
        '<p class="guide-sub">'+esc(p.family+" · "+p.name)+' — '+esc(G.note)+'</p>'+
        '<div class="guide-table"><table><thead><tr><th>Taglia</th>'+G.cols.map(c=>'<th>'+esc(c)+'</th>').join("")+'</tr></thead><tbody id="guideRows"></tbody></table></div>'+
        (G.how?'<p class="guide-how"><strong>Come misurare.</strong> '+esc(G.how)+'</p>':'')+
        '<p class="guide-help">Sei tra due taglie? <a href="https://wa.me/'+WHATSAPP+'?text='+encodeURIComponent("Ciao Artyou! Sono indeciso sulla taglia di "+p.family+" "+p.name+".")+'" target="_blank" rel="noopener">Scrivici su WhatsApp</a>: ti aiutiamo a scegliere.</p>'+
        '</div></div>');
      const gEl=$("#guide");
      gEl.addEventListener("click",e=>{
        const r=e.target.closest("[data-pick]");
        if(r){s.size=r.dataset.pick;render();closeOverlay(gEl);return}
        if(e.target===gEl||e.target.closest("[data-close]"))closeOverlay(gEl);
      });
      window.openGuide=function(){
        $("#guideRows").innerHTML=Object.keys(G.rows).map(z=>'<tr class="'+(z===s.size?'on':'')+'"><th><button type="button" data-pick="'+z+'" aria-label="Scegli la taglia '+z+'">'+z+'</button></th>'+G.rows[z].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("");
        openOverlay(gEl);
      };
    }
    function openGuide(){window.openGuide&&window.openGuide()}

    // dati strutturati: pagina del gadget dentro la raccolta fondi (niente Product/Offer:
    // i gadget non sono in vendita, sono il grazie per un'offerta)
    function setLd(){
      let el=$("#pdpLd");if(!el){el=document.createElement("script");el.type="application/ld+json";el.id="pdpLd";document.head.appendChild(el)}
      el.textContent=JSON.stringify({"@context":"https://schema.org","@type":"WebPage",name:p.family+" "+p.name+" | Raccolta fondi Artyou Roma",description:p.desc,
        url:"https://artyouroma.it"+productUrl(p),primaryImageOfPage:gal.length?"https://artyouroma.it"+gal[0].src:undefined,
        isPartOf:{"@id":"https://artyouroma.it/sostienici/#webpage"},
        breadcrumb:{"@type":"BreadcrumbList",itemListElement:[
          {"@type":"ListItem",position:1,name:"Home",item:"https://artyouroma.it/"},
          {"@type":"ListItem",position:2,name:"Raccolta fondi",item:"https://artyouroma.it/sostienici/"},
          {"@type":"ListItem",position:3,name:p.family+" "+p.name}]}});
    }

    // caroselli in fondo: le altre categorie (quella del prodotto è già sopra in "Altri modelli simili")
    const more=$("#pdpMore");
    function renderMore(){
      // 1) stessa categoria  2) "Completa il look": tutto il resto in un solo carosello
      const same=PRODUCTS.filter(x=>x.cat===p.cat&&x.id!==p.id&&isActive(x));
      const rest=CATS.filter(c=>c.id!=="all"&&c.id!==p.cat).reduce((a,c)=>a.concat(PRODUCTS.filter(x=>x.cat===c.id&&isActive(x))),[]);
      const groups=[];
      if(same.length)groups.push({c:{label:p.cat==="tshirt"?"Altre t-shirt della raccolta":p.cat==="felpe"?"Altre felpe della raccolta":"Altri gadget"},list:same});
      if(rest.length)groups.push({c:{label:"Altri gadget della raccolta"},list:rest});
      more.hidden=!groups.length;
      more.querySelector(".rails").innerHTML=groups.map((g,i)=>railHTML(g.c.label,g.list,"rMore"+i)).join("");
      wireRails(more);
    }
    onStock.push(()=>{render();renderMore()});
    render();renderMore();wireRails(pdp);
  }
}

/* Stato della campagna nella pagina principale */
(function(){
  const st=campaignState(),box=$("#campaignStatus"),txt=$("#campaignStatusText");
  if(box&&txt){
    box.dataset.state=st;
    txt.textContent=st==="open"?CORRENTE.nome+" aperta fino al "+dataIt(CORRENTE.fine)
      :st==="soon"?"Prossima raccolta: "+PROSSIMA.nome.replace(/^Raccolta fondi (di |del |della |dell’|dell'|d’)?/i,"")+", "+periodoBreve(PROSSIMA)
      :"Raccolte chiuse · grazie a chi ci ha sostenuto";
  }
  const cal=$("#campaignCalendar");
  if(cal){
    cal.querySelectorAll("[data-inizio]").forEach(li=>{
      const c=CAMPAGNE.find(x=>x.inizio===li.dataset.inizio);if(!c)return;
      li.classList.toggle("is-now",c===CORRENTE);li.classList.toggle("is-past",c.fine<OGGI);
    });
  }
  const shopHead=$("#shop .shop-head");
  if(!OPEN&&shopHead)shopHead.insertAdjacentHTML("afterend",'<p class="campaign-closed-note">'+(st==="soon"?"I gadget si prenotano solo durante le raccolte fondi. La prossima è la <strong>"+esc(PROSSIMA.nome.replace("Raccolta","raccolta"))+"</strong>, "+periodoIt(PROSSIMA)+": puoi già guardare i gadget e scegliere il tuo. Intanto puoi sostenerci con una <a href=\"#dona\">donazione libera</a>.":"Le raccolte fondi di quest’anno sono chiuse: i gadget non si possono più prenotare. Puoi sempre sostenerci con una <a href=\"#dona\">donazione libera</a>.")+'</p>');
})();

renderCart();loadStock();
})();
