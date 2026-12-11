const http = require("http");
const crypto = require("crypto");
const mysql = require("mysql2/promise");

const PORT = Number(process.env.PORT || 3000);
const SEDI = new Set(["San Giovanni", "Eroi", "Ionio", "Valle Aurelia", "Africano", "Boccea"]);
const PAGAMENTI = new Set(["In sede", "PayPal"]);
const PAYPAL_EMAIL = "info@artyouroma.it";
const MAX_PEZZI_RIGA = 10;
const MAX_PEZZI_ORDINE = 20;
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const MERCH_FROM_EMAIL = process.env.MERCH_FROM_EMAIL || "Artyou Roma <ordini@artyouroma.it>";
const MERCH_ADMIN_EMAIL = process.env.MERCH_ADMIN_EMAIL || "info@artyouroma.it";
const MERCH_BACKUP_EMAIL = process.env.MERCH_BACKUP_EMAIL || "artyouroma@gmail.com";
const PROXY_SECRET = String(process.env.ARTYOU_MERCH_PROXY_SECRET || "").trim();
// Ordini PayPal non pagati: dopo queste ore i pezzi tornano disponibili (0 = mai).
const PAYPAL_HOLD_HOURS = Math.max(0, Math.min(24 * 30, Number(process.env.MERCH_PAYPAL_HOLD_HOURS || 48)));
const rateBuckets = new Map();

const pool = mysql.createPool({
  host: process.env.MYSQLHOST,
  port: Number(process.env.MYSQLPORT || 3306),
  user: process.env.MYSQLUSER,
  password: process.env.MYSQLPASSWORD,
  database: process.env.MYSQLDATABASE,
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0
});

const clean=(v,n)=>String(v==null?"":v).replace(/[\u0000-\u001F]+/g," ").trim().slice(0,n);
const keyOf=(a,b,c)=>[a,b,c].map(v=>String(v==null?"":v).trim()).join("|");
const send=(res,status,obj)=>{const body=JSON.stringify(obj);res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(body)};
const paypalUrl=(id,total)=>"https://www.paypal.com/cgi-bin/webscr?"+new URLSearchParams({cmd:"_xclick",business:PAYPAL_EMAIL,item_name:"Raccolta fondi Artyou Roma – "+id,invoice:id,amount:Number(total).toFixed(2),currency_code:"EUR"}).toString();
function sameSecret(a,b){
  const aa=Buffer.from(String(a||"")),bb=Buffer.from(String(b||""));
  if(!aa.length||aa.length!==bb.length)return false;
  return crypto.timingSafeEqual(aa,bb);
}
// L'ultimo valore di X-Forwarded-For è quello aggiunto dal proxy di Railway: i precedenti li sceglie il client.
function clientIp(req){const list=String(req.headers["x-forwarded-for"]||"").split(",").map(v=>v.trim()).filter(Boolean);return list.length?list[list.length-1]:String(req.socket.remoteAddress||"unknown")}
function allowRequest(req,limit,windowMs){
  const now=Date.now(),key=clientIp(req),old=rateBuckets.get(key);
  const item=!old||old.resetAt<=now?{count:0,resetAt:now+windowMs}:old;
  item.count++;rateBuckets.set(key,item);
  if(rateBuckets.size>5000)for(const [k,v] of rateBuckets)if(v.resetAt<=now)rateBuckets.delete(k);
  return item.count<=limit;
}
const orderCode=()=>{const d=new Date(),p=n=>String(n).padStart(2,"0");return "MERCH-"+d.getUTCFullYear()+p(d.getUTCMonth()+1)+p(d.getUTCDate())+"-"+p(d.getUTCHours())+p(d.getUTCMinutes())+p(d.getUTCSeconds())+"-"+crypto.randomBytes(3).toString("hex").toUpperCase()};

async function stockPayload(conn){
  const sql=`SELECT p.product_code,pv.color,pv.size,pv.stock_qty,pv.price
               FROM products p JOIN product_variants pv ON pv.product_id=p.id
               WHERE p.active=1 AND pv.active=1
               ORDER BY p.product_code,pv.color,pv.size`;
  const [rows]=conn?await conn.execute(sql):await pool.execute(sql);
  const varianti={};
  for(const r of rows) varianti[keyOf(r.product_code,r.color,r.size)]={qty:Math.max(0,Number(r.stock_qty)||0),prezzo:Number(r.price)||0};
  return varianti;
}

async function readBody(req,max=20000){
  let raw="";
  for await(const chunk of req){raw+=chunk;if(raw.length>max)throw Object.assign(new Error("too_large"),{status:413});}
  try{return JSON.parse(raw||"{}")}catch(_){throw Object.assign(new Error("bad_json"),{status:400});}
}


function escHtml(s){
  return String(s==null?"":s).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
}
const euro=n=>"€ "+Number(n||0).toFixed(2).replace(".",",");

