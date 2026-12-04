const {query,transaction}=require('./db');
const store=require('./booking-store');
const {copyAfterResponse}=require('./sheet-copy');
function configured(){return !!(process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_WEBHOOK_SECRET&&process.env.ARTYOU_PAYMENT_ORIGIN);}
function client(){const Stripe=require('stripe');return new Stripe(process.env.STRIPE_SECRET_KEY||"sk_webhook_verification_only",{apiVersion:'2026-08-26.dahlia',timeout:15000,maxNetworkRetries:1});}
async function checkout(data){
  if(!configured())return {ok:false,errore:'carta_non_configurata'};
  const target=await store.resolveTarget(null,data.Evento);
  const price=Number(target&&target.date&&target.date.price_override!=null?target.date.price_override:target&&target.event.price);
  // Packages with multiple resources require a dedicated server price catalog.
  if(!target||!Number.isFinite(price)||price<=0||data.Scelte||data.Risorse)return {ok:false,errore:'prezzo_carta_non_configurato'};
  const cents=Math.round(price*100);
  const booking=await store.createBooking({...data,Pagamento:'Stripe (carta)'},{holdMinutes:35});
  if(!booking.ok)return booking;
  try{
    const origin=new URL(process.env.ARTYOU_PAYMENT_ORIGIN);
    if(origin.protocol!=='https:')throw Error('invalid_origin');
    const session=await client().checkout.sessions.create({mode:'payment',integration_identifier:'artyou_card_qmrvjkpx',
      client_reference_id:booking.id,metadata:{booking_code:booking.id},customer_email:data.Email,
      line_items:[{price_data:{currency:'eur',unit_amount:cents,product_data:{name:target.event.title}},quantity:booking.posti}],
      expires_at:Math.floor(Date.now()/1000)+31*60,
      success_url:origin.origin+'/pagamento-carta.html?session_id={CHECKOUT_SESSION_ID}',cancel_url:origin.origin+'/pagamento-carta.html?cancelled=1'
    },{idempotencyKey:'artyou-checkout-'+booking.id});
    await query("UPDATE bookings SET metadata=JSON_SET(COALESCE(metadata,JSON_OBJECT()),'$.stripe_session',?,'$.stripe_amount',?) WHERE public_id=?",[session.id,cents*booking.posti,booking.id]);
    return {...booking,ok:true,paymentUrl:session.url,storage:'mysql',persistenceConfirmed:true};
  }catch(e){await store.setBookingStatus(booking.id,'ANNULLATO');throw e;}
}
async function fulfill(session){
  if(session.payment_status!=='paid')return {ok:true};
  const code=session.metadata&&session.metadata.booking_code;
  if(!code)return {ok:true};
  let copied;
  await transaction(async conn=>{
    const [rows]=await conn.execute('SELECT *,CASE WHEN hold_expires_at>UTC_TIMESTAMP() THEN 1 ELSE 0 END AS hold_alive FROM bookings WHERE public_id=? FOR UPDATE',[code]);
    if(!rows.length)throw Error('booking_not_found');
    const b=rows[0],m=typeof b.metadata==='string'?JSON.parse(b.metadata):b.metadata||{};
    if(m.stripe_session!==session.id||Number(m.stripe_amount)!==session.amount_total||session.currency!=='eur')throw Error('payment_mismatch');
    const [previous]=await conn.execute("SELECT id FROM payments WHERE provider='stripe' AND provider_reference=?",[session.id]);
    if(previous.length)return;
    // A late payment after cancellation/expiry must be reviewed; never reclaim seats.
    const accepted=(b.status==='HOLD'&&Number(b.hold_alive)===1)||b.status==='PAGATO';
    await conn.execute("INSERT INTO payments (booking_id,provider,provider_reference,amount,currency,status,payload) VALUES (?,'stripe',?,?,'EUR',?,?)",[b.id,session.id,session.amount_total/100,accepted?'paid':'paid_review',JSON.stringify({session:session.id,payment_intent:session.payment_intent,livemode:session.livemode===true})]);
    if(accepted){
      await conn.execute("UPDATE bookings SET status='PAGATO',hold_expires_at=NULL WHERE id=?",[b.id]);
      copied={data:{Evento:m.evento_richiesto,Nome:b.first_name,Cognome:b.last_name,Email:b.email,Telefono:b.phone,Privacy:!!b.privacy_accepted},booking:{id:code,stato:'PAGATO',posti:b.seats,pagamento:'Stripe (carta)',importo:(session.amount_total/100).toFixed(2)}};
    }
  });
  if(copied){const job=copyAfterResponse(copied.data,copied.booking);if(job)await job;}
  return {ok:true};
}
module.exports={configured,client,checkout,fulfill};
