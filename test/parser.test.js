const E=require('./env.js');
const {parse,parseDate}=require(E.app+'/parser.js');const A=require('assert');
const now=new Date(2026,11,31,9,40);// 週四
const p=s=>parse(s,now), q=s=>p(s).items[0].params;
const D={今天:'2026-12-31',明天:'2027-01-01',週四:'2026-12-31',週五:'2027-01-01',週三:'2027-01-06',下週一:'2027-01-04',下週日:'2027-01-10','12/31':'2026-12-31','1/5':'2027-01-05','2/29':'2028-02-29','2/30':false,'2027年1月5日':'2027-01-05',Tomorrow:'2027-01-01',constructor:null};
for(const k in D)A.strictEqual(parseDate(k,now),D[k],k);
A.deepEqual(q('# 明天\n## 工作\n- [ ] 09:00-10:30 寫報告 #a #b !10 !鎖定'),{title:'寫報告',type:'task',date:'2027-01-01 09:00',duration:'90',earlyAlert:'10',list:'工作',tags:'a,b',lock:'true'});
A.deepEqual(q('- [活動] 明天 14:00 會議 1h30m @"My Cal" 地點:會議室A'),{title:'會議',type:'event',date:'2027-01-01 14:00',duration:'90',calendar:'My Cal',location:'會議室A'});
A.equal(q('- 檢討 今天 進度').title,'檢討 今天 進度');
A.equal(q('- 23:00-01:00 x').duration,'120');A.equal(q('- 10:00 x').date,'2026-12-31 10:00');
A.deepEqual(q('- 買牛奶'),{title:'買牛奶',type:'task'});
A.deepEqual(q('- 1.5小時 x 12/31'),{title:'x',type:'task',date:'2026-12-31',duration:'90'});
let r=p('# 明天\n## A\n- 19:00 行李\n  - 護照\n    - 影本\n- 別的\n# 1/5\n- z\n說明文字');
A.deepEqual(r.items.map(i=>[i.label,i.params.date,i.params.list]),[['行李','2027-01-01 19:00','A'],['行李：護照','2027-01-01','A'],['行李：護照：影本','2027-01-01','A'],['別的','2027-01-01','A'],['z','2027-01-05',undefined]]);
A.equal(r.notes.length,1);A(p('- 25:00 x').items[0].errors.length);A(p('- [活動] x').items[0].errors.length);A(p('# 2/30\n- x').items[0].errors.length);
A(p('- [x] a\n  - b').items.every(i=>i.done));r=p('- a\n- a');A.notEqual(r.items[0].key,r.items[1].key);
A.equal(q('- **重點** `x`').title,'重點 x');console.log('parser ok');
