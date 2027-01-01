const E=require('./env.js');
// Windows 的行為（在任何系統上模擬）：只有 .ics 匯出、按鍵名稱、選擇簡報資料夾
const {_electron}=require('playwright-core'),fs=require('fs'),A=require('assert');
const S=E.app,D=E.tmp+'/ud7',OUT=E.tmp+'/out.ics',B=E.tmp+'/brief7';
for(const d of [D,B])fs.rmSync(d,{recursive:true,force:true});fs.rmSync(OUT,{force:true});fs.mkdirSync(D,{recursive:true});fs.mkdirSync(B,{recursive:true});fs.writeFileSync(D+'/config.json',JSON.stringify({vault:'',brief:{dir:'',start:'<!-- brief:demo:start',end:'<!-- brief:demo:end'}}));
(async()=>{const a=await _electron.launch({executablePath:E.electron,args:['--no-sandbox',S],env:{...process.env,SORTED_MD_PLATFORM:'win32',SORTED_MD_SAVE:OUT,SORTED_MD_DATA:D,SORTED_MD_OLD:E.tmp+'/none',TZ:'Asia/Taipei'}}),p=await a.firstWindow();const errs=[];p.on('pageerror',e=>errs.push(e.stack));await p.waitForTimeout(1000);
const T=s=>p.textContent(s),load=t=>p.evaluate(t=>{ed.load(t);changed()},t),go=async()=>{await p.click('#go');await p.waitForFunction(()=>!busy);return T('#msg')};
A.deepEqual(await p.locator('#dest option').allTextContents(),['行事曆檔（.ics）']);A.equal(await p.getAttribute('#newPage','title'),'新頁面 Ctrl+N');A(!/[⌘⌥⇧]/.test(await p.content()));A.equal(await p.locator('p.mac').getAttribute('hidden'),'');console.log('ok 目的地與按鍵');
await load('# 2027-03-05\n## 工作\n- 09:00-10:30 寫報告, 第一版; 草稿 #專注 !10\n- 23:45 跨日 30m !無\n- 買牛奶\n- [活動] 14:00 會議 地點:會議室A\n- '+'很長的標題'.repeat(12)+'\n\n# 雜事\n- 沒日期');
A.equal(await T('#go'),'匯出 5 筆');A.match(await T('#list'),/沒有日期，無法匯出/);A.equal(await go(),'已送出 5 筆到 行事曆檔（.ics）');A.equal(await T('#go'),'匯出');
const s=fs.readFileSync(OUT,'utf8');A(s.split('\r\n').every(l=>Buffer.byteLength(l)<=75));const u=s.replace(/\r\n /g,'');
for(const x of ['DTSTART:20270305T090000\r\nDTEND:20270305T103000\r\nSUMMARY:寫報告\\, 第一版\\; 草稿\r\n','TRIGGER:-PT10M','DTSTART:20270305T234500\r\nDTEND:20270306T001500','DTSTART;VALUE=DATE:20270305\r\nDTEND;VALUE=DATE:20270306\r\nSUMMARY:買牛奶','LOCATION:會議室A','很長的標題'.repeat(12)])A(u.includes(x),x);A.equal(u.split('BEGIN:VALARM').length,3);A(!u.includes('沒日期'));console.log('ok ics');
await p.click('#tabBrief');await p.waitForTimeout(300);A.match(await T('#bMsg'),/還沒設定/);const k=await p.evaluate(()=>iso(new Date()).replace(/-/g,''));fs.writeFileSync(`${B}/${k}.md`,'x\n<!-- brief:demo:start -->\n### 今日\n- 喝水\n<!-- brief:demo:end -->\n');
await a.evaluate(({dialog},d)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[d]})},B);await p.click('#bPick');await p.waitForTimeout(500);A.match(await T('#bBody'),/喝水/);A(await p.locator('#bPick').isHidden());const c=JSON.parse(fs.readFileSync(D+'/config.json'));A.equal(c.brief.dir,B);A.equal(c.brief.start,'<!-- brief:demo:start');console.log('ok 簡報資料夾');
await p.click('#tabEdit');await p.screenshot({path:E.tmp+'/w1.png'});await a.close();console.log('errs',errs);if(errs.length)process.exit(1)})().catch(e=>{console.error(e.message);process.exit(1)});
