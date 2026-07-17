import type { Message } from '../types';

/**
 * Rough token estimator. Not perfectly accurate (we don't ship a real tokenizer
 * to keep the bundle small), but close enough to budget context windows.
 *
 * 經驗法則：
 * - ASCII 字元約 4 chars = 1 token
 * - CJK / 全形字元約 1 char ≈ 1~2 tokens
 * - 混合內容大約 chars ÷ 3 比較貼近實際 token 數
 *
 * 為了安全，我們**偏向高估** 而非低估，避免實際送出時超過模型限制被 reject。
 */

export function estimateTokens(text: string): number {
  if (!text) return 0;
  let asciiCount = 0;
  let cjkCount = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // CJK Unified Ideographs + 全形標點 + 平假名 / 片假名 + Hangul + 等等
    if (code > 0x2E80) {
      cjkCount++;
    } else {
      asciiCount++;
    }
  }
  // ASCII: 4 chars ≈ 1 token；CJK: 1 char ≈ 1.5 tokens（取偏高側）
  return Math.ceil(asciiCount / 4 + cjkCount * 1.5);
}

export function estimateMessageTokens(message: Message): number {
  const content = message.content;
  if (typeof content === 'string') {
    return estimateTokens(content);
  }
  if (Array.isArray(content)) {
    let total = 0;
    for (const part of content) {
      if (part.type === 'text' && part.text) {
        total += estimateTokens(part.text);
      } else if (part.type === 'image_url') {
        // 一張圖大約 250~1000 tokens，這裡保守抓 500
        total += 500;
      }
    }
    return total;
  }
  return 0;
}

/**
 * 從訊息陣列尾端往前取，累積 token 數不超過 limit，回傳被選中的訊息（順序保留）。
 * 至少會包含最後一則訊息（即使超過 limit），不然送什麼？
 */
export function sliceMessagesByTokens(
  messages: Message[],
  tokenLimit: number,
): Message[] {
  if (messages.length === 0) return [];

  const result: Message[] = [];
  let total = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const cost = estimateMessageTokens(msg) + 4; // +4 for role/format overhead
    if (result.length > 0 && total + cost > tokenLimit) {
      break;
    }
    result.unshift(msg);
    total += cost;
  }
  return result;
}
