# CHAOS PARTY／混亂派對

支援 2～16 人在同一張地圖即時跑動、衝刺和搶分的網頁派對遊戲。輸入暱稱、開房，分享六位代碼或邀請連結。預設三輪共享競技場，也能切換到 26 款經典迷你遊戲。

## 本機啟動

需要 Node.js 22 以上。進入專案根目錄後執行：

```shell
npm ci
npm start
```

在瀏覽器開啟 `http://localhost:3000`。本機的網頁和 WebSocket 用同一個伺服器。要同時扮演兩位玩家，可使用兩個獨立瀏覽器或不同的無痕工作階段。兩位玩家各填寫暱稱並按「我準備好了」，由房主開始。

同一個 Wi-Fi 下，其他裝置可開啟 `http://<主機區網 IP>:3000`，例如 `http://192.168.1.30:3000`。若連不到，確認主機防火牆允許該區網的 TCP 3000。區網網址供同一網路使用，跨網路請依下方方式公開部署。

## 從 GitHub 公開部署

同一個 GitHub 儲存庫部署兩個服務。Vercel 提供網頁，Render 或其他支援 WebSocket 的常駐 Node.js 服務管理房間、玩家和倒數。這份後端使用單執行個體的記憶體狀態。Vercel Functions 的 WebSocket 公開測試版有連線執行上限，且新連線可能落在不同執行個體，因此本專案使用常駐服務。 [Vercel WebSocket 說明](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections) · [Render WebSocket 說明](https://render.com/docs/websocket)

如果這個資料夾還沒連到 GitHub，先在 GitHub 建立空白儲存庫，再從專案根目錄執行下列指令。將網址換成自己的儲存庫。

```shell
git init -b main
git add .
git commit -m "Build Chaos Party"
git remote add origin https://github.com/YOUR_ACCOUNT/chaos-party.git
git push -u origin main
```

### 建立後端服務

1. 將這個資料夾的程式推到 GitHub 儲存庫。提交 `package-lock.json`，保留根目錄的 `vercel.json`。
2. 在 Render 建立 **Web Service**，選擇該 GitHub 儲存庫，執行環境選 Node.js。Root Directory 使用儲存庫根目錄，Build Command 填 `npm ci --omit=dev`，Start Command 填 `npm start`，Health Check Path 填 `/health`。維持單一執行個體。 [Render Web Services](https://render.com/docs/web-services)
3. 記下服務網址，例如 `https://chaos-party-server.onrender.com`。瀏覽 `/health` 應回傳 `{"ok":true}`。公開 WebSocket 網址為 `wss://chaos-party-server.onrender.com/ws`。 [Render WebSocket 說明](https://render.com/docs/websocket)

### 建立 Vercel 網頁

1. 在 Vercel 選 **Add New → Project**，匯入同一個 GitHub 儲存庫。將 Root Directory 保持在專案根目錄。`vercel.json` 已指定 `npm run build` 與 `dist`。 [從 GitHub 部署至 Vercel](https://vercel.com/docs/git/vercel-for-github) · [Vercel 專案設定](https://vercel.com/docs/project-configuration)
2. 在 Vercel 的環境變數新增 `PUBLIC_WS_URL`，填入完整的 `wss://…/ws` 網址，再部署。若需要 Vercel Preview，請為其環境另外設定相同變數。
3. 在 Render 設定 `ALLOWED_ORIGINS` 為 Vercel 網頁的完整來源，例如 `https://chaos-party.vercel.app`。使用自訂網域或預覽網址時，把每個需要的來源用逗號分開，來源的結尾不要帶斜線。儲存後重新部署後端。
4. 開啟 Vercel 網址，等首頁顯示「即時伺服器已連線」。確認正式部署允許朋友造訪。房主開房後，按房間代碼旁的「複製邀請」，將連結傳給朋友。朋友也可以直接開啟同一個 Vercel 網址，手動輸入房間代碼。

| 環境變數 | 設定位置 | 用途 |
| --- | --- | --- |
| `PUBLIC_WS_URL` | Vercel 建置 | 瀏覽器連線的公開 `wss://…/ws` 位址。本機未設定時連到同源 `/ws`。 |
| `ALLOWED_ORIGINS` | Node.js 後端 | 跨來源網站清單。使用逗號分隔完整來源。 |
| `PORT` | Node.js 後端 | 預設 3000。使用託管平台提供的連接埠。 |
| `BIND_HOST` | Node.js 後端 | 預設 `0.0.0.0`。只做本機測試也可設為 `127.0.0.1`。 |

伺服器重啟或重新部署會清除進行中的房間。短暫斷線時，同一瀏覽器分頁可憑工作階段重新加入原房間。已完成的比賽紀錄、音量和角色設定保留在該瀏覽器。房主斷線 15 秒後由線上的真人玩家接任。無人在線的房間會在 20 分鐘後清理。

## 遊玩與計分

### 即時共享競技場

- 電腦用 **WASD／方向鍵**或按住地圖移動，按 **空白鍵**衝刺。手機用左下搖桿和右下衝刺鍵。伺服器判定移動、碰撞和機關，所有人都從同一張場地的即時狀態遊玩。
- **搶星亂鬥**踩到星星就得分。衝刺撞到對手可以讓他掉星。藍星 1 分，金星 3 分。
- **皇冠追逐**拿到皇冠後持續得分。用衝刺撞持有者就能搶走皇冠。
- **熱區爭奪**待在發光的圈裡就得分，獨佔的得分速度加倍。熱區會換到另一個位置。
- 一場比賽會輪替場地。回合內會出現地板爆破、金星雨或全員加速等變化。地上紅圈是預警，看到就先跑開。
- 倒數前的規則直接疊在場地上，準備好可按「進入競技場」。開始後也可以按「玩法」再看。觀戰者看到的是同一場地和同一批玩家的移動。
- 首頁可以直接選一個競技場模式和 AI 試玩。房主可在「房間規則」把「對戰方式」切成「經典迷你遊戲」。

### 經典迷你遊戲與共通規則

1. 選暱稱、頭像及代表色。加入後可在房間修改角色。房主可調整人數、回合、類型、難度、節奏、倍率、抽選方式、混亂事件與道具，還能加 AI、鎖房、管理名單及轉移房主。
2. 經典模式看完三步驟和互動示範後，按「看懂了，準備開始」。所有在線真人確認後同步倒數。多人標準節奏到 42 秒會自動繼續，單人練習會等玩家確認。秘密選擇由伺服器收集，揭曉前玩家只會收到自己的遊戲資訊。
3. 每輪名次換算 20～100 基礎分。同名次按平均名次換算，無有效操作得 0 分。手速與反應遊戲以伺服器接收時間和觀測到的 RTT 估計單程延遲，補償上限為 120 毫秒。
4. 回合結算可以看分數明細並準備進下一輪。此時可使用道具，否決卡和轉運卡則依說明在轉盤階段使用。背包上限三張，每輪限用一張。最終按累積總分頒獎，表現稱號依該場紀錄判定。
5. 在經典圖鑑選「練習」可重複練同一款。隨機場次會輪替類型。移動遊戲可使用方向鍵或 WASD，顯示數字鍵提示的選項題也可用鍵盤作答。
6. 大廳、教學、各遊戲類別和結算會切換配樂。設定中可分開開關「背景音樂」與「遊戲音效」。

## 測試

```shell
npm test
npm run test:browser
npm run build
```

瀏覽器案例需要本機 Chromium 系瀏覽器。Windows 會找已安裝的 Chrome 或 Edge，也可用 `BROWSER_PATH` 指定執行檔。其他平台可以設定這個變數，或執行 `npx playwright-core install chromium` 下載測試用 Chromium。可選擇設定 `QA_SCREENSHOT_DIR` 儲存桌面和手機首頁截圖。

| 驗證項目 | 案例 |
| --- | --- |
| 共用競技場 | 驗證三種模式的地圖、衝刺碰撞、事件、計分、斷線恢復及截止結算。兩位玩家和觀眾會收到相同的場地狀態。 |
| 26 款迷你遊戲 | 各測 2、5、16 人及三個難度。確認能接收合法操作、顯示玩家當下畫面、在時限內結算。另測全員逾時。 |
| 個別規則 | 少數決同邊零分及同名次，猜心平均值與目標，密碼重複數字計算，迷宮可解性，假答案投票限制，倍率及條件式稱號。 |
| 雙人與多人同步 | 獨立 WebSocket 客戶端用代碼加入，測試兩名玩家與觀戰者的同步狀態、對外來源限制，以及 16 人的房間上限。 |
| 不同裝置操作 | Chrome 桌面視窗、手機與平板模擬設定。競技場測試桌面鍵盤、手機搖桿，以及從另一個瀏覽器看到移動。經典流程則測試互動示範、邀請連結、聊天室及觀戰。 |
| 斷線、房主離線 | 關閉 WebSocket，確認離線標示、房主交接、原工作階段重連及房間回收。瀏覽器測試另驗證重整後恢復座位。 |
| 超時與多輪 | 連打三輪，測逾時棄權、重複提交、進入結算、下載 PNG、打開本機紀錄、回大廳及重開。 |
| 單人練習 | 從圖鑑選擇指定遊戲，與三名 AI 完成單輪結算。 |

正式部署後，可用桌機走 Wi-Fi、手機關閉 Wi-Fi 並使用行動網路，從同一個 Vercel 網址加入預設的共享競技場。雙方移到中央時應能看到對方角色，可以跑去搶同一顆星並在下一輪試著用衝刺奪冠。另用平板觀戰或在回合中重整其中一個分頁，確認連回原本的場地和角色。

## 專案結構

- `public/` 是繁體中文前端、遊戲圖鑑、音效、個人資料和圖片輸出。
- `server/index.js` 提供本機網頁、WebSocket、心跳、來源驗證和健康檢查。
- `server/rooms.js` 處理房間生命週期、身分驗證、同步、AI、道具和混亂事件。
- `server/games/` 有 26 個獨立遊戲模組。共用層定義初始化、公開畫面、操作驗證、時間更新、排名資料、斷線與清理介面。
- `server/games/arena.js` 執行競技場的權威模擬。房間控制訊息與高頻場地快照是不同訊息。畫圖、插值和輸入採樣由 `public/arena-stage.js` 處理。
- `server/results.js` 統一換算名次積分，計算總排行榜及派對稱號。
- `test/` 有遊戲規則、WebSocket 房間測試及實際瀏覽器測試。
