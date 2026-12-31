import type { ApiProvider, ChatSession, Settings } from '../types';
import { sanitizeSessions } from './messageContent.ts';
import { allItems, getItem, safeSetItem, setItems, usingBigStorage, type Changes } from './kv.ts';

const SESSIONS_KEY = 'vi-chat-sessions';
const SETTINGS_KEY = 'vi-chat-settings';

const DEFAULT_OPENROUTER_PROVIDER: ApiProvider = {
  id: 'openrouter-default',
  name: 'OpenRouter',
  baseUrl: 'https://openrouter.ai/api/v1',
  apiKey: '',
};

export { safeSetItem, isStorageFull, onStorageFullChange } from './kv.ts';

/* ------------------------------------------------------------------ *
 * 對話
 *
 * 大倉庫模式：一窗一筆（vi-chat-session:<id>）+ 一份順序清單。
 * 聊天時只重寫那一窗，資料再多也不會變慢；一窗壞掉也不會連累其他窗。
 * localStorage 模式：維持舊格式（全部放在 vi-chat-sessions）。
 * ------------------------------------------------------------------ */

const INDEX_KEY = 'vi-chat-session-index';
const SESSION_PREFIX = 'vi-chat-session:';

/** 上次存進去的樣子。store 每次更新都會換新物件，比對參考就知道哪窗有變 */
let saved = new Map<string, ChatSession>();
let savedOrder = '';
/** 舊格式資料已成功讀進來，第一次存檔時可以換成新格式 */
let legacyReadable = false;

function parseOrNull(json: string | null): unknown {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

function readSplitSessions(items: Record<string, string>): unknown[] {
  const index = parseOrNull(items[INDEX_KEY] ?? null);
  const ids = new Set<string>(Array.isArray(index) ? index : []);
  // 不在清單上的也撿回來（例如同時開兩個分頁，清單被另一頁蓋掉）
  for (const k of Object.keys(items)) if (k.startsWith(SESSION_PREFIX)) ids.add(k.slice(SESSION_PREFIX.length));

  const list: unknown[] = [];
  for (const id of ids) {
    const session = parseOrNull(items[SESSION_PREFIX + id] ?? null);
    if (session) list.push(session);
    else console.warn(`[ViChat] 對話 ${id} 讀不出來，先跳過（原始資料保留）`);
  }
  return list;
}

export function loadSessions(): ChatSession[] {
  const items = allItems();
  const isSplit = INDEX_KEY in items;
  const raw = isSplit ? readSplitSessions(items) : parseOrNull(items[SESSIONS_KEY] ?? null);
  legacyReadable = !isSplit && Array.isArray(raw);

  // 修掉已經存進去的壞訊息（例如 API 回了 content: null 的空殼回覆），
  // 否則渲染時會丟例外、整個對話頁變空白。正常訊息完全不會被動到。
  const { sessions, repaired } = sanitizeSessions(raw);
  if (repaired > 0) console.info(`[ViChat] 載入時修復了 ${repaired} 則損壞的訊息`);

  if (isSplit) {
    saved = new Map(sessions.map((s) => [s.id, s]));
    savedOrder = items[INDEX_KEY];
  }
  return sessions;
}

export function saveSessions(sessions: ChatSession[]): void {
  if (!usingBigStorage()) {
    setItems(new Map([[SESSIONS_KEY, JSON.stringify(sessions)]]));
    return;
  }
  const changes: Changes = new Map();
  const next = new Map(sessions.map((s) => [s.id, s]));
  for (const [id, s] of next) {
    if (saved.get(id) !== s) changes.set(SESSION_PREFIX + id, JSON.stringify(s));
  }
  for (const id of saved.keys()) if (!next.has(id)) changes.set(SESSION_PREFIX + id, null);
  const order = JSON.stringify([...next.keys()]);
  if (order !== savedOrder) changes.set(INDEX_KEY, order);
  if (legacyReadable) {
    changes.set(SESSIONS_KEY, null); // 同一筆交易裡換成新格式，不會只做一半
    legacyReadable = false;
  }
  saved = next;
  savedOrder = order;
  if (changes.size > 0) setItems(changes);
}

/** 全部資料的快照，對話統一成舊格式的一份清單（給備份與用量統計用） */
export function readSnapshot(): Record<string, string> {
  const items = allItems();
  if (!(INDEX_KEY in items)) return items;
  const sessions = JSON.stringify(readSplitSessions(items));
  const rest = Object.entries(items).filter(([k]) => k !== INDEX_KEY && !k.startsWith(SESSION_PREFIX));
  return { ...Object.fromEntries(rest), [SESSIONS_KEY]: sessions };
}

export function loadSettings(): Settings {
  const defaults: Settings = {
    providers: [{ ...DEFAULT_OPENROUTER_PROVIDER }],
    activeProviderId: DEFAULT_OPENROUTER_PROVIDER.id,
    selectedModel: 'anthropic/claude-sonnet-4-5',
    contextMode: 'messages',
    contextSize: 10,
    contextTokens: 4000,
    thinkingMode: 'auto',
    worldBookBudget: 1200,
    memoryBudget: 1200,
    maxOutputTokens: 0,
    googleSafety: 'default',
    systemPrompt: '',
    globalMemory: '',
  };

  try {
    const raw = getItem(SETTINGS_KEY);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw);

    // Migration: 舊格式（有 apiKey 但沒有 providers）
    if (parsed.apiKey !== undefined && !Array.isArray(parsed.providers)) {
      const { apiKey, ...rest } = parsed;
      return {
        ...defaults,
        ...rest,
        providers: [
          {
            ...DEFAULT_OPENROUTER_PROVIDER,
            apiKey: apiKey || '',
          },
        ],
        activeProviderId: DEFAULT_OPENROUTER_PROVIDER.id,
      };
    }

    // 新格式 — 合併但確保至少有一個 provider
    const merged: Settings = { ...defaults, ...parsed };
    if (!merged.providers || merged.providers.length === 0) {
      merged.providers = [{ ...DEFAULT_OPENROUTER_PROVIDER }];
      merged.activeProviderId = DEFAULT_OPENROUTER_PROVIDER.id;
    }
    // 確保 activeProviderId 真的指向某個 provider
    if (!merged.providers.find((p) => p.id === merged.activeProviderId)) {
      merged.activeProviderId = merged.providers[0].id;
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings): void {
  safeSetItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getActiveProvider(settings: Settings): ApiProvider {
  const found = settings.providers.find((p) => p.id === settings.activeProviderId);
  return found || settings.providers[0] || { ...DEFAULT_OPENROUTER_PROVIDER };
}
