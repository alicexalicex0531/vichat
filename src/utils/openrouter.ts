import type { ApiProvider, CharacterCard, ChatSession, MemoryEntry, Message, Settings, UserPersona, WorldBookEntry } from '../types';
import { getActiveProvider } from './storage';
import { httpFetch } from './httpFetch';
import { sliceMessagesByTokens } from './tokens';
import { buildWorldInfoText } from './worldbook';
import { parseExtractionJson, type Extraction } from './memoryParse';
import { formatDate } from './entryGroups';
import { contentImages, contentToText, extractReplyText } from './messageContent.ts';
import { buildRequestExtras } from './requestParams.ts';

// Fallback list — used when API fetch fails
export const FALLBACK_MODEL_LIST = [
  'anthropic/claude-sonnet-4-5',
  'anthropic/claude-haiku-4-5',
  'anthropic/claude-opus-4',
  'openai/gpt-4o',
  'openai/gpt-4o-mini',
  'google/gemini-2.0-flash-001',
  'google/gemini-2.5-pro-preview',
  'meta-llama/llama-3.3-70b-instruct',
  'deepseek/deepseek-chat-v3-0324',
  'mistralai/mistral-small-3.2-24b-instruct',
];

export interface ModelInfo {
  id: string;
  name: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  architecture?: {
    modality?: string;
  };
}

const MODELS_CACHE_PREFIX = 'vi-chat-models-cache:';
const MODELS_CACHE_TTL = 1000 * 60 * 60; // 1 hour

function modelsCacheKey(providerId: string): string {
  return `${MODELS_CACHE_PREFIX}${providerId}`;
}

/**
 * Fetch models from a provider's /models endpoint.
 * Each provider has its own cache. If the endpoint doesn't exist (404/etc),
 * throws — caller should fall back to manual model entry.
 */
