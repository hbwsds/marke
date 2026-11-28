'use strict';
/** Märke interface translations (UI only; NEVER translates books or notes). */
(function(){
const KEY='marke-ui-language-v1';
const LANGS=['zh-Hant','en','ja','sv'];
const TRANSLATIONS={
 "Notebook 地區": {"en": "Notebook region", "ja": "Notebookの地域", "sv": "Notebook-region"},
 "選你購買電子書的 Amazon 網站；在哪個網站買的書，就只會出現在那個網站的 Notebook。": {"en": "Choose the Amazon store where you buy ebooks. Books only appear in the Notebook of the store they were bought from.", "ja": "電子書籍を購入しているAmazonのサイトを選んでください。本は購入したサイトのNotebookにだけ表示されます。", "sv": "Välj den Amazon-butik där du köper e-böcker. Böcker visas bara i Notebook för butiken där de köptes."},
 "Amazon 地區": {"en": "Amazon region", "ja": "Amazonの地域", "sv": "Amazon-region"},
 "Notebook 地區已改為": {"en": "Notebook region set to", "ja": "Notebookの地域を変更しました：", "sv": "Notebook-regionen är nu"},
 "開啟 Amazon Notebook": {"en": "Open Amazon Notebook", "ja": "Amazon Notebookを開く", "sv": "Öppna Amazon Notebook"},
 "打開 Notebook": {"en": "Open Notebook", "ja": "Notebookを開く", "sv": "Öppna Notebook"},
 "Amazon 商店購買的 KFX 書籍，使用官方 Notebook 與瀏覽器擴充功能匯出 JSON。": {"en": "Kindle books bought from Amazon: export JSON from the official Notebook with the browser extension.", "ja": "Amazonで購入したKFX書籍。公式Notebookとブラウザー拡張機能でJSONを書き出します。", "sv": "KFX-böcker köpta på Amazon: exportera JSON från den officiella Notebook med webbläsartillägget."},
 "匯入 Kindle 書摘": {"en": "Import Kindle highlights", "ja": "Kindleハイライトをインポート", "sv": "Importera Kindle-markeringar"},
 "讀取明細": {"en": "Scan details", "ja": "読み取りの詳細", "sv": "Detaljer om läsningen"},
 "搜尋書名、作者或書摘": {"en": "Search title, author or highlight", "ja": "書名・著者・ハイライトを検索", "sv": "Sök titel, författare eller citat"},
 "全部勾選": {"en": "Select all", "ja": "すべて選択", "sv": "Markera alla"},
 "全部取消勾選": {"en": "Clear selection", "ja": "選択をすべて解除", "sv": "Avmarkera alla"},
 "沒有符合搜尋的書摘。": {"en": "No highlights match your search.", "ja": "検索に一致するハイライトはありません。", "sv": "Inga citat matchar sökningen."},
 "勾選整本書": {"en": "Select the whole book", "ja": "本全体を選択", "sv": "Välj hela boken"},
 "書庫裡已有同名但版本不同的書；為避免混在一起，這本不匯入。": {"en": "Your library has a different edition with the same title; this book is skipped so the two are not mixed.", "ja": "書庫に同名の別版があるため、混ざらないようにこの本はインポートしません。", "sv": "Biblioteket har en annan utgåva med samma titel; boken hoppas över så att de inte blandas ihop."},
 "這本書之前從書庫刪除過，不會自動加回來。": {"en": "You deleted this book from your library before, so it is not added back.", "ja": "この本は以前書庫から削除されたため、自動では戻しません。", "sv": "Du har tidigare tagit bort boken från biblioteket, så den läggs inte tillbaka."},
 "匯入前會自動備份整個書庫；Kindle 上的資料不會被修改，你手動改過的筆記也不會被覆蓋。": {"en": "Your whole library is backed up before importing. Nothing on the Kindle is changed, and notes you edited yourself are never overwritten.", "ja": "インポート前に書庫全体を自動でバックアップします。Kindleのデータは変更されず、手動で編集したメモも上書きされません。", "sv": "Hela biblioteket säkerhetskopieras före importen. Inget på Kindle ändras, och anteckningar du själv redigerat skrivs aldrig över."},
 "新書摘": {"en": "New", "ja": "新規", "sv": "Ny"},
 "新增筆記": {"en": "New note", "ja": "メモを追加", "sv": "Ny anteckning"},
 "Kindle 上的筆記已修改": {"en": "Note changed on Kindle", "ja": "Kindleでメモが変更済み", "sv": "Anteckningen ändrad på Kindle"},
 "已在書庫": {"en": "Already in library", "ja": "書庫にあります", "sv": "Finns redan"},
 "你之前刪除過": {"en": "You deleted this", "ja": "以前に削除済み", "sv": "Du har tagit bort den"},
 "書庫裡的原文不同，不會覆蓋": {"en": "Library text differs; not overwritten", "ja": "書庫の本文と異なるため上書きしません", "sv": "Texten skiljer sig; skrivs inte över"},
 "不匯入": {"en": "Not imported", "ja": "インポートしません", "sv": "Importeras inte"},
 "全部已在書庫": {"en": "All already in library", "ja": "すべて書庫にあります", "sv": "Allt finns redan"},
 "匯入後會更新": {"en": "Will be updated", "ja": "インポート後に更新", "sv": "Uppdateras"},
 "你改過的筆記不會被覆蓋": {"en": "Your edited note is kept", "ja": "編集したメモは保持されます", "sv": "Din redigerade anteckning behålls"},
 "新筆記": {"en": "New note", "ja": "新しいメモ", "sv": "Ny anteckning"},
 "點一下展開或收合全文": {"en": "Click to expand or collapse", "ja": "クリックで全文を表示／折りたたみ", "sv": "Klicka för att visa eller dölja hela texten"},
 "首次使用：請在開發者平台註冊桌面應用程式，取得 Client ID。Google 桌面用戶端還需要 Client Secret，請勿將憑證上傳至 GitHub。": {"en":"Register a desktop app to obtain a Client ID. Google desktop clients also need a Client Secret. Never upload credentials to GitHub.","ja":"開発者サイトでデスクトップアプリを登録し、Client IDを取得してください。Googleのデスクトップ用Client Secretも必要です。GitHubに公開しないでください。","sv":"Registrera en skrivbordsapp för att få Client ID. Google kräver även ett Client Secret. Ladda aldrig upp uppgifterna till GitHub."},
 "Google OAuth Client Secret": {"en":"Google OAuth Client Secret","ja":"Google OAuthクライアントシークレット","sv":"Google OAuth-klienthemlighet"},
 "從 Google Cloud → Google Auth Platform → 客戶端複製。僅在本機加密保存，不會包含在書庫 JSON 備份中，也不要傳給別人。": {"en":"Copy from Google Cloud → Google Auth Platform → Clients. Encrypted locally; excluded from library JSON backups. Do not share it.","ja":"Google Cloud → Google Auth Platform → クライアントからコピーしてください。ローカルで暗号化され、書庫JSONには含まれません。共有しないでください。","sv":"Kopiera från Google Cloud → Google Auth Platform → Klienter. Krypteras lokalt och tas inte med i JSON-backup. Dela inte uppgiften."},
 "登入使用系統瀏覽器及 OAuth PKCE。Märke 不會取得你的 Google 密碼或要求整個雲端硬碟權限。Client Secret 與授權憑證只加密保存在這台電腦。": {"en":"Sign-in uses the system browser and OAuth PKCE. Märke never receives your Google password or full-drive access. The Client Secret and tokens are encrypted on this device.","ja":"システムブラウザーとOAuth PKCEでログインします。Googleのパスワードやドライブ全体へのアクセス権は取得しません。Client Secretとトークンはこの端末で暗号化します。","sv":"Inloggning sker med systemwebbläsaren och OAuth PKCE. Märke får inte ditt Google-lösenord eller åtkomst till hela Drive. Client Secret och token krypteras lokalt."},
 "雲端書庫備份": {"en":"Cloud library backups","ja":"クラウド書庫バックアップ","sv":"Biblioteksbackup i molnet"},
 "手動備份、下載及安全合併還原。這不是雙向同步；本機書庫始終是主要資料來源。": {"en":"Upload, download and safely merge backups manually. This is not two-way sync; your local library stays primary.","ja":"手動でバックアップのアップロード、ダウンロード、安全な統合復元を行います。双方向同期ではありません。","sv":"Säkerhetskopiera, ladda ned och återställ genom säker sammanslagning. Detta är inte tvåvägssynk."},
 "請在 Windows 版 Märke 使用雲端備份。": {"en":"Cloud backup requires the Märke Windows app.","ja":"クラウドバックアップにはWindows版Märkeが必要です。","sv":"Molnbackup kräver Märke för Windows."},
 "正在處理雲端操作…": {"en":"Working with cloud storage…","ja":"クラウド操作中…","sv":"Bearbetar molnlagringen…"},
 "此電腦無法安全加密儲存登入憑證；雲端功能暫不可用。": {"en":"Secure credential storage is unavailable on this computer; cloud sign-in is disabled.","ja":"安全な認証情報保存が利用できないため、クラウド接続は無効です。","sv":"Säker lagring av inloggningsuppgifter saknas; molnanslutning är inaktiverad."},
 "首次使用：請先在對應的開發者平台註冊「桌面應用程式」，取得 Client ID。這是公開的應用程式識別碼，不是密碼或 Client Secret。": {"en":"First create a desktop app in the provider's developer console and obtain a Client ID. It is a public identifier, not a password or client secret.","ja":"初回は開発者コンソールでデスクトップアプリを登録し、Client IDを取得してください。秘密鍵ではありません。","sv":"Registrera först en skrivbordsapp i tjänstens utvecklarportal och hämta ett Client ID. Det är ingen hemlig nyckel."},
 "使用瀏覽器授權連接": {"en":"Connect in browser","ja":"ブラウザーで認証して接続","sv":"Anslut i webbläsaren"},
 "正在開啟瀏覽器，請完成官方帳號授權…": {"en":"Opening the browser for official account authorization…","ja":"公式の認証ページを開いています…","sv":"Öppnar webbläsaren för kontobehörighet…"},
 "連接成功。現在可以手動上傳備份。": {"en":"Connected. You can now upload a backup manually.","ja":"接続しました。手動でバックアップできます。","sv":"Ansluten. Du kan nu säkerhetskopiera manuellt."},
 "登入使用系統瀏覽器及 OAuth PKCE。Märke 不會取得你的密碼或要求整個雲端硬碟權限。授權憑證只加密保存在這台電腦。": {"en":"Sign-in uses your browser and OAuth PKCE. Märke never receives your password or full-drive access. Tokens are encrypted on this device.","ja":"ログインはシステムブラウザーとOAuth PKCEを使用します。パスワードやドライブ全体への権限は不要です。","sv":"Inloggning sker i webbläsaren med OAuth PKCE. Märke får aldrig ditt lösenord eller åtkomst till hela molndisken."},
 "已連接": {"en":"Connected","ja":"接続済み","sv":"Ansluten"},
 "確定斷開這個雲端帳號？已上傳的備份不會被刪除。": {"en":"Disconnect this cloud account? Uploaded backups will not be deleted.","ja":"このクラウド接続を解除しますか？アップロード済みのバックアップは削除されません。","sv":"Koppla från molnkontot? Uppladdade säkerhetskopior tas inte bort."},
 "已斷開連接，本機書庫未修改。": {"en":"Disconnected. Local library unchanged.","ja":"接続を解除しました。ローカル書庫は変更されません。","sv":"Frånkopplad. Det lokala biblioteket påverkas inte."},
 "上傳目前書庫備份": {"en":"Upload library backup","ja":"書庫をバックアップ","sv":"Ladda upp biblioteksbackup"},
 "查看／重新整理備份清單": {"en":"View / refresh backups","ja":"バックアップを表示／更新","sv":"Visa / uppdatera säkerhetskopior"},
 "尚未載入備份列表。點「查看／重新整理備份清單」。": {"en":"Backup list not loaded. Choose View / refresh backups.","ja":"一覧を読み込んでいません。「表示／更新」を選択してください。","sv":"Listan har inte hämtats. Välj Visa / uppdatera säkerhetskopior."},
 "合併還原至本機": {"en":"Merge restore locally","ja":"ローカルへ統合復元","sv":"Återställ genom sammanslagning"},
 "已取消下載。": {"en":"Download canceled.","ja":"ダウンロードをキャンセルしました。","sv":"Nedladdningen avbröts."},
 "這是手動備份，不是自動雙向同步。Google 備份存放在隱藏 appDataFolder；OneDrive 備份存放在 Apps 應用程式資料夾。備份 JSON 目前未做端對端加密；請另外保留一份離線備份。": {"en":"Manual backup only; no automatic two-way sync. Google uses a hidden appDataFolder; OneDrive uses an Apps folder. Backups are not end-to-end encrypted yet. Keep an offline JSON copy.","ja":"手動バックアップのみで双方向同期はありません。Googleは非表示のappDataFolder、OneDriveはAppsフォルダーを使います。JSONは現時点でエンドツーエンド暗号化されません。別途オフラインでも保存してください。","sv":"Endast manuell backup, inte tvåvägssynk. Google använder en dold appDataFolder och OneDrive en Apps-mapp. JSON-filerna är ännu inte totalsträckskrypterade. Spara även en kopia offline."},
 "封面牆": {"en":"Cover wall","ja":"表紙一覧","sv":"Omslagsvy"},
 "清單": {"en":"List","ja":"リスト","sv":"Lista"},
 "上移": {"en":"Move up","ja":"上に移動","sv":"Flytta upp"},
 "下移": {"en":"Move down","ja":"下に移動","sv":"Flytta ned"},
 "拖曳調整收藏夾順序": {"en":"Drag to reorder collections","ja":"ドラッグしてコレクションを並べ替え","sv":"Dra för att ändra ordning på samlingar"},
 "可在左側拖曳收藏夾以調整順序": {"en":"Drag collections in the sidebar to reorder","ja":"左側のコレクションをドラッグして順番を変更","sv":"Dra samlingar i sidofältet för att sortera dem"},
 "調整收藏夾順序": {"en":"Change collection order","ja":"コレクションの順序を変更","sv":"Ändra samlingarnas ordning"},
 "收藏夾排序未能儲存，原順序已恢復。": {"en":"Could not save the new collection order; original order restored.","ja":"順序を保存できなかったため元に戻しました。","sv":"Ordningen kunde inte sparas och har återställts."},
 "書籍": {"en":"Books","ja":"本","sv":"Böcker"},
 "書摘": {"en":"Highlights","ja":"ハイライト","sv":"Markeringar"},
 "筆記": {"en":"Notes","ja":"メモ","sv":"Anteckningar"},
 "最近更新書籍": {"en":"Most recently updated book","ja":"最近更新した本","sv":"Senast uppdaterade bok"},
 "未記錄": {"en":"Not recorded","ja":"記録なし","sv":"Ej registrerat"},
 "作者作品": {"en":"Books by this author","ja":"著者の本","sv":"Författarens böcker"},
 "此標籤的書籍": {"en":"Books with this tag","ja":"このタグの本","sv":"Böcker med den här taggen"},
 "此作者在你的書庫中收錄的作品與閱讀記錄。": {"en":"Books and reading records by this author in your library.","ja":"ライブラリにある、この著者の本と読書記録です。","sv":"Författarens böcker och läsanteckningar i ditt bibliotek."},
 "同一個標籤下的書籍與閱讀記錄。": {"en":"Books and reading records under this tag.","ja":"このタグに属する本と読書記録です。","sv":"Böcker och läsanteckningar med denna tagg."},
 "點擊查看書摘": {"en":"Open highlights","ja":"ハイライトを表示","sv":"Öppna markeringar"},

 "作者（可新增多位）": {"en": "Authors (add more)", "ja": "著者（複数可）", "sv": "Författare (lägg till fler)"},
 "另一位作者姓名": {"en": "Additional author", "ja": "別の著者名", "sv": "Ytterligare författare"},
 "輸入作者姓名": {"en": "Enter author name", "ja": "著者名を入力", "sv": "Ange författarens namn"},
 "新增作者": {"en": "Add author", "ja": "著者を追加", "sv": "Lägg till författare"},
 "移除這位作者": {"en": "Remove this author", "ja": "この著者を削除", "sv": "Ta bort författaren"},
 "每本書最多 30 位作者": {"en": "Up to 30 authors per book", "ja": "著者は1冊につき最大30名です", "sv": "Högst 30 författare per bok"},
 "作者姓名不能重複，請檢查作者列表": {"en": "Duplicate author names. Please check the list.", "ja": "著者名が重複しています。確認してください。", "sv": "Dubbel författare. Kontrollera listan."},
 "編輯書籍封面": {"en": "Edit book cover", "ja": "表紙を編集", "sv": "Redigera bokomslag"},
 "拖曳封面調整位置": {"en": "Drag to position the cover", "ja": "ドラッグして表紙の位置を調整", "sv": "Dra för att placera omslaget"},
 "封面比例": {"en": "Cover ratio", "ja": "表紙の縦横比", "sv": "Omslagsformat"},
 "保留原圖比例": {"en": "Original aspect ratio", "ja": "元の縦横比を維持", "sv": "Behåll originalformatet"},
 "直式 2:3": {"en": "Portrait 2:3", "ja": "縦長 2:3", "sv": "Stående 2:3"},
 "直式 3:4": {"en": "Portrait 3:4", "ja": "縦長 3:4", "sv": "Stående 3:4"},
 "上傳並編輯封面": {"en": "Upload and edit cover", "ja": "表紙をアップロードして編集", "sv": "Ladda upp och redigera omslag"},
 "調整目前封面": {"en": "Adjust current cover", "ja": "現在の表紙を調整", "sv": "Justera aktuellt omslag"},
 "重設位置": {"en": "Reset position", "ja": "位置をリセット", "sv": "Återställ position"},
 "全部標籤": {"en": "All tags", "ja": "すべてのタグ", "sv": "Alla taggar"},
 "用標籤整理整本書。每本書都可以有多個標籤。": {"en": "Organize entire books with tags. A book can have multiple tags.", "ja": "タグで本を整理できます。1冊に複数のタグを付けられます。", "sv": "Ordna hela böcker med taggar. En bok kan ha flera taggar."},
 "沒有書籍標籤": {"en": "No book tags yet", "ja": "本のタグはまだありません", "sv": "Inga boktaggar ännu"},
 "進入一本書，點擊書名下方的「＋ 新增標籤」建立第一個標籤。": {"en": "Open a book and use “+ Add tag” under its title.", "ja": "本を開き、タイトル下の「＋ タグを追加」から作成します。", "sv": "Öppna en bok och välj ”＋ Lägg till tagg” under titeln."},
 "編輯標籤": {"en": "Edit tags", "ja": "タグを編集", "sv": "Redigera taggar"},
 "＋ 新增標籤": {"en": "＋ Add tag", "ja": "＋ タグを追加", "sv": "＋ Lägg till tagg"},
 "儲存標籤": {"en": "Save tags", "ja": "タグを保存", "sv": "Spara taggar"},
 "書籍標籤（以逗號、頓號分隔）": {"en": "Book tags (comma-separated)", "ja": "本のタグ（カンマ・読点で区切る）", "sv": "Boktaggar (separera med kommatecken)"},
 "例如：健身、營養學、運動科學": {"en": "E.g. Fitness, Nutrition, Sports science", "ja": "例：フィットネス、栄養学、運動科学", "sv": "T.ex. Träning, Näringslära, Idrottsvetenskap"},
 "查看此標籤的書籍": {"en": "Show books with this tag", "ja": "このタグの本を表示", "sv": "Visa böcker med denna tagg"},
 "快速加入既有標籤：": {"en": "Quick add existing tags:", "ja": "既存のタグを追加：", "sv": "Lägg snabbt till befintliga taggar:"},
 "標籤只分類整本書。清空並儲存可移除全部標籤；不會刪除書摘或筆記。": {"en": "Tags organize whole books. Clear and save to remove all tags; your highlights and notes stay intact.", "ja": "タグは本全体を分類します。空欄で保存すると全タグが削除されますが、ハイライトとメモは残ります。", "sv": "Taggar gäller hela böcker. Rensa och spara för att ta bort alla taggar; citat och anteckningar påverkas inte."},
 "書籍標籤請在書名下方使用「編輯標籤」管理。": {"en": "Manage book tags using “Edit tags” under the book title.", "ja": "本のタグは書名の下にある「タグを編集」から管理してください。", "sv": "Hantera boktaggar med ”Redigera taggar” under boktiteln."},
 "閱讀概況": {"en": "Reading overview", "ja": "読書の概要", "sv": "Läsöversikt"},
 "累計閱讀時間": {"en": "Time spent reading", "ja": "累計読書時間", "sv": "Lästid totalt"},
 "閱讀進度": {"en": "Reading progress", "ja": "読書の進捗", "sv": "Läsframsteg"},
 "最近閱讀": {"en": "Last read", "ja": "最終閲覧日", "sv": "Senast läst"},
 "尚未同步": {"en": "Not available yet", "ja": "未同期", "sv": "Ännu inte tillgängligt"},
 "目前沒有可讀取的 Kindle 閱讀時間資料。": {"en": "No reading-time data is available from this Kindle yet.", "ja": "このKindleから読書時間のデータを取得できていません。", "sv": "Ingen lästidsdata finns tillgänglig från den här Kindle-enheten ännu."},
 "小時": {"en": "h", "ja": "時間", "sv": "tim"},
 "分鐘": {"en": "min", "ja": "分", "sv": "min"},
 "我的書架": {
  "en": "My library",
  "ja": "マイライブラリ",
  "sv": "Mitt bibliotek"
 },
 "收藏夾": {
  "en": "Collections",
  "ja": "コレクション",
  "sv": "Samlingar"
 },
 "作者": {
  "en": "Authors",
  "ja": "著者",
  "sv": "Författare"
 },
 "標籤": {
  "en": "Tags",
  "ja": "タグ",
  "sv": "Taggar"
 },
 "最近匯入": {
  "en": "Recent imports",
  "ja": "最近のインポート",
  "sv": "Senaste importer"
 },
 "已刪除": {
  "en": "Trash",
  "ja": "ゴミ箱",
  "sv": "Papperskorg"
 },
 "偏好設定": {
  "en": "Preferences",
  "ja": "設定",
  "sv": "Inställningar"
 },
 "通用": {
  "en": "General",
  "ja": "一般",
  "sv": "Allmänt"
 },
 "匯入": {
  "en": "Import",
  "ja": "インポート",
  "sv": "Importera"
 },
 "匯出": {
  "en": "Export",
  "ja": "エクスポート",
  "sv": "Exportera"
 },
 "帳戶": {
  "en": "Profile",
  "ja": "プロフィール",
  "sv": "Profil"
 },
 "同步": {
  "en": "Sync",
  "ja": "同期",
  "sv": "Synkronisering"
 },
 "顯示設定": {
  "en": "Display settings",
  "ja": "表示設定",
  "sv": "Visningsinställningar"
 },
 "簡潔的書庫與閱讀介面。設定只保存在這台電腦上。": {
  "en": "Adjust the reading interface. Settings are stored only on this device.",
  "ja": "読書画面を調整します。設定はこの端末だけに保存されます。",
  "sv": "Anpassa läsvyn. Inställningarna sparas bara på den här datorn."
 },
 "正文大小": {
  "en": "Reading text size",
  "ja": "本文の文字サイズ",
  "sv": "Textstorlek för läsning"
 },
 "較小／標準／較大": {
  "en": "Small / Standard / Large",
  "ja": "小／標準／大",
  "sv": "Liten / Normal / Stor"
 },
 "較小／標準／較大／長者加粗": {
  "en": "Small / Standard / Large / Large bold",
  "ja": "小／標準／大／大きな太字",
  "sv": "Liten / Normal / Stor / Stor fetstil"
 },
 "24 px · 長者加粗": {
  "en": "24 px · Large bold",
  "ja": "24 px・大きな太字",
  "sv": "24 px · Stor fetstil"
 },
 "長者閱讀模式會將書摘、筆記與書評放大至 24 px 並加粗。": {
  "en": "Large bold mode shows highlights, notes and reviews in bold 24 px text.",
  "ja": "大きな太字モードでは、ハイライト・メモ・レビューを24pxの太字で表示します。",
  "sv": "Stor fetstil visar citat, anteckningar och recensioner i 24 px fetstil."
 },
 "主題": {
  "en": "Theme",
  "ja": "テーマ",
  "sv": "Tema"
 },
 "淺色": {
  "en": "Light",
  "ja": "ライト",
  "sv": "Ljust"
 },
 "🌿 護眼綠": {
  "en": "🌿 Sage green",
  "ja": "🌿 セージグリーン",
  "sv": "🌿 Salviagrön"
 },
 "深色": {
  "en": "Dark",
  "ja": "ダーク",
  "sv": "Mörkt"
 },
 "淺色／柔和草木綠／深色。只改變顯示，不修改書庫資料。": {
  "en": "Light / Sage / Dark. Changes the appearance only.",
  "ja": "ライト／セージ／ダーク。表示のみ変更します。",
  "sv": "Ljust / Salviagrönt / Mörkt. Ändrar endast utseendet."
 },
 "介面語言": {
  "en": "Interface language",
  "ja": "表示言語",
  "sv": "Gränssnittsspråk"
 },
 "選擇介面語言；書摘、書名與個人筆記不會自動翻譯。": {
  "en": "Choose the interface language. Book titles, highlights and notes are not translated.",
  "ja": "表示言語を選びます。書名・ハイライト・メモは翻訳されません。",
  "sv": "Välj gränssnittsspråk. Boktitlar, citat och anteckningar översätts inte."
 },
 "書庫與筆記": {
  "en": "Library and notes",
  "ja": "本棚とメモ",
  "sv": "Bibliotek och anteckningar"
 },
 "匯入 HTML／JSON／TXT（可多選）": {
  "en": "Import HTML / JSON / TXT (multiple files)",
  "ja": "HTML／JSON／TXTをインポート（複数可）",
  "sv": "Importera HTML / JSON / TXT (flera filer)"
 },
 "📖 讀取已連接的 Kindle": {
  "en": "📖 Read connected Kindle",
  "ja": "📖 接続したKindleを読み込む",
  "sv": "📖 Läs ansluten Kindle"
 },
 "🖼️ 自動補齊 Kindle 封面": {
  "en": "🖼️ Find Kindle covers",
  "ja": "🖼️ Kindle表紙を取得",
  "sv": "🖼️ Hämta Kindle-omslag"
 },
 "連接後自動檢查（程式開啟時）": {
  "en": "Check automatically while app is open",
  "ja": "アプリ起動中は自動確認",
  "sv": "Kontrollera automatiskt när appen är öppen"
 },
 "下載完整書庫備份 JSON": {
  "en": "Download full JSON backup",
  "ja": "全ライブラリのJSONバックアップを保存",
  "sv": "Ladda ned fullständig JSON-säkerhetskopia"
 },
 "開啟自動備份資料夾": {
  "en": "Open automatic backup folder",
  "ja": "自動バックアップフォルダーを開く",
  "sv": "Öppna mapp med automatiska säkerhetskopior"
 },
 "搜尋書籍、作者、標籤…": {
  "en": "Search books, authors, tags…",
  "ja": "書籍・著者・タグを検索…",
  "sv": "Sök böcker, författare, taggar…"
 },
 "全部分類": {
  "en": "All categories",
  "ja": "すべてのカテゴリ",
  "sv": "Alla kategorier"
 },
 "搜尋…": {
  "en": "Search…",
  "ja": "検索…",
  "sv": "Sök…"
 },
 "搜尋此欄目": {
  "en": "Search this section",
  "ja": "この項目を検索",
  "sv": "Sök i avsnittet"
 },
 "搜尋書庫": {
  "en": "Search library",
  "ja": "本棚を検索",
  "sv": "Sök i biblioteket"
 },
 "篩選書籍分類": {
  "en": "Filter book categories",
  "ja": "カテゴリで絞り込み",
  "sv": "Filtrera bokkategorier"
 },
 "我的書庫": {
  "en": "My library",
  "ja": "マイライブラリ",
  "sv": "Mitt bibliotek"
 },
 "主要功能": {
  "en": "Main navigation",
  "ja": "メインナビゲーション",
  "sv": "Huvudmeny"
 },
 "開啟帳戶設定": {
  "en": "Open profile settings",
  "ja": "プロフィール設定を開く",
  "sv": "Öppna profilinställningar"
 },
 "我的頭像": {
  "en": "My avatar",
  "ja": "プロフィール画像",
  "sv": "Min profilbild"
 },
 "選擇個人頭像圖片": {
  "en": "Choose profile photo",
  "ja": "プロフィール画像を選択",
  "sv": "Välj profilbild"
 },
 "匯入筆記": {
  "en": "Import notes",
  "ja": "メモをインポート",
  "sv": "Importera anteckningar"
 },
 "時間／最近匯入": {
  "en": "Timeline / Recent imports",
  "ja": "履歴／最近のインポート",
  "sv": "Tidslinje / Senaste importer"
 },
 "新增收藏夾": {
  "en": "New collection",
  "ja": "コレクションを作成",
  "sv": "Ny samling"
 },
 "沒有符合條件的書籍": {
  "en": "No matching books",
  "ja": "一致する書籍がありません",
  "sv": "Inga matchande böcker"
 },
 "沒有符合搜尋的項目": {
  "en": "No matching items",
  "ja": "一致する項目がありません",
  "sv": "Inga matchande objekt"
 },
 "此欄目目前沒有資料": {
  "en": "Nothing here yet",
  "ja": "まだデータがありません",
  "sv": "Inget här ännu"
 },
 "新內容的書已置頂；查看後可標記已讀": {
  "en": "Books with new items are shown first. Mark them read after viewing.",
  "ja": "新しい項目のある本を先頭に表示。確認後に既読にできます。",
  "sv": "Böcker med nytt innehåll visas först. Markera som läst efter visning."
 },
 "已啟用本機儲存": {
  "en": "Local storage enabled",
  "ja": "ローカル保存は有効です",
  "sv": "Lokal lagring aktiverad"
 },
 "作者未提供": {
  "en": "Author unknown",
  "ja": "著者不明",
  "sv": "Författare saknas"
 },
 "新增個人筆記": {
  "en": "New personal note",
  "ja": "新しい個人メモ",
  "sv": "Ny personlig anteckning"
 },
 "寫下你的閱讀心得…": {
  "en": "Write your thoughts about this book…",
  "ja": "読書の感想を書く…",
  "sv": "Skriv dina tankar om boken…"
 },
 "章節（可選）": {
  "en": "Chapter (optional)",
  "ja": "章（任意）",
  "sv": "Kapitel (valfritt)"
 },
 "章節": {
  "en": "Chapter",
  "ja": "章",
  "sv": "Kapitel"
 },
 "章節管理": {
  "en": "Manage chapters",
  "ja": "章を管理",
  "sv": "Hantera kapitel"
 },
 "收起章節管理": {
  "en": "Hide chapter manager",
  "ja": "章の管理を閉じる",
  "sv": "Dölj kapitelhanteraren"
 },
 "書摘": {
  "en": "Highlight",
  "ja": "ハイライト",
  "sv": "Citat"
 },
 "筆記": {
  "en": "Note",
  "ja": "メモ",
  "sv": "Anteckning"
 },
 "書評": {
  "en": "Review",
  "ja": "レビュー",
  "sv": "Recension"
 },
 "書籍內容": {
  "en": "Highlights",
  "ja": "ハイライト",
  "sv": "Citat"
 },
 "書摘與筆記": {
  "en": "Highlights and notes",
  "ja": "ハイライトとメモ",
  "sv": "Citat och anteckningar"
 },
 "書籍": {
  "en": "Books",
  "ja": "書籍",
  "sv": "Böcker"
 },
 "全部": {
  "en": "All",
  "ja": "すべて",
  "sv": "Alla"
 },
 "新內容": {
  "en": "New",
  "ja": "新着",
  "sv": "Nytt"
 },
 "已編輯": {
  "en": "Edited",
  "ja": "編集済み",
  "sv": "Redigerad"
 },
 "取消": {
  "en": "Cancel",
  "ja": "キャンセル",
  "sv": "Avbryt"
 },
 "儲存": {
  "en": "Save",
  "ja": "保存",
  "sv": "Spara"
 },
 "儲存修改": {
  "en": "Save changes",
  "ja": "変更を保存",
  "sv": "Spara ändringar"
 },
 "儲存筆記": {
  "en": "Save note",
  "ja": "メモを保存",
  "sv": "Spara anteckning"
 },
 "儲存書評": {
  "en": "Save review",
  "ja": "レビューを保存",
  "sv": "Spara recension"
 },
 "編輯": {
  "en": "Edit",
  "ja": "編集",
  "sv": "Redigera"
 },
 "修改": {
  "en": "Change",
  "ja": "変更",
  "sv": "Ändra"
 },
 "刪除筆記": {
  "en": "Delete note",
  "ja": "メモを削除",
  "sv": "Radera anteckning"
 },
 "圖片分享": {
  "en": "Share image",
  "ja": "画像を共有",
  "sv": "Dela bild"
 },
 "＋ 寫筆記": {
  "en": "＋ Add note",
  "ja": "＋ メモを追加",
  "sv": "＋ Lägg till anteckning"
 },
 "已讀": {
  "en": "Read",
  "ja": "既読",
  "sv": "Läst"
 },
 "✓ 標記為已讀": {
  "en": "✓ Mark as read",
  "ja": "✓ 既読にする",
  "sv": "✓ Markera som läst"
 },
 "關聯書摘": {
  "en": "Link highlight",
  "ja": "ハイライトに関連付け",
  "sv": "Länka till citat"
 },
 "解除關聯": {
  "en": "Unlink",
  "ja": "関連付け解除",
  "sv": "Ta bort länk"
 },
 "確認關聯": {
  "en": "Confirm link",
  "ja": "関連付けを確認",
  "sv": "Bekräfta länk"
 },
 "拆開": {
  "en": "Separate",
  "ja": "分離",
  "sv": "Separera"
 },
 "確定關聯": {
  "en": "Link",
  "ja": "関連付け",
  "sv": "Länka"
 },
 "選擇對應書摘": {
  "en": "Choose highlight",
  "ja": "関連付けるハイライトを選択",
  "sv": "Välj citat att länka"
 },
 "儲存關聯筆記": {
  "en": "Save linked note",
  "ja": "関連メモを保存",
  "sv": "Spara länkad anteckning"
 },
 "我的筆記": {
  "en": "My notes",
  "ja": "自分のメモ",
  "sv": "Mina anteckningar"
 },
 "寫下對這段書摘的想法…": {
  "en": "Write your thoughts on this highlight…",
  "ja": "このハイライトについての感想…",
  "sv": "Skriv dina tankar om citatet…"
 },
 "編輯書籍": {
  "en": "Edit book",
  "ja": "書籍を編集",
  "sv": "Redigera bok"
 },
 "編輯書籍資訊": {
  "en": "Edit book information",
  "ja": "書籍情報を編集",
  "sv": "Redigera bokinformation"
 },
 "儲存書籍資訊": {
  "en": "Save book details",
  "ja": "書籍情報を保存",
  "sv": "Spara bokuppgifter"
 },
 "移除封面": {
  "en": "Remove cover",
  "ja": "表紙を削除",
  "sv": "Ta bort omslag"
 },
 "書名": {
  "en": "Book title",
  "ja": "書名",
  "sv": "Boktitel"
 },
 "分類（例如：小說、漫畫、歷史）": {
  "en": "Category (e.g. fiction, comics, history)",
  "ja": "カテゴリ（小説・漫画・歴史など）",
  "sv": "Kategori (t.ex. roman, serier, historia)"
 },
 "標籤（以逗號分隔）": {
  "en": "Tags (comma-separated)",
  "ja": "タグ（カンマ区切り）",
  "sv": "Taggar (separerade med kommatecken)"
 },
 "添加日期（舊書可補充）": {
  "en": "Date added (optional for older books)",
  "ja": "追加日（古い本は任意）",
  "sv": "Tillagd datum (valfritt för äldre böcker)"
 },
 "添加日期": {
  "en": "Date added",
  "ja": "追加日",
  "sv": "Tillagd datum"
 },
 "最近編輯": {
  "en": "Last edited",
  "ja": "最終編集",
  "sv": "Senast redigerad"
 },
 "書籍封面保存在本機，亦會包含在 JSON 備份中。": {
  "en": "Covers are stored locally and included in the JSON backup.",
  "ja": "表紙は端末に保存され、JSONバックアップにも含まれます。",
  "sv": "Omslag sparas lokalt och ingår i JSON-säkerhetskopian."
 },
 "閱讀完畢": {
  "en": "Finished reading",
  "ja": "読了",
  "sv": "Färdigläst"
 },
 "恢復閱讀中": {
  "en": "Mark as reading",
  "ja": "読書中に戻す",
  "sv": "Markera som pågående"
 },
 "還沒有書評": {
  "en": "No review yet",
  "ja": "レビューはまだありません",
  "sv": "Ingen recension ännu"
 },
 "寫下對這本書的整體閱讀感想。書評與單條書摘下的個人筆記分開保存。": {
  "en": "Write your overall review. Reviews are saved separately from notes on highlights.",
  "ja": "この本全体の感想を書きましょう。レビューはハイライトのメモとは別に保存されます。",
  "sv": "Skriv en övergripande recension. Recensioner sparas separat från anteckningar till citat."
 },
 "＋ 新增書評": {
  "en": "＋ Add review",
  "ja": "＋ レビューを追加",
  "sv": "＋ Lägg till recension"
 },
 "編輯書評": {
  "en": "Edit review",
  "ja": "レビューを編集",
  "sv": "Redigera recension"
 },
 "刪除書評": {
  "en": "Delete review",
  "ja": "レビューを削除",
  "sv": "Radera recension"
 },
 "完成": {
  "en": "Done",
  "ja": "完了",
  "sv": "Klart"
 },
 "重新命名": {
  "en": "Rename",
  "ja": "名前を変更",
  "sv": "Byt namn"
 },
 "＋ 管理書籍": {
  "en": "＋ Manage books",
  "ja": "＋ 書籍を管理",
  "sv": "＋ Hantera böcker"
 },
 "刪除收藏夾": {
  "en": "Delete collection",
  "ja": "コレクションを削除",
  "sv": "Ta bort samling"
 },
 "收藏夾名稱": {
  "en": "Collection name",
  "ja": "コレクション名",
  "sv": "Samlingsnamn"
 },
 "尚未建立收藏夾": {
  "en": "No collections yet",
  "ja": "コレクションはまだありません",
  "sv": "Inga samlingar ännu"
 },
 "點左側的「＋」建立第一個收藏夾。": {
  "en": "Click ＋ on the left to create your first collection.",
  "ja": "左の「＋」から最初のコレクションを作成します。",
  "sv": "Klicka på ＋ till vänster för att skapa din första samling."
 },
 "按照作者瀏覽你的整個書庫。": {
  "en": "Browse your library by author.",
  "ja": "著者ごとに本棚を表示します。",
  "sv": "Bläddra bland böcker efter författare."
 },
 "沒有作者資料": {
  "en": "No author information",
  "ja": "著者情報がありません",
  "sv": "Författaruppgifter saknas"
 },
 "沒有標籤": {
  "en": "No tags",
  "ja": "タグがありません",
  "sv": "Inga taggar"
 },
 "整理書籍與單條書摘的主題標籤。": {
  "en": "Organize books and individual highlights using tags.",
  "ja": "タグで本やハイライトを整理できます。",
  "sv": "Organisera böcker och citat med taggar."
 },
 "暫無新版本匯入紀錄": {
  "en": "No recent imports",
  "ja": "最近のインポートはありません",
  "sv": "Inga senaste importer"
 },
 "回收站是空的": {
  "en": "Trash is empty",
  "ja": "ゴミ箱は空です",
  "sv": "Papperskorgen är tom"
 },
 "移除的書籍會先保存在這裡，可以恢復。": {
  "en": "Deleted books are kept here so you can restore them.",
  "ja": "削除した本はここに残り、復元できます。",
  "sv": "Borttagna böcker sparas här och kan återställas."
 },
 "↶ 恢復本書": {
  "en": "↶ Restore book",
  "ja": "↶ 本を復元",
  "sv": "↶ Återställ bok"
 },
 "永久刪除": {
  "en": "Delete permanently",
  "ja": "完全に削除",
  "sv": "Radera permanent"
 },
 "批次操作（章節／刪除）": {
  "en": "Batch actions (chapters / delete)",
  "ja": "一括操作（章／削除）",
  "sv": "Massåtgärder (kapitel / radera)"
 },
 "刪除所選記錄": {
  "en": "Delete selected items",
  "ja": "選択した項目を削除",
  "sv": "Radera markerade poster"
 },
 "指定所選章節": {
  "en": "Set chapter for selection",
  "ja": "選択項目に章を設定",
  "sv": "Ange kapitel för markering"
 },
 "選取目前顯示項目": {
  "en": "Select visible items",
  "ja": "表示中の項目を選択",
  "sv": "Markera synliga poster"
 },
 "所選記錄的章節名稱": {
  "en": "Chapter for selected items",
  "ja": "選択項目の章名",
  "sv": "Kapitel för markerade poster"
 },
 "儲存對照並批次套用": {
  "en": "Save range and apply",
  "ja": "範囲を保存して適用",
  "sv": "Spara intervall och tillämpa"
 },
 "移除對照": {
  "en": "Remove range",
  "ja": "範囲を削除",
  "sv": "Ta bort intervall"
 },
 "沒有找到符合條件的記錄": {
  "en": "No matching highlights or notes",
  "ja": "条件に一致する項目がありません",
  "sv": "Inga matchande citat eller anteckningar"
 },
 "手動匯入": {
  "en": "Manual import",
  "ja": "手動インポート",
  "sv": "Manuell import"
 },
 "原版 Kindle、Knotes 的匯入功能已整合在這裡，避免書架畫面太擁擠。": {
  "en": "Import Kindle or Knotes files here without cluttering your library.",
  "ja": "KindleやKnotesのファイルをここからインポートできます。",
  "sv": "Importera filer från Kindle eller Knotes här utan att belamra biblioteket."
 },
 "Kindle 設備": {
  "en": "Kindle device",
  "ja": "Kindle端末",
  "sv": "Kindle-enhet"
 },
 "讀取已連接的 Kindle": {
  "en": "Read connected Kindle",
  "ja": "接続したKindleを読み込む",
  "sv": "Läs ansluten Kindle"
 },
 "讀取 My Clippings.txt，不修改 Kindle 裡的檔案。": {
  "en": "Reads My Clippings.txt without changing files on your Kindle.",
  "ja": "Kindleのファイルを変更せず、My Clippings.txtを読み込みます。",
  "sv": "Läser My Clippings.txt utan att ändra filer på Kindle."
 },
 "補齊書籍封面": {
  "en": "Find missing covers",
  "ja": "不足している表紙を取得",
  "sv": "Hämta saknade omslag"
 },
 "掃描 Kindle 封面": {
  "en": "Scan Kindle covers",
  "ja": "Kindleの表紙を検索",
  "sv": "Sök efter Kindle-omslag"
 },
 "不覆蓋自己設定的封面。": {
  "en": "Does not overwrite covers you set yourself.",
  "ja": "手動設定した表紙は上書きしません。",
  "sv": "Skriver inte över omslag du själv valt."
 },
 "從檔案匯入": {
  "en": "Import from file",
  "ja": "ファイルからインポート",
  "sv": "Importera från fil"
 },
 "選擇 HTML / JSON / TXT": {
  "en": "Choose HTML / JSON / TXT",
  "ja": "HTML／JSON／TXTを選択",
  "sv": "Välj HTML / JSON / TXT"
 },
 "可一次選取多個檔案。": {
  "en": "You can select multiple files at once.",
  "ja": "複数のファイルを一度に選択できます。",
  "sv": "Du kan välja flera filer samtidigt."
 },
 "開啟程式期間，自動檢查已連接的 Kindle": {
  "en": "Automatically check for Kindle while app is open",
  "ja": "アプリ起動中にKindleの接続を自動確認",
  "sv": "Kontrollera automatiskt om Kindle är ansluten"
 },
 "本機備份": {
  "en": "Local backups",
  "ja": "ローカルバックアップ",
  "sv": "Lokala säkerhetskopior"
 },
 "無論有沒有 Notion 連接，都建議保留書庫 JSON 檔案，以便還原。": {
  "en": "Keep a JSON backup even if you do not use Notion.",
  "ja": "Notionを使用しなくてもJSONバックアップを保管してください。",
  "sv": "Behåll en JSON-säkerhetskopia även utan Notion."
 },
 "完整書庫備份": {
  "en": "Full library backup",
  "ja": "ライブラリ全体のバックアップ",
  "sv": "Fullständig säkerhetskopia av biblioteket"
 },
 "下載 JSON": {
  "en": "Download JSON",
  "ja": "JSONをダウンロード",
  "sv": "Ladda ned JSON"
 },
 "包含書籍、書摘、筆記、分類與收藏夾；不包含 Notion 密鑰。": {
  "en": "Includes books, highlights, notes, categories and collections; excludes Notion secrets.",
  "ja": "書籍・ハイライト・メモ・カテゴリ・コレクションを含み、Notionの秘密情報は含みません。",
  "sv": "Innehåller böcker, citat, anteckningar, kategorier och samlingar; inga Notion-hemligheter."
 },
 "自動備份資料夾": {
  "en": "Automatic backup folder",
  "ja": "自動バックアップフォルダー",
  "sv": "Mapp för automatisk säkerhetskopiering"
 },
 "開啟資料夾": {
  "en": "Open folder",
  "ja": "フォルダーを開く",
  "sv": "Öppna mapp"
 },
 "定期產生的本機快照。": {
  "en": "Local snapshots are saved periodically.",
  "ja": "ローカルのスナップショットを定期的に保存します。",
  "sv": "Lokala säkerhetskopior sparas regelbundet."
 },
 "Notion · 自動匯出": {
  "en": "Notion · Auto export",
  "ja": "Notion・自動エクスポート",
  "sv": "Notion · Automatisk export"
 },
 "僅支援單向匯出：Märke → Notion。原始筆記保存在本機，關閉後不會在背景持續同步。": {
  "en": "One-way export only: Märke → Notion. Your original notes stay local.",
  "ja": "一方向のエクスポートのみ：Märke → Notion。元のメモは端末に保存されます。",
  "sv": "Endast envägsexport: Märke → Notion. Dina ursprungliga anteckningar sparas lokalt."
 },
 "請使用 Windows Electron 桌面版設定 Notion。": {
  "en": "Use the Windows desktop app to configure Notion.",
  "ja": "Notionの設定にはWindowsデスクトップ版を使用してください。",
  "sv": "Använd Windows-appen för att konfigurera Notion."
 },
 "Notion 目標頁面": {
  "en": "Notion destination page",
  "ja": "Notionの保存先ページ",
  "sv": "Målsida i Notion"
 },
 "連接密鑰": {
  "en": "Integration token",
  "ja": "連携トークン",
  "sv": "Integrationsnyckel"
 },
 "貼上 Notion 目標頁面的連結": {
  "en": "Paste the Notion page URL",
  "ja": "NotionのページURLを貼り付け",
  "sv": "Klistra in webbadressen till Notion-sidan"
 },
 "Notion 連接密鑰（ntn_...）": {
  "en": "Notion integration token (ntn_...)",
  "ja": "Notion連携トークン（ntn_...）",
  "sv": "Notion-integrationsnyckel (ntn_...)"
 },
 "測試連接並儲存": {
  "en": "Test connection and save",
  "ja": "接続を確認して保存",
  "sv": "Testa anslutning och spara"
 },
 "連接狀態": {
  "en": "Connection status",
  "ja": "接続状態",
  "sv": "Anslutningsstatus"
 },
 "● 已連接": {
  "en": "● Connected",
  "ja": "● 接続済み",
  "sv": "● Ansluten"
 },
 "本機書摘更新後，自動匯出到 Notion": {
  "en": "Automatically export updates to Notion",
  "ja": "更新を自動的にNotionへエクスポート",
  "sv": "Exportera ändringar automatiskt till Notion"
 },
 "先試匯出目前書籍": {
  "en": "Test export current book",
  "ja": "現在の本でエクスポートを試す",
  "sv": "Testexportera aktuell bok"
 },
 "匯出整個書庫": {
  "en": "Export entire library",
  "ja": "ライブラリ全体をエクスポート",
  "sv": "Exportera hela biblioteket"
 },
 "斷開連接": {
  "en": "Disconnect",
  "ja": "接続を解除",
  "sv": "Koppla från"
 },
 "這是你的本機個人檔案，不需要註冊、登入或設定密碼。頭像及用戶名只保存在這台電腦，不會上傳雲端，也不會修改書庫。": {
  "en": "This is a local profile. No account or password is required. Your photo and name stay on this device and do not change your library.",
  "ja": "これは端末内だけのプロフィールです。登録・ログイン・パスワードは不要です。画像と名前は端末に保存され、本棚には影響しません。",
  "sv": "Det här är en lokal profil utan registrering eller lösenord. Din bild och ditt namn stannar på datorn och påverkar inte biblioteket."
 },
 "頭像": {
  "en": "Profile photo",
  "ja": "プロフィール画像",
  "sv": "Profilbild"
 },
 "目前的個人頭像": {
  "en": "Current profile photo",
  "ja": "現在のプロフィール画像",
  "sv": "Nuvarande profilbild"
 },
 "尚未設定頭像": {
  "en": "No profile photo set",
  "ja": "プロフィール画像なし",
  "sv": "Ingen profilbild vald"
 },
 "修改頭像": {
  "en": "Change photo",
  "ja": "画像を変更",
  "sv": "Byt bild"
 },
 "上傳頭像": {
  "en": "Upload photo",
  "ja": "画像をアップロード",
  "sv": "Ladda upp bild"
 },
 "移除頭像": {
  "en": "Remove photo",
  "ja": "画像を削除",
  "sv": "Ta bort bild"
 },
 "用戶名": {
  "en": "Display name",
  "ja": "表示名",
  "sv": "Visningsnamn"
 },
 "讀者": {
  "en": "Reader",
  "ja": "読者",
  "sv": "Läsare"
 },
 "輸入用戶名": {
  "en": "Enter display name",
  "ja": "表示名を入力",
  "sv": "Ange visningsnamn"
 },
 "新的用戶名": {
  "en": "New display name",
  "ja": "新しい表示名",
  "sv": "Nytt visningsnamn"
 },
 "帳戶類型": {
  "en": "Profile type",
  "ja": "プロフィールの種類",
  "sv": "Profiltyp"
 },
 "本機個人檔案": {
  "en": "Local profile",
  "ja": "ローカルプロフィール",
  "sv": "Lokal profil"
 },
 "未來的 Google Drive 同步將另行提供連接設定；目前的「帳戶」不代表雲端帳號。": {
  "en": "Google Drive sync may be added later. This profile is not a cloud account.",
  "ja": "Google Driveとの同期は今後追加予定です。このプロフィールはクラウドアカウントではありません。",
  "sv": "Anslutning till Google Drive kan tillkomma senare. Profilen är inget molnkonto."
 },
 "圖片分享 · 書摘卡片": {
  "en": "Image sharing · Highlight card",
  "ja": "画像共有・ハイライトカード",
  "sv": "Dela bild · Citatkort"
 },
 "關閉圖片分享": {
  "en": "Close image sharing",
  "ja": "画像共有を閉じる",
  "sv": "Stäng bilddelning"
 },
 "分享圖片預覽": {
  "en": "Image preview",
  "ja": "画像プレビュー",
  "sv": "Förhandsgranskning av bild"
 },
 "選擇卡片／海報模板": {
  "en": "Choose card / poster template",
  "ja": "カード／ポスターのテンプレートを選択",
  "sv": "Välj kort-/affischmall"
 },
 "同時分享關聯筆記": {
  "en": "Include linked notes",
  "ja": "関連メモも含める",
  "sv": "Inkludera länkade anteckningar"
 },
 "海報編輯": {
  "en": "Edit poster",
  "ja": "ポスターを編集",
  "sv": "Redigera affisch"
 },
 "畫布尺寸": {
  "en": "Canvas size",
  "ja": "画像サイズ",
  "sv": "Bildstorlek"
 },
 "書摘文字（只修改海報，不修改原筆記）": {
  "en": "Highlight text (poster only; original stays unchanged)",
  "ja": "ハイライト本文（ポスターのみ変更）",
  "sv": "Citattext (ändrar bara affischen)"
 },
 "圖片設定": {
  "en": "Image settings",
  "ja": "画像設定",
  "sv": "Bildinställningar"
 },
 "圖片來源": {
  "en": "Image source",
  "ja": "画像の入手元",
  "sv": "Bildkälla"
 },
 "使用書籍封面（預設）": {
  "en": "Use book cover (default)",
  "ja": "表紙を使用（標準）",
  "sv": "Använd bokomslag (standard)"
 },
 "上傳自訂圖片": {
  "en": "Upload a custom image",
  "ja": "画像をアップロード",
  "sv": "Ladda upp egen bild"
 },
 "不使用圖片": {
  "en": "No image",
  "ja": "画像なし",
  "sv": "Ingen bild"
 },
 "選擇自訂圖片": {
  "en": "Choose image",
  "ja": "画像を選択",
  "sv": "Välj egen bild"
 },
 "恢復書籍封面": {
  "en": "Restore book cover",
  "ja": "表紙に戻す",
  "sv": "Återställ bokomslag"
 },
 "重設位置與大小": {
  "en": "Reset position and size",
  "ja": "位置とサイズをリセット",
  "sv": "Återställ position och storlek"
 },
 "預設使用目前書籍的封面。": {
  "en": "Uses the current book cover by default.",
  "ja": "初期設定では現在の本の表紙を使用します。",
  "sv": "Använder omslaget till den aktuella boken som standard."
 },
 "圖片放大倍率": {
  "en": "Image zoom",
  "ja": "画像の拡大率",
  "sv": "Bildzoom"
 },
 "直接拖曳左側預覽調整圖片位置；滾輪或滑桿可縮放。": {
  "en": "Drag the preview to reposition. Use the wheel or slider to zoom.",
  "ja": "プレビューをドラッグして移動。ホイールやスライダーで拡大縮小できます。",
  "sv": "Dra i förhandsgranskningen för att flytta bilden. Zooma med mushjulet eller reglaget."
 },
 "文字大小": {
  "en": "Text size",
  "ja": "文字サイズ",
  "sv": "Textstorlek"
 },
 "行距": {
  "en": "Line spacing",
  "ja": "行間",
  "sv": "Radavstånd"
 },
 "文字對齊": {
  "en": "Text alignment",
  "ja": "文字揃え",
  "sv": "Textjustering"
 },
 "靠左": {
  "en": "Left",
  "ja": "左揃え",
  "sv": "Vänster"
 },
 "置中": {
  "en": "Center",
  "ja": "中央",
  "sv": "Centrera"
 },
 "顯示書名": {
  "en": "Show book title",
  "ja": "書名を表示",
  "sv": "Visa boktitel"
 },
 "顯示作者": {
  "en": "Show author",
  "ja": "著者を表示",
  "sv": "Visa författare"
 },
 "顯示 QR Code": {
  "en": "Show QR code",
  "ja": "QRコードを表示",
  "sv": "Visa QR-kod"
 },
 "QR Code 連結（僅支援 https）": {
  "en": "QR code link (HTTPS only)",
  "ja": "QRコードのURL（HTTPSのみ）",
  "sv": "QR-kodens länk (endast HTTPS)"
 },
 "圖片和編輯在本機完成，不會上傳雲端；長文字可能縮小字體或省略尾段。自訂圖片只用於這次分享，不會覆蓋原始書籍封面，也不寫入書庫。": {
  "en": "Images are made locally, never uploaded. Long text may be shortened. A custom image is used only for this share and never replaces the book cover.",
  "ja": "画像は端末内で作成され、アップロードされません。長文は省略される場合があります。カスタム画像は共有にのみ使われ、表紙は変更されません。",
  "sv": "Bilden skapas lokalt och laddas aldrig upp. Lång text kan förkortas. Egna bilder används bara för delning och ändrar inte bokomslaget."
 },
 "複製圖片": {
  "en": "Copy image",
  "ja": "画像をコピー",
  "sv": "Kopiera bild"
 },
 "儲存 PNG": {
  "en": "Save PNG",
  "ja": "PNGを保存",
  "sv": "Spara PNG"
 },
 "本機資料與備份": {
  "en": "Local data & backups",
  "ja": "ローカルデータとバックアップ",
  "sv": "Lokala data och säkerhetskopior"
 },
 "你的書庫與閱讀筆記優先保存在本機。": {
  "en": "Your library and reading notes are stored locally on this device.",
  "ja": "本棚と読書メモはこの端末に保存されます。",
  "sv": "Ditt bibliotek och dina läsanteckningar sparas lokalt på den här datorn."
 },
 "只有啟用 Notion 匯出時，書摘才會傳送到 Notion。": {
  "en": "Highlights are sent to Notion only when you enable Notion export.",
  "ja": "Notionへのエクスポートを有効にした場合のみ、ハイライトが送信されます。",
  "sv": "Citat skickas till Notion endast när du aktiverar Notion-export."
 },
 "關閉 Märke 後，不會在背景持續同步。": {
  "en": "No background syncing runs after you close Märke.",
  "ja": "Märkeを閉じると、バックグラウンドでの同期は行われません。",
  "sv": "Ingen bakgrundssynkronisering sker när Märke är stängt."
 },
 "🔒 書庫優先保存在本機。僅開啟 Notion 匯出時才會向 Notion 傳送書摘。": {
  "en": "Your library stays on this device. Highlights are sent to Notion only if you enable export.",
  "ja": "本棚のデータはこの端末に保存されます。Notionへのエクスポートを有効にした場合のみ送信します。",
  "sv": "Biblioteket sparas på datorn. Citat skickas till Notion endast om du aktiverar export."
 },
 "請定期下載完整書庫備份。": {
  "en": "Download regular backups of your library.",
  "ja": "定期的にライブラリをバックアップしてください。",
  "sv": "Ladda ned säkerhetskopior regelbundet."
 },
 "正在啟動本機書庫…": {
  "en": "Opening local library…",
  "ja": "ローカル本棚を起動中…",
  "sv": "Öppnar det lokala biblioteket…"
 },
 "你的閱讀筆記，由你掌握": {
  "en": "Your reading notes, your way",
  "ja": "読書メモを自分の手に",
  "sv": "Dina läsanteckningar, på ditt sätt"
 },
 "可透過 USB 讀取 Kindle 書摘，或匯入 My Clippings.txt、Knotes HTML 和 JSON。": {
  "en": "Import highlights from Kindle over USB, or from My Clippings.txt, Knotes HTML and JSON.",
  "ja": "USB接続のKindle、My Clippings.txt、Knotes HTML、JSONからインポートできます。",
  "sv": "Importera citat från Kindle via USB eller från My Clippings.txt, Knotes HTML och JSON."
 },
 "外觀、字級": {
  "en": "Appearance, text size",
  "ja": "外観・文字サイズ",
  "sv": "Utseende, textstorlek"
 },
 "Kindle 與檔案": {
  "en": "Kindle and files",
  "ja": "Kindleとファイル",
  "sv": "Kindle och filer"
 },
 "本機 JSON 備份": {
  "en": "Local JSON backup",
  "ja": "ローカルJSONバックアップ",
  "sv": "Lokal JSON-säkerhetskopia"
 },
 "頭像、用戶名": {
  "en": "Photo, display name",
  "ja": "画像・表示名",
  "sv": "Bild, visningsnamn"
 },
 "僅自動匯出 Notion": {
  "en": "Notion export only",
  "ja": "Notionへのエクスポートのみ",
  "sv": "Endast export till Notion"
 },
 "圖像分享": {
  "en": "Image sharing",
  "ja": "画像共有",
  "sv": "Bilddelning"
 },
 "JSON 無法解析": {
  "en": "Could not parse JSON",
  "ja": "JSONを読み取れません",
  "sv": "Kunde inte läsa JSON"
 },
 "找不到 books 清單": {
  "en": "Books list not found",
  "ja": "書籍一覧が見つかりません",
  "sv": "Ingen boklista hittades"
 },
 "資料庫無法開啟": {
  "en": "Could not open database",
  "ja": "データベースを開けません",
  "sv": "Kunde inte öppna databasen"
 },
 "目前沒有可匯出的書籍。": {
  "en": "No books available to export.",
  "ja": "エクスポートする書籍がありません。",
  "sv": "Inga böcker att exportera."
 },
 "已下載完整書庫 JSON。請保留一份在其他磁碟或雲端。": {
  "en": "Full library backup downloaded. Keep an additional copy elsewhere.",
  "ja": "本棚のJSONを保存しました。別の場所にもコピーを保管してください。",
  "sv": "Bibliotekets JSON har laddats ned. Spara även en kopia på en annan plats."
 },
 "請選擇 HTML、JSON 或 My Clippings.txt": {
  "en": "Choose HTML, JSON or My Clippings.txt",
  "ja": "HTML、JSON、My Clippings.txtを選んでください",
  "sv": "Välj HTML, JSON eller My Clippings.txt"
 },
 "單檔上限 35 MB": {
  "en": "Maximum file size is 35 MB",
  "ja": "ファイルは35MB以下にしてください",
  "sv": "Maximal filstorlek är 35 MB"
 },
 "匯入失敗：": {
  "en": "Import failed:",
  "ja": "インポート失敗：",
  "sv": "Importen misslyckades:"
 },
 "匯出失敗：": {
  "en": "Export failed:",
  "ja": "エクスポート失敗：",
  "sv": "Exporten misslyckades:"
 },
 "無法找到書名": {
  "en": "Could not find book title",
  "ja": "書名が見つかりません",
  "sv": "Kunde inte hitta boktitel"
 },
 "沒有書摘或筆記": {
  "en": "No highlights or notes",
  "ja": "ハイライトやメモがありません",
  "sv": "Inga citat eller anteckningar"
 },
 "書籍數量異常": {
  "en": "Unexpected number of books",
  "ja": "書籍数が異常です",
  "sv": "Oväntat antal böcker"
 },
 "不支援的檔案格式": {
  "en": "Unsupported file format",
  "ja": "未対応のファイル形式",
  "sv": "Filformatet stöds inte"
 },
 "PDF 需使用 Windows 桌面版": {
  "en": "PDF requires the Windows desktop app",
  "ja": "PDFにはWindows版が必要です",
  "sv": "PDF kräver Windows-appen"
 },
 "書名不能留空": {
  "en": "Book title is required",
  "ja": "書名を入力してください",
  "sv": "Boktiteln får inte vara tom"
 },
 "內容不能留空": {
  "en": "Content is required",
  "ja": "内容を入力してください",
  "sv": "Innehåll krävs"
 },
 "名稱不能留空": {
  "en": "Name is required",
  "ja": "名前を入力してください",
  "sv": "Namn krävs"
 },
 "已有同名收藏夾": {
  "en": "A collection with this name already exists",
  "ja": "同名のコレクションがあります",
  "sv": "En samling med det namnet finns redan"
 },
 "請輸入名稱": {
  "en": "Enter a name",
  "ja": "名前を入力してください",
  "sv": "Ange ett namn"
 },
 "儲存失敗：": {
  "en": "Saving failed:",
  "ja": "保存に失敗しました：",
  "sv": "Kunde inte spara:"
 },
 "圖片大小或格式不符": {
  "en": "Invalid image size or format",
  "ja": "画像のサイズか形式が無効です",
  "sv": "Ogiltig bildstorlek eller format"
 },
 "請選擇 JPG、PNG 或 WebP 圖片": {
  "en": "Choose a JPG, PNG or WebP image",
  "ja": "JPG・PNG・WebP画像を選択",
  "sv": "Välj en JPG-, PNG- eller WebP-bild"
 },
 "圖片不可超過 8 MB": {
  "en": "The image must be under 8 MB",
  "ja": "画像は8MB以下にしてください",
  "sv": "Bilden får inte vara större än 8 MB"
 },
 "圖片解析度過高": {
  "en": "Image resolution is too high",
  "ja": "画像解像度が高すぎます",
  "sv": "Bilden har för hög upplösning"
 },
 "無法載入封面：": {
  "en": "Could not load cover:",
  "ja": "表紙を読み込めません：",
  "sv": "Kunde inte läsa omslag:"
 },
 "封面仍然太大，請換一張圖片": {
  "en": "The cover is still too large. Try another image.",
  "ja": "表紙が大きすぎます。別の画像をお試しください。",
  "sv": "Omslaget är fortfarande för stort. Prova en annan bild."
 },
 "封面已載入，請點「儲存書籍資訊」才會正式保存": {
  "en": "Cover loaded. Click Save book details to keep it.",
  "ja": "表紙を読み込みました。「書籍情報を保存」で確定してください。",
  "sv": "Omslaget har lästs in. Klicka på Spara bokuppgifter för att behålla det."
 },
 "無法使用本機備份，已取消刪除": {
  "en": "Local backup unavailable; deletion canceled",
  "ja": "バックアップできないため、削除を中止しました",
  "sv": "Lokal säkerhetskopia saknas; raderingen avbröts"
 },
 "備份失敗，為避免資料遺失，沒有刪除任何記錄：": {
  "en": "Backup failed; no records were deleted:",
  "ja": "バックアップ失敗。記録は削除していません：",
  "sv": "Säkerhetskopieringen misslyckades; inga poster raderades:"
 },
 "請先勾選至少一條書摘／筆記": {
  "en": "Select at least one highlight or note",
  "ja": "ハイライトまたはメモを選択してください",
  "sv": "Välj minst ett citat eller en anteckning"
 },
 "請填寫章節名稱": {
  "en": "Enter a chapter name",
  "ja": "章名を入力してください",
  "sv": "Ange ett kapitelnamn"
 },
 "章節名稱": {
  "en": "Chapter name",
  "ja": "章名",
  "sv": "Kapitelnamn"
 },
 "儲存章節": {
  "en": "Save chapter",
  "ja": "章を保存",
  "sv": "Spara kapitel"
 },
 "起始位置／頁碼": {
  "en": "Start location / page",
  "ja": "開始位置／ページ",
  "sv": "Startposition / sida"
 },
 "結束位置／頁碼（含）": {
  "en": "End location / page (inclusive)",
  "ja": "終了位置／ページ（含む）",
  "sv": "Slutposition / sida (inklusive)"
 },
 "Kindle 位置 #": {
  "en": "Kindle location #",
  "ja": "Kindle位置 #",
  "sv": "Kindle-position #"
 },
 "電子書頁碼": {
  "en": "Ebook page number",
  "ja": "電子書籍のページ",
  "sv": "Sidnummer i e-boken"
 },
 "例如：第三章 · 遙遠的世界": {
  "en": "Example: Chapter 3 · A distant world",
  "ja": "例：第三章・遠い世界",
  "sv": "Exempel: Kapitel 3 · En avlägsen värld"
 },
 "例如：第七章 · 相遇": {
  "en": "Example: Chapter 7 · Encounter",
  "ja": "例：第七章・出会い",
  "sv": "Exempel: Kapitel 7 · Mötet"
 },
 "已匯入的章名會自動顯示。Kindle 檔案通常沒有章名；請依書籍目錄自行填寫位置／頁碼範圍，系統才會自動補齊。不會猜測未知章名。": {
  "en": "Imported chapter names appear automatically. Kindle files usually lack chapters. Add location/page ranges from the table of contents to fill missing names; nothing is guessed.",
  "ja": "インポート済みの章名は自動表示されます。Kindleファイルに章名がない場合は、目次に合わせて位置やページの範囲を設定してください。推測は行いません。",
  "sv": "Importerade kapitelnamn visas automatiskt. Kindle-filer saknar ofta kapitel. Ange sid-/positionsintervall enligt innehållsförteckningen; inga namn gissas."
 },
 "目前已知章節：": {
  "en": "Known chapters:",
  "ja": "登録済みの章：",
  "sv": "Kända kapitel:"
 },
 "請填寫章節名稱和有效的位置／頁碼範圍。": {
  "en": "Enter a chapter and a valid page/location range.",
  "ja": "章名と有効なページ／位置の範囲を入力してください。",
  "sv": "Ange ett kapitel och ett giltigt sid-/positionsintervall."
 },
 "請填妥章名、起點和終點（起點不可大於終點）。": {
  "en": "Enter a chapter and start/end values (start must not exceed end).",
  "ja": "章名と開始・終了を入力してください（開始は終了以下）。",
  "sv": "Ange kapitelnamn och start/slut (start får inte vara större än slut)."
 },
 "目前沒有書摘落在這個範圍。仍要保存對照，以便之後匯入的 Kindle 書摘使用嗎？": {
  "en": "No items match this range yet. Save the mapping for future Kindle imports?",
  "ja": "現在この範囲に一致するハイライトはありません。今後のKindleインポート用に保存しますか？",
  "sv": "Inga citat matchar intervallet ännu. Vill du spara mappningen för framtida Kindle-importer?"
 },
 "根據你設定的章節位置／頁碼對照顯示": {
  "en": "Based on your chapter range mapping",
  "ja": "設定した章の範囲から表示",
  "sv": "Baserat på dina kapitelintervall"
 },
 "來自已匯入資料或使用者手動填寫": {
  "en": "From imported data or your own entry",
  "ja": "インポートまたは手入力による章名",
  "sv": "Från importerad data eller din egen inmatning"
 },
 "只修改這則記錄的章節名稱，不修改書摘文字。若清空後仍顯示章名，請檢查章節對照表。": {
  "en": "Changes only the chapter, not the highlight text. If a chapter remains after clearing it, check chapter mappings.",
  "ja": "章名だけを変更し、引用文は変更しません。消しても章名が出る場合は対照表を確認してください。",
  "sv": "Ändrar bara kapitlet, inte citattexten. Om kapitlet ändå visas, kontrollera kapitelintervallen."
 },
 "推測關聯 · 可確認／拆開": {
  "en": "Suggested link · Confirm or separate",
  "ja": "関連候補・確認／分離できます",
  "sv": "Föreslagen länk · Bekräfta eller dela"
 },
 "搜尋書摘、筆記、章節…": {
  "en": "Search highlights, notes, chapters…",
  "ja": "ハイライト・メモ・章を検索…",
  "sv": "Sök citat, anteckningar, kapitel…"
 },
 "全部類型": {
  "en": "All types",
  "ja": "すべての種類",
  "sv": "Alla typer"
 },
 "只看書摘": {
  "en": "Highlights only",
  "ja": "ハイライトのみ",
  "sv": "Endast citat"
 },
 "只看筆記": {
  "en": "Notes only",
  "ja": "メモのみ",
  "sv": "Endast anteckningar"
 },
 "範圍內的位置": {
  "en": "Locations in range",
  "ja": "範囲内の位置",
  "sv": "Positioner inom intervallet"
 },
 "從 v0.9 開始記錄每次新增的 Kindle 書摘和檔案匯入。": {
  "en": "Imports of Kindle highlights and files have been tracked since v0.9.",
  "ja": "Kindleやファイルのインポート履歴はv0.9以降記録されています。",
  "sv": "Importhistorik för Kindle och filer finns sedan v0.9."
 },
 "先匯入 Kindle 書籍即可自動按作者整理。": {
  "en": "Import Kindle books to group them by author.",
  "ja": "Kindleの本をインポートすると著者別に整理できます。",
  "sv": "Importera Kindle-böcker för att gruppera efter författare."
 },
 "可以在「編輯書籍」或每條記錄的「標籤」按鈕中添加。": {
  "en": "Add tags from Edit book or the Tags button on each item.",
  "ja": "「書籍を編集」や各項目の「タグ」から追加できます。",
  "sv": "Lägg till taggar via Redigera bok eller Taggar för en post."
 },
 "在書籍詳情頁選「移至已刪除」後，書籍才會出現在這裡。": {
  "en": "Use Move to trash on a book to see it here.",
  "ja": "書籍の「ゴミ箱に移動」を選ぶと、ここに表示されます。",
  "sv": "Välj Flytta till papperskorgen för att visa en bok här."
 },
 "已刪除的書籍不會出現在普通書庫、作者、標籤或收藏夾中。即使重新連接 Kindle，也不會偷偷恢復這本書。": {
  "en": "Trashed books are hidden from the library and cannot silently return on Kindle reconnect.",
  "ja": "削除済みの本は本棚に表示されず、Kindle再接続でも勝手に復元されません。",
  "sv": "Böcker i papperskorgen döljs och återställs inte automatiskt när Kindle ansluts igen."
 },
 "舊版本未保存這項時間，因此不會以書摘日期冒充。": {
  "en": "Older versions did not save this date; a highlight date is not used as a substitute.",
  "ja": "旧版ではこの日時を保存していないため、ハイライト日時で代用しません。",
  "sv": "Äldre versioner sparade inte datumet; datum för citat används inte som ersättning."
 },
 "舊版本沒有保留完整匯入歷史；下次有新的 Kindle 筆記匯入後就會顯示在這裡。": {
  "en": "Older versions did not keep full import history. New Kindle imports will appear here.",
  "ja": "旧版ではインポート履歴を保存していません。新しいKindleメモはここに表示されます。",
  "sv": "Äldre versioner sparade inte full importhistorik. Nya Kindle-importer visas här."
 },
 "圖片已在本機產生，沒有上傳雲端。": {
  "en": "Image created locally; nothing uploaded.",
  "ja": "画像は端末内で作成され、アップロードされていません。",
  "sv": "Bilden skapades lokalt; inget har laddats upp."
 },
 "文字過長：預覽末尾已省略，建議縮短海報文字。": {
  "en": "Text is too long and the preview is truncated. Shorten the poster text.",
  "ja": "長文のため末尾を省略しました。文章を短くしてください。",
  "sv": "Texten är för lång och förhandsgranskningen har kortats. Förkorta affischtexten."
 },
 "PNG 已儲存，可分享到其他平台。": {
  "en": "PNG saved. Ready to share.",
  "ja": "PNGを保存しました。共有できます。",
  "sv": "PNG sparad och klar att delas."
 },
 "PNG 已送交瀏覽器下載。": {
  "en": "PNG sent to browser downloads.",
  "ja": "PNGのダウンロードを開始しました。",
  "sv": "PNG har skickats till webbläsarens hämtningar."
 },
 "圖片已複製！可 Ctrl + V 貼上。": {
  "en": "Image copied. Paste with Ctrl + V.",
  "ja": "画像をコピーしました。Ctrl + Vで貼り付けられます。",
  "sv": "Bilden kopierad. Klistra in med Ctrl + V."
 },
 "請在 Windows 桌面版使用複製功能，或按「儲存 PNG」": {
  "en": "Use Copy in the Windows app, or choose Save PNG.",
  "ja": "Windows版のコピー機能を使うか、PNGを保存してください。",
  "sv": "Använd Kopiera i Windows-appen eller välj Spara PNG."
 },
 "未使用圖片。": {
  "en": "No image selected.",
  "ja": "画像なし。",
  "sv": "Ingen bild vald."
 },
 "此書尚無封面，可改用自訂圖片。": {
  "en": "This book has no cover. Upload your own image instead.",
  "ja": "この本に表紙がありません。画像をアップロードできます。",
  "sv": "Boken saknar omslag. Ladda upp en egen bild."
 },
 "使用本書封面；可以拖曳、縮放。": {
  "en": "Using book cover; drag to move and zoom.",
  "ja": "表紙を使用中。ドラッグで移動・拡大できます。",
  "sv": "Använder bokomslaget. Dra för att flytta och zooma."
 },
 "使用本次上傳的圖片，不會修改原封面。": {
  "en": "Using your uploaded image; original cover unchanged.",
  "ja": "アップロード画像を使用中。元の表紙は変更されません。",
  "sv": "Din uppladdade bild används; originalomslaget ändras inte."
 },
 "請選擇要使用的自訂圖片。": {
  "en": "Choose a custom image.",
  "ja": "カスタム画像を選んでください。",
  "sv": "Välj en egen bild."
 },
 "背景圖片載入失敗：": {
  "en": "Could not load background image:",
  "ja": "背景画像を読み込めません：",
  "sv": "Kunde inte läsa bakgrundsbilden:"
 },
 "請輸入筆記內容": {
  "en": "Enter note text",
  "ja": "メモを入力してください",
  "sv": "Skriv en anteckning"
 },
 "筆記不能留空": {
  "en": "Note cannot be empty",
  "ja": "メモを入力してください",
  "sv": "Anteckningen får inte vara tom"
 },
 "請輸入書評內容": {
  "en": "Enter review text",
  "ja": "レビューを入力してください",
  "sv": "Skriv recensionstext"
 },
 "在這裡寫下整本書的閱讀心得……": {
  "en": "Write your overall review here…",
  "ja": "ここに本全体の感想を書く…",
  "sv": "Skriv din recension av hela boken här…"
 },
 "確定刪除這則筆記？建議先下載 JSON 備份。": {
  "en": "Delete this note? Download a JSON backup first.",
  "ja": "このメモを削除しますか？先にJSONバックアップを保存してください。",
  "sv": "Radera anteckningen? Ladda gärna ned en JSON-säkerhetskopia först."
 },
 "確定刪除這本書的書評嗎？原有書摘及個人筆記不會受到影響。": {
  "en": "Delete this review? Highlights and notes will stay untouched.",
  "ja": "このレビューを削除しますか？ハイライトとメモは残ります。",
  "sv": "Radera recensionen? Citat och anteckningar påverkas inte."
 },
 "確定要移除個人頭像嗎？不會影響書庫。": {
  "en": "Remove your profile photo? This will not affect the library.",
  "ja": "プロフィール画像を削除しますか？本棚には影響しません。",
  "sv": "Ta bort din profilbild? Biblioteket påverkas inte."
 },
 "Notion 尚未連接，請先前往偏好設定 → 同步。": {
  "en": "Notion is not connected. Open Preferences → Sync first.",
  "ja": "Notionが未接続です。設定→同期から接続してください。",
  "sv": "Notion är inte anslutet. Gå till Inställningar → Synkronisering."
 },
 "請先在 Notion 建立內部連接，並把目標頁面授權給這個連接。密鑰只會在此電腦加密保存；請勿上傳到 GitHub。": {
  "en": "Create a Notion integration and grant it access to the destination page. Your token stays encrypted on this computer; do not upload it to GitHub.",
  "ja": "Notionの連携を作成し、保存先ページへのアクセスを許可してください。トークンは端末上で暗号化保存し、GitHubに公開しないでください。",
  "sv": "Skapa en Notion-integration och ge den åtkomst till målsidan. Nyckeln lagras krypterad lokalt; lägg den aldrig på GitHub."
 },
 "Notion 中每本書建立一個子頁面；新增書摘追加到頁面，已編輯書摘會更新對應段落。為安全起見，刪除本機筆記不會自動刪除 Notion 上的內容。": {
  "en": "Each book becomes a Notion subpage. New highlights are appended and edits update existing blocks. Deleting local notes will not delete Notion content.",
  "ja": "Notionでは書籍ごとに子ページを作成します。新しいハイライトは追記され、編集は更新されます。端末のメモを消してもNotion上の内容は削除されません。",
  "sv": "Varje bok får en undersida i Notion. Nya citat läggs till och ändringar uppdateras. Att radera lokala anteckningar tar inte bort innehåll i Notion."
 },
 "正在驗證 Notion 連接…": {
  "en": "Testing Notion connection…",
  "ja": "Notionへの接続を確認中…",
  "sv": "Testar anslutningen till Notion…"
 },
 "連接失敗：": {
  "en": "Connection failed:",
  "ja": "接続失敗：",
  "sv": "Anslutningen misslyckades:"
 },
 "上次成功匯出：": {
  "en": "Last successful export:",
  "ja": "最後のエクスポート：",
  "sv": "Senaste lyckade export:"
 },
 "上次錯誤：": {
  "en": "Last error:",
  "ja": "前回のエラー：",
  "sv": "Senaste fel:"
 },
 "正在匯出；書庫較多時需要一些時間…": {
  "en": "Exporting. Large libraries may take a while…",
  "ja": "エクスポート中です。書籍数によって時間がかかります…",
  "sv": "Exporterar. Stora bibliotek kan ta lite tid…"
 },
 "已斷開連接；本機書庫未更動。": {
  "en": "Disconnected. Local library unchanged.",
  "ja": "接続を解除しました。端末の本棚に変更はありません。",
  "sv": "Frånkopplad. Det lokala biblioteket är oförändrat."
 },
 "斷開失敗：": {
  "en": "Could not disconnect:",
  "ja": "接続解除に失敗：",
  "sv": "Kunde inte koppla från:"
 },
 "確認連接": {
  "en": "Confirm connection",
  "ja": "接続を確認",
  "sv": "Bekräfta anslutning"
 },
 "正整數": {
  "en": "Positive integer",
  "ja": "正の整数",
  "sv": "Positivt heltal"
 },
 "暖紙": {
  "en": "Warm paper",
  "ja": "温かな紙",
  "sv": "Varmt papper"
 },
 "深夜": {
  "en": "Night",
  "ja": "深夜",
  "sv": "Natt"
 },
 "留白": {
  "en": "White space",
  "ja": "余白",
  "sv": "Luftigt"
 },
 "山影": {
  "en": "Mountain mist",
  "ja": "山影",
  "sv": "Bergsdimma"
 },
 "青綠": {
  "en": "Jade green",
  "ja": "青緑",
  "sv": "Jadegrön"
 },
 "紙上留白": {
  "en": "Paper notes",
  "ja": "紙の余白",
  "sv": "Pappersnoter"
 },
 "墨綠詩箋": {
  "en": "Forest poem",
  "ja": "深緑の詩箋",
  "sv": "Skogspoesi"
 },
 "光影片語": {
  "en": "Photo notes",
  "ja": "光と影の言葉",
  "sv": "Fotominnen"
 },
 "圓窗詩頁": {
  "en": "Round window",
  "ja": "円窓の詩",
  "sv": "Runt fönster"
 },
 "留白歌頁": {
  "en": "Open lyric page",
  "ja": "余白の歌詞ページ",
  "sv": "Luftig textsida"
 },
 "縱讀海報": {
  "en": "Vertical reading",
  "ja": "縦書きポスター",
  "sv": "Vertikalt läsblad"
 },
 "漂浮拼貼": {
  "en": "Editorial collage",
  "ja": "浮遊コラージュ",
  "sv": "Redaktionellt kollage"
 },
 "溫潤典藏": {
  "en": "Warm classic",
  "ja": "温かなクラシック",
  "sv": "Varm klassiker"
 },
 "夜航墨藍 · 原創星圖": {
  "en": "Midnight-blue star chart",
  "ja": "深夜の星図",
  "sv": "Nattblå stjärnkarta"
 },
 "紙序象牙 · 極簡印刷": {
  "en": "Ivory paper texture",
  "ja": "象牙色の紙",
  "sv": "Elfenbenspapper"
 },
 "霧岫地形 · 山色層疊": {
  "en": "Misty mountain layers",
  "ja": "霧の山並み",
  "sv": "Dimhöljda berg"
 },
 "潮汐植影 · 森綠紙紋": {
  "en": "Tidal botanical green",
  "ja": "潮の植物文様",
  "sv": "Tidvatten och växtmotiv"
 },
 "典雅橫排": {
  "en": "Elegant horizontal",
  "ja": "上品な横書き",
  "sv": "Elegant vågrät text"
 },
 "東方直排": {
  "en": "East Asian vertical",
  "ja": "東洋の縦書き",
  "sv": "Östasiatisk lodrät text"
 },
 "照片海報": {
  "en": "Photo poster",
  "ja": "写真ポスター",
  "sv": "Fotoaffisch"
 },
 "圓圖直排": {
  "en": "Round image + vertical text",
  "ja": "円形画像と縦書き",
  "sv": "Rund bild och lodrät text"
 },
 "上圖下文": {
  "en": "Image above text",
  "ja": "上に画像・下に本文",
  "sv": "Bild över text"
 },
 "縱書下圖": {
  "en": "Vertical text above image",
  "ja": "縦書きと下の画像",
  "sv": "Lodrät text över bild"
 },
 "現代雜誌": {
  "en": "Modern magazine",
  "ja": "モダンな雑誌",
  "sv": "Modernt magasin"
 },
 "編輯頭像": {
  "en": "Edit profile photo",
  "ja": "プロフィール画像を編集",
  "sv": "Redigera profilbild"
 },
 "拖曳圖片調整取景": {
  "en": "Drag image to adjust crop",
  "ja": "ドラッグして位置を調整",
  "sv": "Dra bilden för att justera beskärning"
 },
 "可拖曳的頭像裁切區": {
  "en": "Draggable photo crop area",
  "ja": "ドラッグできる切り抜き領域",
  "sv": "Beskärningsyta som går att dra i"
 },
 "縮小": {
  "en": "Zoom out",
  "ja": "縮小",
  "sv": "Zooma ut"
 },
 "縮放頭像": {
  "en": "Photo zoom",
  "ja": "画像の拡大率",
  "sv": "Zooma profilbild"
 },
 "放大": {
  "en": "Zoom in",
  "ja": "拡大",
  "sv": "Zooma in"
 },
 "圓形預覽": {
  "en": "Round preview",
  "ja": "円形プレビュー",
  "sv": "Rund förhandsgranskning"
 },
 "圓形頭像預覽": {
  "en": "Circular profile photo preview",
  "ja": "丸いプロフィール画像のプレビュー",
  "sv": "Förhandsgranskning av rund profilbild"
 },
 "可拖曳位置，也可用滑鼠滾輪或下方滑桿縮放。": {
  "en": "Drag to reposition or use the mouse wheel or slider to zoom.",
  "ja": "ドラッグで移動、ホイールや下のスライダーで拡大縮小できます。",
  "sv": "Dra för att flytta eller använd mushjulet/reglaget för att zooma."
 },
 "重設": {
  "en": "Reset",
  "ja": "リセット",
  "sv": "Återställ"
 },
 "確認": {
  "en": "Confirm",
  "ja": "確認",
  "sv": "Bekräfta"
 },
 "關閉": {
  "en": "Close",
  "ja": "閉じる",
  "sv": "Stäng"
 }
};
Object.assign(TRANSLATIONS,{
 "立即讀取已連接的 Kindle":{"en": "Read connected Kindle now", "ja": "接続した Kindle を今すぐ読み込む", "sv": "Läs in ansluten Kindle nu"},
 "Kindle 正在讀取中…":{"en": "Reading Kindle…", "ja": "Kindle を読み込み中…", "sv": "Läser Kindle…"},
 "正在尋找已連接的 Kindle…":{"en": "Searching for connected Kindle…", "ja": "接続された Kindle を検索中…", "sv": "Söker efter ansluten Kindle…"},
 "編輯作者照片":{"en": "Edit author photo", "ja": "著者の写真を編集", "sv": "Redigera författarbild"},
 "上傳作者照片":{"en": "Upload author photo", "ja": "著者の写真を追加", "sv": "Lägg till författarbild"},
 "更換作者照片":{"en": "Change author photo", "ja": "著者の写真を変更", "sv": "Ändra författarbild"},
 "移除照片":{"en": "Remove photo", "ja": "写真を削除", "sv": "Ta bort bild"},
 "裁切比例":{"en": "Crop ratio", "ja": "切り抜き比率", "sv": "Beskärningsformat"},
 "直式長方形（4:5）":{"en": "Portrait (4:5)", "ja": "縦長（4:5）", "sv": "Stående (4:5)"},
 "正方形（1:1）":{"en": "Square (1:1)", "ja": "正方形（1:1）", "sv": "Kvadrat (1:1)"},
 "拖曳照片調整取景":{"en": "Drag photo to adjust crop", "ja": "ドラッグして位置を調整", "sv": "Dra bilden för att justera utsnittet"},
 "按時間":{"en":"By date","ja":"日付順","sv":"Efter datum"},
 "有筆記優先":{"en":"Notes first","ja":"メモ付き優先","sv":"Anteckningar först"},
 "按書摘日期排列":{"en":"Sort by highlight date","ja":"ハイライトの日付順に並べ替え","sv":"Sortera efter citatets datum"},
 "由舊到新（再按一次反轉）":{"en":"Oldest first (click again to reverse)","ja":"古い順（再度クリックで逆順）","sv":"Äldst först (klicka igen för omvänd ordning)"},
 "由新到舊（再按一次反轉）":{"en":"Newest first (click again to reverse)","ja":"新しい順（再度クリックで逆順）","sv":"Nyast först (klicka igen för omvänd ordning)"},
 "將附有個人筆記的書摘優先顯示":{"en":"Highlights with personal notes first","ja":"個人メモのあるハイライトを優先表示","sv":"Visa citat med egna anteckningar först"},
 "尚未上傳作者照片":{"en": "No author photo", "ja": "著者の写真はありません", "sv": "Ingen författarbild"},
 "圖片僅保存在本機，可再次上傳並調整取景。":{"en": "Saved locally. Upload again to adjust the crop.", "ja": "写真はこの端末のみに保存されます。再アップロードして調整できます。", "sv": "Bilden sparas lokalt. Ladda upp igen för att ändra utsnittet."},
 "未上傳照片時顯示預設佔位圖。":{"en": "A placeholder is shown until you add a photo.", "ja": "写真がない場合は仮の画像を表示します。", "sv": "En platshållare visas tills du lägger till en bild."},
 "預覽":{"en": "Preview", "ja": "プレビュー", "sv": "Förhandsgranskning"},
 "拖曳圖片，或使用滑桿、滾輪調整大小。確認後才會儲存。":{"en": "Drag or zoom the image. Nothing is saved until you confirm.", "ja": "画像をドラッグまたは拡大縮小できます。確認するまで保存されません。", "sv": "Dra eller zooma bilden. Inget sparas förrän du bekräftar."}
});
let selected='zh-Hant';
try { const stored=localStorage.getItem(KEY); if(LANGS.includes(stored))selected=stored; } catch {}
function language(){return selected;}
function t(value){
 const src=String(value ?? '');
 if(selected==='zh-Hant')return src;
 const found=TRANSLATIONS[src];
 return found && found[selected] ? found[selected] : src;
}
function setLanguage(next){
 if(!LANGS.includes(next))return false;
 selected=next;
 try{localStorage.setItem(KEY,next);}catch{}
 document.documentElement.lang=next;
 document.documentElement.dataset.uiLanguage=next;
 return true;
}
const originalNodes=new WeakMap();
const originalAttrs=new WeakMap();
const IGNORE='.txt,.booktitle,.bookauthor,.bookcategory,.book-heading h1,.book-heading .author,.entry-chapter,.account-username,.section-entry-text,.book-review-text,.review-editor-input,.review-editor,.poster-text,.section-book-label,.section-book-grid,.section-item-text strong,.section-entry,.chapter-known,.kindle-preview-user';
function translateNode(n){
 if(!n.parentElement || n.parentElement.closest(IGNORE))return;
 const src=originalNodes.get(n)??n.nodeValue;
 if(!src||!src.trim()||!TRANSLATIONS[src.trim()])return;
 if(!originalNodes.has(n))originalNodes.set(n,src);
 const start=src.match(/^\s*/)[0],end=src.match(/\s*$/)[0];
 const next=start+t(src.trim())+end;
 if(n.nodeValue!==next)n.nodeValue=next;
}
function applyDom(root=document){
 const rootEl=root.nodeType===9 ? root.documentElement : root;
 if(!rootEl)return;
 const walker=document.createTreeWalker(rootEl,NodeFilter.SHOW_TEXT);
 let n;while((n=walker.nextNode()))translateNode(n);
 const elems=[rootEl,...rootEl.querySelectorAll('[placeholder],[title],[aria-label],[alt]')];
 for(const element of elems){
  if(element.closest && element.closest(IGNORE))continue;
  for(const attr of ['placeholder','title','aria-label','alt']){
   if(!element.hasAttribute || !element.hasAttribute(attr))continue;
   let rec=originalAttrs.get(element);if(!rec){rec={};originalAttrs.set(element,rec);}
   const src=rec[attr]??element.getAttribute(attr);
   if(!TRANSLATIONS[src])continue;
   rec[attr]=src;const next=t(src);if(element.getAttribute(attr)!==next)element.setAttribute(attr,next);
  }
 }
}
let observing=false;
let queue=false;
function observe(){
 if(observing||!document.body)return;
 observing=true;
 const mo=new MutationObserver(mutations=>{
   if(queue || !mutations.some(m=>m.type==='childList'))return;
   queue=true;
   queueMicrotask(()=>{queue=false;applyDom();});
 });
 mo.observe(document.body,{subtree:true,childList:true});
 applyDom();
}
function count(kind,n){
 const no=Number(n)||0;
 const forms={books:{'zh-Hant':'本書',en:no===1?'book':'books',ja:'冊',sv:no===1?'bok':'böcker'},entries:{'zh-Hant':'條記錄',en:no===1?'entry':'entries',ja:'件の記録',sv:no===1?'post':'poster'}};
 const unit=forms[kind]?.[selected]||kind;
 return `${no} ${unit}`;
}
function page(p){return selected==='en'?`Page ${p}`:selected==='ja'?`${p}ページ`:selected==='sv'?`Sida ${p}`:`第 ${p} 頁`;}
function location(p){return selected==='en'?`Location ${p}`:selected==='ja'?`位置 ${p}`:selected==='sv'?`Position ${p}`:`位置 ${p}`;}
function newBooks(n){
 const x=Number(n)||0;
 if(selected==='en')return `● ${x} ${x===1?'book has':'books have'} new items`;
 if(selected==='ja')return `● ${x}冊の本に新着項目`;
 if(selected==='sv')return `● ${x} ${x===1?'bok har':'böcker har'} nytt innehåll`;
 return `● ${x} 本書有新內容`;
}
function newHighlights(total,highlights,notes){
 if(selected==='en')return `${total} unread · ${highlights} highlights, ${notes} notes`;
 if(selected==='ja')return `未読${total}件 · ハイライト${highlights}件、メモ${notes}件`;
 if(selected==='sv')return `${total} olästa · ${highlights} citat, ${notes} anteckningar`;
 return `${total} 條未查看 · ${highlights} 書摘、${notes} 筆記`;
}
function visibleCount(displayed,total,groups){
 if(selected==='en')return `Showing ${displayed} / ${total} entries · ${groups} reading groups`;
 if(selected==='ja')return `${displayed} / ${total} 件を表示 · ${groups} 組の読書内容`;
 if(selected==='sv')return `Visar ${displayed} / ${total} poster · ${groups} läsgrupper`;
 return `顯示 ${displayed} / ${total} 條記錄 · ${groups} 組閱讀內容`;
}
function savedBooks(books,entries,live){
 if(selected==='en')return `${live?'Saved':'Local storage enabled'} · ${count('books',books)} · ${count('entries',entries)}`;
 if(selected==='ja')return `${live?'保存済み':'ローカル保存は有効です'} · ${count('books',books)} · ${count('entries',entries)}`;
 if(selected==='sv')return `${live?'Sparat':'Lokal lagring aktiverad'} · ${count('books',books)} · ${count('entries',entries)}`;
 return `${live?'已儲存':'本機儲存已啟用'} · ${count('books',books)} · ${count('entries',entries)}`;
}
window.MarkeI18n={t,language,setLanguage,applyDom,observe,langs:LANGS,count,page,location,newBooks,newHighlights,visibleCount,savedBooks};
document.addEventListener('DOMContentLoaded',observe,{once:true});
setLanguage(selected);
})();