async function processOrderMail(o,previous={}){
  // The order and its pending mail payload are committed together. A restart
  // cannot lose the notification; Resend deduplicates retries for this order.
  const result=await sendOrderEmails({...o,previous});
  const state={payload:o,attempts:Number(previous.attempts||0)+1,...result};
  state.pending=!(result.emailAdmin.ok&&result.emailUtente.ok)&&state.attempts<6;
  await pool.execute("UPDATE merch_orders SET metadata=JSON_SET(COALESCE(metadata,JSON_OBJECT()),'$.emailDelivery',CAST(? AS JSON)) WHERE order_code=?",[JSON.stringify(state),o.id]);
  console.log(state.pending?"MERCH_EMAIL_PENDING":result.emailAdmin.ok&&result.emailUtente.ok?"MERCH_EMAIL_SUCCESS":"MERCH_EMAIL_FAILURE",o.id);
  return result;
}
let mailSweepRunning=false;
async function retryOrderEmails(){
  if(mailSweepRunning)return;mailSweepRunning=true;
  try{
    // Limit retries to the provider's 24 hour idempotency window.
    const [rows]=await pool.execute("SELECT metadata FROM merch_orders WHERE ordered_at>DATE_SUB(NOW(),INTERVAL 23 HOUR) AND JSON_EXTRACT(metadata,'$.emailDelivery.pending')=true ORDER BY id LIMIT 10");
    for(const row of rows){
      const metadata=typeof row.metadata==='string'?JSON.parse(row.metadata):row.metadata;
      const state=metadata.emailDelivery;
      try{await processOrderMail(state.payload,state);}catch(_){console.error("MERCH_EMAIL_RETRY_ERROR");}
    }
  }catch(_){console.error("MERCH_EMAIL_QUEUE_ERROR");}finally{mailSweepRunning=false;}
}

async function sendMail({to,subject,html,text,replyTo,bcc,cc,attachments,from,idempotencyKey}){
  if(!RESEND_API_KEY) return {ok:false,errore:"mail_non_configurata"};
  const payload={from:from||MERCH_FROM_EMAIL,to:Array.isArray(to)?to:[to],subject,html,text};
  if(replyTo) payload.reply_to=replyTo;
  if(bcc) payload.bcc=Array.isArray(bcc)?bcc:[bcc];
  if(cc) payload.cc=Array.isArray(cc)?cc:[cc];
  if(attachments&&attachments.length) payload.attachments=attachments;
  const r=await fetch("https://api.resend.com/emails",{
    method:"POST",
    headers:{"Authorization":"Bearer "+RESEND_API_KEY,"Content-Type":"application/json",...(idempotencyKey?{"Idempotency-Key":idempotencyKey}:{})},
    body:JSON.stringify(payload),signal:AbortSignal.timeout(attachments&&attachments.length?20000:8000)
  });
  const result=await r.json().catch(()=>({}));
  if(!r.ok||!result.id) return {ok:false,errore:"mail_provider_error",status:r.status};
  return {ok:true,id:result.id};
}

async function sendOrderEmails(o){
  const results={};
  async function deliver(kind,payload){
    if(o.previous&&o.previous[kind]&&o.previous[kind].ok){results[kind]=o.previous[kind];return;}
    try{results[kind]=await sendMail({...payload,idempotencyKey:"artyou-order/"+o.id+"/"+kind});}
    catch(_){results[kind]={ok:false,errore:"mail_temporaneamente_non_disponibile"};}
  }
  const itemsHtml=o.righe.map(r=>"<li>"+escHtml(r)+"</li>").join("");
  const adminHtml=
    "<h2>Nuova prenotazione gadget – raccolta fondi "+escHtml(o.id)+"</h2>"+
    "<p><b>"+escHtml(o.nome)+"</b> · "+escHtml(o.telefono)+" · "+escHtml(o.email)+"<br>Ritiro: sede "+escHtml(o.sede)+"</p>"+
    "<ul>"+itemsHtml+"</ul>"+
    "<p><b>Offerta totale: "+euro(o.totale)+"</b> · Versamento: "+escHtml(o.pagamento)+"</p>"+
    (o.note?"<p>Note: "+escHtml(o.note)+"</p>":"");
  const adminDelivery=deliver("emailAdmin",{
    to:MERCH_ADMIN_EMAIL,
    bcc:MERCH_BACKUP_EMAIL||undefined,
    replyTo:o.email,
    subject:"Raccolta fondi – prenotazione gadget "+o.id+" – "+o.nome,
    html:adminHtml,
    text:"Nuova prenotazione gadget (raccolta fondi) "+o.id+"\n"+o.righe.join("\n")+"\nOfferta totale: "+euro(o.totale)+"\nVersamento: "+o.pagamento+(o.note?"\nNote: "+o.note:"")
  });

  const pay=o.pagamento==="PayPal"
    ? "<p>Hai scelto PayPal. Puoi versare la tua offerta qui: <a href=\""+o.paypal+"\">"+euro(o.totale)+"</a>.</p>"
    : "<p>Verserai la tua offerta direttamente al ritiro in sede.</p>";
  const customerHtml=
    "<h2>Grazie "+escHtml(o.nome.split(" ")[0])+" per il tuo sostegno ad Artyou!</h2>"+
    "<p>Abbiamo registrato la tua prenotazione per la raccolta fondi dell’associazione. Numero di prenotazione: <b>"+escHtml(o.id)+"</b></p>"+
    "<ul>"+itemsHtml+"</ul>"+
    "<p><b>Offerta totale: "+euro(o.totale)+"</b><br>Ritiro: sede <b>"+escHtml(o.sede)+"</b></p>"+
    pay+
    "<p>L’intera offerta sostiene le attività di Artyou Roma: corsi, spettacoli e Roma Improv Festival. Ti avvisiamo quando i gadget sono pronti. Per qualsiasi domanda scrivici a "+escHtml(MERCH_ADMIN_EMAIL)+".</p>";
  const userDelivery=deliver("emailUtente",{
    to:o.email,
    replyTo:MERCH_ADMIN_EMAIL,
    subject:"Grazie per il tuo sostegno ad Artyou – prenotazione "+o.id,
    html:customerHtml,
    text:"Grazie per il tuo sostegno ad Artyou! Prenotazione "+o.id+"\n"+o.righe.join("\n")+"\nOfferta totale: "+euro(o.totale)+"\nRitiro: sede "+o.sede
  });
  await Promise.all([adminDelivery,userDelivery]);
  return results;
}