export async function fetchModels(provider: ApiProvider): Promise<ModelInfo[]> {
  const cacheKey = modelsCacheKey(provider.id);

  // Check cache first
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const { data, timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < MODELS_CACHE_TTL) {
        return data;
      }
    }
  } catch { /* ignore */ }

  const url = `${provider.baseUrl.replace(/\/$/, '')}/models`;
  const headers: Record<string, string> = {};
  if (provider.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${provider.apiKey.trim()}`;
  }

  const response = await httpFetch(url, { headers });
  if (!response.ok) {
    throw new Error(`此 API 來源不支援列出模型清單（HTTP ${response.status}）`);
  }

  const json = await response.json() as { data?: unknown[] } | unknown[];
  // OpenAI-compatible format usually has `data: [...]`
  const list: unknown[] = Array.isArray(json) ? json : (json.data || []);
  const models: ModelInfo[] = list
    .map((raw): ModelInfo => {
      const m = raw as Record<string, unknown>;
      return ({
      id: m.id as string,
      name: (m.name as string) || (m.id as string),
      context_length: m.context_length as number | undefined,
      pricing: m.pricing as ModelInfo['pricing'],
      architecture: m.architecture as ModelInfo['architecture'],
    });
    })
    .filter((m) => !!m.id)
    .sort((a, b) => a.id.localeCompare(b.id));

  // Cache it
  try {
    localStorage.setItem(
      cacheKey,
      JSON.stringify({ data: models, timestamp: Date.now() }),
    );
  } catch { /* ignore */ }

  return models;
}

export function clearModelsCache(providerId?: string): void {
  try {
    if (providerId) {
      localStorage.removeItem(modelsCacheKey(providerId));
    } else {
      // Clear all
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(MODELS_CACHE_PREFIX)) {
          localStorage.removeItem(k);
        }
      }
    }
  } catch { /* ignore */ }
}

export function isVisionModel(model: ModelInfo): boolean {
  const modality = model.architecture?.modality || '';
  return modality.includes('image') || modality.includes('vision');
}

export function supportsVision(modelId: string, models: ModelInfo[]): boolean {
  const model = models.find((m) => m.id === modelId);
  if (!model) return true; // unknown model — don't block
  return isVisionModel(model);
}

function applyContextLimit(messages: Message[], settings: Settings): Message[] {
  if (settings.contextMode === 'tokens') {
    return sliceMessagesByTokens(messages, settings.contextTokens);
  }
  return messages.slice(-settings.contextSize);
}

function buildApiMessages(
  messages: Message[],
  settings: Settings,
  session?: ChatSession,
  character?: CharacterCard,
  persona?: UserPersona,
  worldEntries?: WorldBookEntry[],
  memoryEntries?: MemoryEntry[],
) {
  // If session has a summary, only include messages AFTER the summarized ones
  // Then apply the context limit (by messages or tokens depending on mode)
  let candidates: Message[];
  if (session?.summary && session.summaryUpToMessageId) {
    const cutoffIdx = messages.findIndex(
      (m) => m.id === session.summaryUpToMessageId,
    );
    candidates = cutoffIdx >= 0 ? messages.slice(cutoffIdx + 1) : messages;
  } else {
    candidates = messages;
  }
  const history = applyContextLimit(candidates, settings);

  const systemParts: string[] = [`你目前的模型是：${settings.selectedModel}。`];

  if (character) {
    const charParts = [
      `# 角色扮演\n你現在扮演「${character.name}」。請完全以這個角色的身份、口吻與個性回應，保持角色一致性，不要跳出角色。`,
      `## 角色設定\n${character.description}`,
    ];
    if (character.exampleDialogs?.trim()) {
      charParts.push(`## 對話範例（請模仿此語氣）\n${character.exampleDialogs.trim()}`);
    }
    // 角色扮演對話：使用「分身」而非現實的 globalMemory
    if (persona) {
      charParts.push(
        `## 使用者的角色（分身）\n使用者在這段對話中扮演「${persona.name}」。\n${persona.description}`,
      );
    }
    systemParts.push(charParts.join('\n\n'));
  } else if (settings.globalMemory.trim()) {
    // 一般對話才注入現實的長期記憶
    systemParts.push(
      `## 關於使用者的長期記憶（請永遠記得）\n${settings.globalMemory.trim()}`,
    );
  }

  if (session?.scenarioPrompt?.trim()) {
    systemParts.push(
      `## 本對話的劇本指示（這一窗的故事走向，請遵循）\n${session.scenarioPrompt.trim()}`,
    );
  }

  if (worldEntries && worldEntries.length > 0) {
    systemParts.push(
      `## 世界設定（依對話內容觸發的背景知識）\n${buildWorldInfoText(worldEntries)}`,
    );
  }

  if (memoryEntries && memoryEntries.length > 0) {
    systemParts.push(
      `## 記憶（過往對話中記住的重要資訊）\n${buildWorldInfoText(
        // 日記要讓 AI 知道是哪一天的事
        memoryEntries.map((e) =>
          e.kind === 'diary' ? { name: `${formatDate(e.createdAt)} ${e.name}`, content: e.content } : e,
        ),
      )}`,
    );
  }

  if (session?.summary) {
    systemParts.push(
      `## 先前對話的摘要（過長對話的壓縮版）\n${session.summary}\n\n以下是接續這段對話的最新訊息：`,
    );
  }

  if (settings.systemPrompt.trim()) {
    systemParts.push(settings.systemPrompt.trim());
  }

  const systemContent = systemParts.join('\n\n');

  const apiMessages: Array<{ role: string; content: string | Array<Record<string, unknown>> }> = [];

  if (systemContent) {
    apiMessages.push({ role: 'system', content: systemContent });
  }

  for (const m of history) {
    // 完全空白的訊息不送出：多數供應商會直接拒絕空內容，讓整個對話都送不出去
    if (!contentToText(m.content).trim() && contentImages(m.content).length === 0) continue;
    apiMessages.push({ role: m.role, content: m.content as string });
  }

  return apiMessages;
}

/**
 * 把 thinkingMode 轉成 API payload 用的 reasoning 參數（OpenRouter 統一格式）。
 * - 'auto'   → 不送，由模型/平台預設決定
 * - 'on'     → reasoning.effort='medium'
 * - 'off'    → reasoning.enabled=false（部分強制思考模型會 reject）
 * - 'hidden' → reasoning.exclude=true（思考但不放進回應裡，解決截斷）
 *
 * 注意：Pioneer 或其他 provider 可能會忽略此參數，
 * 或需要不同欄位名（Anthropic 用 thinking、Google 用 thinking_config）。
 */
