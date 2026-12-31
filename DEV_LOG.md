# ViChat 施工日誌

---

## 2026-04-15 — Day 1：專案初始建構

### 完成項目

1. **專案初始化**
   - 使用 Vite + React 18 + TypeScript 模板建立專案
   - 安裝所有依賴：react-router-dom、zustand、tailwindcss、react-markdown、pdfjs-dist

2. **型別定義** (`src/types/index.ts`)
   - `Message` — 含 id、role、content（支援文字與多媒體陣列）、timestamp、model
   - `MessageContent` — 支援 text 與 image_url 兩種格式
   - `ChatSession` — 對話容器：id、title、messages、createdAt、updatedAt
   - `Settings` — apiKey、selectedModel、contextSize、systemPrompt
   - `ModelSwitchEvent` — 模型切換事件紀錄

3. **localStorage 工具** (`src/utils/storage.ts`)
   - `loadSessions` / `saveSessions` — 對話資料的持久化讀寫
   - `loadSettings` / `saveSettings` — 設定的持久化讀寫
   - 所有操作都有 try/catch 保護

4. **OpenRouter API** (`src/utils/openrouter.ts`)
   - `sendMessage()` — 呼叫 OpenRouter API，自動注入模型身份到 system prompt
   - `MODEL_LIST` — 10 個預設模型清單
   - `NO_VISION_MODELS` — 不支援視覺的模型黑名單
   - 完整的錯誤處理

5. **Zustand Stores**
   - `settingsStore.ts` — 設定狀態管理，自動同步 localStorage
   - `chatStore.ts` — 對話狀態管理：createSession、deleteSession、addMessage、setActiveChat、updateSessionTitle

6. **UI 元件**
   - `ModelSelector.tsx` — 模型下拉選單，支援自訂模型 ID
   - `MessageBubble.tsx` — 訊息泡泡，支援 Markdown 渲染、圖片顯示、模型標註
   - `ChatWindow.tsx` — 對話主視窗，含輸入框、檔案上傳（圖片/PDF/TXT）、拖曳上傳、loading 動畫、錯誤提示
   - `Sidebar.tsx` — 側邊欄，含對話清單、新對話按鈕、設定入口、相對時間顯示、右鍵刪除

7. **頁面**
   - `SettingsPage.tsx` — API Key、模型選擇、Context 大小滑桿、System Prompt
   - `ChatPage.tsx` — 完整對話介面，含模型切換對話框（帶歷史繼續 / 開新對話）、手機版漢堡選單

8. **路由與樣式**
   - `App.tsx` — BrowserRouter 路由設定
   - `index.css` — Tailwind CSS 引入、深色主題滾動條、Markdown code block 樣式
   - `vite.config.ts` — 加入 @tailwindcss/vite plugin

### 目前狀態
- Build 成功 ✅
- TypeScript 通過 ✅
- 瀏覽器測試通過（桌面版 & 手機版 RWD）✅

---

## 2026-04-15 — Day 1 追加：模型清單動態同步

### 改動內容

1. **OpenRouter 模型 API 整合** (`src/utils/openrouter.ts`)
   - 新增 `fetchModels()` — 從 `https://openrouter.ai/api/v1/models` 即時抓取所有可用模型
   - 新增 `ModelInfo` 型別 — 包含 id、name、context_length、pricing、architecture
   - 加入 1 小時快取機制（存 localStorage），避免重複請求
   - 原本的靜態 `MODEL_LIST` 改名為 `FALLBACK_MODEL_LIST`，當 API 抓取失敗時使用
   - 移除硬編碼的 `NO_VISION_MODELS`，改用模型 metadata 的 modality 判斷

2. **ModelSelector 全面重寫** (`src/components/ModelSelector.tsx`)
   - 從簡單 `<select>` 改為自訂下拉面板
   - 支援即時搜尋篩選（多關鍵字，例如 "claude sonnet"）
   - 每個模型顯示：名稱、完整 ID、context 長度、每百萬 token 價格
   - 目前選中的模型有紫色高亮標記
   - 保留「手動輸入模型 ID」功能
   - 點擊外部自動關閉下拉面板

3. **ChatPage 更新** (`src/pages/ChatPage.tsx`)
   - 手機版頂部模型選擇器也使用動態清單

### 測試結果
- 搜尋 "claude" → 正確篩選出所有 Claude 模型 ✅
- 搜尋 "gemini" → 正確篩選出所有 Gemini 模型 ✅
- 每個模型顯示 context 長度和價格 ✅
- API 失敗時 fallback 到預設清單 ✅

### 待辦 / 已知問題
- [x] ~~Capacitor Android 打包尚未設定~~ → Day 1 完成
- [ ] 對話中切換模型的分隔線視覺效果需驗證
- [ ] 可考慮加入模型分類（按供應商分組）

---

## 2026-04-15 — Day 1 追加：Bug 修復 + 設定頁改善 + Android 打包

### Bug 修復
1. **API Key 認證失敗修復** (`src/utils/openrouter.ts`)
   - API Key 加上 `.trim()` 清除前後空白
   - 送出訊息時改用 `useSettingsStore.getState()` 確保讀取最新設定值
2. **設定頁新增「測試連線」按鈕** (`src/pages/SettingsPage.tsx`)
   - 顯示詳細錯誤資訊（HTTP 狀態碼、Key 前 10 字元、Key 長度）
   - 幫助使用者排查 Key 格式問題

### 設定頁改善
1. **Context 大小說明文字改善** — 改為「歷史訊息條數」，說明 10 條 ≈ 5 個來回問答
2. **新增 OpenRouter 快捷連結** — 查看用量與帳單、管理 API Keys、瀏覽所有模型

### Capacitor Android 打包
1. **安裝** `@capacitor/core`、`@capacitor/cli`、`@capacitor/android`
2. **初始化** — App ID: `com.vi.chat`、App Name: `ViChat`、Web Dir: `dist`
3. **路由改為 HashRouter** — `BrowserRouter` 在 Capacitor WebView 中無法正常運作，改用 `HashRouter`
4. **新增 Android 平台** — `npx cap add android`，已同步 web 資產
5. **server.cleartext** 設為 `true`

### 打包 APK 步驟（需要 Android Studio）
1. 安裝 Android Studio（含 Android SDK）
2. 用 Android Studio 開啟專案中的 `android` 資料夾
3. 等待 Gradle sync 完成
4. Build → Build Bundle(s) / APK(s) → Build APK(s)
5. APK 產出在 `android/app/build/outputs/apk/debug/app-debug.apk`

### 目前狀態
- Web Build 成功 ✅
- Android 專案已建立並同步 ✅
- 等待使用者安裝 Android Studio 後即可打包 APK

### 待辦 / 已知問題
- [x] ~~Android 打包後需實機測試~~ → APK 已產出於 `apk-output/ViChat.apk`
- [ ] 對話中切換模型的分隔線視覺效果需驗證
- [ ] 可考慮加入模型分類（按供應商分組）

---

## 2026-04-26 — Day 2：使用者體驗小功能

### 新增功能

1. **訊息複製按鈕** (`src/components/MessageBubble.tsx`)
   - 每個訊息泡泡下方 hover 時出現「📋 複製」按鈕
   - 使用 `navigator.clipboard` API（含 fallback 給非 HTTPS 環境）
   - 複製成功會顯示「✓ 已複製」1.5 秒

2. **對話匯出為 Markdown** (`src/utils/export.ts` + `ChatWindow.tsx`)
   - 新增 `sessionToMarkdown()` 把對話轉成 Markdown 格式
   - 新增 `downloadMarkdown()` 觸發瀏覽器下載
   - 對話頂部 header 加上「📥 匯出」按鈕
   - 匯出檔名用對話標題，自動清除非法字元
   - 內容包含：標題、時間戳、訊息數、每則訊息含角色與時間

3. **重新命名對話標題** (`ChatWindow.tsx` + `chatStore.ts`)
   - 點擊頂部標題即可進入編輯模式（紫色邊框輸入框）
   - 標題後面有 ✎ icon 提示可編輯
   - Enter 儲存、Esc 取消、blur 也會自動儲存
   - 修改會同步到 Sidebar 對話清單（chatStore 已有 `updateSessionTitle` 方法）

### Capacitor APK 重新打包
- Web build → `npx cap sync android` → `gradlew assembleDebug`
- 輸出：`apk-output/ViChat.apk` (4.3MB)

### 修復記錄（Day 1 後續）
- **PC-cillin 防毒擋 localhost** → vite.config 加 `server.host = '127.0.0.1'`，改用 `http://127.0.0.1:5173`

### 修復 (Day 2 後續)
1. **手機看不到複製按鈕** — 原本使用 `opacity-0 group-hover:opacity-100`（純 hover 顯示），手機沒有 hover 所以看不到
   - 改為 `opacity-70 lg:opacity-0 lg:group-hover:opacity-100`：手機永遠顯示 70%，桌機保留 hover 才顯示的乾淨效果