async function createOrder(data){
  if(String(data.action||"")!=="ordine") throw Object.assign(new Error("azione_sconosciuta"),{status:400});
  const nome=clean(data.nome,80),telefono=clean(data.telefono,30),email=clean(data.email,120).toLowerCase(),sede=clean(data.sede,40),note=clean(data.note,400);
  const pagamento=PAGAMENTI.has(String(data.pagamento||""))?String(data.pagamento):"In sede";
  if(!nome||!telefono||!email||!sede) throw Object.assign(new Error("campi_mancanti"),{status:400});
  if(telefono.replace(/\D/g,"").length<8) throw Object.assign(new Error("telefono_non_valido"),{status:400});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw Object.assign(new Error("email_non_valida"),{status:400});
  if(!SEDI.has(sede)) throw Object.assign(new Error("sede_non_valida"),{status:400});

  const m=new Map();
  for(const it of Array.isArray(data.items)?data.items:[]){
    const id=clean(it&&it.id,190),colore=clean(it&&it.colore,120),taglia=clean(it&&it.taglia,120),qty=Math.floor(Number(it&&it.qty));
    if(!id||!colore||!taglia||!(qty>0))continue;
    const k=keyOf(id,colore,taglia),cur=m.get(k)||{id,colore,taglia,qty:0};cur.qty+=qty;m.set(k,cur);
  }
  const items=[...m.values()];
  if(!items.length)throw Object.assign(new Error("carrello_vuoto"),{status:400});
  const pieces=items.reduce((a,x)=>a+x.qty,0);
  if(pieces>MAX_PEZZI_ORDINE||items.some(x=>x.qty>MAX_PEZZI_RIGA))throw Object.assign(new Error("quantita_eccessiva"),{status:400});

  const conn=await pool.getConnection();
  try{
    await conn.beginTransaction();
    const locked=[],mancanti=[];
    for(const it of items){
      const [rows]=await conn.execute(`SELECT pv.id,pv.stock_qty,pv.price,p.name
        FROM products p JOIN product_variants pv ON pv.product_id=p.id
        WHERE p.product_code=? AND pv.color=? AND pv.size=? AND p.active=1 AND pv.active=1 FOR UPDATE`,
        [it.id,it.colore,it.taglia]);
      if(!rows.length||Number(rows[0].stock_qty)<it.qty){mancanti.push({variante:keyOf(it.id,it.colore,it.taglia),disponibili:rows.length?Math.max(0,Number(rows[0].stock_qty)||0):0,richiesti:it.qty});continue}
      locked.push({...it,variant:rows[0]});
    }
    if(mancanti.length){
      await conn.rollback();
      const varianti=await stockPayload(conn);
      return {status:409,body:{ok:false,errore:"non_disponibile",mancanti,varianti}};
    }
    let totale=0;const righe=[];
    for(const it of locked){const p=Number(it.variant.price)||0;totale+=p*it.qty;righe.push(it.qty+"× "+it.variant.name+" – "+it.colore+", "+it.taglia)}
    const id=orderCode(),stato=pagamento==="PayPal"?"In attesa PayPal":"Riservato";
    const reservedUntil=pagamento==="PayPal"&&PAYPAL_HOLD_HOURS>0?new Date(Date.now()+PAYPAL_HOLD_HOURS*3600*1000).toISOString():null;
    const mail={id,nome,telefono,email,sede,note,totale:Number(totale.toFixed(2)),righe,pagamento,paypal:pagamento==="PayPal"?paypalUrl(id,totale):""};
    const metadata=JSON.stringify({source:"web",backend:"mysql",...(reservedUntil?{reservedUntil}:{}),emailDelivery:{pending:true,attempts:0,payload:mail}});
    const [ins]=await conn.execute(`INSERT INTO merch_orders
      (order_number,customer_id,total_amount,status,order_code,ordered_at,customer_name,phone,email,venue,pieces,total,notes,returned_pieces,payment_method,metadata)
      VALUES (?,NULL,?,?,?,NOW(),?,?,?,?,?,?,?,0,?,?)`,
      [id,totale,stato,id,nome,telefono,email,sede,pieces,totale,note||null,pagamento,metadata]);
    for(const it of locked){
      const price=Number(it.variant.price)||0;
      await conn.execute(`INSERT INTO merch_order_items
        (order_id,variant_id,product_variant_id,item_key,description,quantity,unit_price)
        VALUES (?,?,?,?,?,?,?)`,
        [ins.insertId,it.variant.id,it.variant.id,keyOf(it.id,it.colore,it.taglia),it.qty+"× "+it.variant.name+" – "+it.colore+", "+it.taglia,it.qty,price]);
      await conn.execute("UPDATE product_variants SET stock_qty=stock_qty-? WHERE id=?",[it.qty,it.variant.id]);
      // Storico movimenti: facoltativo, un errore qui non deve bloccare l'ordine.
      try{await conn.execute("INSERT INTO inventory_movements (product_variant_id,order_id,movement_type,quantity_delta,note) VALUES (?,?,?,?,?)",
        [it.variant.id,ins.insertId,pagamento==="PayPal"?"RESERVE":"SALE",-it.qty,"Ordine "+id]);}catch(e){console.warn("MERCH_MOVEMENT_SKIPPED",e&&e.code)}
    }
    await conn.commit();
    const paypal=pagamento==="PayPal"?paypalUrl(id,totale):"";
    return {status:200,body:{ok:true,id,totale:Number(totale.toFixed(2)),righe,pagamento,paypal},
      mail:{id,nome,telefono,email,sede,note,totale:Number(totale.toFixed(2)),righe,pagamento,paypal}};
  }catch(e){try{await conn.rollback()}catch(_){}throw e}finally{conn.release()}
}

