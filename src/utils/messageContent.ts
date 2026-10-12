import type { ChatSession, Message, MessageContent, MessageVariant } from '../types';

/**
 * 訊息內容的防呆工具（純函式、無執行期依賴，Node 可直接測）。
 *
 * 背景：API 有時會回 HTTP 200 但 content 是 null（額度不足、思考把長度用光、
 * 上游供應商出錯…）。這種值一旦被存進 session，畫面渲染時就會丟例外，
 * 整個對話頁變成空白。這裡負責三件事：
 *   1. 任何形狀的 content 都能安全取出文字 / 圖片
 *   2. 從 API 回應取回覆時，空的 / 錯誤的一律丟出看得懂的錯誤，不存進對話
 *   3. 載入舊資料時把已經存進去的壞訊息修掉
 */

/** 任何形狀的 content → 純文字（壞資料回傳空字串，絕不丟例外） */
export function contentToText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          const p = part as { type?: unknown; text?: unknown };
          if (p.type === 'text' && typeof p.text === 'string') return p.text;
        }
        return '';
      })
      .join('');
  }
  return '';
}

/** 取出 content 裡的圖片片段（非陣列或壞資料回傳空陣列） */
export function contentImages(content: unknown): MessageContent[] {
  if (!Array.isArray(content)) return [];
  return content.filter(
    (part): part is MessageContent =>
      !!part &&
      typeof part === 'object' &&
      (part as { type?: unknown }).type === 'image_url' &&
      typeof (part as { image_url?: { url?: unknown } }).image_url?.url === 'string',
  );
}

function isRenderableContent(content: unknown): content is string | MessageContent[] {
  return typeof content === 'string' || Array.isArray(content);
}

/**
 * 從 chat/completions 的回應取出回覆文字。
 * 回應裡帶 error、沒有 choices、或內容是空的 → 丟出 Error（呼叫端會顯示給使用者），
 * 這樣空回覆就不會被當成一則訊息存起來。
 */
export function extractReplyText(data: unknown): string {
  const d = (data && typeof data === 'object' ? data : {}) as {
    error?: { message?: unknown } | string;
    choices?: Array<{
      error?: { message?: unknown };
      finish_reason?: unknown;
      message?: { content?: unknown };
    }>;
  };

  const errorMessage = (e: unknown): string | null => {
    if (!e) return null;
    if (typeof e === 'string') return e;
    const m = (e as { message?: unknown }).message;
    return typeof m === 'string' && m ? m : 'API 回傳了錯誤';
  };

  // 有些供應商（含 OpenRouter）會用 HTTP 200 包一個 error
  const topError = errorMessage(d.error);
  if (topError) throw new Error(topError);

  const choice = Array.isArray(d.choices) ? d.choices[0] : undefined;
  if (!choice) throw new Error('模型沒有回傳任何內容，請再試一次');

  const choiceError = errorMessage(choice.error);
  if (choiceError) throw new Error(choiceError);

  const text = contentToText(choice.message?.content);
  if (!text.trim()) {
    const reason =
      choice.finish_reason === 'length'
        ? '（回覆長度被用光了，可能是額度不足，或「思考」把長度佔滿）'
        : '（可能是額度不足或模型暫時出狀況）';
    throw new Error(`模型回了一則空白的回覆${reason}。這則空白沒有被存進對話，可以直接再按一次重跑。`);
  }
  return text;
}

/**
 * 修復單則訊息。
 * - 內容正常 → 原樣回傳（只順手清掉壞掉的版本）
 * - AI 訊息內容壞掉、但有其他正常版本 → 切回最後一個正常版本
 * - AI 訊息內容壞掉、也沒有正常版本 → 回傳 null（那是失敗呼叫留下的空殼，丟棄）
 * - 使用者 / 系統訊息內容壞掉 → 保留訊息、內容改為空字串（不丟使用者的東西）
 */
export function sanitizeMessage(raw: unknown): Message | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Message;
  if (typeof m.id !== 'string' || typeof m.role !== 'string') return null;

  let variants: MessageVariant[] | undefined;
  if (Array.isArray(m.variants)) {
    variants = m.variants.filter(
      (v) => !!v && typeof v === 'object' && typeof v.content === 'string',
    );
    if (variants.length === 0) variants = undefined;
  }

  if (isRenderableContent(m.content)) {
    if (!variants) {
      if (m.variants === undefined) return m;
      const { variants: _v, variantIndex: _i, ...rest } = m;
      return rest;
    }
    if (variants.length === (m.variants?.length ?? 0)) return m;
    // 有壞版本被濾掉：讓索引對回目前顯示的內容
    const idx = variants.findIndex((v) => v.content === m.content);
    return { ...m, variants, variantIndex: idx >= 0 ? idx : variants.length - 1 };
  }

  // ---- 內容壞掉 ----
  if (m.role === 'assistant') {
    if (!variants) return null;
    const last = variants[variants.length - 1];
    return {
      ...m,
      content: last.content,
      model: last.model,
      variants: variants.length > 1 ? variants : undefined,
      variantIndex: variants.length > 1 ? variants.length - 1 : undefined,
    };
  }

  const { variants: _v, variantIndex: _i, ...rest } = m;
  return { ...rest, content: '' };
}

/** 修復整份對話資料；回傳修好的資料與「動了幾則訊息」 */
export function sanitizeSessions(raw: unknown): { sessions: ChatSession[]; repaired: number } {
  if (!Array.isArray(raw)) return { sessions: [], repaired: 0 };

  let repaired = 0;
  const sessions: ChatSession[] = [];

  for (const s of raw) {
    if (!s || typeof s !== 'object' || typeof (s as ChatSession).id !== 'string') continue;
    const session = s as ChatSession;
    const hasMessageList = Array.isArray(session.messages);
    const original: unknown[] = hasMessageList ? session.messages : [];

    const messages: Message[] = [];
    for (const rawMsg of original) {
      const fixed = sanitizeMessage(rawMsg);
      if (fixed !== rawMsg) repaired++;
      if (fixed) messages.push(fixed);
    }

    const untouched =
      hasMessageList &&
      messages.length === original.length &&
      messages.every((m, i) => m === original[i]);

    sessions.push(untouched ? session : { ...session, messages });
  }

  return { sessions, repaired };
}
