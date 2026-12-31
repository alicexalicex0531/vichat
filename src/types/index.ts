export interface MessageVariant {
  content: string;
  model?: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string | MessageContent[];
  timestamp: number;
  model?: string;
  variants?: MessageVariant[]; // 重跑產生的所有版本（含目前顯示的）
  variantIndex?: number;       // 目前顯示第幾版
}

export interface MessageContent {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  characterId?: string; // 綁定的角色卡 — 無則為一般對話
  scenarioPrompt?: string; // 本窗劇本：這個對話專屬的故事走向指示（懸疑/愛情/復仇…）
  summary?: string; // 長對話的摘要，AI 會記得對話脈絡
  summaryUpdatedAt?: number; // 摘要最後更新時間
  summaryUpToMessageId?: string; // 摘要涵蓋到哪則訊息為止
  diaryStarted?: boolean; // 這窗是否已開始寫日記（舊版的摘要只需要搬進日記一次）
  createdAt: number;
  updatedAt: number;
}

export interface CharacterCard {
  id: string;
  name: string;
  avatar?: string;         // emoji 字串或 data:image base64
  description: string;     // 個性 / 背景 / 場景設定
  firstMessage?: string;   // 開場白（開新對話時角色先說）
  exampleDialogs?: string; // 對話範例（讓 AI 模仿語氣）
  createdAt: number;
  updatedAt: number;
}

export interface UserPersona {
  id: string;
  name: string;
  avatar?: string;     // emoji 字串或 data:image base64
  description: string; // 這個分身的人設（角色扮演時取代「關於你」）
  createdAt: number;
  updatedAt: number;
}

export interface MemoryEntry {
  id: string;
  name: string;          // 記憶標題
  keywords: string[];    // 觸發關鍵字
  content: string;       // 記憶內容
  enabled: boolean;
  source: 'auto' | 'manual'; // 🤖 摘要時自動抽取 / ✍️ 手動建立
  kind?: 'diary';        // 📅 日記：每按一次摘要留下的一筆紀錄；undefined = 一般記憶
  sessionId?: string;    // 有值 = 只有這一窗讀得到；undefined = 共用
  characterId?: string;  // 共用記憶的範圍：undefined = 所有一般對話；有值 = 該角色的所有對話
  createdAt: number;
  updatedAt: number;
}

export interface WorldBookEntry {
  id: string;
  name: string;          // 條目名稱（顯示用，也會出現在注入內容的標題）
  keywords: string[];    // 觸發關鍵字（不分大小寫、子字串比對）
  content: string;       // 命中時注入 system prompt 的內容
  enabled: boolean;      // 條目開關
  alwaysOn: boolean;     // 常駐：不需關鍵字命中，只要對話符合綁定範圍就注入
  characterId?: string;  // 綁定角色（undefined = 全域，所有對話都會掃描）
  createdAt: number;
  updatedAt: number;
}

export interface ApiProvider {
  id: string;
  name: string;       // 顯示名稱，例如 "OpenRouter"、"Pioneer"
  baseUrl: string;    // API base URL，例如 "https://openrouter.ai/api/v1"
  apiKey: string;
}

export type ContextMode = 'messages' | 'tokens';
export type GoogleSafetyLevel = 'default' | 'high' | 'none' | 'off';
export type ThinkingMode = 'auto' | 'on' | 'off' | 'hidden';
// 'auto'   — 不送參數，由模型/平台預設行為決定
// 'on'     — reasoning.effort='medium'，要求模型思考
// 'off'    — reasoning.enabled=false，嘗試完全關閉（部分模型不允許）
// 'hidden' — reasoning.exclude=true，模型思考但不把思考過程塞進回應

export interface Settings {
  providers: ApiProvider[];
  activeProviderId: string;
  selectedModel: string;

  // Context window settings — 兩種模式擇一
  contextMode: ContextMode;     // 'messages' 按訊息數 / 'tokens' 按 token 數
  contextSize: number;          // 訊息數模式時使用
  contextTokens: number;        // token 模式時使用（估算）

  // Thinking mode — 對應 OpenRouter `reasoning` 參數
  thinkingMode: ThinkingMode;   // 'auto' 由模型決定 / 'on' 強制開啟 / 'off' 強制關閉

  // 每輪注入的 token 上限。兩者分開：世界書是「設定」、記憶是「事實」，
  // 不該互相排擠。超過上限的低優先條目會被略過（不切半條）。
  worldBookBudget: number;      // 世界書注入上限，預設 1200
  memoryBudget: number;         // 記憶庫注入上限，預設 1200

  // 每次回覆最多寫多少 token。0 = 不送這個參數（交給模型預設）
  maxOutputTokens: number;

  // Google Gemini 安全過濾門檻（只對 Vertex / OpenRouter 上的 Gemini 有作用）
  googleSafety: GoogleSafetyLevel;

  systemPrompt: string;
  globalMemory: string; // 永久記憶 / 角色卡：每次對話都會帶給 AI
}

export interface ModelSwitchEvent {
  type: 'model-switch';
  fromModel: string;
  toModel: string;
  timestamp: number;
}
