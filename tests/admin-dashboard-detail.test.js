const assert=require('node:assert/strict');
const Module=require('node:module');
const original=Module._load;
let queries=[],rows=[],authError=null;
Module._load=function(id,parent,...rest){
 if(parent?.filename.endsWith('/api/admin-dashboard.js')){
  if(id==='../lib/db')return{query:async(sql,params)=>{queries.push({sql,params});return rows.shift()||[]}};
  if(id==='../lib/authorization')return{requireUser:async(req,roles)=>{assert.deepEqual(roles,['admin','staff']);if(authError)throw Error(authError)},authErrorStatus:()=>403};
  if(id==='../lib/security')return{rateLimit:()=>({ok:true}),applyRateLimitHeaders(){},rejectRateLimited(){},sameOrigin:()=>true,setSecurityHeaders(res){res.setHeader('Cache-Control','no-store')}};
 }
 return original.call(this,id,parent,...rest);
};
const handler=require('../api/admin-dashboard');Module._load=original;
async function run(query={}){let result;const res={setHeader(){},status(code){this.code=code;return this},json(body){result={status:this.code,body};return result}};await handler({method:'GET',query},res);return result}
(async()=>{
 authError='permesso_insufficiente';assert.equal((await run({event:'shortyou'})).status,403);assert.equal(queries.length,0);
 authError='google_login_required';assert.equal((await run({event:'shortyou'})).status,401);assert.equal(queries.length,0);authError=null;
 assert.equal((await run({event:"x' OR 1=1"})).status,400);assert.equal(queries.length,0);
 assert.equal((await run({event:'shortyou',cursor:'-1'})).status,400);assert.equal(queries.length,0);
 rows=[[]];assert.equal((await run({event:'missing'})).status,404);
 rows=[[{id:10,slug:'shortyou',title:'Shortyou'}],[]];assert.deepEqual((await run({event:'shortyou'})).body.bookings,[]);
 rows=[[{id:10,slug:'shortyou',title:'Shortyou'}],Array.from({length:101},(_,i)=>({id:i+1,public_id:'ART-TEST-'+i,first_name:'Mario',last_name:'Rossi',email:'test@example.com',phone:'123',seats:2,status:i===0?'ANNULLATO':'RISERVATO',metadata:{secret:'not exposed'}}))];
 let page=await run({event:'shortyou'});assert.equal(page.body.bookings.length,100);assert.equal(page.body.nextCursor,'100');assert.equal(page.body.bookings[0].status,'ANNULLATO');assert.equal(page.body.bookings[0].firstName,'Mario');assert.equal(page.body.bookings[0].seats,2);assert.equal(page.body.bookings[0].metadata,undefined);
 rows=[[{id:10,slug:'shortyou',title:'Shortyou'}],[{id:101,public_id:'ART-LAST',status:'PAGATO',seats:1}]];
 page=await run({event:'shortyou',cursor:'100'});assert.equal(page.body.nextCursor,null);assert.deepEqual(queries.at(-1).params,[10,'100']);assert.match(queries.at(-1).sql,/b.event_id=\? AND b.id>\?/);
 console.log('8 verifiche superate: permessi, login, input, isolamento evento, storico, campi e paginazione.');
})().catch(e=>{console.error(e);process.exit(1)});
