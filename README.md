# Märke · 書痕

Märke（瑞典語「記號」，中文名「書痕」）是一個整理 Kindle 書摘與筆記的 Windows 桌面軟體，由 [Halvskugga Bokförlag](https://www.halvskugga.se/) 免費開源提供。

*Märke is a free, open-source Windows app for collecting and organising your Kindle highlights and notes.*

## 能做什麼

**匯入書摘**

- **新版 Kindle**：2026 年中以後的韌體不再寫入 `My Clippings.txt`，書痕改讀 Kindle 的新資料庫 `ksdk_annotation_v1.db`。可以用 USB／MTP 直接連線，也可以選一份複製到電腦的資料庫檔。用 Calibre 傳進 Kindle 的無 DRM MOBI 或 AZW3 書，會從原書取回書摘原文。
- **舊版 Kindle**：匯入 `My Clippings.txt`，或 Knotes 匯出的 TXT／HTML／JSON。
- **Amazon 商店書**：搭配書痕的瀏覽器擴充功能，從 Amazon 官方 Notebook 頁面匯出 JSON 再匯入。支援日本、美國、英國、德國等地區的 Notebook。
- 每次匯入都先預覽，經你確認後才寫入；重複的書摘會略過，你手動改過的筆記不會被覆蓋。

**整理與分享**

- 書架、標籤、收藏夾與多種排序方式
- 自動補封面：Kindle 封面快取、Google Books／Open Library、Amazon 商品編號
- 書摘分享卡與海報，附 QR code
- 介面語言：繁體中文、English、日本語、Svenska

**備份與匯出**

- 本機自動保留最近 24 份書庫快照，也可以隨時下載完整 JSON
- 手動備份到 Google Drive（App 專用的隱藏資料夾）或 OneDrive（App 專用資料夾）
- 單向匯出到 Notion

書痕不會、也不需要破解任何 DRM。

## 安裝

到 [Releases](../../releases) 下載最新的 `Marke-Setup-版本號.exe`，執行後照指示安裝。系統需求是 Windows 10／11（64 位元）。

目前安裝檔還沒有程式碼簽章，Windows 可能會跳出「Windows 已保護您的電腦」。這時按「其他資訊」→「仍要執行」即可。

### 瀏覽器擴充功能（匯出 Amazon Notebook）

在 Amazon 買的電子書，書摘要從 Amazon 官方的 Notebook 頁面取得。擴充功能的原始碼在 [`extension`](extension) 資料夾。

1. 到 [Releases](../../releases) 下載 `Marke-Extension-版本號.zip` 並解壓。
2. 在 Chrome 打開 `chrome://extensions`，Edge 則是 `edge://extensions`，開啟「開發人員模式」。
3. 按「載入未封裝項目」，選擇解壓後的 `extension` 資料夾（裡面要有 `manifest.json`）。
4. 登入你所在地區的 Notebook，例如 [日本](https://read.amazon.co.jp/notebook)、[美國](https://read.amazon.com/notebook)。按工具列的小貓圖示匯出 JSON，再到書痕「偏好設定 → 匯入」匯入。

支援日本、美國、英國、加拿大、澳洲、印度、德國、法國、義大利、西班牙的 Notebook。擴充功能只讀取 Notebook 頁面，JSON 只存在你的電腦。

## 資料存在哪裡

書庫只存在你自己的電腦：`%APPDATA%\Marke`。解除安裝時不會刪除這個資料夾。

用 USB 連線 Kindle 時，有畫線的原書副本會存在同一個資料夾裡的 `kindle-book-cache`，讓之後連線不必重新複製；書從 Kindle 刪除後，副本也會跟著刪除。

只有在你主動按下雲端備份、Notion 匯出或線上補封面時，資料才會傳到對應的服務。

## 從原始碼執行與打包

需要 [Node.js](https://nodejs.org/) 22 以上。

```bash
npm install          # 或雙擊 01_安裝依賴.bat
npm start            # 或雙擊 02_啟動軟體.bat
npm test
npm run dist:win     # 或雙擊 03_製作安裝檔.bat，安裝檔會出現在 dist/
```

推送 `v` 開頭的標籤（例如 `v0.18.0`）時，GitHub Actions 會自動打包安裝檔，並建立一個草稿 Release。

### 發行者 OAuth 設定

`reader_oauth_config.js` 裡的用戶端 ID 預設是空白的。發行者要讓讀者能直接用 Google 登入，有兩種做法：

- **自己在電腦上打包**：把 `reader_oauth_config.local.example.js` 複製成 `reader_oauth_config.local.js`，填入自己的 Google「桌面應用程式」用戶端。這個檔案已列在 `.gitignore` 裡，不會被提交。
- **用 GitHub Actions 打包**：在 repo 的 Settings → Secrets 設定 `MARKE_GOOGLE_CLIENT_ID`、`MARKE_GOOGLE_CLIENT_SECRET`，需要的話再加 `MARKE_ONEDRIVE_CLIENT_ID`。

Fork 本專案的人請使用自己的 OAuth 用戶端。

## 授權

程式碼以 [MIT License](LICENSE) 授權。

`assets/` 裡的貓插畫與圖示是 Halvskugga 委託繪製的作品，不在 MIT 授權範圍內，詳見 [assets/NOTICE.md](assets/NOTICE.md)。重新打包或發行衍生版本時，請換成你有權使用的圖示。