function buildReasoningParam(settings: Settings): Record<string, unknown> | undefined {
  switch (settings.thinkingMode) {
    case 'on':
      return { reasoning: { effort: 'medium' } };
    case 'off':
      return { reasoning: { enabled: false } };
    case 'hidden':
      return { reasoning: { exclude: true } };
    case 'auto':
    default:
      return undefined;
  }
}

/**
 * Build request headers for an API call. OpenRouter requires HTTP-Referer / X-Title,
 * but adding them for other providers is harmless.
 */
function buildHeaders(provider: ApiProvider): Record<string, string> {
  const apiKey = provider.apiKey.trim();
  if (!apiKey) {
    throw new Error(`請先到設定頁填入「${provider.name}」的 API Key`);
  }
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    'HTTP-Referer': 'https://vi-chat-local',
    'X-Title': 'ViChat',
  };
}

export async function sendMessage(
  messages: Message[],
  settings: Settings,
  session?: ChatSession,
  character?: CharacterCard,
  persona?: UserPersona,
  worldEntries?: WorldBookEntry[],
  memoryEntries?: MemoryEntry[],
): Promise<string> {
  const provider = getActiveProvider(settings);
  const headers = buildHeaders(provider);

  const payload = {
    model: settings.selectedModel,
    messages: buildApiMessages(messages, settings, session, character, persona, worldEntries, memoryEntries),
    stream: false,
    ...buildReasoningParam(settings),
    ...buildRequestExtras(provider, settings.selectedModel, settings),
  };

  const url = `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const response = await httpFetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let errMsg = `HTTP ${response.status}`;
    try {
      const err = await response.json() as { error?: { message?: string } };
      errMsg = err.error?.message || errMsg;
    } catch { /* ignore parse error */ }
    throw new Error(errMsg);
  }

  // 回應可能是 HTTP 200 卻帶 error，或 content 為 null —— 一律在這裡擋下並丟出
  // 看得懂的錯誤，絕不把空殼回覆交給呼叫端存進對話
  return extractReplyText(await response.json());
}

/**
 * Generate a summary of the conversation so far.
 * If the session already has a summary, the new summary will incorporate it
 * and only summarize messages that came after.
 */
export async function summarizeChat(
  session: ChatSession,
  settings: Settings,
): Promise<{ summary: string; upToMessageId: string }> {
  const provider = getActiveProvider(settings);
  const headers = buildHeaders(provider);

  if (session.messages.length === 0) {
    throw new Error('對話是空的，沒東西可以摘要');
  }

  // Helper to extract plain text from message content
  const toText = (content: unknown): string => {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('');
    }
    return '';
  };

  // Determine which messages to summarize
  let messagesToSummarize = session.messages;
  if (session.summary && session.summaryUpToMessageId) {
    const cutoffIdx = session.messages.findIndex(
      (m) => m.id === session.summaryUpToMessageId,
    );
    if (cutoffIdx >= 0) {
      messagesToSummarize = session.messages.slice(cutoffIdx + 1);
    }
  }

  if (messagesToSummarize.length === 0) {
    throw new Error('上次摘要之後沒有新訊息');
  }

  const conversationText = messagesToSummarize
    .map((m) => {
      const role = m.role === 'user' ? '使用者' : 'AI';
      return `${role}：${toText(m.content)}`;
    })
    .join('\n\n');

  const summaryPrompt = session.summary
    ? `以下是「先前的摘要」加上「新增的對話」。請整合並產出一個更新後的摘要。

【先前摘要】
${session.summary}

【新增對話】
${conversationText}

請產出整合後的摘要（300 字以內，重點：使用者偏好、討論過的主題、達成的共識、重要事實）：`
    : `以下是一段對話紀錄，請幫我整理成一個簡潔的摘要，方便日後查閱。

【對話內容】
${conversationText}

請寫一個 300 字以內的摘要，重點包含：
- 使用者提到的重要資訊（喜好、背景、需求）
- 討論過的主題與重點
- 達成的共識或結論
- 需要記住的特殊要求

直接輸出摘要本文，不要加任何前綴或標題。`;

  const url = `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const response = await httpFetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: settings.selectedModel,
      messages: [{ role: 'user', content: summaryPrompt }],
      stream: false,
      // 摘要的內容就是同一段劇情，被安全過濾擋的機率一樣，所以套用同一組設定
      ...buildRequestExtras(provider, settings.selectedModel, settings),
    }),
  });

  if (!response.ok) {
    let errMsg = `HTTP ${response.status}`;
    try {
      const err = await response.json() as { error?: { message?: string } };
      errMsg = err.error?.message || errMsg;
    } catch { /* ignore */ }
    throw new Error(errMsg);
  }

  const summary = extractReplyText(await response.json()).trim();
  const upToMessageId = session.messages[session.messages.length - 1].id;

  return { summary, upToMessageId };
}