// Rilascia i pezzi degli ordini PayPal rimasti senza pagamento oltre PAYPAL_HOLD_HOURS.
// Ogni ordine è gestito in una transazione con lock: lo stato passa a "Scaduto" una sola volta.
async function releaseExpiredPaypalOrders(db,hours,now){
  if(!(hours>0))return {released:0};
  const cutoff=new Date((now?now.getTime():Date.now())-hours*3600*1000);
  const [orders]=await db.execute("SELECT id FROM merch_orders WHERE status='In attesa PayPal' AND ordered_at < ? ORDER BY id LIMIT 50",[cutoff]);
  let released=0;
  for(const o of orders){
    const conn=await db.getConnection();
    try{
      await conn.beginTransaction();
      const [[row]]=await conn.execute("SELECT id,order_code,status FROM merch_orders WHERE id=? FOR UPDATE",[o.id]);
      if(!row||row.status!=="In attesa PayPal"){await conn.rollback();continue;}
      const [items]=await conn.execute("SELECT product_variant_id,quantity FROM merch_order_items WHERE order_id=? AND product_variant_id IS NOT NULL",[o.id]);
      for(const it of items){
        await conn.execute("UPDATE product_variants SET stock_qty=stock_qty+? WHERE id=?",[it.quantity,it.product_variant_id]);
        try{await conn.execute("INSERT INTO inventory_movements (product_variant_id,order_id,movement_type,quantity_delta,note) VALUES (?,?,'RELEASE',?,?)",[it.product_variant_id,o.id,it.quantity,"Scaduto senza pagamento PayPal"]);}catch(e){console.warn("MERCH_MOVEMENT_SKIPPED",e&&e.code)}
      }
      await conn.execute("UPDATE merch_orders SET status='Scaduto' WHERE id=?",[o.id]);
      await conn.commit();released++;
      console.log("MERCH_PAYPAL_HOLD_RELEASED",row.order_code);
    }catch(e){try{await conn.rollback()}catch(_){}console.error("MERCH_RELEASE_ERROR",String(e&&e.message||e));}
    finally{conn.release();}
  }
  return {released};
}