2. **手機匯出按鈕沒反應** — Android WebView 不支援 `<a download>` 觸發下載
   - 安裝 `@capacitor/share` 與 `@capacitor/filesystem` plugin
   - `utils/export.ts` 加入平台偵測：`Capacitor.isNativePlatform()`
   - 手機端：寫入 cache directory，再用系統分享面板讓使用者選擇傳到 Line/Drive/檔案 App
   - 瀏覽器端：保留原本的 blob download
   - APK 體積：4.3MB → 7.4MB（多了兩個 plugin）

### 待辦 / 已知問題
- [ ] 對話中切換模型的分隔線視覺效果需驗證
- [ ] 可考慮加入模型分類（按供應商分組）
- [ ] 可考慮加入「匯出全部對話」批次功能

---

## 2026-05-07 — Day 3：記憶功能（永久記憶 + 對話摘要）

### 設計決策
評估了三種方案：(A) 摘要記憶、(B) 全域記憶、(C) RAG 向量檢索。
RAG 對個人對話 App 是 overkill，最終選擇 **A + B 組合**：
- B 適合「關於使用者的固定事實」（職業、稱呼偏好等）
- A 適合「對話超過 contextSize 後的脈絡延續」

### 新增功能

1. **型別擴充** (`src/types/index.ts`)
   - `Settings.globalMemory: string` — 永久記憶 / 角色卡
   - `ChatSession.summary?: string` — 對話摘要
   - `ChatSession.summaryUpdatedAt?: number` — 摘要更新時間
   - `ChatSession.summaryUpToMessageId?: string` — 摘要涵蓋到哪則訊息

2. **chatStore 新方法** (`src/store/chatStore.ts`)
   - `updateSessionSummary(sessionId, summary, upToMessageId)` — 儲存摘要
   - `clearSessionSummary(sessionId)` — 清除摘要

3. **System Prompt 注入邏輯** (`src/utils/openrouter.ts`)
   - `buildApiMessages()` 改寫，按順序組裝：
     1. 模型身份
     2. 全域記憶（globalMemory）
     3. 對話摘要（session.summary）
     4. 使用者 systemPrompt
   - 若 session 有 summary，只送出「summaryUpToMessageId 之後」的訊息

4. **摘要 API 函式** (`src/utils/openrouter.ts`)
   - 新增 `summarizeChat(session, settings)` 函式
   - 自動偵測「累積摘要」情境：若已有 summary，會把舊摘要 + 新訊息整合成更新版
   - 摘要 prompt 引導 AI 抓重點：使用者偏好、討論主題、共識、特殊要求
   - 限制 300 字以內

5. **設定頁 UI** (`src/pages/SettingsPage.tsx`)
   - 新增「🧠 永久記憶（角色卡）」區塊
   - 含使用範例提示
   - 6 行 textarea，自動儲存到 localStorage

6. **對話視窗 UI** (`src/components/ChatWindow.tsx`)
   - Header 新增「🧠 摘要」按鈕（已有摘要時變紫色顯示「🧠 已記憶」）
   - 摘要進行中顯示「🧠 摘要中...」
   - 訊息區頂部新增「摘要 banner」可展開查看摘要內容
   - banner 內可清除摘要（含確認對話框）

### 測試結果
- TypeScript 編譯通過 ✅
- 所有按鈕渲染正確 ✅
- 設定頁所有 section 順序正確 ✅
- APK 建置成功（7.4MB）✅

### 待辦 / 已知問題
- [ ] 自動觸發摘要（達到 contextSize × N 倍時自動）— 目前是手動按按鈕
- [ ] 可考慮在設定頁顯示「目前 globalMemory 字數」
- [ ] 摘要時可選擇用較便宜的模型（節省成本）

---

## 2026-05-24 — Day 4：多 API 來源支援

### 起因
Vi 申請到 Pioneer AI $200 額度，想在 ViChat 同時使用 OpenRouter + Pioneer。
原本架構是單一 apiKey + 寫死 openrouter.ai URL，需重構成多 provider 結構。

### 重大設計變更

1. **型別重構** (`src/types/index.ts`)
   - 新增 `ApiProvider { id, name, baseUrl, apiKey }`
   - Settings 從 `apiKey: string` 改為 `providers: ApiProvider[]` + `activeProviderId: string`
   - 其他欄位（selectedModel、contextSize、systemPrompt、globalMemory）保留為全域

2. **舊資料遷移** (`src/utils/storage.ts`)
   - 偵測舊格式（有 apiKey 但無 providers）→ 自動建立 OpenRouter 預設 provider 並注入舊 Key
   - 加入 `getActiveProvider()` helper 給其他模組使用
   - 防呆：activeProviderId 必須指向真實存在的 provider，否則 fallback 到第一個

3. **settingsStore 新方法**
   - `addProvider`、`removeProvider`、`updateProvider`、`setActiveProvider`
   - removeProvider 保護：至少留 1 個；若刪掉的是 active，自動切到第一個

4. **API 邏輯重寫** (`src/utils/openrouter.ts`)
   - `fetchModels(provider)` — 改用傳入 provider 的 baseUrl + apiKey
   - 模型清單 cache 改為 **per-provider**（key 加上 provider.id），避免來源混亂
   - 新增 `clearModelsCache(providerId?)` — 刪除 provider 時順便清快取
   - `sendMessage` / `summarizeChat` 改用 `getActiveProvider()` 動態組 URL + headers
   - 新增 `buildHeaders()` 工廠函式，統一處理 auth header
   - OpenRouter 專用 headers（HTTP-Referer、X-Title）對其他 provider 無害，保留

5. **設定頁全面改版** (`src/pages/SettingsPage.tsx`)
   - 「API 設定」改名為「🔑 API 來源」
   - 每個 provider 一張 card：radio 選 active + 名稱 + Base URL + API Key + 刪除
   - 「＋ 新增 API 來源」按鈕
   - 測試連線按鈕改為測試「當前 active provider」
   - OpenRouter 快捷連結 section 只在 active 是 OpenRouter 時顯示

6. **ModelSelector 改寫** (`src/components/ModelSelector.tsx`)
   - 接收 `provider` prop，provider 變動時自動 refetch
   - **無清單情境處理**：fetchModels 失敗時，下拉選單上方顯示警示，手動輸入框直接 prominent 顯示
   - 移除 FALLBACK_MODEL_LIST 退路（避免在 Pioneer 用 OpenRouter 的模型 ID）

7. **ChatPage 更新**
   - 手機版頂部模型下拉也使用 active provider 的模型清單
   - provider 切換時 modelList 自動 refetch

### 測試結果
- TypeScript 編譯通過 ✅
- 預設載入：自動產生 OpenRouter provider ✅
- 新增 Pioneer provider：成功，自動設為 active ✅
- Pioneer 的 /models 失敗：UI 自動顯示警示 + 手動輸入框 ✅
- 切回 OpenRouter：359 個模型正常載入 ✅
- 「目前使用中」標示正確同步 ✅
- APK 建置成功（7.4MB）✅

### 待辦 / 已知問題
- [ ] Pioneer 的實際模型 ID 需 Vi 手動輸入測試（無 /models endpoint）
- [ ] 不同 provider 切換時，selectedModel 不會自動重置（模型 ID 格式可能不相容）
- [ ] 可考慮為新 provider 提供「預設模板」（OpenRouter / OpenAI / Anthropic / Pioneer 等）

### Hotfix (Day 4 後續)
1. **測試連線按鈕 bug** — `max_tokens: 5` 被某些後端（Azure 跑的 OpenAI）拒絕，要求 ≥ 16
   - 改為 `max_tokens: 16`
2. **新 provider 預設值誤導使用者** — 預設 `https://api.example.com/v1` 看起來像可用，但其實是範例
   - 改為空字串，並在 ProviderCard 中：
     - baseUrl 為空或包含 `example.com` → 邊框變琥珀色
     - 顯示警示文字 + OpenRouter/Pioneer 的真實 URL 範例
3. **Pioneer CORS 問題** — 確認 Pioneer 是 OpenAI 相容（`/v1/chat/completions`）但**伺服器不允許跨域**
   - 診斷：CORS preflight 回應沒有 `access-control-allow-origin` header
   - 解法：新增 `src/utils/httpFetch.ts` 跨平台 HTTP wrapper
     - 手機（native）：使用 `CapacitorHttp.request()` 從原生層發出 HTTP 請求，**完全跳過 WebView CORS**
     - 瀏覽器：fallback 到標準 `fetch()`（仍受 CORS 限制）
   - 替換所有 API 呼叫點：
     - `openrouter.ts` 的 fetchModels、sendMessage、summarizeChat
     - `SettingsPage.tsx` 的測試連線
   - 結果：Pioneer 在手機 APK 可用，電腦瀏覽器仍只能用 CORS-friendly 的 provider（如 OpenRouter）

### Pioneer 實機驗證結果
- 第一次測試：HTTP 403 `card_verification_required`
  - 訊息：Pioneer 要求綁定信用卡作為身份驗證才能使用免費 $200 額度
  - 信用卡會做 \$1 pre-auth hold（會退回，不是實際扣款）
  - **代表技術部分完全 OK** — 通道打通、Key 有效、模型 ID 被接受，只是 Pioneer 自家的 billing 流程
