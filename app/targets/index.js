// 匯出目的地。要加新的軟體：在這個資料夾新增一個檔案，再放進下面的清單。
// 每個目的地：{ id, name, platforms（可用的系統）, hint, file（已送出紀錄的檔名）, unsupported（不支援的欄位）, send(items, ctx) }
// items 是 [{ key, params, force }]，params 欄位見 parser.js；每送出一筆就呼叫 ctx.sent(key)，原本就有的呼叫 ctx.exists(key)。
// 要存檔時用 ctx.save(檔名, 內容)；needsDate 表示沒有日期的項目不能匯出。
// 出錯就丟出 Error，訊息直接顯示給使用者；已回報的項目不會重送。
const os = process.env.SORTED_MD_PLATFORM || process.platform; // 測試時可替換
module.exports = [require('./sorted.js'), require('./reminders.js'), require('./ics.js')].filter(t => t.platforms.includes(os));