async function adminCatalog(){
 const [rows]=await pool.execute("SELECT p.id AS product_id,p.product_code,p.name,p.active AS product_active,pv.id,pv.color,pv.size,pv.stock_qty,pv.price,pv.active FROM products p JOIN product_variants pv ON pv.product_id=p.id ORDER BY p.name,pv.color,pv.size");
 return {ok:true,varianti:rows};
}
async function adminOrders(){
 const [orders]=await pool.execute("SELECT id,order_code,ordered_at,customer_name,phone,email,venue,pieces,total,status,payment_method,notes FROM merch_orders ORDER BY id DESC LIMIT 300");
 const [items]=await pool.execute("SELECT oi.order_id,oi.description,oi.quantity,oi.unit_price FROM merch_order_items oi JOIN (SELECT id FROM merch_orders ORDER BY id DESC LIMIT 300) o ON o.id=oi.order_id ORDER BY oi.id");
 return {ok:true,ordini:orders.map(o=>({...o,items:items.filter(i=>Number(i.order_id)===Number(o.id))}))};
}
async function adminUpdateVariant(data){
 const id=Number(data.id),qty=Number(data.qty),price=Number(data.price);
 if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(qty)||qty<0||qty>100000||!Number.isFinite(price)||price<0||price>100000||typeof data.active!=="boolean")throw Object.assign(new Error("dati_non_validi"),{status:400});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [[row]]=await conn.execute("SELECT id,stock_qty FROM product_variants WHERE id=? FOR UPDATE",[id]);
  if(!row)throw Object.assign(new Error("variante_non_trovata"),{status:404});
  await conn.execute("UPDATE product_variants SET stock_qty=?,price=?,active=? WHERE id=?",[qty,price,data.active?1:0,id]);
  try{await conn.execute("INSERT INTO inventory_movements (product_variant_id,movement_type,quantity_delta,note) VALUES (?,'ADJUST',?,?)",[id,qty-Number(row.stock_qty),"Rettifica magazzino da Negozio"]);}catch(e){console.warn("MERCH_MOVEMENT_SKIPPED",e&&e.code)}
  await conn.commit();return {ok:true};
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}
async function adminCancelOrder(data,db=pool){
 const id=Number(data.id);if(!Number.isSafeInteger(id)||id<1)throw Object.assign(new Error("dati_non_validi"),{status:400});
 const conn=await db.getConnection();
 try{
  await conn.beginTransaction();
  const [[row]]=await conn.execute("SELECT id,status FROM merch_orders WHERE id=? FOR UPDATE",[id]);
  if(!row)throw Object.assign(new Error("ordine_non_trovato"),{status:404});
  if(/annullato|scaduto/i.test(row.status)){await conn.rollback();return {ok:true,gia_annullato:true}}
  if(/pagato|paid|consegnato|completed|ritirato|rimborsato|reso/i.test(row.status))throw Object.assign(new Error("ordine_non_annullabile"),{status:409});
  const [items]=await conn.execute("SELECT product_variant_id,quantity FROM merch_order_items WHERE order_id=? AND product_variant_id IS NOT NULL ORDER BY product_variant_id",[id]);
  for(const it of items){
   await conn.execute("UPDATE product_variants SET stock_qty=stock_qty+? WHERE id=?",[it.quantity,it.product_variant_id]);
   try{await conn.execute("INSERT INTO inventory_movements (product_variant_id,order_id,movement_type,quantity_delta,note) VALUES (?,?,'RELEASE',?,?)",[it.product_variant_id,id,it.quantity,"Annullamento ordine da Negozio"]);}catch(e){console.warn("MERCH_MOVEMENT_SKIPPED",e&&e.code)}
  }
  await conn.execute("UPDATE merch_orders SET status='Annullato',returned_pieces=pieces WHERE id=?",[id]);
  await conn.commit();return {ok:true};
 }catch(e){await conn.rollback();throw e}finally{conn.release()}
}

// Raccolte fondi: stessa lista di CAMPAGNE di js/merch.js (se cambiano le date, aggiornare entrambe).
const CAMPAGNE=[
  {nome:"Raccolta fondi di Natale",inizio:"2026-12-20",fine:"2026-12-27"},
  {nome:"Raccolta fondi della Befana",inizio:"2027-01-01",fine:"2027-01-06"},
  {nome:"Raccolta fondi di Pasqua",inizio:"2027-03-22",fine:"2027-03-29"},
  {nome:"Raccolta fondi del 1° Maggio",inizio:"2027-04-26",fine:"2027-05-02"}
];
const METODI_INCASSO=new Set(["Contanti","Carta","PayPal","Bonifico"]);
const PAID_RE=/^(pagato|paid|consegnato|completed|ritirato)/i;
const CLOSED_RE=/annullato|scaduto|rimborsato|reso/i;
const isoDay=v=>{const d=v instanceof Date?v:new Date(String(v||"").replace(" ","T"));return Number.isNaN(d.getTime())?"":d.toISOString().slice(0,10)};
// La campagna è nel prefisso delle note ("[Raccolta fondi di Natale] …"); in mancanza, si deduce dalla data.
function campaignOf(notes,orderedAt){
  const m=/^\s*\[([^\]]{3,80})\]/.exec(String(notes||""));
  const byName=m&&CAMPAGNE.find(c=>c.nome===m[1].trim());
  if(byName)return byName;
  const day=isoDay(orderedAt);
  return CAMPAGNE.find(c=>day>=c.inizio&&day<=c.fine)||null;
}
function mapFundraisingOrder(row){
  const total=Number(row.total);
  if(!Number.isFinite(total)||total<=0||CLOSED_RE.test(String(row.status||"")))return null;
  const campaign=campaignOf(row.notes,row.ordered_at);
  const meta=typeof row.metadata==="string"?(()=>{try{return JSON.parse(row.metadata)}catch(_){return {}}})():(row.metadata||{});
  const paid=PAID_RE.test(String(row.status||""));
  const method=METODI_INCASSO.has(meta.paidMethod)?meta.paidMethod:(String(row.payment_method||"")==="PayPal"?"PayPal":"In sede");
  return {
    id:"merch-order:"+String(row.order_code),
    campaign:campaign?campaign.nome:"Altra raccolta fondi",
    campaignStart:campaign?campaign.inizio:"",
    campaignEnd:campaign?campaign.fine:"",
    orderedAt:isoDay(row.ordered_at),
    paidAt:paid?(isoDay(meta.paidAt)||isoDay(row.ordered_at)):"",
    amount:Number(total.toFixed(2)),currency:"EUR",
    pieces:Math.max(0,Number(row.pieces)||0),
    method,paid
  };
}
// Feed aggregato per il gestionale: nessun nome, telefono, email o indirizzo.
async function fundraisingFeed(db=pool){
  const [rows]=await db.execute("SELECT order_code,ordered_at,total,status,payment_method,notes,pieces,metadata FROM merch_orders ORDER BY id LIMIT 5000");
  const orders=[],seen=new Set();
  for(const r of rows){const o=mapFundraisingOrder(r);if(o&&!seen.has(o.id)){seen.add(o.id);orders.push(o)}}
  return {ok:true,source:"artyou-fundraising-orders",orders,count:orders.length};
}
// Conferma dell'incasso di un'offerta (in sede o PayPal): da qui l'ordine entra nel rendiconto della raccolta.
async function adminMarkPaid(data,db=pool){
  const id=Number(data.id),method=String(data.method||"");
  if(!Number.isSafeInteger(id)||id<1||!METODI_INCASSO.has(method))throw Object.assign(new Error("dati_non_validi"),{status:400});
  const conn=await db.getConnection();
  try{
    await conn.beginTransaction();
    const [[row]]=await conn.execute("SELECT id,status FROM merch_orders WHERE id=? FOR UPDATE",[id]);
    if(!row)throw Object.assign(new Error("ordine_non_trovato"),{status:404});
    if(PAID_RE.test(String(row.status))){await conn.rollback();return {ok:true,gia_pagato:true}}
    if(CLOSED_RE.test(String(row.status)))throw Object.assign(new Error("ordine_non_pagabile"),{status:409});
    await conn.execute("UPDATE merch_orders SET status='Pagato',metadata=JSON_SET(COALESCE(metadata,JSON_OBJECT()),'$.paidMethod',?,'$.paidAt',?) WHERE id=?",[method,new Date().toISOString(),id]);
    await conn.commit();return {ok:true};
  }catch(e){try{await conn.rollback()}catch(_){}throw e}finally{conn.release()}
}

