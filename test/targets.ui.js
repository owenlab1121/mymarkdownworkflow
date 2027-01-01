const E=require('./env.js');
// 匯出目的地：以假的 osascript 在 node 執行 reminders.jxa，模擬「提醒事項」
const {_electron}=require('playwright-core'),fs=require('fs'),A=require('assert');
const S=E.app,D=E.tmp+'/ud6',DB=E.tmp+'/rem.json',F=E.tmp+'/osa.js';
fs.rmSync(D,{recursive:true,force:true});fs.mkdirSync(D,{recursive:true});fs.writeFileSync(D+'/config.json',JSON.stringify({vault:''}));
const L=new Date(),p2=n=>String(n).padStart(2,'0'),iso=n=>{const d=new Date(L.getFullYear(),L.getMonth(),L.getDate()+n);return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`};
const T1=iso(1),key=JSON.stringify({title:'舊的',type:'task'})+'#1';fs.writeFileSync(D+'/imported.json',JSON.stringify({[key]:1}));
fs.writeFileSync(DB,JSON.stringify({deny:false,lists:['提醒事項','工作'],items:[{list:'提醒事項',name:'回覆 客戶',body:'原有備註',due:new Date(T1+'T09:00').getTime()},{list:'提醒事項',name:'買牛奶',due:new Date(iso(5)+'T00:00').getTime()},{list:'提醒事項',name:'整理行李',done:true}]}));
fs.writeFileSync(F,`#!${process.execPath}
const fs=require('fs'),DB='${DB}',db=JSON.parse(fs.readFileSync(DB));const save=()=>fs.writeFileSync(DB,JSON.stringify(db));console.log=s=>process.stderr.write(s+'\\n');
if(process.argv[2]!=='-l'||process.argv[4]!=='-e')process.exit(9);
globalThis.Application=()=>{if(db.deny){const e=Error('Not authorized to send Apple events to Reminders.');e.errorNumber=-1743;throw e}
const D=x=>x==null?null:new Date(x),open=()=>db.items.filter(i=>!i.done),lists={name:()=>[...db.lists],push:l=>{db.lists.push(l.name);save()},byName:n=>({reminders:{push:r=>{const i={list:n,name:r.p.name,body:r.p.body,due:+(r.p.dueDate||r.p.alldayDueDate)||null,allday:!!r.p.alldayDueDate,remind:r.p.remindMeDate?+r.p.remindMeDate:null};if(i.remind&&i.remind!==i.due)i.due=i.remind;db.items.push(i);r.i=i;save()}}})};
return {reminders:{whose:()=>({name:()=>open().map(i=>i.name),dueDate:()=>open().map(i=>D(i.due))})},lists,defaultList:lists.byName('提醒事項'),List:p=>p,Reminder:p=>{const r={p};const g=()=>D(r.i.due);return new Proxy(r,{get:(t,k)=>k==='dueDate'?g:t[k],set:(t,k,v)=>{if(k==='dueDate'){t.i.due=+v;save()}else t[k]=v;return true}})}}};
(0,eval)(process.argv[5]+';run')([process.argv[6]]);
`,{mode:0o755});
const db=()=>JSON.parse(fs.readFileSync(DB)),by=n=>db().items.filter(i=>i.name===n);
const launch=()=>_electron.launch({executablePath:E.electron,args:['--no-sandbox',S],env:{SORTED_MD_PLATFORM:'darwin',...process.env,SORTED_MD_OPEN:'/bin/true',SORTED_MD_GAP:'5',SORTED_MD_OSASCRIPT:F,SORTED_MD_DATA:D,SORTED_MD_OLD:E.tmp+'/none'}});
(async()=>{let a=await launch(),p=await a.firstWindow();const errs=[];p.on('pageerror',e=>errs.push(e.stack));await p.waitForTimeout(900);const T=s=>p.textContent(s);
const load=t=>p.evaluate(t=>{ed.load(t);changed()},t),go=async()=>{await p.click('#go');await p.waitForFunction(()=>!busy&&$('msg').textContent&&!/正在送出/.test($('msg').textContent));return T('#msg')};
await load('- 舊的\n');A.equal(await T('#go'),'匯出');await p.selectOption('#dest','reminders');A.equal(await T('#go'),'匯出 1 筆');console.log('ok 各目的地分開記錄');
await load(`# ${T1}\n\n## 工作\n- 09:00-10:30 寫報告 #專注 !10\n- 回覆 客戶\n- 11:00 不吵我 !無 !鎖定\n- [x] 做完了\n- [活動] 14:00-15:00 會議 地點:會議室A\n\n## 新清單\n- 買牛奶\n- 整理行李\n\n# 雜事\n- 沒日期`);
A(!/鎖定/.test(await T('#list')));A.equal(await T('#go'),'匯出 7 筆');A.equal(await go(),'已送出 6 筆到 Apple 提醒事項，1 筆原本就有，沒有重複建立');
const t=s=>new Date(T1+'T'+s).getTime(),w=by('寫報告')[0];A.deepEqual([w.list,w.due,w.remind,w.body],['工作',t('09:00'),t('08:50'),'時間：09:00–10:30\n#專注']);
const q=by('不吵我')[0];A.deepEqual([q.due,q.remind],[t('11:00'),null]);A.equal(by('會議')[0].body,'時間：14:00–15:00\n地點：會議室A');A.equal(by('會議')[0].remind,t('14:00'));
A.deepEqual(by('買牛奶').map(i=>[i.list,i.allday||false]),[['提醒事項',false],['新清單',true]]);A.equal(by('整理行李').length,2);A.equal(by('沒日期')[0].due,null);A.equal(db().lists.filter(x=>x==='新清單').length,1);A.equal(by('回覆 客戶').length,1);A.equal(by('回覆 客戶')[0].body,'原有備註');A.equal(by('做完了').length,0);console.log('ok 日期、提醒、備註、清單、不重複');
A.equal(await T('#go'),'匯出');await p.locator('.row',{hasText:'寫報告'}).locator('button').click();await p.waitForTimeout(700);A.equal(by('寫報告').length,2);console.log('ok 再送一次');
await p.screenshot({path:E.tmp+'/r1.png'});
fs.writeFileSync(DB,JSON.stringify({...db(),deny:true}));await load('- 新的\n');A.match(await go(),/送出 0 筆後中斷：macOS 不允許控制/);A.equal(await T('#go'),'匯出 1 筆');fs.writeFileSync(DB,JSON.stringify({...db(),deny:false}));A.equal(await go(),'已送出 1 筆到 Apple 提醒事項');console.log('ok 沒有權限');
await p.waitForTimeout(500);await a.close();a=await launch();p=await a.firstWindow();await p.waitForTimeout(900);A.equal(await p.inputValue('#dest'),'reminders');A.equal(await p.textContent('#go'),'匯出');await p.selectOption('#dest','sorted');A.equal(await p.textContent('#go'),'匯出 1 筆');await a.close();console.log('ok 記住目的地');console.log('errs',errs);if(errs.length)process.exit(1)})().catch(e=>{console.error(e.message);process.exit(1)});