export type { ExtractedMemory } from './memoryParse';

/**
 * 從對話中自動抽取「這一段的日記」與「值得長期記住的事實」（一次呼叫拿兩樣，不多花錢）。
 * 範圍與 summarizeChat 相同（上次摘要之後的新訊息）。
 * 記憶最多 5 條；失敗時 diary 為 null、記憶為空陣列，由呼叫端決定後備做法。
 */
export async function extractMemories(
  session: ChatSession,
  settings: Settings,
): Promise<Extraction> {
  const empty: Extraction = { diary: null, memories: [] };
  const provider = getActiveProvider(settings);
  const headers = buildHeaders(provider);

  const toText = (content: unknown): string => {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('');
    }
    return '';
  };

  let messagesToScan = session.messages;
  if (session.summary && session.summaryUpToMessageId) {
    const cutoffIdx = session.messages.findIndex(
      (m) => m.id === session.summaryUpToMessageId,
    );
    if (cutoffIdx >= 0) {
      messagesToScan = session.messages.slice(cutoffIdx + 1);
    }
  }
  if (messagesToScan.length === 0) return empty;

  const conversationText = messagesToScan
    .map((m) => `${m.role === 'user' ? '使用者' : 'AI'}：${toText(m.content)}`)
    .join('\n\n');

  const prompt = `請為以下這段對話做兩件事：
1. diary：寫一則簡短日記，濃縮這段對話發生了什麼
2. memories：抽取「值得長期記住的事實」（使用者的偏好、重要事件、約定、關係、設定等）

【對話】
${conversationText}

規則：
- 輸出一個 JSON 物件，格式：
  {"diary": {"name": "15 字內標題", "keywords": ["觸發詞1", "觸發詞2"], "content": "日記內容"},
   "memories": [{"name": "簡短標題", "keywords": ["觸發詞1", "觸發詞2"], "content": "記憶內容"}]}
- diary 一定要有，content 控制在 100 字以內，keywords 給 3 到 8 個（這段的人物、地點、物品、主題）
- keywords 是日後對話中會再次提到的詞（人名、物品、地點、主題）
- keywords 請包含同義詞、別稱與常見簡稱，讓之後用不同說法提起時也能命中
  例：主體是「母親」→ ["母親","我媽","老媽","媽媽"]
      主體是「James Calloway」→ ["James Calloway","Calloway","國防承包商"]
- 請勿使用單一中文字或常見虛詞（我、你、的、了、是、在…）當關鍵字，
  那會導致幾乎每句話都誤觸發。每個關鍵字中文至少 2 字、英文至少 3 字元
- memories 最多 5 條；沒有值得記住的就給 []
- 只輸出 JSON，不要任何其他文字`;

  const url = `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const response = await httpFetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: settings.selectedModel,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
      ...buildRequestExtras(provider, settings.selectedModel, settings),
    }),
  });

  if (!response.ok) return empty; // 抽取失敗不阻擋主流程

  try {
    return parseExtractionJson(extractReplyText(await response.json()));
  } catch {
    return empty;
  }
}
