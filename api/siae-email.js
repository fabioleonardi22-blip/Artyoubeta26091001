// Invio della Dichiarazione di responsabilità SIAE dal Gestionale (Eventi / Piano Operativo).
// Solo utenti collegati (amministratori e staff/docenti); l'invio passa dal server Railway che custodisce la chiave Resend.
const {requireUser,authErrorStatus}=require("../lib/authorization");
const {sameOrigin,setSecurityHeaders,rateLimit,applyRateLimitHeaders,rejectRateLimited}=require("../lib/security");
const MAX_BODY=4400000;
module.exports=async function(req,res){
 setSecurityHeaders(res);
 if(req.method!=="POST")return res.status(405).json({ok:false,errore:"metodo_non_consentito"});
 if(!sameOrigin(req))return res.status(403).json({ok:false,errore:"origin_non_consentita"});
 let auth;
 try{auth=await requireUser(req,["admin","staff"]);}catch(e){return res.status(authErrorStatus(e.message)).json({ok:false,errore:e.message});}
 const limit=rateLimit(req,{key:"siae-email",limit:10,windowMs:60000});applyRateLimitHeaders(res,limit);if(!limit.ok)return rejectRateLimited(res,limit);
 const secret=String(process.env.ARTYOU_MERCH_PROXY_SECRET||"").trim();
 if(!secret)return res.status(503).json({ok:false,errore:"mail_non_configurata"});
 let body=req.body;
 if(typeof body==="string"){if(Buffer.byteLength(body)>MAX_BODY)return res.status(413).json({ok:false,errore:"allegato_troppo_grande"});try{body=JSON.parse(body||"{}")}catch(_){return res.status(400).json({ok:false,errore:"bad_json"})}}
 body=body&&typeof body==="object"?body:{};
 const payload={to:body.to,subject:body.subject,text:body.text,attachment:body.attachment,requestId:body.requestId,senderEmail:auth.user&&auth.user.email||""};
 const raw=JSON.stringify(payload);
 if(Buffer.byteLength(raw)>MAX_BODY)return res.status(413).json({ok:false,errore:"allegato_troppo_grande"});
 try{
  const origin=(process.env.ARTYOU_MERCH_API_URL||"https://artyou-merch-api-production.up.railway.app").replace(/\/$/,"");
  const r=await fetch(origin+"/siae-email",{method:"POST",headers:{"X-Artyou-Proxy-Secret":secret,"Content-Type":"application/json"},body:raw,signal:AbortSignal.timeout(30000)});
  const data=await r.json().catch(()=>({ok:false,errore:"mail_temporaneamente_non_disponibile"}));
  console.log("SIAE_EMAIL_PROXY",r.status,String(auth.user&&auth.user.email||"").replace(/^(.).*(@.*)$/,"$1***$2"));
  return res.status(r.status).json(data);
 }catch(e){return res.status(502).json({ok:false,errore:"mail_temporaneamente_non_disponibile"});}
};
