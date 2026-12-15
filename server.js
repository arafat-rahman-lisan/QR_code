'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const ROOT=__dirname,DATA=path.join(ROOT,'data'),PORT=Number(process.env.PORT||8000),PIN=process.env.VOLUNTEER_PIN||'001';
const rosterPath=path.join(DATA,'participants.json'),arrPath=path.join(DATA,'arrivals.json'),txtPath=path.join(DATA,'arrivals.txt');
fs.mkdirSync(DATA,{recursive:true});
const normId=v=>String(v??'').replace(/[\s-]/g,'');
const normName=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
if(!fs.existsSync(rosterPath)){console.error('Missing data/participants.json. Copy it from your previous ZIP.');process.exit(1);}
const ROSTER=new Map();
for(const x of JSON.parse(fs.readFileSync(rosterPath,'utf8'))){const id=normId(x.student_id??x.id);if(/^\d{8}$/.test(id)&&normName(x.name)&&!ROSTER.has(id))ROSTER.set(id,{id,name:String(x.name).trim()});}
let arrivals=fs.existsSync(arrPath)?JSON.parse(fs.readFileSync(arrPath,'utf8')):[];if(!Array.isArray(arrivals))throw Error('Invalid arrivals.json');
arrivals=arrivals.map(x=>({...x,id:normId(x.id??x.student_id),serial:Number(x.serial)}));
if(arrivals.some(x=>!/^\d{8}$/.test(x.id)||!Number.isSafeInteger(x.serial)||x.serial<1)||new Set(arrivals.map(x=>x.id)).size!==arrivals.length||new Set(arrivals.map(x=>x.serial)).size!==arrivals.length)throw Error('Corrupted attendance. Restore backup.');
function atomic(file,content){const tmp=file+'.tmp';const fd=fs.openSync(tmp,'w');try{fs.writeFileSync(fd,content);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(tmp,file);}
function textExport(){atomic(txtPath,['Serial\tStudent ID\tName\tArrival time',...arrivals.slice().sort((a,b)=>a.serial-b.serial).map(x=>[x.serial,x.id,String(x.name||ROSTER.get(x.id)?.name||'').replace(/[\t\r\n]/g,' '),x.time||''].join('\t'))].join('\n')+'\n');}
if(!fs.existsSync(arrPath))atomic(arrPath,'[]\n');textExport();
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
  const id=normId(d.id),x=ROSTER.get(id);if(!x||typeof d.name!=='string'||normName(d.name)!==normName(x.name))return ok({valid:false});
  const old=arrivals.find(a=>a.id===id);if(old)return ok({valid:true,already:true,serial:old.serial});
  const serial=arrivals.reduce((n,a)=>Math.max(n,a.serial),0)+1;
  const next=[...arrivals,{id,name:x.name,serial,time:new Date().toISOString()}];
  // Synchronous atomic commit in one Node process; no async gap between checking and writing.
  atomic(arrPath,JSON.stringify(next,null,2)+'\n');arrivals=next;
  try{textExport();}catch(e){console.error('TXT export failed; JSON committed:',e.message);}
  return ok({valid:true,serial});
 }
 if(typeof d.token!=='string'||(sessions.get(d.token)||0)<=now)return fail('Volunteer session expired. Log in again.','AUTH');
 if(d.action==='logout'){sessions.delete(d.token);return ok({});}
 if(d.action==='roster'){
  const a=new Map(arrivals.map(x=>[x.id,x.serial]));
  return ok({rows:[...ROSTER.values()].map(x=>({name:x.name,id:'••-•••'+x.id.slice(5,7)+'-'+x.id.slice(7),serial:a.get(x.id)||null})).sort((x,y)=>(x.serial||Infinity)-(y.serial||Infinity)||x.name.localeCompare(y.name))});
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
 if(req.method==='GET'&&p==='/api')return send(200,ok({service:'quiz-mania-json',eligible:ROSTER.size}));
 if(req.method==='GET'&&Object.hasOwn(allowed,p)){const f=path.join(ROOT,allowed[p]);return send(200,fs.readFileSync(f),mimes[path.extname(f)]);}
 if(req.method!=='POST'||p!=='/api')return send(404,fail('Not found'));
 let size=0,chunks=[];req.on('data',b=>{size+=b.length;if(size<=8192)chunks.push(b);});
 req.on('end',()=>{if(size>8192)return send(413,fail('Request too large'));try{return send(200,action(JSON.parse(Buffer.concat(chunks).toString('utf8'))));}catch(e){console.error('API:',e.message);return send(500,fail('Server/storage error. Retry or contact organizer.'));}});
});
server.requestTimeout=15000;server.listen(PORT,process.env.HOST||'0.0.0.0',()=>{console.log('Quiz Mania | eligible:',ROSTER.size,'| arrivals:',arrivals.length);console.log('Volunteer: http://localhost:'+PORT+'/volunteer.html');for(const a of Object.values(os.networkInterfaces()).flat())if(a&&a.family==='IPv4'&&!a.internal)console.log('LAN: http://'+a.address+':'+PORT+'/volunteer.html');});