// Iscrizioni ai corsi (Amatori ecc.): invio di riserva via Resend quando le email
// dello Script Google (MailApp) non partono. Invia solo i destinatari richiesti.
const ENROLL_FIELDS=["Corso","Modulo","Scelte","Nome","Cognome","Email","Telefono","Data di nascita","Codice fiscale","Sede","Giorno","Orario","Pagamento","Importo","Note"];
async function sendEnrollmentEmails(data){
  const dati=data&&typeof data.dati==="object"&&data.dati||{};
  const need=data&&typeof data.need==="object"&&data.need||{};
  const email=clean(dati.Email,180).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw Object.assign(new Error("email_non_valida"),{status:400});
  const nome=clean(dati.Nome,100),cognome=clean(dati.Cognome,100);
  if(!nome||!cognome)throw Object.assign(new Error("campi_mancanti"),{status:400});
  const corso=clean(dati.Corso||dati.Modulo||"corso",180);
  const aziende=data&&data.tipo==="aziende";
  const ref=clean(data.id,80)||crypto.createHash("sha256").update(JSON.stringify(dati)).digest("hex").slice(0,24);
  const righe=[];
  for(const k of ENROLL_FIELDS)if(clean(dati[k],1000))righe.push([k,clean(dati[k],1000)]);
  for(const k of Object.keys(dati)){
    if(righe.length>=40)break;
    if(ENROLL_FIELDS.includes(k)||/^(_hp|action|Privacy|privacy|Consenso)/.test(k))continue;
    const v=clean(typeof dati[k]==="object"?JSON.stringify(dati[k]):dati[k],1000);if(v)righe.push([clean(k,40),v]);
  }
  const tabella="<table cellpadding=\"6\" style=\"border-collapse:collapse\">"+righe.map(([k,v])=>"<tr><td style=\"border:1px solid #ddd\"><b>"+escHtml(k)+"</b></td><td style=\"border:1px solid #ddd\">"+escHtml(v)+"</td></tr>").join("")+"</table>";
  const results={};
  async function deliver(kind,payload){
    try{results[kind]=await sendMail({...payload,idempotencyKey:"artyou-iscrizione/"+ref+"/"+kind});}
    catch(_){results[kind]={ok:false,errore:"mail_temporaneamente_non_disponibile"};}
  }
  const jobs=[];
  if(need.admin)jobs.push(deliver("emailAdmin",{
    to:MERCH_ADMIN_EMAIL,bcc:MERCH_BACKUP_EMAIL||undefined,replyTo:email,
    subject:aziende?"[Sito] Richiesta proposta aziendale – "+cognome+" ("+nome+")":"[Sito] "+corso+" – "+nome+" "+cognome,
    html:"<h2>"+(aziende?"Nuova richiesta di proposta per un'azienda":"Nuova richiesta di iscrizione")+"</h2>"+(data.id?"<p>Codice richiesta: <b>"+escHtml(data.id)+"</b></p>":"")+tabella,
    text:(aziende?"Nuova richiesta di proposta aziendale dal sito":"Nuova richiesta di iscrizione dal sito: "+corso)+"\n"+righe.map(([k,v])=>k+": "+v).join("\n")
  }));
  if(need.utente)jobs.push(deliver("emailUtente",{
    to:email,replyTo:MERCH_ADMIN_EMAIL,
    subject:"Artyou Roma – richiesta di iscrizione "+corso,
    html:"<p>Ciao "+escHtml(nome)+",</p><p>abbiamo ricevuto la tua richiesta di iscrizione a <b>"+escHtml(corso)+"</b>"+(data.id?" (codice "+escHtml(data.id)+")":"")+".</p>"+
      "<p>La segreteria ti contatterà per confermare posto, sede e quota.</p>"+tabella+
      "<p>Per qualsiasi domanda rispondi a questa email o scrivici a "+escHtml(MERCH_ADMIN_EMAIL)+".</p><p>A presto,<br>Artyou Roma</p>",
    text:"Ciao "+nome+",\nabbiamo ricevuto la tua richiesta di iscrizione a "+corso+(data.id?" (codice "+data.id+")":"")+". La segreteria ti contatterà per confermare posto, sede e quota.\n\n"+righe.map(([k,v])=>k+": "+v).join("\n")+"\n\nArtyou Roma – "+MERCH_ADMIN_EMAIL
  }));
  await Promise.all(jobs);
  console.log("ISCRIZIONE_EMAIL",Object.keys(results).map(k=>k+"="+(results[k].ok?"ok":"ko")).join(" "));
  return results;
}

