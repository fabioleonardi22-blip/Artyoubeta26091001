const { query, transaction } = require('./db');
const { activeWhere } = require('./booking-store');

function ticket(r) {
  return {codice:r.public_id,nome:r.first_name||'',cognome:r.last_name||'',posti:Number(r.seats),evento:r.slug,titolo:r.title,
    dataEvento:r.date_label||'',oraEvento:'',stato:r.status,checkin:r.checked_in_at?new Date(r.checked_in_at).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):''};
}
async function scanner(action,code,event) {
  if(action==='stats') {
    const rows=await query(`SELECT e.slug,e.title,e.capacity,COALESCE(SUM(CASE WHEN b.checked_in_at IS NOT NULL AND ${activeWhere('b')} THEN b.seats ELSE 0 END),0) AS present FROM events e LEFT JOIN bookings b ON b.event_id=e.id WHERE e.active=1 AND (?='' OR e.slug=?) GROUP BY e.id,e.slug,e.title,e.capacity`,[event,event]);
    return {ok:true,storage:'mysql',stats:{evento:event,titolo:rows.length===1?rows[0].title:'Tutti gli eventi',presenti:rows.reduce((n,r)=>n+Number(r.present),0),capienza:rows.reduce((n,r)=>n+Number(r.capacity),0)}};
  }
  return transaction(async conn=>{
    const [rows]=await conn.execute(`SELECT b.*,e.slug,e.title,e.active AS event_active,ed.date_label,CASE WHEN b.hold_expires_at<=UTC_TIMESTAMP() THEN 1 ELSE 0 END AS expired FROM bookings b JOIN events e ON e.id=b.event_id LEFT JOIN event_dates ed ON ed.id=COALESCE(b.event_date_id,(SELECT d.id FROM event_dates d WHERE d.event_id=e.id AND d.active=1 ORDER BY d.starts_at,d.id LIMIT 1)) WHERE b.public_id=? LIMIT 1 FOR UPDATE`,[code]);
    if(!rows.length)return {ok:false,trovato:false,errore:'prenotazione_non_trovata',storage:'mysql'};
    const r=rows[0],p=ticket(r);
    if(action==='lookup')return {ok:true,trovato:true,prenotazione:p,storage:'mysql'};
    if(r.status==='ANNULLATO')return {ok:false,errore:'prenotazione_annullata',prenotazione:p};
    if(r.status==='SCADUTO'||(r.status==='HOLD'&&r.expired))return {ok:false,errore:'prenotazione_scaduta',prenotazione:p};
    if(r.checked_in_at)return {ok:false,errore:'gia_presente',prenotazione:p};
    if(!Number(r.event_active)||!['RISERVATO','PAGATO'].includes(r.status))return {ok:false,errore:r.status==='HOLD'?'pagamento_non_confermato':'ingresso_non_consentito',prenotazione:p};
    await conn.execute('UPDATE bookings SET checked_in_at=UTC_TIMESTAMP() WHERE id=? AND checked_in_at IS NULL',[r.id]);
    const [saved]=await conn.execute('SELECT checked_in_at FROM bookings WHERE id=?',[r.id]);
    p.checkin=new Date(saved[0].checked_in_at).toLocaleString('it-IT',{timeZone:'Europe/Rome'});
    return {ok:true,trovato:true,prenotazione:p,storage:'mysql'};
  });
}
module.exports={scanner,ticket};
