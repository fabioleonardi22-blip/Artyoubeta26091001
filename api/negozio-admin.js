const {requireUser,authErrorStatus}=require("../lib/authorization");
const {sameOrigin,setSecurityHeaders,rateLimit,applyRateLimitHeaders,rejectRateLimited}=require("../lib/security");
module.exports=async function(req,res){
 setSecurityHeaders(res);
 if(!["GET","POST"].includes(req.method))return res.status(405).json({ok:false,errore:"metodo_non_consentito"});
 if(!sameOrigin(req))return res.status(403).json({ok:false,errore:"origin_non_consentita"});
 try{await requireUser(req,["admin"]);}catch(e){return res.status(authErrorStatus(e.message)).json({ok:false,errore:e.message});}
 const limit=rateLimit(req,{key:"merch-admin",limit:120,windowMs:60000});applyRateLimitHeaders(res,limit);if(!limit.ok)return rejectRateLimited(res,limit);
 const secret=String(process.env.ARTYOU_MERCH_PROXY_SECRET||"").trim();
 if(!secret)return res.status(503).json({ok:false,errore:"negozio_non_configurato"});
 try{
  const opts={method:req.method,headers:{"X-Artyou-Proxy-Secret":secret,"Content-Type":"application/json"},signal:AbortSignal.timeout(15000)};
  if(req.method==="POST"){const raw=typeof req.body==="string"?req.body:JSON.stringify(req.body||{});if(Buffer.byteLength(raw)>20000)return res.status(413).json({ok:false});opts.body=raw;}
  const section=new URL(req.url,"https://localhost").searchParams.get("section")==="orders"?"orders":"stock";
  const origin=(process.env.ARTYOU_MERCH_API_URL||"https://artyou-merch-api-production.up.railway.app").replace(/\/$/,"");
  const r=await fetch(origin+"/admin-merch?section="+section,opts);const data=await r.json();return res.status(r.status).json(data);
 }catch(e){return res.status(502).json({ok:false,errore:"negozio_temporaneamente_non_disponibile"});}
};