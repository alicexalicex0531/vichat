import type { ApiProvider, ChatSession, Settings } from '../types';
import { sanitizeSessions } from './messageContent.ts';

const SESSIONS_KEY = 'vi-chat-sessions';
const SETTINGS_KEY = 'vi-chat-settings';

const DEFAULT_OPENROUTER_PROVIDER: ApiProvider = {
  id: 'openrouter-default',
  name: 'OpenRouter',
  baseUrl: 'https://openrouter.ai/api/v1',
  apiKey: '',
};

/* ------------------------------------------------------------------ *
 * 儲存空間防護
 *
 * localStorage 寫入失敗時（多半是空間滿了）絕不可以靜默失敗 —— 使用者
 * 會以為東西存好了，其實沒有。這裡用一個模組層旗標 + 訂閱機制，讓 UI
 * 可以顯示警告橫幅。storage.ts 不反向依賴任何 store，避免循環引用。
 * ------------------------------------------------------------------ */

/** 因空間不足還沒存進去的資料（key → 最新內容）。清空了才算真的沒事。 */
const unsaved = new Map<string, string>();
let storageFull = false;
const storageListeners = new Set<(full: boolean) => void>();

function setStorageFull(next: boolean): void {
  if (storageFull === next) return;
  storageFull = next;
  storageListeners.forEach((fn) => fn(next));
}

export function isStorageFull(): boolean {
  return storageFull;
}

/** 訂閱儲存空間狀態；回傳取消訂閱函式 */
export function onStorageFullChange(fn: (full: boolean) => void): () => void {
  storageListeners.add(fn);
  return () => storageListeners.delete(fn);
}

/**
 * 所有 store 共用的寫入函式。
 * 成功 → 順便補存之前沒存進去的資料，全部存好才清除「空間滿」旗標，回傳 true
 * 失敗 → 若是配額問題就記下內容並升起旗標，回傳 false
 */
export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
    retryUnsaved();
    setStorageFull(unsaved.size > 0);
    return true;
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22);
    if (isQuota) {
      unsaved.set(key, value);
      setStorageFull(true);
      console.error(`[ViChat] 儲存空間已滿，${key} 寫入失敗`);
    } else {
      console.warn(`[ViChat] ${key} 寫入失敗`, err);
    }
    return false;
  }
}

/** 別的資料剛存成功，也許騰出空間了：把之前塞不下的再試一次 */
function retryUnsaved(): void {
  for (const [key, value] of unsaved) {
    try {
      localStorage.setItem(key, value);
      unsaved.delete(key);
    } catch { /* 還是塞不下，留著下次再試 */ }
  }
}

export function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    // 修掉已經存進去的壞訊息（例如 API 回了 content: null 的空殼回覆），
    // 否則渲染時會丟例外、整個對話頁變空白。正常訊息完全不會被動到。
    const { sessions, repaired } = sanitizeSessions(JSON.parse(raw));
    if (repaired > 0) {
      console.info(`[ViChat] 載入時修復了 ${repaired} 則損壞的訊息`);
    }
    return sessions;
  } catch {
    return [];
  }
}

export function saveSessions(sessions: ChatSession[]): void {
  safeSetItem(SESSIONS_KEY, JSON.stringify(sessions));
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
    const raw = localStorage.getItem(SETTINGS_KEY);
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
