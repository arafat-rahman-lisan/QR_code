// Bound to the PRIVATE Google spreadsheet. Configure VOLUNTEER_PIN in Script Properties.
const PROP=PropertiesService.getScriptProperties();
function setup(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();
 if(!ss)throw Error('Open this script from the participant spreadsheet.');
 const s=ss.getSheetByName('Participants');
 if(!s)throw Error('Rename the roster tab to Participants.');
 const h=s.getRange(1,1,1,5).getDisplayValues()[0];
 if(h[0]!=='Student ID'||h[1]!=='Name'||h[2]!=='Email')throw Error('Expected Student ID, Name, Email in A:C.');
 if((h[3]&&h[3]!=='Serial')||(h[4]&&h[4]!=='Arrival Time'))throw Error('D/E must be empty or existing attendance columns.');
 s.getRange(1,4,1,2).setValues([['Serial','Arrival Time']]);
 PROP.setProperty('SPREADSHEET_ID',ss.getId());
 if(!/^\d{3}$/.test(PROP.getProperty('VOLUNTEER_PIN')||''))throw Error('Set VOLUNTEER_PIN in Project Settings > Script properties first.');
}
function normId(v){const t=String(v??'').replace(/[\s-]/g,'');return /^\d{8}$/.test(t)?t:'';}
function normName(v){return String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();}
function json(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function fail(error,code){return {ok:false,error,code};}
function doGet(){return json({ok:true,service:'Quiz Mania Gate'});}
function sheet(){return SpreadsheetApp.openById(PROP.getProperty('SPREADSHEET_ID')).getSheetByName('Participants');}
function eligible(s){const n=s.getLastRow();if(n<2)return [];const rows=s.getRange(2,1,n-1,5).getDisplayValues();const seen=new Set();return rows.flatMap((r,i)=>{const id=normId(r[0]);if(!id||!normName(r[1])||seen.has(id))return [];seen.add(id);return [{row:i+2,id,name:r[1].trim(),serial:Number(r[3])||null}];});}
function locked(fn){const l=LockService.getScriptLock();if(!l.tryLock(25000))return fail('Busy. Please submit again.','BUSY');try{return fn();}finally{l.releaseLock();}}
function doPost(e){
 try{
 const raw=e.postData.contents;if(raw.length>4096)return json(fail('Invalid request'));
 const d=JSON.parse(raw);if(!d||typeof d!=='object')return json(fail('Invalid request'));
 const cache=CacheService.getScriptCache();
 if(d.action==='login')return json(locked(()=>{
   const key='login_failures',n=Number(cache.get(key)||0);
   if(n>=8)return fail('Too many attempts. Try in 60 seconds.','LIMIT');
   const pin=PROP.getProperty('VOLUNTEER_PIN');
   if(!pin||!/^\d{3}$/.test(pin))return fail('Organizer setup required.');
   if(typeof d.pin!=='string'||d.pin!==pin){cache.put(key,String(n+1),60);return fail('Incorrect access code.','AUTH');}
   cache.remove(key);const token=Utilities.getUuid()+Utilities.getUuid();cache.put('session:'+token,'1',21600);return {ok:true,token};
 }));
 if(d.action==='checkin')return json(locked(()=>{
   const id=normId(d.id),name=normName(d.name);
   if(!id||!name||name.length>150)return {ok:true,valid:false};
   const s=sheet(),r=eligible(s),x=r.find(v=>v.id===id&&normName(v.name)===name);
   if(!x)return {ok:true,valid:false};
   if(x.serial)return {ok:true,valid:true,already:true,serial:x.serial};
   const n=s.getLastRow();const existing=n>1?s.getRange(2,4,n-1,1).getValues().flat():[];
   const serial=Math.max(0,...existing.map(v=>Number(v)||0))+1;
   s.getRange(x.row,4,1,2).setValues([[serial,new Date()]]);SpreadsheetApp.flush();
   return {ok:true,valid:true,serial};
 }));
 if(typeof d.token!=='string'||d.token.length!==72||!cache.get('session:'+d.token))return json(fail('Volunteer session expired. Log in again.','AUTH'));
 if(d.action==='logout'){cache.remove('session:'+d.token);return json({ok:true});}
 if(d.action==='roster'){
   const rows=eligible(sheet()).sort((a,b)=>(a.serial||Infinity)-(b.serial||Infinity)||a.name.localeCompare(b.name)).map(x=>({name:x.name,id:'••-•••'+x.id.slice(5,7)+'-'+x.id.slice(7),serial:x.serial}));
   return json({ok:true,rows});
 }
 return json(fail('Unknown action'));
 }catch(err){return json(fail('Server error. Contact organizer.'));}
}
