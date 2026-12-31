# 作品資料與舊站相容性

首頁與詳細頁從 js/data.mjs 匯入 catalog() 取得作品清單，再以 loadBanner(id) 讀取單一作品。使用 HTTP 提供靜態檔案，所有網址保留 Pages 子路徑。

在 data/banners.json 登記唯一 id、原名 name、雙語 region、上架狀態 publication、count 和 columns。依 id 建立同名目錄，無健康資料的作品可參考 feline-arcana。公開任務使用外部 HTTPS 圖片網址，保留原名且不要把編號加入無編號任務。

- info.json 的 source 為 null 時不抓健康資料。legacy 讀取現有 data.js，health 讀取同目錄 health.json。外部連結放 links。
- missions.json 的 id 永久固定。displayOrder 從 1 起、不可重複，與選填的 playOrder 和 number 分開。清明的拼圖按 pos 倒序，列表仍按原順序。舊來源以 pos 對應，原名優先採用最新快照，缺列時保留清單名稱。若上游重排或補洞，須先核對原始 GUID 與槽位再更新對應，不能自動依名稱合併。
- health.json 格式為含 generatedAt 和 missions 陣列的物件。每列以 id 關聯，包含 status、missing、total。僅接受 OK、AT_RISK、CRITICAL、DEAD 或空狀態。無資料計入 unknown。上架狀態獨立。健康更新不得改寫人工清單。
- 執行 node --test tests/data.test.mjs 驗證相容性。測試直接比對現有快照，正常更新後不需修改統計常數。

## 作品預覽與網址

首頁讀取作品資料計算狀態，僅顯示封面或第一排徽章。info.json 的 cover 為選填圖片路徑，illustration 為 true 時會加上示意圖標示。設定 fullCover 可完整顯示封面。清明的 scroll.startRow 從 0 起算，每五秒上捲一排，首頁及詳細頁分別使用 128px 和 256px 縮圖，列表使用 96px 縮圖。縮圖失敗時讀取原圖，再失敗則顯示替代圖示。作品清單中 hidden 為 true 時不列入首頁、搜尋或詳細頁。月光下的歌劇院取自 info.json 的 Bannergress 連結，封面使用 Bannergress 網址，任務圖按 GUID 配對 Google 圖片網址，上架狀態不代表健康狀態。任務名稱保持原文。

以 python -m http.server 8000 --bind 127.0.0.1 啟動本機預覽，開啟 http://127.0.0.1:8000/ 。作品網址為 #/banner/{id}，任務定位為 #/banner/{id}/mission/{missionId}。語言與主題分別儲存於 lang、theme。

## 問答攻略

info.json 設定 passphrases 為 true，並在同一目錄提供 passphrases.json 陣列。每筆包含固定 id、missionId、步驟 step、Portal 名稱 portal。手動加入 question、hint、answer 和 note，保留原始字元及空白。無答案時省略 answer。不得用來源更新直接覆蓋人工欄位。問答連結為 #/banner/{id}/passphrases/{問答 id}。

兩組作品的問答點來自各自 Bannergress 作品中的 enterPassphrase 步驟。Portal 名稱缺漏時保留 null。此資料不代表目前遊戲內的健康狀態。

## 任務操作

info.json 啟用 steps 時，同目錄的 steps.json 以網站任務 id 對應 Bannergress 的步驟陣列，依原始順序保存 portal 和 objective。來源未提供名稱時保留 null。摘要按操作種類計數，展開列逐步顯示，問答按任務 id 和步驟序號定位。步驟總數與 Intel 健康檢查的分母獨立，不得以缺名推算消失數。更新時須核對任務對應與問答序號，並檢查測試中的快照統計。

## 整組健康檢查

兩個公開作品讀取各自的 health.json。清明由舊 CSV 初始化，根目錄 data.js 保留為舊版快照，後續不必覆蓋。機器人每次完成整組檢查會以 CSV 任務 GUID 比對 missions.json，並用 steps.json 的 Portal GUID 核對消失清單。只更新完整且較新的作品，網站重整後生效。工作副本不自動推送。新作品必須先在機器人任務清單中登記才能執行檢查。

missingGuids 為空陣列代表檢查確認無消失，未提供時才依 Bannergress 的 unavailable 標記略過。摘要、搜尋、操作順序、問答分頁共用篩選結果，保留原始序號作為問答定位鍵。新 GUID、任務改名、步驟數變動時先核對來源及更新對應，避免覆蓋人工內容。健康同步不會自動重抓路線或改寫問答。

## 地點與問答來源

info.json 啟用 locations 後，locations.json 的 ranges 按任務 number 套用 start 到 end（含兩端），area 和 place 為維基原文。overrides 以固定任務 id 覆寫，例如 {"0437":{"area":"台中","place":"科博館"}}。沒有資料就不顯示。source 記錄地點來源網址。

passphrases.json 的 sources 依 question、answer、hint 各自記錄來源陣列。excel 顯示為「作者提供」，wiki 指 wikiSource，player 指經維護者核對的玩家回報。保留仍支持該欄位的來源，不記錄投稿者的私人聯絡資料。

每組作品可在 info.json 設定 feedbackForm。不設定或為 null 時隱藏。url 只接受 HTTPS 表單連結。選填的 fields 以 banner、mission、id、portal 分別對應表單預填參數名稱，傳送作品名稱、任務編號、問答固定 ID、Portal 名稱。step 和 type 帶入原始步驟與投稿類別。兩組共用 data/feedback.json，空物件會隱藏入口。每組 contributions.json 依問答 ID 和 Portal 合併已核准欄位，保留其他原始來源。不預填答案，不自動發送或改寫資料。建議表單另收題目、建議答案和修正說明，確認後才更新 JSON。