- Vi 綁卡後：✅ Pioneer 正常運作，可以用 \$200 免費額度

### 最終狀態 — ViChat 全功能可用
| 來源 | 📱 手機 App | 💻 電腦瀏覽器 |
|---|---|---|
| OpenRouter | ✅ | ✅ |
| Pioneer | ✅ | ❌（CORS） |
| 其他 OpenAI 相容 API | ✅ | ⚠️ 看 provider |

### 待辦 / 已知問題
- [ ] 不同 provider 切換時，selectedModel 不會自動重置（模型 ID 格式可能不相容）
- [ ] 可考慮為新 provider 提供「預設模板」（OpenRouter / OpenAI / Anthropic / Pioneer 等）
- [ ] 可考慮在 ProviderCard 顯示「此來源是否支援列出模型」標籤
- [ ] 自動觸發摘要（達到 contextSize × N 倍時自動）— 目前是手動按按鈕

---

## 2026-05-26 — Day 5：Token-based Context + Thinking 開關

### 起因
1. Vi 想像 SillyTavern 一樣用 token 數來界定上下文範圍，而不只是訊息條數
2. Gemini 等新模型預設開啟 thinking 模式，常常思考太久把回答長度吃光導致截斷

### 新增功能

1. **Token 估算工具** (`src/utils/tokens.ts`)
   - `estimateTokens(text)` — 粗估字串 token 數
     - ASCII：4 chars ≈ 1 token
     - CJK：1 char ≈ 1.5 tokens（保守偏高估，避免實際超出被 reject）
   - `estimateMessageTokens(message)` — 處理 text + image_url 內容
     - 圖片內容粗估 500 tokens 每張
   - `sliceMessagesByTokens(messages, limit)` — 從尾端往前累積取訊息，至少保留最後一則

2. **型別擴充** (`src/types/index.ts`)
   - 新增 `ContextMode = 'messages' | 'tokens'`
   - 新增 `ThinkingMode = 'auto' | 'on' | 'off'`
   - Settings 新增 `contextMode`、`contextTokens`、`thinkingMode` 三個欄位
   - 預設：contextMode='messages'、contextTokens=4000、thinkingMode='auto'

3. **API 請求邏輯** (`src/utils/openrouter.ts`)
   - 新增 `applyContextLimit()` — 根據 contextMode 決定用 message slice 還是 token slice
   - 新增 `buildReasoningParam()` — 把 thinkingMode 轉成 OpenRouter `reasoning` 參數
     - 'auto' → 不送（讓平台預設行為）
     - 'on'   → `reasoning: { enabled: true }`
     - 'off'  → `reasoning: { enabled: false }`
   - sendMessage 的 payload spread 進去
   - summarizeChat 不套用此設定（摘要是 meta 操作，由模型決定）

4. **設定頁 UI** (`src/pages/SettingsPage.tsx`)
   - 「📏 歷史訊息條數」改名為「📏 歷史紀錄範圍」
   - 加入「📨 按訊息數 / 🔢 按 Token 數」雙模式切換
   - Token 模式：number input + 5 個快捷預設（2K/4K/8K/16K/32K）
   - 新增「💭 思考模式」三段切換 section（自動/強制開啟/強制關閉）
   - 加入註記說明：此參數對應 OpenRouter `reasoning`，其他 provider 可能忽略

### 測試結果
- TypeScript 編譯通過 ✅
- 預設模式（訊息數）UI 正常 ✅
- 切換到 Token 模式：number input + 5 個預設按鈕都運作 ✅
- 思考模式三段切換顯示正確 ✅
- 設定頁無 console error ✅
- APK 建置成功（7.4MB）✅

### 設計決策
- **不使用真正的 tokenizer 套件**（如 `gpt-tokenizer`、`tiktoken`）
  - 理由：bundle size + 不同模型 tokenizer 不同，與其裝錯不如用估算
  - 估算偏高保守，比真實 token 數略多 5-10%（避免被 reject）
- **Thinking off 走 OpenRouter `reasoning: { enabled: false }`**
  - 其他 provider 如 Anthropic 直連用 `thinking: { type: 'disabled' }`、Google Gemini 用 `thinking_config`
  - 目前只實作 OpenRouter 格式，其他 provider 會忽略此參數（不會出錯）

### 待辦 / 已知問題
- [ ] 若使用者直連 Anthropic / Google API（非透過 OpenRouter），thinking 開關目前無作用
  - 可在未來新增「Provider profile」概念，根據 baseUrl 自動切換參數格式
- [ ] Token 估算偏粗略，混合大量程式碼或特殊字元時誤差可能變大

### Hotfix (Day 5 後續)
**問題**：Vi 在 Gemini 3.5 Flash 上測試「強制關閉」思考，OpenRouter 回應：
> `Reasoning is mandatory for this endpoint and cannot be disabled.`

**分析**：
- 我們的參數 `reasoning: { enabled: false }` 確實有傳到 OR（證明實作對的）
- 但某些「強制思考型」模型（如部分 Gemini）拒絕完全關閉
- 而且 auto 模式就已經會把思考過程藏起來，所以一般使用者其實感受不到問題

**改善**：新增第 4 個選項「🙈 隱藏思考」
- 對應 `reasoning: { exclude: true }`
- 模型還是會思考，但**不會把思考過程塞進回應**，騰出 token 給實際答案
- 這才是解決 Gemini 截斷問題的「正解」

**其他調整**：
- 「強制開啟」從 `reasoning: { enabled: true }` 改為 `reasoning: { effort: 'medium' }`，更穩定
- UI 從 3 欄 grid 改為 2x2 grid，每個選項加上一行說明文字（更直觀）

---

## 2026-07-15 — Day 6：角色扮演擴充 Phase 1（UI 骨架重整）

### 大方向（Vi 已拍板的整體計畫）
ViChat 要加入 ST 風格的角色扮演功能，共 4 期：
- **Phase 1：UI 骨架重整** ← 本日完成
- **Phase 2：角色卡**（建立/編輯/選用/開場白/匯入 ST 卡，含 PNG 卡解析）
- **Phase 3：世界書**（關鍵字觸發的知識條目注入）
- **Phase 4：智能記憶庫**（摘要時自動抽取事實，關鍵字觸發回憶）

**重要設計決策**：記憶功能採「關鍵字記憶庫 + 摘要自動抽取」，**不做真向量庫**
- 理由：OpenRouter 無 embeddings 端點、額外 API 成本、前端存向量會爆 localStorage
- 「簡單對話模式」維持不變 — 不選角色就是原本體驗

### Phase 1 完成內容

1. **NavTabs 元件** (`src/components/NavTabs.tsx`)
   - 五分頁：💬 對話 / 🎭 角色 / 📖 世界書 / 🧠 記憶庫 / ⚙️ 設定
   - `orientation: 'vertical'`（桌面左側圖示欄，寬 64px）
   - `orientation: 'horizontal'`（手機底部 tab bar）
   - active 分頁紫色高亮 + 左邊框（直式）
   - 設定按鈕導向 /settings 路由

2. **PlaceholderPanel 元件** (`src/components/PlaceholderPanel.tsx`)
   - 角色/世界書/記憶庫的「即將推出」佔位面板，附功能說明與 Phase 標籤

3. **ChatPage 佈局重構** (`src/pages/ChatPage.tsx`)
   - 桌面：三欄式（圖示欄 64px + 中欄面板 256px + 主內容）
   - 手機：☰ 開啟全螢幕面板（頂部 ViChat + ✕、中間面板內容、底部 tab bar）
   - `sidebarOpen` 改名 `panelOpen`、新增 `activeTab` 狀態

4. **Sidebar 調整** (`src/components/Sidebar.tsx`)
   - 移除底部「⚙ 設定」按鈕（改由 NavTabs 負責）
   - 寬度從固定 w-64 改為 w-full（由外層容器決定）

5. **設定頁手風琴** (`src/pages/SettingsPage.tsx`)
   - 新增 `Section` 收合元件（點標題展開/收合，▸/▾ 指示）
   - 7 個區塊全部改為收合式；「API 來源」「模型選擇」預設展開
   - **「永久記憶（角色卡）」改名「永久記憶（關於你）」**，避免與 Phase 2 角色卡混淆

### 測試結果
- TypeScript 通過 ✅
- 桌面三欄佈局 + 分頁切換 + placeholder 顯示 ✅
- 設定頁手風琴（前 2 展開、其餘收合）✅
- 手機版：☰ 開面板、底部 tab bar、✕ 關閉 ✅
- APK 建置成功（7.4MB）✅

### 待辦
- [x] ~~Phase 2：角色卡~~ → 同日完成（見下）
- [ ] Phase 3：世界書
- [ ] Phase 4：智能記憶庫

---

## 2026-07-15 — Day 6（續）：Phase 2 角色卡

### 完成內容

