const E=require('./env.js');
// 只在 GitHub 的 macOS 機器上跑：用 EventKit 建幾筆行程，再用 app/calendar.js 讀回來比對。要先讓 osascript 取得行事曆權限
if (process.env.GITHUB_ACTIONS !== 'true' || process.platform !== 'darwin') { console.log('略過：只在 GitHub 的 macOS 執行'); process.exit(0); }
const A = require('assert'), { execFileSync } = require('child_process'), read = require(E.app + '/calendar.js');
const make = `ObjC.import('EventKit');function run(){const s=$.EKEventStore.alloc.init,d=(D,h)=>$.NSDate.dateWithTimeIntervalSince1970(new Date(2027,0,D,h).getTime()/1000);
let c=s.defaultCalendarForNewEvents;const add=(t,a,b,all,rep)=>{const e=$.EKEvent.eventWithEventStore(s);e.title=t;e.startDate=a;e.endDate=b;e.allDay=all;e.location='A 室';e.calendar=c;if(rep)e.addRecurrenceRule($.EKRecurrenceRule.alloc.initRecurrenceWithFrequencyIntervalEnd(0,1,$()));const err=Ref();if(!s.saveEventSpanCommitError(e,0,true,err))throw Error('存不進去 '+ObjC.unwrap(err[0].localizedDescription))};
add('測試會議',d(5,9),d(5,10),false);add('測試整天',d(5,0),d(5,1),true);add('每天重複',d(3,8),d(3,9),false,true);return 'ok'}`;
(async () => {
  const first = await read('2027-01-05'); console.log('權限狀態', JSON.stringify(first).slice(0, 300)); A(first.status !== undefined, first.error);
  if (first.status !== 3) { const r = await read('2027-01-05', true); console.log('要求權限後', JSON.stringify(r).slice(0, 300)); A(r.status !== undefined, r.error); if (r.status !== 3) { console.log('沒有權限，只確認了不會出錯'); process.exit(process.env.NEED_CAL ? 1 : 0); } }
  console.log(execFileSync('osascript', ['-l', 'JavaScript', '-e', make], { encoding: 'utf8' })); const r = await read('2027-01-05'); console.log(JSON.stringify(r)); const by = t => r.events.find(e => e.title === t), at = h => +new Date(2027, 0, 5, h);
  A.equal(by('測試會議').start, at(9)); A.equal(by('測試會議').end, at(10)); A.equal(by('測試會議').all, false); A.equal(by('測試會議').place, 'A 室'); A.equal(by('測試整天').all, true); A.equal(by('每天重複').start, at(8)); A.match(by('測試會議').color, /^#[0-9a-f]{6}$/); console.log('ok 讀到的行程和建立的一致');
})().catch(e => { console.error(e); process.exit(1); });
