const E=require('./env.js');
// 在 node 直接跑索引程序
const fs=require('fs'),path=require('path'),A=require('assert');const V=E.tmp+'/vault',D=E.tmp+'/kbdata';for(const d of [V,D]){fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true})}
const w=(p,t)=>{fs.mkdirSync(path.dirname(V+'/'+p),{recursive:true});fs.writeFileSync(V+'/'+p,t)};
w('Notes/散熱片報價討論.md','---\ncategories:\n  - "[[Meetings]]"\ndate: 2026-12-20\npeople: [[王小明]]\ntags: [採購]\n---\n與供應商討論散熱片報價，交期三週。見 [[台中出差]]。\n');
w('Notes/台中出差.md','---\ncategories: ["[[Trips]]"]\ndate: 2026-12-22\n---\n高鐵票已訂，週三出發。 #行程/國內\n');
w('Notes/保密協議.md','NDA 等對方法務簽名。#法務\n');w('Daily/2026-12-25.md','# 聖誕\n- 週末去爬山，天氣很好\n'+'長文字測試。'.repeat(300));w('Daily/2024-W15.md','---\ntags: weekly\naliases: ["週記十五"]\n---\n整理倉庫\n\n![[Daily.base]]\n');w('Notes/壞的.md','---\nfoo: [a\n---\n內文');
w('Templates/Meeting Template.md','x');w('.obsidian/a.md','x');w('Categories/Meetings.md','x');
let on;const wait={};let st=[],n=0;process.parentPort={on:(e,f)=>on=f,postMessage:m=>m.ev?st.push(m):(wait[m.id](m))};const call=(op,args)=>new Promise((ok,no)=>{const id=++n;wait[id]=m=>m.err?no(Error(op+m.err)):ok(m.ok);on({data:{id,op,args}})});
require(E.app+'/kb-worker.js');const sleep=m=>new Promise(r=>setTimeout(r,m));const ready=async()=>{for(let i=0;i<100;i++){const s=await call('status');if(s.ready)return s;if(s.modelError)throw Error(s.modelError);await sleep(100)}throw Error('timeout')};
(async()=>{const R=E.app;let t=Date.now();await call('open',{dir:V,dataDir:D,appRoot:R});await sleep(200);let s=await ready();console.log(s,Date.now()-t,'ms');A.equal(s.notes,6);
let l=await call('list',{});console.log(l.cats,l.tags,l.none,l.rows.map(r=>r.title+r.date));A.equal((await call('list',{cat:'Trips'})).total,1);A.equal((await call('list',{cat:'\0'})).total,3);A.equal((await call('list',{cat:'Daily'})).total,1);A.equal(await call('resolve',{name:'週記十五'}),'Daily/2024-W15.md');A(!/base/.test((await call('note',{rel:'Daily/2024-W15.md'})).body));A.equal((await call('list',{tag:'行程'})).total,1);
for(const q of ['散熱材料的價格','保密合約','搭車去外地','報價','戶外運動'])console.log(q,(await call('search',{q})).rows.map(r=>r.title+':'+r.why+':'+r.snip.slice(0,14)).join(' | '));
let x=await call('note',{rel:'Notes/台中出差.md'});A.equal(x.back[0].title,'散熱片報價討論');console.log(x.props,(await call('note',{rel:'Notes/散熱片報價討論.md'})).props,x.related.map(r=>r.title+r.score.toFixed(2)));A.equal(await call('resolve',{name:'x/台中出差#a'}),'Notes/台中出差.md');
w('Notes/新筆記.md','咖啡豆烘焙筆記');fs.unlinkSync(V+'/Notes/保密協議.md');await sleep(2200);s=await ready();A.equal(s.notes,6);A.equal((await call('search',{q:'手沖飲品'})).rows[0]?.title,'新筆記');
await sleep(300);const k=fs.readdirSync(D+'/kb')[0];console.log(fs.readdirSync(D+'/kb/'+k));t=Date.now();await call('open',{dir:V,dataDir:D,appRoot:R});await sleep(100);await ready();console.log('reopen',Date.now()-t);fs.rmSync(V,{recursive:true});await call('rescan');await sleep(300);console.log((await call('status')).error);process.exit()})().catch(e=>{console.error(e);process.exit(1)})
