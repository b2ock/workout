const SHEET_ID="1a-ZnExkpPkUmD5mp_oDjUeQ8JZmlO75_dLb6b6iSFlY";
function json(data){return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return json({app:"Crux",status:"online",version:"1.1"});}
function setup(){const p=PropertiesService.getScriptProperties();if(!p.getProperty("API_KEY"))p.setProperty("API_KEY",Utilities.getUuid()+Utilities.getUuid());}
function rows(db,name){const a=db.getSheetByName(name).getDataRange().getValues(),h=a.shift();return a.filter(r=>r[0]!=="").map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])));}
function clean(v){return typeof v==="string"&&/^[=+\-@]/.test(v)?"'"+v:v;}
function append(db,name,records){const s=db.getSheetByName(name),h=s.getRange(1,1,1,s.getLastColumn()).getValues()[0],existing=new Set(rows(db,name).map(r=>String(r[h[0]]))),fresh=records.filter(r=>{if(existing.has(r[h[0]]))return false;existing.add(r[h[0]]);return true;});if(fresh.length)s.getRange(s.getLastRow()+1,1,fresh.length,h.length).setValues(fresh.map(r=>h.map(k=>clean(r[k]??""))));}
function doPost(e){let lock;try{const b=JSON.parse(e.postData.contents),k=PropertiesService.getScriptProperties().getProperty("API_KEY");if(!k||b.key!==k)return json({success:false,error:"Unauthorized"});const db=SpreadsheetApp.openById(SHEET_ID),allowed=["Workouts","Exercises","Strength Logs","Climbing Logs","Recovery Logs","Hangboard Logs","Timer Presets","Progression"];
if(b.action==="read"&&allowed.includes(b.sheet))return json({success:true,records:rows(db,b.sheet)});
if(b.action==="snapshot")return json({success:true,tables:Object.fromEntries(allowed.map(n=>[n,rows(db,n)]))});
if(b.action!=="log")return json({success:false,error:"Invalid action"});
const l=b.log;if(!l||typeof l.id!=="string"||!/^[a-zA-Z0-9-]{1,80}$/.test(l.id)||!Number.isFinite(Date.parse(l.date)))throw Error("Invalid log");
const base={workout_id:l.workout_id||"",timestamp:new Date(l.date).toISOString(),source:"app"},n=(v,min,max)=>{if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Invalid number");return v;},str=v=>String(v??"").slice(0,4000);
let name,records;
if(l.type==="Climbing"){name="Climbing Logs";records=[{...base,log_id:l.id,type:str(l.kind),duration_minutes:l.historical&&l.duration==null?'':n(l.duration,1,1440),rpe:l.historical&&l.rpe==null?'':n(l.rpe,1,10),finger_discomfort:l.historical&&l.pain==null?'':n(l.pain,0,10),finger_stiffness:l.historical&&l.stiffness==null?'':n(l.stiffness,0,10),notes:str(l.notes)}];}
else if(l.type==="Strength"){name="Strength Logs";if(!Array.isArray(l.exercises)||!l.exercises.length||l.exercises.length>50)throw Error("Invalid exercises");records=l.exercises.flatMap((x,i)=>{if(!Array.isArray(x.sets)||!x.sets.length||x.sets.length>50)throw Error("Invalid sets");return x.sets.map((s,j)=>({...base,log_id:l.id+"-"+i+"-"+j,exercise_id:str(x.exercise_id),exercise_name:str(x.name),set_number:j+1,weight_lb:n(s.weight,0,3000),reps:n(s.reps,1,1000)}));});}
else if(l.type==="Hangboard"){name="Hangboard Logs";const p=l.protocol;records=[{...base,log_id:l.id,exercise_id:str(l.exercise_id),hang_seconds:n(p.on,1,300),rest_seconds:n(p.off,1,300),reps:n(p.reps,1,50),sets:n(p.sets,1,30),between_sets_seconds:n(p.between,1,900),notes:str(l.notes)}];}
else throw Error("Invalid type");
lock=LockService.getScriptLock();lock.waitLock(10000);append(db,name,records);append(db,"Progression",[{event_id:l.id,timestamp:base.timestamp,workout_id:base.workout_id,skill:l.type,xp:25,source:"app"}]);SpreadsheetApp.flush();return json({success:true});
}catch(err){return json({success:false,error:"Request failed"});}finally{if(lock&&lock.hasLock())lock.releaseLock();}}