1. **型別** (`src/types/index.ts`)
   - 新增 `CharacterCard { id, name, avatar?, description, firstMessage?, exampleDialogs?, createdAt, updatedAt }`
   - `ChatSession` 新增 `characterId?`（無則為一般對話 — 簡單模式不受影響）
   - avatar 支援 emoji 字串或 data:image base64

2. **ST 角色卡匯入** (`src/utils/characterCard.ts`)
   - `normalizeSTCard()` — 支援 v1 平面格式與 v2/v3 `{ spec, data }` 格式
     - description + personality + scenario 合併進我們的 description 欄位
     - first_mes → firstMessage、mes_example → exampleDialogs
   - `extractPngCharaJson()` — 解析 PNG tEXt chunk（keyword `chara` 或 `ccv3`，ccv3 優先）
     - 手刻 PNG chunk 解析器（signature 驗證、chunk 遍歷、base64 + UTF-8 解碼）
     - 不驗 CRC（沒必要）；大 payload 用分段 String.fromCharCode 避免 stack overflow
   - `downscaleImage()` — canvas 縮圖到 256px JPEG，避免頭像塞爆 localStorage
   - **單元測試通過**（Node 24 原生跑 TS）：合成 PNG 解析、v1/v2 normalize、壞資料防呆

3. **characterStore** (`src/store/characterStore.ts`)
   - CRUD + localStorage 持久化（key: `vi-chat-characters`）

4. **chatStore 擴充**
   - `createSession(opts?: { characterId?, title? })`
   - 自動標題邏輯加上 `s.title === '新對話'` 守衛（角色對話標題不被第一則使用者訊息覆蓋）

5. **API 注入** (`src/utils/openrouter.ts`)
   - `buildApiMessages` / `sendMessage` 新增 `character?` 參數
   - system prompt 注入順序：模型身份 → **角色扮演設定** → 全域記憶 → 對話摘要 → 使用者 systemPrompt

6. **UI**
   - `CharactersPanel.tsx` — 角色清單（頭像/名字/描述預覽）、新增、匯入（.json/.png）、刪除、「💬 開始對話」
   - `CharacterEditor.tsx` — 彈窗編輯器：emoji/圖片頭像、名字、角色設定、開場白、對話範例
   - PNG 匯入時自動用卡圖當頭像（縮圖後存）
   - `ChatWindow` header 顯示角色頭像
   - 開始對話：建 session（標題=角色名）+ 自動插入開場白（assistant 訊息）

### 測試結果
- TypeScript 通過 ✅
- PNG/JSON 解析單元測試通過 ✅
- 建角色 → 開始對話 → 開場白 + 頭像顯示 ✅
- APK 建置成功（7.4MB）✅

### 已知限制
- 角色卡匯出（回 ST 格式）未做 — 之後有需求再加
- ST 卡的 lorebook 內嵌欄位（character_book）暫不匯入 — Phase 3 世界書做完後可補

### 待辦
- [ ] Phase 3：世界書
- [ ] Phase 4：智能記憶庫

---

## 2026-07-15 — Day 6（續2）：桌面下拉 Hotfix + 使用者分身

### Hotfix：桌面版模型下拉打不開
- **原因**：Phase 1 的設定頁 `Section` 手風琴容器用了 `overflow-hidden`（為了圓角），
  把 ModelSelector 的 `absolute` 下拉面板整個裁掉 → 桌面選單「出不來」、手動輸入也看不到
- 手機版沒事是因為 ChatPage 頂部用的是原生 `<select>`
- **修法**：Section 容器移除 `overflow-hidden`，改由 header 按鈕自帶條件圓角
  （展開時 `rounded-t-xl`、收合時 `rounded-xl`）
- 驗證：下拉 344 個模型正常顯示，elementFromPoint 確認實際可見可點

### 新功能：使用者分身（User Persona）
Vi 需求：角色扮演對話不要讀設定頁「關於你」（現實的 vi），要能建立虛構的使用者角色。

1. **型別**：`UserPersona { id, name, avatar?, description, ... }`
2. **personaStore** (`src/store/personaStore.ts`)
   - personas + activePersonaId 一起存 localStorage（key: `vi-chat-personas`）
   - 第一個建立的分身自動設為使用中；刪除使用中的分身則歸零
3. **注入邏輯**（`openrouter.ts` buildApiMessages）— 記憶隔離：
   - **角色扮演對話**：注入角色設定 + 使用中的分身人設；**不注入 globalMemory**
   - **一般對話**：注入 globalMemory；不涉及分身
4. **UI**
   - CharactersPanel 頂部加「🎭 角色 / 👤 我的分身」切換
   - 分身清單：radio 選「使用中」+（不使用分身）選項 + 新增/編輯/刪除
   - `PersonaEditor.tsx` — 分身編輯彈窗（頭像/名字/人設）
   - ChatWindow header：角色對話顯示紫色「👤 分身名」標籤
   - 設定頁「永久記憶」說明加註：角色扮演不讀這裡

### 測試結果
- TypeScript 通過 ✅
- 桌面模型下拉修復（344 模型可見可點）✅
- 建立分身 → 自動設為使用中 → 角色對話 header 顯示分身標籤 ✅
- APK 建置成功（7.4MB）✅

### 待辦
- [x] ~~Phase 3：世界書~~ → 同日完成（見下）
- [ ] Phase 4：智能記憶庫
- [ ] 未來可考慮：per-對話指定分身（目前是全域「使用中」分身）

---

## 2026-07-15 — Day 6（續3）：Phase 3 世界書

### 完成內容

1. **型別**：`WorldBookEntry { id, name, keywords[], content, enabled, alwaysOn, characterId?, ... }`
   - `characterId` undefined = 全域條目；有值 = 只在該角色的對話生效
   - `alwaysOn` = 常駐（不需關鍵字命中）

2. **觸發引擎** (`src/utils/worldbook.ts`)
   - `getTriggeredEntries(entries, recentMessages, characterId?)`
   - 掃描最近 `SCAN_DEPTH = 4` 條訊息、不分大小寫、子字串比對
   - 支援多媒體訊息（只掃 text 部分）
   - `buildWorldInfoText()` 組合命中條目為注入文字
   - **13 項單元測試通過**（命中/未命中/大小寫/停用/常駐/角色綁定隔離/掃描深度/陣列 content/ST book 解析）

3. **worldBookStore** (`src/store/worldBookStore.ts`)
   - CRUD + toggleEntry，localStorage key: `vi-chat-worldbook`

4. **注入** (`openrouter.ts`)
   - `sendMessage` / `buildApiMessages` 加 `worldEntries?` 參數
   - 注入位置：角色/globalMemory 之後、摘要之前，標題「## 世界設定」
   - ChatWindow 送訊息時即時計算觸發條目

5. **UI**
   - `WorldBookPanel.tsx` — 條目清單（checkbox 開關、📌 常駐標籤、🌍全域/🎭角色綁定顯示、關鍵字預覽）
   - `WorldBookEditor.tsx` — 名稱、關鍵字（逗號/頓號/換行分隔）、內容、常駐勾選、生效範圍下拉（全域或綁定角色）

6. **ST 卡內嵌世界書匯入**（補 Phase 2 缺口）
   - `extractSTBookEntries()` — 解析 `character_book.entries`（keys/content/comment/enabled/constant）
   - 匯入角色卡時自動把內嵌條目綁定到新角色，通知顯示條目數

### 測試結果
- TypeScript 通過 ✅
- 觸發引擎 13 項單元測試通過 ✅
- UI：建立條目、開關切換、localStorage 持久化 ✅
- APK 建置成功（7.4MB）✅

### 待辦
- [x] ~~Phase 4：智能記憶庫~~ → 2026-07-17 完成（見下）

---

## 2026-07-17 — Day 7：Phase 4 智能記憶庫（角色扮演擴充完結篇）

### 完成內容

1. **型別**：`MemoryEntry { id, name, keywords[], content, enabled, source: 'auto'|'manual', sessionId?, characterId?, ... }`

2. **情境隔離觸發**（`src/utils/worldbook.ts`）
   - 新增 `getTriggeredMemories()` — 與世界書不同，採**嚴格情境隔離**：
     - `characterId` undefined 的記憶（來自一般對話）**只在**一般對話觸發
     - `characterId` = X 的記憶**只在**角色 X 的對話觸發
   - 理由：現實記憶不滲入角色扮演、故事記憶不滲入現實（延續分身的隔離哲學）
   - 重構出共用的 `buildScanText` / `keywordsHit` helpers
   - `buildWorldInfoText` 泛型化（world/memory 共用）

3. **AI 自動抽取**（`src/utils/openrouter.ts` + `src/utils/memoryParse.ts`）
   - `extractMemories(session, settings)` — 按「🧠 摘要」時順便執行
     - 範圍與摘要相同（上次摘要之後的新訊息；用摘要前的 session 快照確保一致）
     - prompt 要求輸出 JSON 陣列 `{name, keywords, content}`，最多 5 條
   - `parseMemoriesJson()` 抽成獨立無依賴檔案 `memoryParse.ts`（Node 可直接單元測試）
     - 容忍 markdown fence、前後雜訊；過濾缺 name/content/keywords 的條目；上限 5 條
   - 抽取失敗完全靜默，不影響摘要主流程
   - 去重：同名 + 同情境的記憶不重複加入

