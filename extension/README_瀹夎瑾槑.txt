Märke · Kindleanteckningar 0.18.1
=================================

名稱說明：
瑞典語「märke」是「記號／標誌／品牌」的意思；「bokmärke」是「書籤」。
採用 Märke 作為擴充功能顯示名稱。Marke 主程式、JSON 檔名與匯入資料格式維持原樣。

安裝（Chrome / Edge）：
1. 解壓 ZIP。
2. 進入 chrome://extensions 或 edge://extensions。
3. 開啟「開發人員模式」。
4. 點「載入未封裝項目」，選取解壓後的 extension 資料夾（裡面必須有 manifest.json）。
5. 如果你已安裝舊版的未封裝擴充功能，可以先備份原資料夾，再覆蓋檔案並在擴充功能頁按「重新載入」。
6. 開啟你所用地區的 Amazon Notebook 並登入，例如日本 https://read.amazon.co.jp/notebook、美國 https://read.amazon.com/notebook，
   再點工具列的綠色小貓圖示，點「開啟匯出面板」。
   英國、加拿大、澳洲、印度、西班牙、德國、義大利、法國的 Notebook 也能用。

本次修改：
- 統一 16 / 32 / 48 / 128 px 綠底白線小貓圖示。
- 將擴充功能名稱改成瑞典語風格：Märke · Kindleanteckningar。
- 重做工具列 popup 視覺設計與 Amazon 頁面內匯出面板：都有小貓標誌。
- 匯出目前這本、匯出整個書庫、下載 JSON 的程式流程保持原樣；沒有新增帳號存取權限。
- 只為 Amazon Notebook 頁面增加單個圖示的 web_accessible_resources 讀取許可，讓匯出面板可以顯示圖示。

重要：
擴充功能不能直接安裝 ZIP；必須先解壓，再載入 extension 資料夾。
JSON 只保存在使用者電腦；請妥善保管私人筆記。