// Dichiarazione di responsabilità SIAE: invio dal Gestionale (Eventi / Piano Operativo) con il PDF firmato allegato.
// Destinatari ammessi solo @siae.it: l'endpoint non può essere usato per scrivere ad altri indirizzi.
const SIAE_DEFAULT_TO=process.env.SIAE_ROMA_EMAIL||"FrontOffice.Roma@siae.it";
const SIAE_FROM_EMAIL=process.env.SIAE_FROM_EMAIL||MERCH_FROM_EMAIL;
const SIAE_MAX_ATTACHMENT=3*1024*1024;
const SIAE_TYPES={"application/pdf":".pdf","image/jpeg":".jpg","image/png":".png"};
function siaeMailRequest(data){
  const to=clean(data.to,180)||SIAE_DEFAULT_TO;
  if(!/^[^\s@]+@siae\.it$/i.test(to))throw Object.assign(new Error("destinatario_non_consentito"),{status:400});
  const subject=clean(data.subject,200);
  const text=String(data.text==null?"":data.text).replace(/\r/g,"").slice(0,12000).trim();
  if(!subject||!text)throw Object.assign(new Error("campi_mancanti"),{status:400});
  const att=data.attachment&&typeof data.attachment==="object"?data.attachment:null;
  if(!att||!att.content)throw Object.assign(new Error("allegato_mancante"),{status:400});
  const type=String(att.type||"").toLowerCase();
  if(!SIAE_TYPES[type])throw Object.assign(new Error("allegato_non_valido"),{status:400});
  const content=String(att.content).replace(/^data:[^,]*,/,"").replace(/\s+/g,"");
  if(!/^[A-Za-z0-9+/]+=*$/.test(content))throw Object.assign(new Error("allegato_non_valido"),{status:400});
  const bytes=Buffer.from(content,"base64");
  if(!bytes.length||bytes.length>SIAE_MAX_ATTACHMENT)throw Object.assign(new Error("allegato_troppo_grande"),{status:413});
  const head=bytes.subarray(0,4).toString("latin1");
  const okMagic=type==="application/pdf"?head==="%PDF":type==="image/png"?head==="\x89PNG":bytes[0]===0xFF&&bytes[1]===0xD8;
  if(!okMagic)throw Object.assign(new Error("allegato_non_valido"),{status:400});
  let filename=clean(att.name,120).replace(/[^\p{L}\p{N} ._()-]+/gu,"").trim()||"Dichiarazione di responsabilita";
  if(!filename.toLowerCase().endsWith(SIAE_TYPES[type]))filename=filename.replace(/\.[a-z0-9]{2,4}$/i,"")+SIAE_TYPES[type];
  const sender=clean(data.senderEmail,180).toLowerCase();
  const cc=[MERCH_ADMIN_EMAIL];
  if(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(sender)&&sender!==MERCH_ADMIN_EMAIL.toLowerCase())cc.push(sender);
  const ref=clean(data.requestId,80).replace(/[^A-Za-z0-9_-]/g,"")||crypto.createHash("sha256").update(subject+"|"+content.slice(0,2000)).digest("hex").slice(0,32);
  return {
    to,from:SIAE_FROM_EMAIL,cc,replyTo:MERCH_ADMIN_EMAIL,subject,text,
    html:"<div style=\"font-family:Arial,sans-serif;font-size:14px;line-height:1.5\">"+escHtml(text).replace(/\n/g,"<br>")+"</div>",
    attachments:[{filename,content}],
    idempotencyKey:"artyou-siae/"+ref
  };
}
async function sendSiaeEmail(data){
  const mail=siaeMailRequest(data);
  const out=await sendMail(mail);
  console.log("SIAE_EMAIL",out.ok?"ok":"ko",out.status||"");
  if(!out.ok)throw Object.assign(new Error(out.errore||"mail_provider_error"),{status:502});
  return {ok:true,id:out.id,to:mail.to,cc:mail.cc};
}

