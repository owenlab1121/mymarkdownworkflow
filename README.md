# 我的工作流 (myworkflow)

用 Markdown 安排行程，一鍵匯出到 [Sorted³](https://www.sortedapp.com/)、Apple 提醒事項或行事曆檔，並以語意搜尋你的 Obsidian 知識庫。

*A desktop app for macOS and Windows (Traditional Chinese UI). Plan in Markdown, export to Sorted³, Apple Reminders or an .ics file, and search an Obsidian vault with on-device semantic search.*

![編輯頁籤與匯出預覽，圖中皆為虛構資料](docs/edit.png)

![我的知識庫頁籤，圖中皆為虛構資料](docs/screenshot.png)

## 功能

- **編輯**：直接看到排版的 Markdown 編輯器，有「/」選單、勾選框、拖曳區塊和多頁面。右側即時預覽匯出結果。
- **匯出**：Mac 可選 Sorted³ 或 Apple 提醒事項，Windows 匯出成 `.ics` 行事曆檔。各目的地分開記錄，已送出的項目不會重複匯出。
- **我的知識庫**：依 `categories` 屬性和標籤瀏覽 Obsidian vault。搜尋同時比對關鍵字與語意，例如搜「保密合約」可找到只寫「NDA」的筆記。
- **每日簡報**：唯讀顯示 `YYYYMMDD.md` 日記檔中，兩個標記之間的內容。
- 頁面存成 vault 裡的 Markdown 檔，分類方式參考 [kepano-obsidian](https://github.com/kepano/kepano-obsidian)。

語意搜尋的模型和索引都在你的電腦上，筆記內容不會上傳。

## 安裝

目前沒有提供編譯好的版本，請自行建置。需要 macOS 或 Windows，以及 Node.js 22 以上。

```bash
git clone https://github.com/owenlab1121/mymarkdownworkflow.git
cd mymarkdownworkflow
npm install
npm run setup    # 下載語意模型（約 16 MB）並產生程式檔
npm start        # 直接執行
npm run pack     # 或打包成 out/ 底下的 app
```

`pack` 會打包目前的系統：Mac 預設是 Apple Silicon 版，Windows 是 x64 版。

- **Mac**：使用 ad-hoc 簽章，只適合在自己的電腦上使用。Intel Mac 請用 `ARCH=x64 npm run pack`（未測試）。
- **Windows**：沒有簽章，第一次執行會出現 SmartScreen 警告。

第一次開啟後，到「我的知識庫」按「選擇資料夾」選擇 vault。app 會在 vault 的 `Notes/` 寫入你建立的頁面；刪除的頁面會移到 vault 的 `.trash/`。建議先備份 vault。

## 語法

```markdown
# 明天

## 工作
- 09:00-10:30 寫季度報告 #專注 !10
- 11:00 回覆客戶信件 30m
- [活動] 14:00-15:00 產品會議 地點:會議室A

## 個人
- 買牛奶 @採買
- [x] 已完成的項目不會匯出
```

標題是日期時，套用到底下的項目；其他標題是清單名稱。完整語法在 app 左下角的「語法」。

### 匯出的限制

- 縮排項目會變成獨立任務「上層：項目」。
- app 只新增，不會更新已送出的項目；改過的行會視為新項目。
- **Apple 提醒事項**：標籤、時長和地點會寫在備註，`[活動]` 也會變成提醒事項，不支援 `!鎖定`。找不到同名清單時會新增。未完成的項目若同名，且日期相同或其中一邊沒有日期，就不會重複建立。第一次使用時，macOS 會詢問是否允許控制「提醒事項」。
- **行事曆檔（.ics）**：存檔後再用 Outlook、Google 日曆等軟體匯入。沒有日期的項目無法匯出，沒寫時長的算 30 分鐘，不支援 `!鎖定`。

## 設定

知識庫和每日簡報的資料夾可以在 app 裡選。其他設定寫在 `config.json`，修改後重新開啟 app：

- Mac：`~/Library/Application Support/myworkflow/config.json`
- Windows：`%APPDATA%\myworkflow\config.json`

```json
{
  "vault": "~/Documents/MyVault",
  "pagesDir": "Notes",
  "brief": {
    "dir": "~/Documents/Journal",
    "start": "<!-- brief:start",
    "end": "<!-- brief:end"
  }
}
```

不需要每日簡報時，把 `brief.dir` 留空。

## 開發

| 位置 | 內容 |
|---|---|
| `app/` | Electron 主程序與介面 |
| `app/targets/` | 匯出目的地 |
| `editor-src/` | CodeMirror 編輯器，打包成 `app/editor.js` |
| `kb-src/` | 知識庫索引與搜尋，打包成 `app/kb-worker.js` |
| `test/` | 測試，一律使用虛構資料 |

```bash
npm test         # 語法解析、索引與搜尋
npm run test:ui  # 介面測試（會開啟視窗，匯出用假指令代替）
```

每次推送都會在 GitHub Actions 的 Windows 和 macOS 上建置、打包並執行測試。Windows 上略過編輯器和提醒事項這兩組介面測試。

匯出到 Sorted³ 和提醒事項只用假指令測過，還沒有確認實際匯入的結果；`.ics` 檔只檢查過內容，還沒有實際匯入行事曆軟體。

要加新的匯出目的地，請在 `app/targets/` 新增一個檔案，並列進 `app/targets/index.js`。需要提供的欄位寫在該檔開頭。

歡迎提出 issue。回報問題時，請不要貼上私人筆記、`config.json` 或 `pages.json`。

## 授權

程式碼採用 [Apache License 2.0](LICENSE)。第三方元件見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

本專案與 Sorted³、Apple、Obsidian、NotePlan 沒有關聯，名稱與商標屬於各自的擁有者。
