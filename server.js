const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {Pool}=require('pg');
const PASS=process.env.APP_PASSWORD,URL_=process.env.DATABASE_URL;
if(!PASS||!URL_){console.error('Set APP_PASSWORD and DATABASE_URL');process.exit(1)}
const db=new Pool({connectionString:URL_,ssl:process.env.DB_CA?{ca:process.env.DB_CA}:{rejectUnauthorized:false}});
const T={
 shops:['name','cat','owner','phone','area','address','lat','lng','flag'],
 visits:['shop','at','outcome','note'],
 orders:['shop','at','delivery','status','discount','fee','items'],
 payments:['ord','at','amount'],
 expenses:['at','amount','note'],
 products:['name','price','cost','part','stamp','best'],
 quotes:['at','text'],
 photos:['data'],
 shopitems:['shop','at','kind','part','stamp','name','qty','buy','sell','note','photos'],
 sourcing:['key','source','sprice','ssell','sqty','note'],
 settings:['name','phone','address','target','footer','logo','minprofit','daily']};
const num=['lat','lng','discount','fee','amount','target','minprofit','daily','price','cost','qty','buy','sell','sprice','ssell','sqty'],int=['shop','ord'];
const type=c=>num.includes(c)?'double precision':int.includes(c)?'integer':'text';
async function init(){for(const [t,c] of Object.entries(T)){
 await db.query(`CREATE TABLE IF NOT EXISTS ${t}(id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,${c.map(x=>x+' '+type(x))})`);
 for(const x of c)await db.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS ${x} ${type(x)}`);
 await db.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`)}}
const FALLBACK='Small steady steps build a strong business.\nAsk every shop one clear question: what will run out first?\nShow the customer what they save in time and returns.';
let pending;
async function quote(){
 const d=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Dhaka'});
 const old=(await db.query('SELECT text FROM quotes WHERE at=$1 LIMIT 1',[d])).rows[0];if(old)return old.text;
 const id=(await db.query('INSERT INTO quotes(at,text) VALUES($1,$2) RETURNING id',[d,FALLBACK])).rows[0].id;
 if(!process.env.AI_API_KEY)return FALLBACK;
 try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+(process.env.AI_MODEL||'gemini-3.8-flash')+':generateContent',{method:'POST',signal:AbortSignal.timeout(20000),headers:{'content-type':'application/json','x-goog-api-key':process.env.AI_API_KEY},
  body:JSON.stringify({contents:[{parts:[{text:'For an auto parts field seller, write exactly 3 short plain lines, under 15 words each, no labels: an original motivational line, a tip to sell more, an honest tip to convince a shop owner.'}]}]})});
  if(!r.ok)throw Error('AI '+r.status);const text=(await r.json()).candidates[0].content.parts.map(p=>p.text||'').join('').trim();
  if(!text)return FALLBACK;await db.query('UPDATE quotes SET text=$1 WHERE id=$2',[text,id]);return text
 }catch(e){console.error(e.message);return FALLBACK}}
