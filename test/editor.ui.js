const E=require('./env.js');
const {_electron}=require('playwright-core');const fs=require('fs');const A=require('assert');
const S=E.app;const D=E.tmp+'/ud2',O=E.tmp+'/opened2';
fs.rmSync(D,{recursive:true,force:true});fs.rmSync(O,{force:true});fs.mkdirSync(D,{recursive:true});
fs.writeFileSync(E.tmp+'/open2','#!/bin/bash\nprintf "%s\\n" "$*" >> '+O+'\ncase "$*" in *FAIL*) echo boom >&2; exit 1;; esac\n',{mode:0o755});
// 1.0.0 的草稿與外觀要能沿用
fs.writeFileSync(D+'/draft.json',JSON.stringify({text:'## 12/31\n\n- 安排樣品，下週一要用\n- '}));fs.writeFileSync(D+'/look.json',JSON.stringify({size:16,theme:'櫻粉',custom:null}));
fs.writeFileSync(D+'/config.json',JSON.stringify({vault:'',brief:{start:'<!-- brief:demo:start',end:'<!-- brief:demo:end'}}));const launch=()=>_electron.launch({executablePath:E.electron,args:['--no-sandbox',S],env:{SORTED_MD_PLATFORM:'darwin',...process.env,SORTED_MD_OPEN:E.tmp+'/open2',SORTED_MD_GAP:'10',SORTED_MD_DATA:D,TZ:'Asia/Taipei'}});
const op=()=>fs.existsSync(O)?fs.readFileSync(O,'utf8').split('\n').filter(l=>l.includes('sorted://')):[];
(async()=>{let a=await launch(),p=await a.firstWindow();const errs=[];p.on('pageerror',e=>errs.push(e.stack));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
await p.waitForTimeout(900);const V=()=>p.evaluate(()=>ed.value),T=s=>p.textContent(s);const K=p.keyboard;
const load=t=>p.evaluate(t=>{ed.load(t);changed();ed.focus();ed.caret(t.length)},t);const menu=async()=>{await p.waitForSelector('.md-slash li');await p.waitForTimeout(150)},eq=async(w,n)=>{let v=await V();for(let i=0;v!==w&&i<60;i++){await p.waitForTimeout(50);v=await V()}A.equal(v,w,n+' → '+JSON.stringify(v));console.log('ok',n)};
const cmd=id=>a.evaluate(({BrowserWindow},id)=>BrowserWindow.getAllWindows()[0].webContents.send('cmd',id),id);
await eq('## 12/31\n\n- 安排樣品，下週一要用\n- ','舊草稿');A.match(await p.evaluate(()=>JSON.stringify(look)),/櫻粉/);A.equal(await T('#go'),'匯出 1 筆');
const iso=n=>p.evaluate(n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)},n);const t1=await iso(1);
await load('');await K.type('/');await menu();A.equal(await p.locator('.md-slash li').count(),14);await K.type('明天');await menu();await K.press('Enter');await eq(`# ${t1}\n- `,'/明天');
await K.type('寫報告 /tag');await menu();await K.press('Enter');await K.type('工作');await eq(`# ${t1}\n- 寫報告 #工作`,'/tag');
await K.type(' /時長');await menu();await K.press('Enter');await K.type('45');await eq(`# ${t1}\n- 寫報告 #工作 45m`,'/時長');
await K.press('End');await K.press('Enter');await K.type('開會 ／event');await menu();await K.press('Enter');await K.type(' /time');await menu();await K.press('Enter');await K.type('14:00');A.match(await V(),/- \[活動\] 14:00 開會 *$/);console.log('ok 全形／活動+時間');
await p.evaluate(()=>{ed.focus();ed.caret(ed.value.length)});await K.press('Enter');await K.type('主');await K.press('Enter');await K.press('Tab');await K.type('子');await K.press('Enter');await K.press('Enter');await K.press('Enter');
A(/\n- 主\n  - 子\n$/.test(await V()),JSON.stringify(await V()));console.log('ok 縮排/Enter 退出');
await load('- a\n  - b');await K.press('Home');await K.press('Backspace');await eq('- a\n- b','Backspace 退縮排');await K.press('Backspace');await eq('- a\nb','Backspace 變文字');await cmd('undo');await cmd('undo');await p.waitForTimeout(100);await eq('- a\n  - b','還原');
await load('- a\n- b');await K.press('Home');await K.press('ArrowLeft');await K.type('1');await K.press('Delete');await eq('- a1b','左移與向前刪除');await load('');await K.type('[] 待辦');await eq('- [ ] 待辦','[] 快捷');await p.click('.md-todo');await eq('- [x] 待辦','勾選');A.equal(await T('#go'),'匯出');await p.click('.md-done');await eq('- [ ] 待辦','取消勾選');
// 拖曳
const drag=async(f,t,low)=>{await p.waitForTimeout(120);const g=i=>p.locator('.md-grips .cm-gutterElement').filter({has:p.locator('.md-grip')}).nth(i).boundingBox();const x=await g(f),y=await g(t);await p.mouse.move(x.x+8,x.y+10);await p.mouse.down();await p.mouse.move(x.x+20,x.y+16);await p.mouse.move(y.x+30,y.y+(low?y.height-3:3),{steps:4});if(process.env.SHOT){await p.screenshot({path:E.tmp+'/drag.png'});delete process.env.SHOT}await p.mouse.up()};
await load('- a\n  - a1\n- b\n- c');await drag(0,3,true);await eq('- b\n- c\n- a\n  - a1','拖曳含子項目往下');await drag(2,0,false);await eq('- a\n  - a1\n- b\n- c','往上');await drag(1,3,true);await eq('- a\n- b\n- c\n- a1','子項目拖到最外層'.replace('拖','拖'));
await load('# 1/5\n- x\n\n# 1/6\n- y');await drag(2,0,false);await eq('# 1/6\n- y\n# 1/5\n- x\n','標題整段');
await load('- a\n- b');await p.locator('.md-grip').nth(0).click();await p.waitForTimeout(100);await p.click('.md-menu button:has-text("複製")');await eq('- a\n- a\n- b','選單複製');await p.locator('.md-grip').nth(0).click();await p.click('.md-menu button:has-text("刪除")');await eq('- a\n- b','選單刪除');
// 輸入法組字
const c=await p.context().newCDPSession(p);await load('- ');for(const s of ['ㄇ','ㄇㄞ','買'])await c.send('Input.imeSetComposition',{text:s,selectionStart:s.length,selectionEnd:s.length});await c.send('Input.insertText',{text:'買'});await c.send('Input.imeSetComposition',{text:'ㄋ',selectionStart:1,selectionEnd:1});await c.send('Input.insertText',{text:'牛奶 #家'});await p.waitForTimeout(150);await eq('- 買牛奶 #家','輸入法');A.equal(await p.locator('.md-t-tag').count(),1);
// 月曆、時鐘、原始碼
await load('- z');await p.evaluate(()=>goDay('2027-03-05'));await K.type('新');await eq('- z\n\n# 2027-03-05\n- 新','月曆');await p.click('#raw');A.equal(await p.locator('.md-box').count(),0);await p.click('#raw');A.equal(await p.locator('.md-box').count(),2);
await p.click('#go');await p.waitForTimeout(500);A.equal(op().length,2);A.equal(await T('#msg'),'已送出 2 筆到 Sorted³');
await load('- ok1\n- FAIL\n- ok2');await K.press('Control+Enter');await cmd('import');await p.waitForTimeout(500);A.match(await T('#msg'),/送出 1 筆後中斷/);await eq('- ok1\n- FAIL\n- ok2','匯入不改內容');
await load(`# ${t1}\n\n## 工作\n- [ ] 09:00-10:30 寫季度報告 #專注 !10\n- [x] 11:00 回覆客戶信件 30m\n- [活動] 14:00-15:00 產品會議 地點:會議室A\n\n## 個人\n- 買牛奶 @採買\n- 19:00 整理行李 1h\n  - 護照，這是一個很長很長的項目用來確認換行之後會不會對齊第一行的文字開頭位置\n  - 充電器\n`);await p.evaluate(()=>document.querySelector('.cm-scroller').scrollTop=0);
await p.hover('.md-item');await p.screenshot({path:E.tmp+'/n1.png'});await K.type('- /');await p.waitForTimeout(300);await p.screenshot({path:E.tmp+'/n2.png'});
await p.waitForTimeout(500);const last=await V();await a.close();A.equal(JSON.parse(fs.readFileSync(D+'/pages.json')).pages[0].text,last);console.log('errs',errs);if(errs.length)process.exit(1)})().catch(e=>{console.error(e.message);process.exit(1)})
