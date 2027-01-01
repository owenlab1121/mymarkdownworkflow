const E=require('./env.js');
const {_electron}=require('playwright-core');const fs=require('fs');const A=require('assert');
const S=E.app,D=E.tmp+'/ud4',B=E.tmp+'/cal';for(const d of [D,B]){fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true})}
const iso=n=>{const d=new Date(Date.now()+8*36e5+n*864e5);return d.toISOString().slice(0,10)},f=n=>B+'/'+iso(n).replace(/-/g,'')+'.md';
const mk=(n,b)=>fs.writeFileSync(f(n),`私人日記不該出現\n<!-- brief:demo:start -->\n## 📧 信箱簡報 ${iso(n)}\n**涵蓋**：昨天 → 今天\n\n> 🔴 **注意。** 兩行\n> 第二行\n\n### 今天的判斷\n\n先說結論，\`script.py\` 正常，見 [文件](https://example.com/a)。<img src=x onerror=alert(1)>\n\n### 今日提醒事項（3 件）\n\n* [ ] !!! 回覆供應商報價 #採購 #急件\n* [ ] !! 確認 **樣品** 出貨日 #樣品\n* [x] 簽核完成 @done(2027-01-01 18:11)\n  - 子項說明\n\n| 時間 | 事項 |\n|---|---|\n| 09:30 | 會議 |\n${b||''}\n<!-- brief:demo:end -->\n後面的私人內容`);
mk(-1);mk(-3);fs.writeFileSync(f(-2),'只有日記');fs.writeFileSync(f(-5),'<!-- brief:demo:start -->\n寫到一半');fs.writeFileSync(B+'/.'+f(-4).split('/').pop()+'.icloud','');
fs.writeFileSync(D+'/draft.json',JSON.stringify({text:'# 今天\n- 舊草稿'}));fs.writeFileSync(D+'/imported.json','{}');
fs.writeFileSync(D+'/config.json',JSON.stringify({vault:'',brief:{start:'<!-- brief:demo:start',end:'<!-- brief:demo:end'}}));const launch=e=>_electron.launch({executablePath:E.electron,args:['--no-sandbox',S],env:{SORTED_MD_PLATFORM:'darwin',...process.env,SORTED_MD_OPEN:E.open,SORTED_MD_GAP:'10',SORTED_MD_DATA:D,SORTED_MD_BRIEF:B,TZ:'Asia/Taipei',...e}});
(async()=>{let a=await launch(),p=await a.firstWindow();const errs=[];const w=()=>{p.on('pageerror',e=>errs.push(e.stack));p.on('console',m=>m.type()=='error'&&errs.push(m.text()))};w();await p.waitForTimeout(900);
const T=s=>p.textContent(s),V=()=>p.evaluate(()=>ed.value),W=n=>p.waitForTimeout(n||200),ok=n=>console.log('ok',n);
A.equal(await p.inputValue('#title'),'草稿');A.match(await V(),/舊草稿/);ok('舊草稿變第一頁');
await p.click('#tabBrief');await W(300);A.match(await T('#bMsg'),/還沒寫入，先顯示最近/);A.match(await T('#bDate'),new RegExp(iso(-1)));let b=await T('#bBody');A(!/私人/.test(b));A(/<img src=x/.test(b));A.equal(await p.locator('#bBody img').count(),0);ok('顯示最近一份，不露出日記');
A.equal(await p.locator('#bBody .md-todo').count(),2);A.equal(await p.locator('#bBody .md-done').count(),1);A.equal(await p.locator('#bBody table tr').count(),2);A.equal(await p.locator('#bBody blockquote').count(),1);
await p.click('.bi button >> nth=0');await W();let v=await V();A.match(v,/# 今天\n- 舊草稿\n- 回覆供應商報價 #採購 #急件$/);A(await p.isDisabled('.bi button >> nth=0'));A.equal(await p.isHidden('#viewEdit'),true);ok('加入頁面');await p.screenshot({path:E.tmp+'/b1.png'});
await p.click('#bPrev');await W();A.match(await T('#bDate'),new RegExp(iso(-3)));await p.click('#bPrev');await W();A.match(await T('#bMsg'),/不完整/);await p.click('#bPrev');await W();A.match(await T('#bMsg'),/沒有更早/);ok('前一份');
for(const [n,re] of [[-2,/沒有每日簡報/],[-4,/iCloud/]]){await p.evaluate(k=>showBrief(k),iso(n));A.match(await T('#bMsg'),re)}ok('沒有／未下載');
await p.click('#bToday');await W();mk(0,'今天的');await p.evaluate(()=>dispatchEvent(new Event('focus')));await W();A.match(await T('#bDate'),new RegExp(iso(0)));A.equal(await T('#bMsg'),'');ok('今天寫入後自動換上');await p.click('#bPrev');await W();await p.click('#grid .now');await W();A.match(await T('#bDate'),new RegExp(iso(0)));ok('月曆切日期');
// 頁面
await p.click('#newPage');A(await p.isVisible('#viewEdit'));await p.keyboard.type('出差');await p.keyboard.press('Enter');await p.keyboard.type('- 訂車票');A.equal(await p.locator('.pg').count(),2);A.match(await T('#pages'),/草稿.*出差/);A.match(await T('#go'),/1 筆/);
await p.click('.pn >> nth=0');await W();A.match(await V(),/舊草稿/);await p.evaluate(()=>CMD.undo());A.match(await V(),/舊草稿/);await p.click('.pn >> nth=1');await W();A.equal(await V(),'- 訂車票');ok('新增、改名、切換');
await p.hover('.pg >> nth=1');await p.click('.px >> nth=1');await W();A.equal(await p.locator('.pg').count(),1);await p.click('#toast button');await W();A.equal(await V(),'- 訂車票');A.equal(await p.inputValue('#title'),'出差');ok('刪除與復原');
await p.hover('.pg >> nth=0');await p.click('.px >> nth=0');await p.hover('.pg >> nth=0');await p.click('.px >> nth=0');await W();A.equal(await p.locator('.pg').count(),1);A.equal(await V(),'');ok('刪光留一頁');
await p.click('#toast button');await W();await p.screenshot({path:E.tmp+'/b2.png'});await p.evaluate(()=>{ed.focus();ed.insert('新')});await a.close();
const s=JSON.parse(fs.readFileSync(D+'/pages.json'));A(fs.existsSync(D+'/draft.json'));A(!/信箱簡報/.test(JSON.stringify(s)));
a=await launch({SORTED_MD_BRIEF:'/nope'});p=await a.firstWindow();w();await W(900);A.equal(await V(),s.pages.find(x=>x.id===s.active).text);await p.click('#tabBrief');await W();A.match(await T('#bMsg'),/找不到/);ok('重開保留、資料夾不存在');await a.close();console.log('errs',errs);if(errs.length)process.exit(1)})().catch(e=>{console.error(e.message);process.exit(1)})