4. **memoryStore** (`src/store/memoryStore.ts`) — CRUD + toggle，key: `vi-chat-memories`

5. **注入**：`sendMessage` 第 7 參數 `memoryEntries`，注入為「## 記憶」區塊（世界設定之後）

6. **UI**
   - `MemoryPanel.tsx` — 記憶清單：checkbox 開關、🤖自動/✍️手動標籤、💬一般/🎭角色情境、關鍵字預覽
   - `MemoryEditor.tsx` — 標題、關鍵字、內容、生效情境下拉
   - ChatWindow：摘要後顯示紫色通知「🧠 自動記住了 N 條記憶」（6 秒自動消失）
   - `PlaceholderPanel` 功成身退（已無引用處，檔案保留備用）

### 測試結果
- TypeScript 通過 ✅
- 11 項單元測試通過（JSON 解析容錯 ×7、情境隔離觸發 ×4）✅
- UI：建立手動記憶、標籤、localStorage 持久化 ✅
- APK 建置成功（7.4MB）✅

### 🎉 角色扮演擴充案（Day 6-7）全部完工
- Phase 1 UI 骨架 ✅ / Phase 2 角色卡 + 分身 ✅ / Phase 3 世界書 ✅ / Phase 4 智能記憶庫 ✅

### 之後可能的方向（無急迫性）
- [ ] 記憶庫按情境分組顯示（目前是平鋪清單）
- [ ] 自動抽取的記憶用較便宜的模型（省成本）
- [ ] per-對話指定分身
- [ ] 角色卡匯出回 ST 格式

---

## 2026-07-17 — Day 7（續）：手機版三項體驗修正

Vi 實機回報三個小問題，全部修復：

1. **手機刪除鈕看不到** — 角色/世界書/記憶庫的 🗑 鈕沿用 `opacity-0 group-hover:opacity-100`（純 hover），手機無 hover 所以隱形
   - 4 個面板（CharactersPanel ×2、MemoryPanel、WorldBookPanel、Sidebar）的刪除鈕統一改
     `opacity-60 lg:opacity-0 lg:group-hover:opacity-100`：手機常駐 60%、桌機保留 hover 才顯示
   - 驗證：mobile 寬度下 computed opacity = 0.6，點擊刪除確實從 localStorage 移除

2. **角色聊天室無法改標題** — 標題編輯功能其實存在，但 `✎` 圖示被塞在 `truncate` 的 `<h2>` 裡，
   角色名一長就被裁掉，使用者看不到可編輯提示
   - header 標題改為獨立 `<button>`：`<span truncate>標題</span>` + `<span shrink-0>✎</span>`
     （✎ 移出 truncate 範圍，永遠可見）
   - 驗證：角色室點標題可進入編輯、改名成功、頭像保留

3. **手機無法換行**（Enter 直接送出，沒有 Shift 鍵）
   - 新增 `detectTouchDevice()` — 用 `matchMedia('(pointer: coarse)')` 判斷觸控裝置
   - handleKeyDown：觸控裝置 Enter 一律換行（用 ▲ 送出）；桌機維持 Enter 送出 / Shift+Enter 換行
   - placeholder 文案依平台切換
   - 註：桌面瀏覽器（fine pointer）測試時 matchCoarse=false（Enter 仍送出），實機 APK coarse=true 會換行

### APK：7.4MB，建置成功 ✅

---

## 2026-07-17 — Day 7（續2）：header 間距 + 桌面 CORS 代理

1. **手機 header ✎ 太靠近「已記憶」鈕**
   - 標題 button 加 `mr-2`，✎ 加細框（`border rounded px-1`）更像可點的按鈕
   - 驗證：✎ 到摘要鈕間距 8px → 16px

2. **桌面版連不上 Nvidia（但手機可以、Cerebras 桌面也可以）**
   - 診斷：Nvidia `integrate.api.nvidia.com` 不回 CORS header → 瀏覽器擋（Failed to fetch）
     - 手機 APK 用 CapacitorHttp 繞過 CORS 所以能連；Cerebras 有開 CORS 所以桌面能連
     - **非 Vi 設定錯、非本專案 bug，是 Nvidia 伺服器端政策**
   - 解法：Vite dev 伺服器加 **CORS 代理中介層**（`vite.config.ts` 的 `corsProxyPlugin`）
     - `/__cors_proxy__?url=<target>` → Node 端 fetch 轉發（無 CORS）→ 回傳
     - `httpFetch` web 分支：直連失敗且 `import.meta.env.DEV` 時，改走代理再試一次
     - 只在 `npm run dev` 生效；API Key 只經過使用者自己的 localhost，不外流
     - **對已能直連的 provider（OpenRouter/Cerebras）零影響**（只在直連 reject 時才 fallback）
   - 驗證：另起 5199 測試伺服器，代理轉發 OpenRouter models（GET 200 + 真實 JSON）與
     chat/completions（POST body+header 有送達）皆正常
   - ⚠️ 桌面版需**重啟 dev server**（vite.config 改動）才生效

### APK：7.4MB（含 header 間距修正；proxy 為 dev-only 不影響 APK）✅

### Hotfix：✎ 與「已記憶」間距仍偏窄
Vi 回報第一版調整（`mr-2`）後手機上還是有點擠 → 再拉開為 `mr-4`（16px → 24px）

---

## 2026-07-17 — Day 7（續3）：每窗劇本（Scenario Prompt）

Vi 需求：角色扮演缺「這一窗要演什麼戲」的提示區 — 同角色想在不同窗演懸疑/愛情/復仇。

1. **型別**：`ChatSession.scenarioPrompt?: string` — per-對話，跟著聊天室走
2. **chatStore**：`updateSessionScenario(sessionId, prompt)`（空字串 = 清除）
3. **注入**（`openrouter.ts` buildApiMessages）
   - 位置：角色設定/globalMemory 之後、世界書之前
   - 標題：「## 本對話的劇本指示（這一窗的故事走向，請遵循）」
   - 一般對話也可用（不限角色扮演）
4. **UI**（ChatWindow）
   - header 新增「🎬 劇本」按鈕（🧠 摘要左邊）
   - 已設定劇本時按鈕變琥珀色
   - 編輯彈窗：textarea + 儲存/清除/取消，placeholder 附懸疑劇範例

### 驗證
- TypeScript ✅、設劇本後按鈕轉琥珀色 ✅、localStorage 持久化 ✅
- APK 7.4MB 建置成功 ✅

---

## 2026-07-17 — Day 7（續4）：Netlify 部署準備

Vi 要把電腦網頁版擺上 Netlify（localhost 之後可能要讓給別的用途 + 推廣給 iPhone 朋友）。

### 安全性確認
- 全專案 grep 無硬編碼金鑰 ✅ — API Key 只存使用者瀏覽器 localStorage，不進程式碼
- 部署只上傳 App 外殼（HTML/JS/CSS），零把金鑰

### 建置的東西
1. **`.gitignore` 補強** — 排除 node_modules、dist、apk-output、*.apk、android 建置產物與機器專屬設定
2. **`netlify.toml`** — build `npm run build`、publish `dist`、functions 目錄
3. **`netlify/functions/proxy.mjs`** — 正式版 CORS 代理（Netlify Function）
   - 對應開發時 vite.config.ts 的 corsProxyPlugin，讓部署後也能連 Nvidia/Pioneer
   - `config.path = '/__cors_proxy__'` — 跟開發版同路徑，前端零改動
   - 只白名單轉發必要 headers；金鑰即時轉發不儲存
4. **`httpFetch.ts`** — 移除 DEV-only 限制，直連失敗一律 fallback 到 `/__cors_proxy__`
   - 開發：Vite middleware；部署：Netlify function（同路徑，無縫）
   - CORS-friendly 來源（OpenRouter/Cerebras）仍直連，不經代理

### Git
- `git init` + 首次 commit（branch `main`，104 檔，無建置產物）
- 本地 git 身分設為 Vi / vichat@local（Vi 可自行更改）
- ⚠️ `gh` CLI 未安裝 → 推 GitHub + 連 Netlify 由 Vi 手動完成

### HashRouter 優勢
- App 早在 Day 1 就用 HashRouter（為了 Capacitor）→ 靜態網站路由天生沒問題，不需 SPA redirect

### 待 Vi 操作
- [x] ~~在 GitHub 建 repo → push~~ → 完成
- [x] ~~Netlify「New site from Git」→ 選 repo~~ → 完成

---

## 2026-07-17 — Day 7（續5）：🚀 正式上架！

### 🎉 ViChat 上線了
- **正式網址**：https://vichat31.netlify.app
- **GitHub repo**：github.com/alicexalicex0531/vichat（Public）
- 流程：Vi 在 GitHub 建 repo → 克勞德接 remote → Vi `git push` →
  Netlify「Import from Git」自動讀 netlify.toml → 部署成功

