const {configured,client,fulfill}=require('../lib/card-payments');
const {setSecurityHeaders}=require('../lib/security');
module.exports=async function(req,res){
  setSecurityHeaders(res);
  if(req.method==='GET')return res.status(200).json({ok:true,enabled:configured()});
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({ok:false});}
  if(!process.env.STRIPE_WEBHOOK_SECRET)return res.status(503).json({ok:false});
  let event;
  try{
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>1024*1024)return res.status(413).end();chunks.push(chunk);}
    event=client().webhooks.constructEvent(Buffer.concat(chunks),req.headers['stripe-signature'],process.env.STRIPE_WEBHOOK_SECRET);
  }catch(_){return res.status(400).json({ok:false,errore:'firma_non_valida'});}
  try{
    if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))await fulfill(event.data.object);
    return res.status(200).json({ok:true});
  }catch(_){return res.status(500).json({ok:false});}
};
module.exports.config={api:{bodyParser:false}};
