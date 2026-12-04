// Richiesta di proposta dal form "Formazione aziendale": invia una email a info@artyouroma.it
// tramite il server Railway (Resend). Nessuna dipendenza dallo Script Google.
const {sameOrigin,setSecurityHeaders,rateLimit,applyRateLimitHeaders,rejectRateLimited}=require("../lib/security");
const MAIL_URL=(process.env.ARTYOU_MERCH_API_URL||"https://artyou-merch-api-production.up.railway.app").replace(/\/$/,"")+"/iscrizione-email";
const txt=(v,max)=>String(v==null?"":v).replace(/\s+/g," ").trim().slice(0,max);
module.exports=async function(req,res){
 setSecurityHeaders(res);
 if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({ok:false,errore:"metodo_non_consentito"});}
 if(!sameOrigin(req))return res.status(403).json({ok:false,errore:"origin_non_consentita"});
 const limit=rateLimit(req,{key:"richiesta-aziende",limit:6,windowMs:10*60*1000});applyRateLimitHeaders(res,limit);
 if(!limit.ok)return rejectRateLimited(res,limit);
 let b=req.body;
 if(typeof b==="string"){try{b=JSON.parse(b||"{}")}catch(_){return res.status(400).json({ok:false,errore:"json_non_valido"})}}
 b=b&&typeof b==="object"&&!Array.isArray(b)?b:{};
 if(txt(b._hp,50))return res.status(200).json({ok:true});
 const azienda=txt(b.azienda,150),nome=txt(b.nome,150),email=txt(b.email,180).toLowerCase(),obiettivo=String(b.obiettivo||"").trim().slice(0,2000);
 if(!azienda||!nome||!obiettivo||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return res.status(400).json({ok:false,errore:"campi_obbligatori_mancanti"});
 const secret=String(process.env.ARTYOU_MERCH_PROXY_SECRET||"").trim();
 if(!secret)return res.status(503).json({ok:false,errore:"mail_non_configurata"});
 // Il server mail tratta Nome/Cognome come "persona/azienda": qui Nome = nome e ruolo, Cognome = azienda.
 const dati={Modulo:"Formazione aziendale",Corso:"Formazione aziendale",Nome:nome,Cognome:azienda,Email:email,
  Interesse:txt(b.percorso,300)||"Da definire",Persone:txt(b.persone,60)||"Da definire","Periodo e luogo":txt(b.periodo,200)||"Da definire",Obiettivo:obiettivo};
 try{
  const r=await fetch(MAIL_URL,{method:"POST",headers:{"Content-Type":"application/json; charset=utf-8","X-Artyou-Proxy-Secret":secret},
   body:JSON.stringify({tipo:"aziende",dati,need:{admin:true,utente:false}}),signal:AbortSignal.timeout(15000)});
  const out=await r.json().catch(()=>({}));
  const ok=r.ok&&out.emailAdmin&&out.emailAdmin.ok===true;
  console.log("RICHIESTA_AZIENDE_EMAIL",ok?"ok":"ko",r.status);
  if(!ok)return res.status(502).json({ok:false,errore:"mail_non_inviata"});
  return res.status(200).json({ok:true});
 }catch(_){return res.status(502).json({ok:false,errore:"mail_temporaneamente_non_disponibile"});}
};