const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url||"/","http://localhost");
    if(url.pathname==="/admin-merch"){
      if(!PROXY_SECRET||!sameSecret(req.headers["x-artyou-proxy-secret"],PROXY_SECRET))return send(res,403,{ok:false,errore:"forbidden"});
      if(!allowRequest(req,120,60*1000))return send(res,429,{ok:false,errore:"troppi_tentativi"});
      if(req.method==="GET")return send(res,200,url.searchParams.get("section")==="orders"?await adminOrders():await adminCatalog());
      if(req.method!=="POST")return send(res,405,{ok:false,errore:"metodo_non_consentito"});
      const data=await readBody(req);
      if(data.action==="update_variant")return send(res,200,await adminUpdateVariant(data));
      if(data.action==="cancel_order")return send(res,200,await adminCancelOrder(data));
      if(data.action==="mark_paid")return send(res,200,await adminMarkPaid(data));
      return send(res,400,{ok:false,errore:"azione_sconosciuta"});
    }
    if(url.pathname==="/raccolte-feed"){
      if(!PROXY_SECRET||!sameSecret(req.headers["x-artyou-proxy-secret"],PROXY_SECRET))return send(res,403,{ok:false,errore:"forbidden"});
      if(req.method!=="GET")return send(res,405,{ok:false,errore:"metodo_non_consentito"});
      if(!allowRequest(req,60,60*1000))return send(res,429,{ok:false,errore:"troppi_tentativi"});
      return send(res,200,await fundraisingFeed());
    }
    if(url.pathname==="/siae-email"){
      if(!PROXY_SECRET||!sameSecret(req.headers["x-artyou-proxy-secret"],PROXY_SECRET))return send(res,403,{ok:false,errore:"forbidden"});
      if(req.method!=="POST")return send(res,405,{ok:false,errore:"metodo_non_consentito"});
      if(!allowRequest(req,10,60*1000))return send(res,429,{ok:false,errore:"troppi_tentativi"});
      return send(res,200,await sendSiaeEmail(await readBody(req,4500000)));
    }
    if(url.pathname==="/iscrizione-email"){
      if(!PROXY_SECRET||!sameSecret(req.headers["x-artyou-proxy-secret"],PROXY_SECRET))return send(res,403,{ok:false,errore:"forbidden"});
      if(req.method!=="POST")return send(res,405,{ok:false,errore:"metodo_non_consentito"});
      if(!allowRequest(req,30,60*1000))return send(res,429,{ok:false,errore:"troppi_tentativi"});
      return send(res,200,{ok:true,...await sendEnrollmentEmails(await readBody(req))});
    }
    if(req.method==="GET"&&url.pathname==="/health")return send(res,200,{ok:true,service:"artyou-merch"});
    if(req.method==="GET"&&url.pathname==="/merch"&&url.searchParams.get("stock")==="1"){
      if(!allowRequest(req,180,60*1000))return send(res,429,{ok:false,errore:"troppi_tentativi"});
      return send(res,200,{ok:true,varianti:await stockPayload()});
    }
    if(req.method==="POST"&&url.pathname==="/merch"){
      if(PROXY_SECRET&&!sameSecret(req.headers["x-artyou-proxy-secret"],PROXY_SECRET))return send(res,403,{ok:false,errore:"forbidden"});
      if(!allowRequest(req,12,60*1000))return send(res,429,{ok:false,errore:"troppi_tentativi"});
      const data=await readBody(req);
      if(String(data._hp||"").trim())return send(res,200,{ok:true});
      const out=await createOrder(data);
      if(out.status===200&&out.mail){
        try{Object.assign(out.body,await processOrderMail(out.mail));}
        catch(_){out.body.emailAdmin={ok:false};out.body.emailUtente={ok:false};console.error("MERCH_EMAIL_PENDING");}
      }
      return send(res,out.status,out.body);
    }
    return send(res,404,{ok:false,errore:"not_found"});
  }catch(e){
    const msg=e&&e.message||"server_error";
    const known=["dati_non_validi","ordine_non_trovato","variante_non_trovata","ordine_non_annullabile","ordine_non_pagabile","azione_sconosciuta","campi_mancanti","telefono_non_valido","email_non_valida","sede_non_valida","carrello_vuoto","quantita_eccessiva","bad_json","too_large","destinatario_non_consentito","allegato_mancante","allegato_non_valido","allegato_troppo_grande","mail_non_configurata","mail_provider_error"];
    return send(res,e&&e.status||500,{ok:false,errore:known.includes(msg)?msg:"server_error"});
  }
});
if(require.main===module){
  server.listen(PORT,"0.0.0.0",()=>console.log("ARTYOU_MERCH_API_READY"));
  setTimeout(retryOrderEmails,10000).unref();
  setInterval(retryOrderEmails,5*60*1000).unref();
  if(PAYPAL_HOLD_HOURS>0){
    const sweep=()=>releaseExpiredPaypalOrders(pool,PAYPAL_HOLD_HOURS).catch(e=>console.error("MERCH_RELEASE_ERROR",String(e&&e.message||e)));
    setTimeout(sweep,60*1000);setInterval(sweep,15*60*1000).unref();
  }
}
module.exports={fundraisingFeed,mapFundraisingOrder,campaignOf,adminMarkPaid,releaseExpiredPaypalOrders,createOrder,adminCancelOrder,adminUpdateVariant,sendOrderEmails,sendMail,sendEnrollmentEmails,siaeMailRequest,sendSiaeEmail};

