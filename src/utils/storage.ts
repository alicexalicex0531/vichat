import type { ApiProvider, ChatSession, Settings } from '../types';

const SESSIONS_KEY = 'vi-chat-sessions';
const SETTINGS_KEY = 'vi-chat-settings';

const DEFAULT_OPENROUTER_PROVIDER: ApiProvider = {
  id: 'openrouter-default',
  name: 'OpenRouter',
  baseUrl: 'https://openrouter.ai/api/v1',
  apiKey: '',
};

export function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: ChatSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    console.warn('Failed to save sessions to localStorage');
  }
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
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    console.warn('Failed to save settings to localStorage');
  }
}

export function getActiveProvider(settings: Settings): ApiProvider {
  const found = settings.providers.find((p) => p.id === settings.activeProviderId);
  return found || settings.providers[0] || { ...DEFAULT_OPENROUTER_PROVIDER };
}
