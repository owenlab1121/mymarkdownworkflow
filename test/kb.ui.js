const E=require('./env.js');
const {_electron}=require('playwright-core');const fs=require('fs'),path=require('path'),A=require('assert');
const S=E.app,D=E.tmp+'/ud5',O=E.tmp+'/old5',V=E.tmp+'/v5';for(const d of [D,O,V])fs.rmSync(d,{recursive:true,force:true});for(const d of [O,V])fs.mkdirSync(d,{recursive:true});
const w=(p,t)=>{fs.mkdirSync(path.dirname(V+'/'+p),{recursive:true});fs.writeFileSync(V+'/'+p,t)},rd=p=>fs.readFileSync(V+'/'+p,'utf8');
w('Notes/散熱片報價討論.md','---\ncategories:\n  - "[[Meetings]]"\ndate: 2026-12-20\npeople:\n  - "[[王小明]]"\ntags: [採購]\n---\n## 結論\n與供應商討論散熱片報價，交期三週。見 [[台中出差]]。\n\n```\ncode <b>\n```\n- [ ] 回覆報價\n');
w('Notes/台中出差.md','---\ncategories: ["[[Trips]]"]\ndate: 2026-12-22\n---\n高鐵票已訂，週三出發。 #行程\n');w('Notes/保密協議.md','NDA 等對方法務簽名。\n');w('Categories/Meetings.md','x');
for(let i=0;i<30;i++)w(`Daily/2026-11-${String(i+1).padStart(2,'0')}.md`,`---\ncategories: ["[[Daily]]"]\n---\n- 例行事項 ${i}\n`);
fs.writeFileSync(O+'/pages.json',JSON.stringify({pages:[{id:'a1',title:'草稿',text:'# 1/5\n- 已送出的事\n'},{id:'a2',title:'出差/計畫',text:'- 訂車票\n'}],active:'a2'}));fs.writeFileSync(O+'/imported.json',JSON.stringify({x:1}));fs.writeFileSync(O+'/look.json',JSON.stringify({size:16,theme:'櫻粉',custom:null}));
fs.mkdirSync(D,{recursive:true});fs.writeFileSync(D+'/config.json',JSON.stringify({vault:''}));const launch=()=>_electron.launch({executablePath:E.electron,args:['--no-sandbox',S],env:{SORTED_MD_PLATFORM:'darwin',...process.env,SORTED_MD_OPEN:E.open,SORTED_MD_GAP:'10',SORTED_MD_DATA:D,SORTED_MD_OLD:O,SORTED_MD_BRIEF:'/nope',TZ:'Asia/Taipei'}});
(async()=>{let a=await launch(),p=await a.firstWindow();const errs=[];const wt=()=>{p.on('pageerror',e=>errs.push(e.stack));p.on('console',m=>m.type()=='error'&&errs.push(m.text()))};wt();await p.waitForTimeout(1000);
const T=s=>p.textContent(s),VV=()=>p.evaluate(()=>ed.value),W=n=>p.waitForTimeout(n||250),ok=n=>console.log('ok',n);
A.equal(await p.inputValue('#title'),'出差/計畫');A.equal(await p.evaluate(()=>look.theme),'櫻粉');A.equal(JSON.parse(fs.readFileSync(D+'/imported.json')).x,1);A(fs.existsSync(O+'/pages.json'));A.equal(await p.title(),'我的工作流');ok('改名後沿用舊資料');
await p.click('#tabKb');await W();A.match(await T('#kMsg'),/還沒有選擇知識庫/);
await a.evaluate(({dialog},v)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[v]})},V);await p.click('#kPick');
for(let i=0;i<60&&!/^35 則筆記$/.test(await T('#kStat'));i++)await W(200);A.equal(await T('#kStat'),'35 則筆記');ok('選擇知識庫並建好索引');
A.match(rd('Notes/草稿.md'),/^---\ncategories:\n  - "\[\[Workflows\]\]"\ncreated: [\d-]+\n---\n\n# 1\/5\n- 已送出的事\n$/);A(fs.existsSync(V+'/Notes/出差 計畫.md'));A(fs.readdirSync(D).some(f=>/^pages-backup/.test(f)));ok('頁面寫進 vault');
A.match(await T('#kSide'),/Daily30/);await p.click('#kSide button:has-text("Meetings")');await W();A.equal(await p.locator('.kt tbody tr').count(),1);await p.click('#kSide button:has-text("全部")');await W();await p.click('.kt th button:has-text("標題")');await W();ok('分類與排序');await p.screenshot({path:E.tmp+'/k1.png'});
await p.fill('#kq','導熱材料的價格');await W(700);A.match(await T('.hit >> nth=0'),/散熱片報價討論.*語意相近/);ok('語意搜尋');await p.click('.hit >> nth=0');await W(300);let n=await T('#kNote');A.match(n,/王小明/);A.match(n,/code <b>/);await p.screenshot({path:E.tmp+'/k2.png'});
await p.click('#kNote .nbody .wiki');await W(300);A.match(await T('#kNote h2'),/台中出差/);A.match(await T('#kNote'),/連到這裡的筆記散熱片報價討論/);ok('雙向連結');await p.fill('#kq','');await W(500);
// 編輯頁 <-> vault
await p.click('#tabEdit');await p.evaluate(()=>{ed.focus();ed.caret(ed.value.length);ed.insert('- 帶護照')});await W(700);A.match(rd('Notes/出差 計畫.md'),/- 訂車票\n- 帶護照$/);
fs.writeFileSync(V+'/Notes/出差 計畫.md',rd('Notes/出差 計畫.md').replace('created:','status: open\ncreated:')+'\n- Obsidian 加的');await p.evaluate(()=>dispatchEvent(new Event('focus')));await W();A.match(await VV(),/Obsidian 加的$/);await p.evaluate(()=>{ed.caret(ed.value.length);ed.insert('！')});await W(700);A.match(rd('Notes/出差 計畫.md'),/status: open[\s\S]*加的！$/);ok('Obsidian 改的會更新，屬性保留');
fs.writeFileSync(V+'/Notes/出差 計畫.md',rd('Notes/出差 計畫.md')+'\n衝突版');await p.evaluate(()=>{ed.insert('我的版')});await W(700);A.match(rd('Notes/出差 計畫.md'),/我的版$/);const c=fs.readdirSync(V+'/Notes').find(f=>/Obsidian 版本/.test(f));A.match(rd('Notes/'+c),/衝突版$/);ok('兩邊同時改，兩版都留');
await p.fill('#title','東京');await W(700);A(fs.existsSync(V+'/Notes/東京.md')&&!fs.existsSync(V+'/Notes/出差 計畫.md'));await p.hover('.pg >> nth=0');await p.click('.px >> nth=0');await W();A(fs.existsSync(V+'/.trash/草稿.md'));await p.click('#toast button');await W(500);A.match(rd('Notes/草稿.md'),/已送出的事/);ok('改名、刪除、復原');
const last=await VV();await a.close();fs.renameSync(V,V+'x');a=await launch();p=await a.firstWindow();wt();await W(900);A.equal(await VV(),last);A.match(await T('#msg'),/暫時只存在這台電腦/);await p.evaluate(()=>{ed.caret(ed.value.length);ed.insert('離線改')});await W(700);await a.close();fs.renameSync(V+'x',V);
a=await launch();p=await a.firstWindow();wt();await W(900);A.match(await VV(),/離線改$/);A.match(rd('Notes/草稿.md'),/離線改$/);ok('vault 不在時照常編輯，接回後寫入');await a.close();console.log('errs',errs);if(errs.length)process.exit(1)})().catch(e=>{console.error(e.message);process.exit(1)})