### 上線後驗證
- 網頁開得起來、模型清單正常載入（OpenRouter 直連）✅
- **雲端 CORS 代理 function 實測 200**：`/__cors_proxy__` 成功轉發 OpenRouter models
  → 代表網頁版也能連 Nvidia/Pioneer（iPhone 朋友也能用不開放 CORS 的來源）✅
- Vi 手動測試對話流程 OK ✅

### 關於網址的 `#`（Vi 詢問）
- 是 HashRouter 的正字標記，非 bug
- Day 1 為了 Capacitor APK 就採 HashRouter → 剛好讓靜態網站零 SPA-redirect 設定、重整不 404
- 保留 `#` 是 CP 值最高的選擇（APK 與網頁共用同一套路由）

### 推廣方式
- iPhone/Android 朋友：瀏覽器開網址 →「加入主畫面」= 類原生 App 體驗
- 每人填自己的 API Key（金鑰只存各自瀏覽器 localStorage）
- 想要原生 APK 的朋友：傳 `apk-output/ViChat.apk`

---

## 🏆 專案里程碑總覽（從一份 CLAUDE.md 規格書到上架）

| 里程碑 | 內容 |
|---|---|
| Day 1 | 專案建構、對話核心、OpenRouter 串接、Capacitor APK |
| Day 1-2 | 動態模型清單、複製/匯出/重新命名、API 除錯 |
| Day 3 | 永久記憶 + 對話摘要（智能累積） |
| Day 4 | 多 API 來源、CapacitorHttp 繞過手機 CORS |
| Day 5 | Token-based context、思考模式（含隱藏思考） |
| Day 6-7 | 角色扮演擴充四部曲：UI 骨架 / 角色卡+分身 / 世界書 / 智能記憶庫 |
| Day 7 | 每窗劇本、手機體驗修正、桌面 CORS 代理 |
| **Day 7** | **🚀 Netlify 正式上架** |

**技術棧**：React 18 + TypeScript + Vite + Zustand + Tailwind + Capacitor + Netlify Functions

---

## 2026-07-24 — Day 8：手機連本地模型（明文連線）

### 需求
Vi 在電腦裝了本地模型，想讓手機 APK 透過區網（HTTP）連過去。

### 問題
Android 預設封鎖明文（cleartext / HTTP）連線 → APK 連本地模型的 `http://` 位址會失敗。
（Chat 端克勞德已診斷出是 `usesCleartextTraffic`）

### 修法
- `android/app/src/main/AndroidManifest.xml` 的 `<application>` 加
  `android:usesCleartextTraffic="true"` → 允許 App 對任意 host 發 HTTP 請求
- 重新打包 APK（7.4MB）✅
- 註：`capacitor.config.ts` 的 `server.cleartext` 只管 Capacitor 自身 server，
  對 CapacitorHttp 發往區網的請求無效，必須靠 manifest 的 usesCleartextTraffic

### 使用提醒（給 Vi）
- Base URL 要用「電腦的區網 IP」，不能用 localhost/127.0.0.1
  （手機的 localhost 是手機自己）→ 例：`http://192.168.x.x:<port>/v1`
- 本地模型伺服器要**允許區網連線**（綁 0.0.0.0，非只綁 127.0.0.1）
  - Ollama：設環境變數 `OLLAMA_HOST=0.0.0.0`（預設只綁 localhost）
  - LM Studio：開 "Serve on Local Network"
- 手機與電腦要連**同一個 Wi-Fi**

---

## 2026-08-27 — Day 9：訊息動作列（編輯 / 刪除 / 重跑）

### 需求（Vi）
1. ✏️ 編輯 — user 和 AI 泡泡都要（修錯字/錯主詞，不浪費 token 重跑）
2. 🗑 刪除 — 都要（清掉網路不穩造成的重複訊息）
3. 🔄 重跑 — AI 回覆可重新生成，◀ ▶ 箭頭切換版本（像 ST 的 swipe，不分支）
- 範圍：先改本地 App；**網頁版之後再部署**（只 commit 不 push）

### 實作

1. **型別**：`Message` 新增 `variants?: MessageVariant[]`（`{content, model}`）與 `variantIndex?`
   - `content`/`model` 永遠鏡射目前顯示的版本（舊資料相容，欄位皆 optional）

2. **chatStore 四個新方法**
   - `updateMessageContent` — 編輯；陣列內容（含圖）只改第一個 text part；有版本時同步該版本
   - `deleteMessage` — 移除單則訊息
   - `addMessageVariant` — 首次重跑先把原內容收進版本清單，再 push 新版並切過去
   - `switchMessageVariant` — 切版本（content/model/variantIndex 一起換）

3. **MessageBubble 改版**
   - 動作列取代單一複製鈕：`◀ n/m ▶ | 🔄 重跑 | 📋 複製 | ✏️ 編輯 | 🗑 刪除`
   - 手機常駐 70%、桌機 hover 顯示（沿用既有 pattern）
   - 編輯模式：泡泡內變 textarea（自動列數、儲存/取消），編輯中泡泡撐滿寬
   - 重新生成中：泡泡半透明 + 「⏳ 重新生成中...」
   - system 訊息只給刪除/複製（不給編輯）

4. **ChatWindow**
   - 抽出 `requestReply(history, session)` 共用 helper（送出/重跑/補回覆三處共用，
     含 character/persona/世界書/記憶的完整注入）
   - `handleRegenerate` — 取目標訊息**之前**的歷史重新請求 → `addMessageVariant`
   - `handleRetryReply` — **加碼**：最後一則是 user 訊息（API 曾失敗）時，🔄 直接讓 AI
     補回覆，不用重貼 → 徹底解決「網路不穩重貼兩條」的痛點
   - 🔄 只出現在**最後一則**訊息（AI=重跑版本 / user=補回覆）；◀ ▶ 任何有多版本的
     AI 訊息都可切（可回去看舊版）

### 驗證
- TypeScript ✅
- 動作列渲染：◀ 2/2 ▶、重跑僅 1 顆（最後一則）、編輯/刪除/複製齊 ✅
- ◀ 切版本：內容換成版本一、variantIndex 持久化 ✅
- 編輯 user 訊息：新文字寫入 localStorage ✅
- 刪除：訊息數 2→1 ✅
- 刪掉 AI 回覆後，user 訊息自動出現 🔄 補回覆（tooltip 正確）✅
- APK 7.4MB 建置成功 ✅

### 部署狀態
- ✅ 本地 commit
- ⏸ **未 push** — Vi 指示網頁版之後再更新（push 即自動觸發 Netlify 部署）

---

## 2026-09-13 — Day 10：注入預算 + 儲存防護（依 SPEC_memory_budget.md）

Chat 端克勞德提供 `SPEC_memory_budget.md` 規格書。評估後**採納但調整順序**，本次做 0–3 步。

### 評估結論
SPEC 指出的三個問題（P1 無注入上限、P2 短關鍵字誤命中、P3 無觸發紀錄）都真實存在，
設計判斷（命中數排序而非時間、`continue` 不 `break`、觸發引擎維持純函式、不自動刪除）皆認同。

**兩處與 SPEC 不同：**
1. **把 §5 配額防護從第 5 提到第 1** — 它是唯一會**真的掉資料**的問題（靜默失敗），
   其他問題最嚴重也只是變貴或 AI 抓錯重點。10 行的改動卻是最高嚴重度。
2. **選擇邏輯與格式化分離** — SPEC 想把預算塞進 `buildWorldInfoText()` 改簽章，
   但那會弄壞既有測試。改為新增 `selectWithinBudget()` 負責挑選，
   `buildWorldInfoText()` 維持原簽章只管排版。職責更清楚且零回歸。

**發現 SPEC 不知道的事**：既有 24 項單元測試寫在系統暫存資料夾，**已被清空**。
SPEC 的「不得回歸」無從驗證 → 加做第 0 步。

### 第 0 步：測試搬進專案（新增）
- `tests/` 資料夾入 git：`_helper.mjs`（每檔獨立 suite，避免互相污染）、
  `worldbook.test.mjs`(13)、`memory.test.mjs`(11)、`run.mjs`
- `package.json` 加 `npm test`
- 踩到的坑：runner 原本 catch `ERR_MODULE_NOT_FOUND` 當作「測試檔還沒寫」跳過，
  結果把**真正的 import 失敗**吞掉變成 0/0 → 改為用 `existsSync` 精準判斷

### 第 1 步：localStorage 配額防護（SPEC §5）
- `storage.ts` 新增 `safeSetItem()` + 模組層旗標 + `onStorageFullChange()` 訂閱機制
  （不反向依賴 store，避免循環引用）
- 六個寫入點全部改用：sessions、settings、characters、memories、worldbook、personas
- `StorageWarningBanner.tsx` — 紅色常駐橫幅，掛在 ChatPage 主區域頂部；空間恢復後自動消失

