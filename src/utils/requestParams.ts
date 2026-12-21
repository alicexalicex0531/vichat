/**
 * 依「API 來源 + 模型」決定要額外塞進請求的參數：
 *   1. 最大輸出 token 數（每家參數名不同）
 *   2. Google Gemini 的安全過濾（safety settings）
 *
 * ViChat 跟所有來源都用 OpenAI 相容格式（/chat/completions）溝通，
 * 所以這裡的參數名是「各家 OpenAI 相容端點」認得的名字，
 * 不是各家原生 API 的名字（例如 Gemini 原生的 maxOutputTokens 由 Google 端自己轉換）。
 *
 * 純函式、無執行期依賴，方便用 Node 直接跑單元測試。
 */

import type { GoogleSafetyLevel } from '../types/index.ts';

// 'default' — 不送，讓 Google 用它的預設門檻
// 'high'    — BLOCK_ONLY_HIGH：只擋「高風險」內容
// 'none'    — BLOCK_NONE：不擋（部分帳號 / 舊模型可能不允許）
// 'off'     — OFF：完全關閉過濾（Gemini 2.0 之後的新模型支援）

export const SAFETY_CATEGORIES = [
  'HARM_CATEGORY_HARASSMENT',        // 騷擾
  'HARM_CATEGORY_HATE_SPEECH',       // 仇恨
  'HARM_CATEGORY_SEXUALLY_EXPLICIT', // 色情
  'HARM_CATEGORY_DANGEROUS_CONTENT', // 危險內容
] as const;

const THRESHOLD: Record<Exclude<GoogleSafetyLevel, 'default'>, string> = {
  high: 'BLOCK_ONLY_HIGH',
  none: 'BLOCK_NONE',
  off: 'OFF',
};

/** 這個來源怎麼接受 Gemini 安全設定 */
export type SafetyRoute =
  | 'vertex'      // Vertex AI 的 OpenAI 相容端點：放在 extra_body.google.safety_settings
  | 'openrouter'  // OpenRouter 上的 google/* 模型：頂層 safety_settings
  | 'gemini-api'  // Google AI Studio 的 OpenAI 相容端點：目前不支援（送了會 400），所以不送
  | 'none';       // 其他來源 / 非 Gemini 模型：不適用

interface ProviderLike {
  baseUrl: string;
}

function host(baseUrl: string): string {
  return baseUrl.trim().toLowerCase();
}

export function detectSafetyRoute(provider: ProviderLike, model: string): SafetyRoute {
  const url = host(provider.baseUrl);
  if (url.includes('aiplatform.googleapis.com')) return 'vertex';
  if (url.includes('generativelanguage.googleapis.com')) return 'gemini-api';
  if (url.includes('openrouter.ai') && model.trim().toLowerCase().startsWith('google/')) {
    return 'openrouter';
  }
  return 'none';
}

export function buildSafetySettings(
  level: GoogleSafetyLevel,
): Array<{ category: string; threshold: string }> | undefined {
  if (level === 'default') return undefined;
  const threshold = THRESHOLD[level];
  if (!threshold) return undefined;
  return SAFETY_CATEGORIES.map((category) => ({ category, threshold }));
}

/** 最大輸出 token 的參數名：OpenAI 官方新模型只認 max_completion_tokens，其他家都用 max_tokens */
export function maxTokensParamName(provider: ProviderLike): 'max_tokens' | 'max_completion_tokens' {
  return host(provider.baseUrl).includes('api.openai.com') ? 'max_completion_tokens' : 'max_tokens';
}

export interface RequestParamSettings {
  maxOutputTokens?: number;          // 0 或未設定 = 不送（維持原本行為）
  googleSafety?: GoogleSafetyLevel;  // 未設定 = 'default'
}

/**
 * 組出要 spread 進 payload 的額外參數。沒有要送的就回傳空物件。
 */
export function buildRequestExtras(
  provider: ProviderLike,
  model: string,
  settings: RequestParamSettings,
): Record<string, unknown> {
  const extras: Record<string, unknown> = {};

  const max = Math.floor(Number(settings.maxOutputTokens) || 0);
  if (max > 0) {
    extras[maxTokensParamName(provider)] = max;
  }

  const safety = buildSafetySettings(settings.googleSafety ?? 'default');
  if (safety) {
    const route = detectSafetyRoute(provider, model);
    if (route === 'vertex') {
      extras.extra_body = { google: { safety_settings: safety } };
    } else if (route === 'openrouter') {
      extras.safety_settings = safety;
    }
    // 'gemini-api' / 'none'：不送，避免對方因為看不懂欄位而直接拒絕整個請求
  }

  return extras;
}
