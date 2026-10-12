const {fulfill}=require('../lib/paypal-payments');
module.exports=async function(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).end();}
  try{
    let size=0,chunks=[];
    for await(const chunk of req){size+=chunk.length;if(size>32768)return res.status(413).end();chunks.push(Buffer.from(chunk));}
    const raw=Buffer.concat(chunks).toString('utf8');
    const verified=await fetch('https://ipnpb.paypal.com/cgi-bin/webscr',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','User-Agent':'Artyou-IPN/1.0'},body:'cmd=_notify-validate&'+raw,signal:AbortSignal.timeout(15000)});
    if(!verified.ok)return res.status(503).end();
    if((await verified.text()).trim()!=='VERIFIED')return res.status(400).end();
    await fulfill(Object.fromEntries(new URLSearchParams(raw)));
    return res.status(200).end('OK');
  }catch(_){return res.status(503).end();}
};
module.exports.config={api:{bodyParser:false}};