### 第 2 步：抽取 prompt 加別名展開（SPEC §2.4）
`extractMemories()` prompt 追加：要 AI 產生同義詞/別稱/簡稱，並禁止單一中文字與虛詞當關鍵字。
零成本改動（只改字串），直接改善 P2。

### 第 3 步：注入預算與排序（SPEC §1，核心）
- **型別**：`Settings` 加 `worldBookBudget` / `memoryBudget`（各預設 1200）
- **觸發引擎重構**（`worldbook.ts`）
  - 掃描窗口改為**字串陣列**（index 0 = 最新一則），才能記錄命中位置
  - 新增 `getTriggeredEntriesDetailed` / `getTriggeredMemoriesDetailed` 回傳 `{entry, hits}`
  - **舊的 `getTriggeredEntries` / `getTriggeredMemories` 保留為薄包裝，簽章完全不動**
    → 既有 24 項測試零修改通過
  - `scoreEntry()`：命中數 ×10 ＋ 最近命中位置 `(SCAN_DEPTH-index)×5` ＋ 手動 +15 ＋ 平均關鍵字長 ×2
  - `selectWithinBudget()`：常駐先扣 → 其餘依分數排序 → 逐條塞入，**塞不下用 `continue`**
- **ChatWindow** 負責預算（`sendMessage` 簽章完全不動，符合 SPEC §7）
  - `logInjection()` console.debug 診斷輸出
  - 有略過時顯示琥珀色通知 6 秒
- **設定頁**：新增「📚 世界書 / 記憶注入上限」區塊，兩個滑桿（200–4000，步進 100）

### 踩到的坑
`worldbook.ts` 新增 `import { estimateTokens } from './tokens'` 後，Vite 能解析但
**Node 跑測試時不行**（ESM 需要副檔名）。因 tsconfig 已開 `allowImportingTsExtensions`，
改成 `'./tokens.ts'`，Vite 與 Node 都通。

### 驗證
- TypeScript ✅ / Vite build ✅
- **測試 40/40**（世界書 13 + 記憶 11 + 新增預算 16，既有零回歸）✅
- 瀏覽器實測（SPEC §6 驗收）：20 條全命中、預算 500
  → 實際注入 **9/20 條、495 tokens**，常駐條目保留，console 診斷正確，琥珀通知出現 ✅
- APK 7.4MB ✅

### SPEC 剩餘部分的處置

**§2.1–2.3 關鍵字最短長度 / 停用詞過濾 → ❌ 決定不做（Vi 拍板）**
- 理由：在 `keywordsHit()` 過濾短關鍵字會讓 Vi **現有**條目中合法的短關鍵字
  突然失效且無任何提示 —— 拿「現在正在用的資料」去換「還沒發生的問題」，不划算
- §2.4（抽取 prompt 要求同義詞、禁用單字/虛詞）**已做**，等於從源頭解掉一半
- 若日後真的出現誤命中，屆時會明確知道是哪一條在亂，再精準處理即可
- ⚠️ 未來若重啟此案：**不要**靜默停用既有條目，只在新建立/AI 抽取時套用，
  既有條目改為面板標示警告

**§3 觸發追蹤（`lastHitAt` / `hitCount` / 🕸 / 排序下拉）→ 暫緩**，無急迫性

### 部署狀態
- ✅ 本地 commit
- ✅ Vi 已 push → Netlify 自動部署，網頁版同步更新

---

## 2026-10-12 — Day 11：🚨 對話頁整頁空白（空回覆當機）修復

### 事件
Vi 在手機上：金鑰額度快用完 → 送出後跳 OpenRouter credit 錯誤 → 按訊息下的 🔄 重跑 →
**該對話整頁變空白**，舊訊息全部看不到，重開也一樣。

### 根因（已在本機完整重現）
1. 第二次請求 API 回 **HTTP 200 但 `choices[0].message.content` 是 `null`**
   （額度不足 / 思考把長度用光時會發生）
2. `sendMessage` 直接 `return data.choices[0].message.content`，沒驗證 → `null` 被當成回覆
3. `handleRetryReply` 把它 `addMessage` 存進 localStorage
4. `MessageBubble` 對非字串內容呼叫 `message.content.filter(...)` → `null.filter` 丟例外
5. 專案**沒有任何 Error Boundary** → React 卸載整棵畫面 = 整頁空白
6. 壞訊息已持久化 → 每次開這個對話都重當一次

**資料沒有遺失**：舊訊息一直都在 localStorage，只是畫面畫不出來。

### 修復（三層防護）
1. **源頭擋下** — 新增 `src/utils/messageContent.ts`（純函式、無執行期依賴）
   - `extractReplyText(data)`：回應帶 error（含 HTTP 200 包 error）、無 choices、
     choice 內帶 error、內容為空 → 一律 throw 看得懂的中文錯誤，**不存進對話**
   - `sendMessage` / `summarizeChat` / `extractMemories` 三處全改用它
   - `buildApiMessages` 略過完全空白的訊息（多數供應商會拒絕空內容）
2. **載入時自動修復** — `sanitizeSessions()` 接在 `loadSessions()`
   - AI 訊息內容壞掉且無正常版本 → 丟棄（失敗呼叫留下的空殼）
   - AI 訊息內容壞掉但 `variants` 裡有正常版本 → 切回最後一個正常版本
   - 使用者訊息內容壞掉 → **保留**、內容改空字串（不丟使用者的東西）
   - 正常訊息回傳同一個物件，完全不動
3. **渲染防護罩** — 新增 `ErrorBoundary.tsx`
   - 每則訊息各包一層：壞的那則顯示紅色警告 +「刪除這則壞掉的訊息」，其他訊息照常
   - `App.tsx` 最外層再包一層：出錯顯示說明畫面（強調資料還在、重新載入 / 回對話列表）
   - `MessageBubble` 改用 `contentToText` / `contentImages`，不再直接對 content 呼叫陣列方法
   - `chatStore.updateMessageContent` 的陣列判斷改 `Array.isArray`

### 驗證
- 重現：402 → 重跑 → 200+`content:null` → root 0 個子節點、console
  `Cannot read properties of null (reading 'filter')`，重整仍空白 ✅（修復前）
- 修復後載入**同一份壞資料**：頁面正常、舊訊息全在、最後一則使用者訊息有 🔄 ✅
- 再次回空白：頁面不倒、顯示「模型回了一則空白的回覆…」、未寫入壞資料 ✅
- 之後正常回覆：寫入後 localStorage 內已無 null ✅
- 單則防護罩：塞入 `model` 為物件的訊息 → 僅該則顯示警告，可一鍵刪除 ✅
- 測試 **60/60**（新增「訊息防呆」20 項，含本事件的重現案例）、`tsc -b` ✅、APK 7.4MB ✅

### 已知但本次未處理
- `loadSessions` 在 JSON 整份解析失敗時回傳 `[]`，下一次存檔會覆蓋原資料。
  機率極低但後果是全失，之後可考慮先備份原字串再覆寫。
- 尚無「一鍵備份全部資料」功能（目前只能逐個對話匯出 Markdown）。

### 部署狀態
- ✅ 本地 commit ／ ⏸ 未 push（待 Vi `git push` 更新網頁版）
- ✅ **Vi 實機確認**：覆蓋安裝新 APK 後，原本空白的對話舊訊息全部恢復

---

## 2026-12-21 — Day 12：最大輸出 token + Google Gemini 安全過濾

### 起因（由 Chat 端 Claude 轉達）
1. 寫小說劇情（如「勒脖子」）時，Gemini 常被 Google 的 safety filter 擋下回 40X
2. 有些新模型不帶「最大輸出 token」參數就不給呼叫，ViChat 之前沒有這個設定

### 關鍵前提
ViChat 對所有來源都走 **OpenAI 相容 `/chat/completions`**，所以參數名要用
「各家相容端點」認得的名字，不是原生 API 的名字（Gemini 原生的 `maxOutputTokens`
由 Google 端自己從 `max_tokens` 轉換）。

### 實作
1. **新檔 `src/utils/requestParams.ts`**（純函式，可直接測）
   - `buildRequestExtras(provider, model, settings)` → spread 進 payload
   - 最大輸出：`api.openai.com` → `max_completion_tokens`；其他全部 → `max_tokens`；0 = 不送
   - 安全過濾依來源分流（`detectSafetyRoute`）：
     | 來源 | 送法 |
     |---|---|
     | Vertex AI（`aiplatform.googleapis.com`） | `extra_body.google.safety_settings`（官方文件支援） |
     | OpenRouter + `google/*` 模型 | 頂層 `safety_settings`（非官方文件，社群做法；無效時會被忽略） |
     | AI Studio（`generativelanguage.googleapis.com`） | **不送** — 該端點會回 400「Cannot find field」 |
     | 其他來源 / 非 Gemini 模型 | 不送 |
   - 四類一起調：HARASSMENT、HATE_SPEECH、SEXUALLY_EXPLICIT、DANGEROUS_CONTENT
   - 門檻四選一：預設（不送）/ `BLOCK_ONLY_HIGH` / `BLOCK_NONE` / `OFF`
