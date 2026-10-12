// 訊息內容防呆：安全取文字、API 回覆驗證、壞資料修復
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const mc = await import(new URL('utils/messageContent.ts', root).href);

const { contentToText, contentImages, extractReplyText, sanitizeMessage, sanitizeSessions } = mc;

const { test, run } = createSuite('訊息防呆');

const throwsWith = (fn, fragment) => {
  try {
    fn();
  } catch (err) {
    ok(String(err.message).includes(fragment), `錯誤訊息應包含「${fragment}」，實際：${err.message}`);
    return;
  }
  throw new Error('應該要丟出錯誤，但沒有');
};

// ---- contentToText / contentImages ----

test('字串內容原樣回傳', () => {
  eq(contentToText('你好'), '你好');
});

test('null / undefined / 物件 / 數字 都回空字串，不丟錯', () => {
  eq(contentToText(null), '');
  eq(contentToText(undefined), '');
  eq(contentToText({ foo: 1 }), '');
  eq(contentToText(42), '');
});

test('陣列內容只取文字片段，壞片段略過', () => {
  const c = [{ type: 'text', text: '看圖：' }, { type: 'image_url', image_url: { url: 'x' } }, null, { type: 'text' }];
  eq(contentToText(c), '看圖：');
});

test('contentImages 只回傳合法圖片片段', () => {
  eq(contentImages(null).length, 0);
  eq(contentImages('文字').length, 0);
  eq(contentImages([{ type: 'image_url', image_url: { url: 'x' } }, { type: 'image_url' }, null]).length, 1);
});

// ---- extractReplyText ----

test('正常回覆取出文字', () => {
  eq(extractReplyText({ choices: [{ message: { content: '嗨' } }] }), '嗨');
});

test('陣列型回覆內容會轉成文字', () => {
  eq(extractReplyText({ choices: [{ message: { content: [{ type: 'text', text: '嗨' }] } }] }), '嗨');
});

test('content 為 null → 丟出空白回覆錯誤（重現當機事件）', () => {
  throwsWith(
    () => extractReplyText({ choices: [{ finish_reason: 'length', message: { content: null } }] }),
    '空白的回覆',
  );
});

test('content 只有空白字元也視為空白回覆', () => {
  throwsWith(() => extractReplyText({ choices: [{ message: { content: '  \n ' } }] }), '空白的回覆');
});

test('HTTP 200 但本體是 error → 丟出該錯誤訊息', () => {
  throwsWith(() => extractReplyText({ error: { message: 'Insufficient credits' } }), 'Insufficient credits');
});

test('choice 內帶 error → 丟出該錯誤訊息', () => {
  throwsWith(
    () => extractReplyText({ choices: [{ error: { message: 'Provider returned error' }, message: { content: '' } }] }),
    'Provider returned error',
  );
});

test('沒有 choices / 整個回應是垃圾 → 丟錯而不是當機', () => {
  throwsWith(() => extractReplyText({}), '沒有回傳');
  throwsWith(() => extractReplyText(null), '沒有回傳');
  throwsWith(() => extractReplyText({ choices: [] }), '沒有回傳');
});

// ---- sanitizeMessage / sanitizeSessions ----

const user = (over = {}) => ({ id: 'u1', role: 'user', content: '舊訊息', timestamp: 1, ...over });
const ai = (over = {}) => ({ id: 'a1', role: 'assistant', content: '舊回覆', timestamp: 2, ...over });

test('正常訊息原封不動（同一個物件）', () => {
  const m = ai();
  ok(sanitizeMessage(m) === m, '不該複製或改動正常訊息');
});

test('AI 訊息 content 為 null 且無版本 → 丟棄', () => {
  eq(sanitizeMessage(ai({ content: null })), null);
});

test('AI 訊息 content 為 null 但有正常版本 → 切回最後一個正常版本', () => {
  const fixed = sanitizeMessage(
    ai({
      content: null,
      variants: [{ content: '好的第一版', model: 'm1' }, { content: null, model: 'm2' }],
      variantIndex: 1,
    }),
  );
  eq(fixed.content, '好的第一版');
  eq(fixed.model, 'm1');
  eq(fixed.variants, undefined, '只剩一版時不需要版本清單');
});

test('多個正常版本 + 一個壞版本 → 保留正常的、索引指向最後一個', () => {
  const fixed = sanitizeMessage(
    ai({
      content: null,
      variants: [{ content: 'A' }, { content: 'B' }, { content: null }],
      variantIndex: 2,
    }),
  );
  eq(fixed.content, 'B');
  eq(fixed.variants.length, 2);
  eq(fixed.variantIndex, 1);
});

test('使用者訊息內容壞掉 → 保留訊息、內容變空字串（不丟使用者的東西）', () => {
  const fixed = sanitizeMessage(user({ content: null }));
  eq(fixed.id, 'u1');
  eq(fixed.content, '');
});

test('含圖片的陣列內容視為正常', () => {
  const m = user({ content: [{ type: 'image_url', image_url: { url: 'x' } }, { type: 'text', text: '圖' }] });
  ok(sanitizeMessage(m) === m);
});

test('重現事件：舊訊息全部保留，只移除那則空白 AI 回覆', () => {
  const stored = [
    {
      id: 's1', title: '重要對話', createdAt: 1, updatedAt: 2,
      messages: [user(), ai(), user({ id: 'u2', content: '新的一句話' }), ai({ id: 'a2', content: null })],
    },
  ];
  const { sessions, repaired } = sanitizeSessions(stored);
  eq(sessions.length, 1);
  eq(sessions[0].messages.map((m) => m.id), ['u1', 'a1', 'u2']);
  eq(sessions[0].messages[1].content, '舊回覆');
  eq(repaired, 1);
  eq(sessions[0].title, '重要對話', '其他欄位不受影響');
});

test('資料完全正常時 repaired 為 0 且 session 物件不變', () => {
  const s = { id: 's1', title: 't', createdAt: 1, updatedAt: 1, messages: [user(), ai()] };
  const { sessions, repaired } = sanitizeSessions([s]);
  eq(repaired, 0);
  ok(sessions[0] === s);
});

test('整份資料是垃圾 → 回空陣列而不是當機', () => {
  eq(sanitizeSessions(null).sessions.length, 0);
  eq(sanitizeSessions('壞掉').sessions.length, 0);
  eq(sanitizeSessions([null, 5, { id: 's1', messages: 'x' }]).sessions.length, 1);
  eq(sanitizeSessions([{ id: 's1', messages: 'x' }]).sessions[0].messages.length, 0);
});

export default run;
