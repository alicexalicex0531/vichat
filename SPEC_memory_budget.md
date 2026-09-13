# ViChat 規格書：記憶注入預算 + 關鍵字品質 + 觸發追蹤

> 給 Claude Code 的實作規格。開工前請先讀 `DEV_LOG.md` 了解現有架構。
> 本案針對 Day 6-7 建立的世界書 / 智能記憶庫，補上長期使用的三道防護。

---

## 背景與問題

現行的關鍵字檢索管線（`SCAN_DEPTH = 4`、子字串比對、情境隔離）在條目數少時運作良好，但缺三個長期防護：

| # | 問題 | 後果 |
|---|---|---|
| P1 | `buildWorldInfoText()` 把命中條目**全部**注入，無上限 | 某輪碰巧命中 20+ 條 → context 爆量、成本飆升、模型注意力稀釋。且**隨機發生**、難重現 |
| P2 | 子字串比對 + 中文無詞邊界，單字關鍵字（「雨」「家」「他」）誤命中率隨條目數線性成長 | 條目破百後開始無差別命中 |
| P3 | 無觸發紀錄，使用者無從判斷哪些條目是死條目 | 記憶庫只增不減，加劇 P1 |

本案解 P1、P2、P3，外加一個 10 行的配額防護（見 §5）。

**不在本案範圍**：向量檢索、IndexedDB 遷移、遞迴觸發、主副鍵邏輯。

---

## 1. 注入預算與優先級（核心，優先做）

### 1.1 設定型別

`src/types/index.ts` 的 `Settings` 新增：

```ts
worldBookBudget: number;   // 世界書注入上限（tokens），預設 1200
memoryBudget: number;      // 記憶庫注入上限（tokens），預設 1200
```

兩者分開，因為世界書是設定、記憶是事實，不該互相排擠。

`storage.ts` 的 `loadSettings` 對舊資料補預設值（沿用 Day 4 遷移的寫法）。

### 1.2 Token 估算

Day 5 已做 token-based context，**若 `src/utils` 下已有 token 估算函式，直接沿用，不要重寫**。

若無，在 `src/utils/tokens.ts` 建立：

```ts
export function estimateTokens(text: string): number
```

規則（近似即可，不引入 tokenizer 依賴）：
- CJK 字元（`\u4e00-\u9fff`、`\u3040-\u30ff`）：1 token / 字
- 其他字元：1 token / 4 字元
- 回傳 `Math.ceil`

### 1.3 排序評分

在 `src/utils/worldbook.ts` 新增（純函式，可單元測試）：

```ts
export function scoreEntry(entry, hits: KeywordHit[]): number
```

`KeywordHit` 記錄每次命中的關鍵字與**在掃描窗口中的訊息索引**（0 = 最新一則）。

評分規則：

| 因子 | 權重 | 說明 |
|---|---|---|
| 命中不同關鍵字的數量 | ×10 | 命中 3 個關鍵字 > 命中 1 個 |
| 最近命中位置 | `(SCAN_DEPTH - index) × 5` | 在最新一則命中權重最高 |
| 手動建立（`source === 'manual'`） | +15 | 使用者親手寫的優先於 AI 自動抽的 |
| 命中關鍵字平均長度 | `+ avgLen × 2` | 長關鍵字命中比短關鍵字可信 |

分數相同時，以 `createdAt` 較新者優先。

### 1.4 預算套用

改寫 `buildWorldInfoText()`（泛型化後世界書 / 記憶共用），新增簽章：

```ts
buildWorldInfoText(entries, hits, budget: number, heading: string): {
  text: string;
  included: Entry[];
  skipped: Entry[];
}
```

流程：

1. **常駐條目先扣**：`alwaysOn === true` 的條目不參與排序競爭，直接納入並先扣預算。若常駐條目本身就超過預算 → 全部納入並 `console.warn`（常駐是使用者的明示意圖，不該被砍）
2. 其餘條目依 `scoreEntry` 由高到低排序
3. 逐條累加：
   - 若 `used + estimateTokens(entry.content) <= budget` → 納入
   - 否則 **`continue`，不 `break`**（後面可能有更短的條目塞得進去）
4. 回傳 `included` / `skipped`

**條目不切半**。整條納入或整條略過。

### 1.5 診斷輸出

每次注入後 `console.debug`：

```
[ViChat] 記憶注入 4/9 條，1140/1200 tokens
[ViChat] 略過：老錢家族背景(420t)、中東任務細節(380t)...
```

參考 ST 的 `[STLO] Trimmed WI entry` 做法，除錯時直接看 F12 就知道發生什麼事。

### 1.6 UI

- **設定頁**：在既有 Section 手風琴內新增兩個滑桿（範圍 200–4000，步進 100），說明文字寫「每輪注入的上限，超過的低優先條目會被略過」
- **ChatWindow**：沿用 Day 7 的紫色通知樣式，有條目被略過時顯示「⚠️ 本輪 3 條記憶因預算被略過」（6 秒消失）。無略過時不顯示

---

## 2. 關鍵字品質防護

### 2.1 最短長度規則

`src/utils/memoryParse.ts` 新增（保持該檔**無依賴**，Node 可直接測）：

```ts
export function isValidKeyword(kw: string): boolean
```

規則：
- 含 CJK 字元 → 至少 2 字
- 純 ASCII → 至少 3 字元
- 去除前後空白後為空 → 無效

### 2.2 三道套用點

1. **`parseMemoriesJson()`** — 過濾掉無效關鍵字。若一條記憶過濾後 `keywords` 為空 → 整條丟棄
2. **觸發引擎 `keywordsHit()`** — 同樣跳過無效關鍵字（保護既有的髒資料）
3. **`MemoryEditor` / `WorldBookEditor`** — 使用者手動輸入時即時提示「關鍵字過短，容易誤命中」，但**不阻擋儲存**（使用者可能真的有理由）