2. **型別 / 預設值**：`Settings.maxOutputTokens = 0`、`Settings.googleSafety = 'default'`
   → 舊使用者升級後行為完全不變
3. **`openrouter.ts`**：`sendMessage`、`summarizeChat`、`extractMemories` 三處都套用
   （摘要讀的是同一段劇情，一樣可能被擋）
4. **設定頁**新增兩個區塊（在「💭 思考模式」下面）：
   - ✂️ 每次回覆的長度上限：數字輸入 + 不限制/1K/2K/4K/8K/16K，顯示目前來源會用哪個參數名
   - 🛡️ Google Gemini 安全過濾：2×2 四選一，下方即時顯示「以目前來源＋模型，會不會送出」

### 驗證
- 新增「請求參數」測試 13 項 → 全部 **73/73** ✅、`tsc -b` ✅、`npm run build` ✅
- 本機設定頁兩個新區塊顯示正常、console 無錯誤 ✅

### 已知限制（已在設定頁寫明）
- Google 有少數「不可調整」的禁止類別，不管設什麼都會擋
- `BLOCK_NONE` 在部分帳號 / GA 模型是受限欄位，可能被拒 → 改選 `OFF`
- OpenRouter 是否真的把 `safety_settings` 轉交給 Google Vertex 未經官方確認，需 Vi 實測
- 「測試連線」按鈕仍固定送 `max_tokens: 16`（本次範圍外，未動）

### 部署狀態
- ✅ 本地 commit ／ ⏸ 未 push、未打包 APK（Vi 說先不要，等她決定）

---

## 2026-12-31 — Day 13：記憶一窗一份 + 資料夾 + 摘要日記

### 起因（Vi 的三個要求）
1. 記憶不要跨窗共通（正經翻譯和鬼扯混在一起了）
2. 記憶庫 / 世界書平鋪太長，不好挑選
3. 摘要一次蓋一次，希望每次都留下一筆有日期的紀錄

### 實作
1. **一窗一份**（`worldbook.ts` `getTriggeredMemoriesDetailed` 多一個 `sessionId` 參數）
   - `MemoryEntry.sessionId` 語意改變：**有值 = 只有那一窗讀得到**；沒有 = 共用（再依 characterId 分）
   - 舊的自動記憶本來就存了 sessionId → 不用搬資料，自動歸位；手動記憶沒有 → 維持共用
   - `MemoryEditor` 可改範圍：一般對話共用 / 角色共用 / 只給某一窗
   - 自動抽取的同名去重改成「同一窗內」
2. **資料夾**（`utils/entryGroups.ts` 純函式 + `components/EntryFolder.tsx`）
   - 記憶庫依窗、世界書依角色；預設收合；勾選框 = 整包開關（`setEnabledMany`）
   - 刪窗不刪記憶 → 歸到「🗑 已刪除的對話」，AI 讀不到，由 Vi 自己決定去留
3. **日記**：`MemoryEntry.kind = 'diary'`，存在同一個記憶庫，走同一套關鍵字觸發與 token 預算
   - `extractMemories` 一次呼叫同時拿 `{diary, memories}`，沒有多花 API 次數
   - AI 沒照格式回 → 用剛產生的總摘要當那一筆（無關鍵字，只供查看）→ 保證每按必留一筆
   - 舊版既有的摘要在第一次寫日記時先收進日記留底（`ChatSession.diaryStarted` 確保只做一次）
   - 滾動式「總摘要」保留、每輪都送；日記命中關鍵字才送，注入標題帶日期
   - 聊天窗上方的 🧠 橫幅可看總摘要 + 日記清單（依日期、可單筆刪除）

### 驗證
- 測試 **82/82**（新增 9 項）、`tsc -b` ✅、build ✅、APK ✅（含新程式碼）
- 瀏覽器（假資料 + 假 AI）：三窗各自只收到自己的記憶與共用記憶；摘要兩次（含 AI 亂回）留下三筆日記 ✅

### 已知限制
- 整包關掉再打開 → 會**全部**打開，原本個別關掉的那幾條也會變成開
- 升級前已被覆蓋的摘要救不回來
- `BLOCK_ONLY_HIGH` 等安全設定：Vi 實測「有時有效有時無效」（Day 12 功能，先不處理）

### 部署狀態
- ✅ 本地 commit、APK 已打包 ／ ⏸ 未 push

---

## 2026-12-31 — Day 14：圖片自動縮小 + 儲存空間警告修正 + 用量顯示

### 起因
Vi 在翻譯窗貼截圖，沒翻譯成功且跳出紅色警告（沒截到圖，**確切訊息未確認**）。
查程式發現：聊天圖片是**原圖** base64 直接存與送出，而 localStorage 上限只有約 5M 字元
（本機 Chrome 實測 5,200,146；Electron 內建瀏覽器約 50M，**不能拿來驗上限**）。

### 實作
1. **`utils/imageResize.ts`**：新傳的圖先縮到 200 萬像素內、轉 JPEG 0.82
   - 用總像素而非最長邊當上限，長截圖的字才不會糊掉；另限單邊 ≤ 7500（部分供應商拒收 >8000）
   - 已經夠小的原圖原封不動；解不開的格式（如 HEIC）顯示錯誤，不再硬送
   - 舊訊息裡的圖**不會**被動到
2. **`storage.ts` 警告修正**：原本任何一個 key 寫入成功就清掉「空間滿」旗標，
   對話沒存進去、但接著記憶存成功 → 警告提早消失
   - 改成 `unsaved` Map 記住沒存進去的最新內容，下次有寫入成功時自動補存，全存好才清旗標
3. **設定頁「📊 儲存空間（已用 N%）」**：`utils/storageUsage.ts` + `StorageUsagePanel.tsx`
   - 用量條（70% 黃、90% 紅）、分類、最佔空間的 3 個聊天窗與圖片張數

### 驗證
- 測試 **88/88**（新增 6 項）、`tsc -b` ✅、APK ✅
- 瀏覽器：1290×2796 截圖 7.8MB → 0.8MB，字清楚、送出成功；塞滿空間 → 警告出現，
  騰出空間後下一次存檔自動補存、警告消失 ✅

### 部署狀態
- ✅ 本地 commit、APK 已打包 ／ ⏸ 未 push（Day 12–13 Vi 已 push）

---

## 2026-12-31 — Day 15：🚚 搬到大倉庫（IndexedDB）+ 一鍵備份 / 還原

### 起因
Day 14 的兇手確認：兩張舊相片佔 3.5MB。Vi 希望聊到嗨也不怕 5MB 上限，並要一鍵備份。

### 架構變更（重要：之後動儲存前必讀）
- **`utils/kv.ts` 是唯一負責讀寫的一層**。正常用 IndexedDB（db `vichat` / store `kv`），
  不能用時退回 localStorage。store 一律走 `getItem` / `safeSetItem`，**不要直接碰 localStorage**
  （唯一例外：模型清單暫存 `vi-chat-models-cache:*`）
- 開機先 `initStorage()` 把全部資料讀進記憶體 cache，再動態 `import('./App')`（`main.tsx`）
  → store 維持同步讀取。**App 不可以改回靜態 import**，否則 store 會讀到空資料
- **對話一窗一筆**：`vi-chat-session:<id>` + `vi-chat-session-index`；`saveSessions` 比對物件參考，
  只重寫有變的那窗；一窗壞掉只跳過那窗、原始資料保留（解掉 Day 11 記的「整份解析失敗會被覆蓋」風險）
- 寫不進去 → 留在 `pending`、亮紅色警告、下次寫入一起重試

### 搬家流程（第一次開新版自動執行）
複製 → 讀回逐筆核對 → 打「已搬完」記號（倉庫 `__movedAt` + localStorage `vichat-moved-to-idb`）
- 中途失敗 → 繼續用舊的，下次再試
- 已搬過但倉庫打不開 → 顯示「重新載入」畫面，**不會**拿舊抽屜的過期資料頂替
- 舊的那份留 **30 天**當保險，之後自動清除

### 一鍵備份 / 還原（設定 →「💾 備份與儲存空間」）
- `utils/backup.ts`：單一 JSON 檔，**不含 API 金鑰**
- 還原 = 合併：缺的補回、同一筆取較新的、不刪現有資料；現有金鑰與已填設定不動
- `export.ts` 抽出 `exportTextFile` 給對話匯出與備份共用

### 驗證
- 測試 **102/102**（新增搬家 8 項、備份 6 項）、`tsc -b` ✅、APK ✅
- 瀏覽器真 IndexedDB：舊資料搬移 → 聊天 → 備份 → 清空 → 還原 ✅；塞 30.7MB 後開啟、送訊息、存檔正常 ✅
- ✅ Vi 手機實機：上限顯示 5GB，代表已切換到大倉庫
- ⚠️ 手機上的「一鍵備份」分享存檔，待 Vi 確認

### 部署狀態
- ✅ 本地 commit、APK 已打包 ／ ⏸ 未 push

---

*日誌格式：每次開工前先讀此檔，了解上次進度與待辦事項。*
