'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const ROOT=__dirname,DATA=path.join(ROOT,'data'),PORT=Number(process.env.PORT||8000),PIN=process.env.VOLUNTEER_PIN||'001';
const rosterPath=path.join(DATA,'participants.json'),arrPath=path.join(DATA,'arrivals.json');
fs.mkdirSync(DATA,{recursive:true});
const normId=v=>String(v??'').replace(/[\s-]/g,'');
const normName=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
if(!fs.existsSync(rosterPath)){console.error('Missing data/participants.json. Copy it from your previous ZIP.');process.exit(1);}
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
let raw=read(rosterPath);if(!Array.isArray(raw))throw Error('participants.json must be an array');
let records=raw.map(x=>({student_id:String(x.student_id??x.id??'').trim(),name:String(x.name??'').trim(),email:String(x.email??'').trim(),serial:x.serial==null||x.serial===''?null:Number(x.serial),arrival_time:x.arrival_time??x.time??null}));
const eligible=x=>/^\d{8}$/.test(normId(x.student_id))&&!!normName(x.name);
function validate(rows){const ids=new Set(),serials=new Set();for(const x of rows){const id=normId(x.student_id);if(eligible(x)){if(ids.has(id))throw Error('Duplicate eligible ID in participants.json');ids.add(id);}if(x.serial!==null){if(!eligible(x)||!Number.isSafeInteger(x.serial)||x.serial<1||serials.has(x.serial))throw Error('Invalid or duplicate serial in participants.json');serials.add(x.serial);}}}
validate(records);
function atomic(file,content){const tmp=file+'.tmp';const fd=fs.openSync(tmp,'w');try{fs.writeFileSync(fd,content);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(tmp,file);}
function textExport(){atomic(path.join(DATA,'participants.txt'),['Student ID\tName\tEmail\tSerial\tStatus\tArrival time',...records.map(x=>[x.student_id,x.name,x.email,x.serial??'',eligible(x)?(x.serial?'Arrived':'Pending'):'Needs review',x.arrival_time??''].map(v=>String(v).replace(/[\t\r\n]/g,' ')).join('\t'))].join('\n')+'\n');}
function commit(next){validate(next);atomic(rosterPath,JSON.stringify(next.map(x=>({...x,status:eligible(x)?(x.serial?'Arrived':'Pending'):'Needs review'})),null,2)+'\n');records=next;try{textExport();}catch(e){console.error('TXT export failed; JSON is saved:',e.message);}}
if(fs.existsSync(arrPath)){const legacy=read(arrPath);if(!Array.isArray(legacy))throw Error('Invalid legacy arrivals');for(const a of legacy){const x=records.find(v=>eligible(v)&&normId(v.student_id)===normId(a.id??a.student_id));if(!x)throw Error('Legacy arrival missing from roster; reconcile before starting.');if(x.serial!==null&&x.serial!==Number(a.serial))throw Error('Conflicting old serial; reconcile before starting.');x.serial=Number(a.serial);x.arrival_time=x.arrival_time||a.time||a.arrival_time||null;}validate(records);commit(records);fs.renameSync(arrPath,arrPath+'.migrated-'+Date.now());}else commit(records);
const sessions=new Map();let failures=[];
const ok=x=>({ok:true,...x}),fail=(error,code)=>({ok:false,error,code});
function action(d){
 if(!d||typeof d!=='object'||Array.isArray(d))return fail('Invalid request');
 const now=Date.now();
 if(d.action==='login'){
  failures=failures.filter(t=>now-t<60000);
  if(failures.length>=8)return fail('Too many attempts. Try in 60 seconds.','LIMIT');
  if(typeof d.pin!=='string'||d.pin!==PIN){failures.push(now);return fail('Incorrect PIN.','AUTH');}
  failures=[];for(const [k,v] of sessions)if(v<=now)sessions.delete(k);const token=crypto.randomBytes(32).toString('hex');sessions.set(token,now+12*3600000);return ok({token});
 }
 if(d.action==='checkin'){
  const id=normId(d.id),x=records.find(v=>eligible(v)&&normId(v.student_id)===id);if(!x||typeof d.name!=='string'||normName(d.name)!==normName(x.name))return ok({valid:false});
  if(x.serial!==null)return ok({valid:true,already:true,serial:x.serial});
  const serial=records.reduce((n,a)=>Math.max(n,a.serial||0),0)+1;
  commit(records.map(v=>v===x?{...v,serial,arrival_time:new Date().toISOString()}:v));
  return ok({valid:true,serial});
 }
 if(typeof d.token!=='string'||(sessions.get(d.token)||0)<=now)return fail('Volunteer session expired. Log in again.','AUTH');
 if(d.action==='logout'){sessions.delete(d.token);return ok({});}
 if(d.action==='roster'){
  return ok({rows:records.filter(eligible).map(x=>({name:x.name,id:'••-•••'+normId(x.student_id).slice(5,7)+'-'+normId(x.student_id).slice(7),serial:x.serial})).sort((x,y)=>(x.serial||Infinity)-(y.serial||Infinity)||x.name.localeCompare(y.name))});
 }
 return fail('Unknown action');
}
const allowed={'/':'index.html','/index.html':'index.html','/volunteer.html':'volunteer.html','/leaderboard.html':'volunteer.html','/style.css':'style.css','/config.js':'config.js','/api.js':'api.js','/participant.js':'participant.js','/volunteer.js':'volunteer.js'};
const mimes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const pagesOrigin='https://arafat-rahman-lisan.github.io';
const server=http.createServer((req,res)=>{
 const origin=req.headers.origin;if(origin===pagesOrigin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 const send=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
 const p=new URL(req.url,'http://localhost').pathname;
 if(req.method==='OPTIONS'&&p==='/api'){res.writeHead(204);return res.end();}
 if(req.method==='GET'&&p==='/api')return send(200,ok({service:'quiz-mania-json',eligible:records.filter(eligible).length}));
 if(req.method==='GET'&&Object.hasOwn(allowed,p)){const f=path.join(ROOT,allowed[p]);return send(200,fs.readFileSync(f),mimes[path.extname(f)]);}
 if(req.method!=='POST'||p!=='/api')return send(404,fail('Not found'));
 let size=0,chunks=[];req.on('data',b=>{size+=b.length;if(size<=8192)chunks.push(b);});
 req.on('end',()=>{if(size>8192)return send(413,fail('Request too large'));try{return send(200,action(JSON.parse(Buffer.concat(chunks).toString('utf8'))));}catch(e){console.error('API:',e.message);return send(500,fail('Server/storage error. Retry or contact organizer.'));}});
});
server.requestTimeout=15000;server.listen(PORT,process.env.HOST||'0.0.0.0',()=>{console.log('Quiz Mania | eligible:',records.filter(eligible).length,'| arrivals:',records.filter(x=>x.serial!==null).length);console.log('Volunteer: http://localhost:'+PORT+'/volunteer.html');for(const a of Object.values(os.networkInterfaces()).flat())if(a&&a.family==='IPv4'&&!a.internal)console.log('LAN: http://'+a.address+':'+PORT+'/volunteer.html');});
