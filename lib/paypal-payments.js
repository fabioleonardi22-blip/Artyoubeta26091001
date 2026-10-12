const {query,transaction}=require('./db');
const store=require('./booking-store');
const {copyAfterResponse}=require('./sheet-copy');
const RECEIVER='info@artyouroma.it';
async function checkout(data){
  const target=await store.resolveTarget(null,data.Evento);
  const rawPrice=target&&target.date&&target.date.price_override!=null?target.date.price_override:target&&target.event.price;
  // Existing published ShortYou tariff; imported MySQL rows can have a null price.
  const publishedPrices={'shortyou':15,'shortyou-29-novembre':15};
  const price=Number(rawPrice==null||rawPrice===''?publishedPrices[target&&target.event.slug]:rawPrice);
  if(!target||!Number.isFinite(price)||price<=0||data.Scelte||data.Risorse)return {ok:false,errore:'prezzo_paypal_non_configurato'};
  const origin=new URL(process.env.ARTYOU_PAYMENT_ORIGIN||'https://artyoubeta2691001.vercel.app');
  if(origin.protocol!=='https:')throw Error('invalid_origin');
  const seats=Math.max(1,Math.min(10,parseInt(data.Posti||'1',10)||1));
  const booking=await store.createBooking({...data,Importo:(Math.round(price*100)*seats/100).toFixed(2),Pagamento:'PayPal (online)'},{holdMinutes:35});
  if(!booking.ok)return booking;
  try{
    const amount=Math.round(price*100)*booking.posti;
    await query("UPDATE bookings SET metadata=JSON_SET(COALESCE(metadata,JSON_OBJECT()),'$.paypal_amount',?,'$.paypal_receiver',?) WHERE public_id=?",[amount,RECEIVER,booking.id]);
    const url=new URL('https://www.paypal.com/cgi-bin/webscr');
    url.search=new URLSearchParams({cmd:'_xclick',business:RECEIVER,item_name:target.event.title,item_number:booking.id,invoice:booking.id,custom:booking.id,amount:(amount/100).toFixed(2),currency_code:'EUR',no_shipping:'1',charset:'utf-8',notify_url:origin.origin+'/api/paypal-ipn',return:origin.origin+'/spettacolo.html#'+encodeURIComponent(data.Evento),cancel_return:origin.origin+'/spettacolo.html#'+encodeURIComponent(data.Evento)}).toString();
    return {...booking,paymentUrl:url.href,storage:'mysql',persistenceConfirmed:true};
  }catch(e){await store.setBookingStatus(booking.id,'ANNULLATO');throw e;}
}
async function fulfill(fields){
  if(fields.payment_status!=='Completed'||fields.test_ipn==='1')return {ok:true};
  const code=fields.invoice,tx=fields.txn_id;
  if(!/^ART-\d{8}-[A-Z0-9]+$/.test(code||'')||!tx||tx.length>180)throw Error('invalid_payment');
  if(!/^\d+\.\d{2}$/.test(fields.mc_gross||''))throw Error('invalid_amount');
  let copied;
  await transaction(async conn=>{
    const [rows]=await conn.execute('SELECT *,CASE WHEN hold_expires_at>UTC_TIMESTAMP() THEN 1 ELSE 0 END AS hold_alive FROM bookings WHERE public_id=? FOR UPDATE',[code]);
    if(!rows.length)throw Error('booking_not_found');
    const b=rows[0],m=typeof b.metadata==='string'?JSON.parse(b.metadata):b.metadata||{};
    const amount=Math.round(Number(fields.mc_gross)*100);
    if(!m.paypal_amount||Number(m.paypal_amount)!==amount||fields.mc_currency!=='EUR'||String(fields.receiver_email||'').toLowerCase()!==String(m.paypal_receiver).toLowerCase()||fields.custom!==code)throw Error('payment_mismatch');
    const [previous]=await conn.execute("SELECT id FROM payments WHERE provider='paypal' AND provider_reference=?",[tx]);
    if(previous.length)return;
    const accepted=b.status==='HOLD'&&Number(b.hold_alive)===1;
    await conn.execute("INSERT INTO payments (booking_id,provider,provider_reference,amount,currency,status,payload) VALUES (?,'paypal',?,?,'EUR',?,?)",[b.id,tx,amount/100,accepted?'paid':'paid_review',JSON.stringify({txn_id:tx,invoice:code})]);
    if(accepted){
      await conn.execute("UPDATE bookings SET status='PAGATO',hold_expires_at=NULL WHERE id=?",[b.id]);
      copied={data:{Evento:m.evento_richiesto,Nome:b.first_name,Cognome:b.last_name,Email:b.email,Telefono:b.phone,Privacy:!!b.privacy_accepted},booking:{id:code,stato:'PAGATO',posti:b.seats,pagamento:'PayPal (online)',importo:(amount/100).toFixed(2)}};
    }
  });
  if(copied){const job=copyAfterResponse(copied.data,copied.booking);if(job)await job;}
  return {ok:true};
}
module.exports={checkout,fulfill};
