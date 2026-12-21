// 請求額外參數：最大輸出 token 數 + Google 安全過濾
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const rp = await import(new URL('utils/requestParams.ts', root).href);
const { buildRequestExtras, detectSafetyRoute, maxTokensParamName, buildSafetySettings } = rp;

const { test, run } = createSuite('請求參數');

const OR = { baseUrl: 'https://openrouter.ai/api/v1' };
const VERTEX = {
  baseUrl: 'https://us-central1-aiplatform.googleapis.com/v1/projects/p/locations/us-central1/endpoints/openapi',
};
const AISTUDIO = { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai' };
const OPENAI = { baseUrl: 'https://api.openai.com/v1' };
const PIONEER = { baseUrl: 'https://api.pioneer.ai/v1' };

// ---- 沒設定時完全不動（維持原本行為）----

test('預設值：什麼都不送', () => {
  eq(buildRequestExtras(OR, 'google/gemini-2.5-pro', {}), {});
  eq(buildRequestExtras(OR, 'google/gemini-2.5-pro', { maxOutputTokens: 0, googleSafety: 'default' }), {});
});

test('舊設定沒有這兩個欄位也不會壞', () => {
  eq(buildRequestExtras(VERTEX, 'google/gemini-2.5-pro', { maxOutputTokens: undefined }), {});
});

// ---- max tokens ----

test('OpenRouter 用 max_tokens', () => {
  eq(buildRequestExtras(OR, 'anthropic/claude-sonnet-4-5', { maxOutputTokens: 4096 }), { max_tokens: 4096 });
});

test('OpenAI 官方用 max_completion_tokens', () => {
  eq(maxTokensParamName(OPENAI), 'max_completion_tokens');
  eq(buildRequestExtras(OPENAI, 'gpt-5', { maxOutputTokens: 2048 }), { max_completion_tokens: 2048 });
});

test('Google / Pioneer 等其他來源用 max_tokens', () => {
  eq(maxTokensParamName(AISTUDIO), 'max_tokens');
  eq(maxTokensParamName(VERTEX), 'max_tokens');
  eq(maxTokensParamName(PIONEER), 'max_tokens');
});

test('負數與小數會被處理掉', () => {
  eq(buildRequestExtras(OR, 'x', { maxOutputTokens: -5 }), {});
  eq(buildRequestExtras(OR, 'x', { maxOutputTokens: 1000.7 }), { max_tokens: 1000 });
});

// ---- 安全過濾：判斷來源 ----

test('判斷來源', () => {
  eq(detectSafetyRoute(VERTEX, 'google/gemini-2.5-pro'), 'vertex');
  eq(detectSafetyRoute(AISTUDIO, 'gemini-2.5-pro'), 'gemini-api');
  eq(detectSafetyRoute(OR, 'google/gemini-2.5-pro'), 'openrouter');
  eq(detectSafetyRoute(OR, 'anthropic/claude-sonnet-4-5'), 'none');
  eq(detectSafetyRoute(PIONEER, 'gemini-2.5-pro'), 'none');
});

test('四類一起調整', () => {
  const s = buildSafetySettings('high');
  eq(s.length, 4);
  ok(s.every((x) => x.threshold === 'BLOCK_ONLY_HIGH'), '門檻都應為 BLOCK_ONLY_HIGH');
  eq(s.map((x) => x.category), [
    'HARM_CATEGORY_HARASSMENT',
    'HARM_CATEGORY_HATE_SPEECH',
    'HARM_CATEGORY_SEXUALLY_EXPLICIT',
    'HARM_CATEGORY_DANGEROUS_CONTENT',
  ]);
  eq(buildSafetySettings('none')[0].threshold, 'BLOCK_NONE');
  eq(buildSafetySettings('off')[0].threshold, 'OFF');
  eq(buildSafetySettings('default'), undefined);
});

// ---- 安全過濾：送法 ----

test('Vertex：放在 extra_body.google.safety_settings', () => {
  const x = buildRequestExtras(VERTEX, 'google/gemini-2.5-pro', { googleSafety: 'none' });
  eq(Object.keys(x), ['extra_body']);
  eq(x.extra_body.google.safety_settings[0], { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' });
});

test('OpenRouter 的 Gemini：頂層 safety_settings', () => {
  const x = buildRequestExtras(OR, 'google/gemini-2.5-pro', { googleSafety: 'high' });
  eq(Object.keys(x), ['safety_settings']);
  eq(x.safety_settings.length, 4);
});

test('AI Studio 端點不支援 → 不送（避免整個請求被拒）', () => {
  eq(buildRequestExtras(AISTUDIO, 'gemini-2.5-pro', { googleSafety: 'none' }), {});
});

test('非 Gemini 模型不送安全設定，但 max tokens 照送', () => {
  eq(
    buildRequestExtras(OR, 'anthropic/claude-sonnet-4-5', { googleSafety: 'none', maxOutputTokens: 8192 }),
    { max_tokens: 8192 },
  );
});

test('兩個一起：Vertex + max tokens', () => {
  const x = buildRequestExtras(VERTEX, 'google/gemini-2.5-flash', { googleSafety: 'off', maxOutputTokens: 2048 });
  eq(x.max_tokens, 2048);
  eq(x.extra_body.google.safety_settings[3], { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'OFF' });
});

export default run;