### 2.3 停用詞清單

`memoryParse.ts` 內建常見中文停用詞，於抽取階段過濾：

```
我 你 他 她 它 們 的 了 是 在 有 和 就 人 家 事 時 說 想 要 這 那 很 好
```

僅在 §2.1 通過後再過濾一次；手動輸入不套用停用詞。

### 2.4 抽取 prompt 加別名展開

`extractMemories()` 的 prompt 追加（此為零成本改動，效益最大）：

```
keywords 請包含同義詞、別稱與常見簡稱，讓之後用不同說法提起時也能命中。
例：主體是「母親」→ ["母親","我媽","老媽","媽媽"]
    主體是「James Calloway」→ ["James Calloway","Calloway","國防承包商","老錢家族"]
請勿使用單一中文字或常見虛詞當關鍵字。
```

同時把 JSON 陣列上限從 5 條維持不變（不要放寬，去重機制才是長期解）。

---

## 3. 觸發追蹤（lastHitAt）

### 3.1 型別

`MemoryEntry` 與 `WorldBookEntry` 新增（皆為 optional，舊資料相容）：

```ts
lastHitAt?: number;   // 最後一次命中的 timestamp
hitCount?: number;    // 累計命中次數
```

### 3.2 副作用隔離

`getTriggeredEntries` / `getTriggeredMemories` **維持純函式**（既有 24 項單元測試依賴這點）。

改為：觸發引擎回傳命中結果後，由 `ChatWindow` 呼叫新方法寫回。

`memoryStore` / `worldBookStore` 新增：

```ts
recordHits(ids: string[]): void
```

批次更新 `lastHitAt = Date.now()`、`hitCount += 1`，一次寫入 localStorage。

**只在實際送出 API 請求時記錄**，重跑（`handleRegenerate`）不重複計數。

### 3.3 UI

`MemoryPanel.tsx` / `WorldBookPanel.tsx`：

- 條目列顯示「上次命中：3 天前 · 共 12 次」（沿用 Sidebar 既有的相對時間工具）
- 從未命中或超過 90 天未命中 → 條目標題標上 `🕸`，整列 `opacity-60`
- 面板頂部加排序下拉：`建立時間` / `最近命中` / `命中次數`
- **不做自動刪除**。只呈現資訊，讓使用者自己決定

---

## 4. 測試要求

沿用既有 Node 單元測試習慣（`memoryParse.ts` 無依賴的設計要保持）。

### 預算與排序（新增 ≥ 10 項）
- 預算充足時全部納入
- 預算不足時砍掉低分條目
- 常駐條目不被砍，且先扣預算
- 常駐條目本身超預算 → 全納入 + warn
- 長條目塞不下但後續短條目塞得下（驗證 `continue` 而非 `break`）
- 命中關鍵字多者排序在前
- 在最新一則命中者排序在前
- 手動來源加權生效
- 分數相同時新條目優先
- `included` + `skipped` 無重複、無遺漏

### 關鍵字驗證（新增 ≥ 6 項）
- 中文單字 → 無效
- 中文兩字 → 有效
- 英文 2 字元 → 無效 / 3 字元 → 有效
- 停用詞過濾
- 過濾後 keywords 全空 → 整條丟棄
- 空白 / 全形空白處理

### token 估算（新增 ≥ 3 項）
- 純中文、純英文、中英混合

### 既有測試不得回歸
`worldbook` 13 項 + `memoryParse` 11 項必須全數通過。

---

## 5. 順手做：localStorage 配額防護

`src/utils/storage.ts` 的 `saveSessions` catch 區塊已有 try/catch，但目前是靜默失敗。

改為：捕捉到 `QuotaExceededError` 時，透過 `chatStore` 設一個 `storageError` 旗標，ChatWindow 顯示**紅色常駐橫幅**：

```
⚠️ 瀏覽器儲存空間已滿，新訊息可能無法保存。
請匯出並刪除舊對話（📥 匯出按鈕）。
```

不可靜默失敗——使用者必須知道資料沒存進去。

---

## 6. 驗收標準

- [ ] TypeScript 編譯通過
- [ ] 新增單元測試全數通過，既有 24 項無回歸
- [ ] 建立 20 條測試記憶、設預算 500 → 實測僅注入部分條目，console 有診斷輸出
- [ ] 設定頁兩個滑桿可調、localStorage 持久化
- [ ] 手動記憶排序優先於自動記憶
- [ ] 面板顯示命中時間與次數，排序下拉可用
- [ ] APK 建置成功
- [ ] 更新 `DEV_LOG.md`（Day 10 區塊）

---

## 7. 明確不動的部分

避免連鎖改動，以下維持原樣：

- `SCAN_DEPTH = 4` 不調整
- 情境隔離規則（`characterId` 嚴格隔離）不動
- 注入位置順序（角色 → globalMemory → 劇本 → 世界書 → 摘要 → 記憶）不動
- `sendMessage` 既有參數順序不動，新參數往後加
- `extractMemories` 上限 5 條不放寬
- 不引入 tokenizer 套件、不引入 embedding、不動儲存層（IndexedDB 另案）

---

## 8. 實作順序建議

1. §1.2 token 估算 + 測試（其他都依賴它）
2. §1.3 §1.4 排序與預算 + 測試 ← **核心，做完這裡風險就解掉大半**
3. §1.5 §1.6 診斷與 UI
4. §2 關鍵字品質（獨立，可並行）
5. §5 配額防護（10 行，隨時可插）
6. §3 觸發追蹤（最不急）

每完成一個段落先跑測試再往下。