const FILES={'/manifest.json':'application/manifest+json','/sw.js':'text/javascript','/icon.svg':'image/svg+xml','/icon-192.png':'image/png','/icon-512.png':'image/png'};
const hash=s=>crypto.createHash('sha256').update(s).digest();
const app=http.createServer(async(req,res)=>{
 const send=(code,body,type='application/json')=>{res.writeHead(code,{'Content-Type':type});res.end(body)};
 if(req.url==='/api/health')return send(200,'{"ok":true}');
 if(Object.hasOwn(FILES,req.url))return send(200,fs.readFileSync(path.join(__dirname,'public',req.url)),FILES[req.url]);
 const given=Buffer.from((req.headers.authorization||'').slice(6),'base64').toString().split(':').slice(1).join(':');
 if(!crypto.timingSafeEqual(hash(given),hash(PASS))){res.writeHead(401,{'WWW-Authenticate':'Basic realm="FieldFlow"'});return res.end('Login required')}
 if(req.method==='GET'&&req.url==='/')return send(200,fs.readFileSync(path.join(__dirname,'public/index.html')),'text/html; charset=utf-8');
 if(req.method==='GET'&&req.url==='/api/quote'){try{pending=pending||quote().finally(()=>pending=null);return send(200,JSON.stringify({text:await pending}))}catch(e){console.error(e.message);return send(500,'{}')}}
 const pic=req.method==='GET'&&req.url.match(/^\/photo\/(\d{1,9})$/);
 if(pic){try{const row=(await db.query('SELECT data FROM photos WHERE id=$1',[pic[1]])).rows[0];return row?send(200,Buffer.from(row.data.split(',')[1]||'','base64'),'image/jpeg'):send(404,'{}')}catch(e){console.error(e.message);return send(500,'{}')}}
 if(req.method==='GET'&&req.url==='/api/data'){try{const out={};for(const t in T)if(t!=='photos')out[t]=(await db.query(`SELECT * FROM ${t} ORDER BY id`)).rows;out.mapsKey=process.env.GOOGLE_MAPS_KEY||'';return send(200,JSON.stringify(out))}catch(e){console.error(e);return send(500,'{}')}}
 if(req.method==='POST'&&req.url==='/api/brief'&&String(req.headers['content-type']).startsWith('application/json')){
  let q='';for await(const d of req){q+=d;if(q.length>2e4)return send(413,'{}')}
  if(!process.env.AI_API_KEY)return send(200,JSON.stringify({text:''}));
  try{const model=process.env.AI_MODEL||'gemini-3.8-flash';
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',signal:AbortSignal.timeout(30000),headers:{'content-type':'application/json','x-goog-api-key':process.env.AI_API_KEY},
   body:JSON.stringify({systemInstruction:{parts:[{text:'You coach an auto parts field seller in Dhaka. From the facts, write a short plain-text plan for today: who to visit, what to offer, money to collect. Simple English. Use only the facts. Each visit should earn the break-even profit.'}]},contents:[{role:'user',parts:[{text:JSON.parse(q).facts}]}]})});
   if(!r.ok)throw Error('AI '+r.status);const j=await r.json();return send(200,JSON.stringify({text:(j.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('')}))}
  catch(e){console.error(e.message);return send(502,'{}')}}
 if(req.method==='POST'&&req.url==='/api/bulk'&&String(req.headers['content-type']).startsWith('application/json')){
  let c;try{let q='';for await(const d of req){q+=d;if(q.length>2e6)throw Error('too big')}
   const {rows=[],remove=[],removeItems=[]}=JSON.parse(q);c=await db.connect();await c.query('BEGIN');
   if(remove.length)await c.query('DELETE FROM products WHERE id=ANY($1::int[])',[remove]);
   if(removeItems.length)await c.query('DELETE FROM shopitems WHERE id=ANY($1::int[])',[removeItems]);
   for(const r of rows){const cols=T.products.filter(k=>k in r),v=cols.map(k=>r[k]===''&&type(k)!=='text'?null:r[k]);
    if(r.id)await c.query(`UPDATE products SET ${cols.map((k,i)=>k+'=$'+(i+1))} WHERE id=$${cols.length+1}`,[...v,r.id]);
    else await c.query(`INSERT INTO products(${cols}) VALUES(${cols.map((k,i)=>'$'+(i+1))})`,v)}
   await c.query('COMMIT');return send(200,'{}')
  }catch(e){console.error(e.message);if(c)await c.query('ROLLBACK');return send(400,'{}')}finally{c?.release()}}
 const t=req.url.split('/')[2];
 if(req.method!=='POST'||!Object.hasOwn(T,t)||!String(req.headers['content-type']).startsWith('application/json'))return send(404,'{}');
 let raw='';
 req.on('data',d=>{raw+=d;if(raw.length>2e6)req.destroy()});
 req.on('end',async()=>{try{
  const b=JSON.parse(raw),cols=T[t].filter(c=>c in b),vals=cols.map(c=>b[c]===''&&type(c)!=='text'?null:b[c]);
  if(!cols.length)throw Error('empty');
  if(b.id)await db.query(`UPDATE ${t} SET ${cols.map((c,i)=>c+'=$'+(i+1))} WHERE id=$${cols.length+1}`,[...vals,b.id]);
  else b.id=(await db.query(`INSERT INTO ${t}(${cols}) VALUES(${cols.map((c,i)=>'$'+(i+1))}) RETURNING id`,vals)).rows[0].id;
  send(200,JSON.stringify({id:b.id}));
 }catch(e){send(400,JSON.stringify({error:e.message}))}});
});
init().then(()=>app.listen(process.env.PORT||3000,()=>console.log('FieldFlow running'))).catch(e=>{console.error(e);process.exit(1)});
