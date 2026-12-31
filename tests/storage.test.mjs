// 儲存空間：滿了的警告、補存、用量計算、圖片尺寸
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
let limit = Infinity;
const data = new Map();
globalThis.localStorage = {
  getItem: (k) => data.get(k) ?? null,
  setItem: (k, v) => {
    let total = v.length;
    for (const [key, val] of data) if (key !== k) total += val.length;
    if (total > limit) throw new DOMException('full', 'QuotaExceededError');
    data.set(k, v);
  },
};
const { safeSetItem, isStorageFull } = await import(new URL('utils/storage.ts', root).href);
const { computeUsage } = await import(new URL('utils/storageUsage.ts', root).href);
const { fitSize, MAX_PIXELS, MAX_SIDE } = await import(new URL('utils/imageResize.ts', root).href);

const { test, run } = createSuite('儲存空間');
const quietly = (fn) => {
  const orig = console.error;
  console.error = () => {};
  try { return fn(); } finally { console.error = orig; }
};

test('對話存不進去後，別的小東西存成功，警告不會消失', () => quietly(() => {
  data.clear(); limit = 100;
  safeSetItem('chat', 'x'.repeat(200));
  eq(isStorageFull(), true);
  safeSetItem('memory', 'ok');
  eq(data.get('memory'), 'ok');
  eq(isStorageFull(), true);
}));

test('騰出空間後，之前沒存到的會自動補存，警告才消失', () => quietly(() => {
  data.clear(); limit = 100;
  safeSetItem('chat', 'c'.repeat(80));
  safeSetItem('memory', 'm'.repeat(50));
  eq(isStorageFull(), true);
  safeSetItem('chat', 'c'.repeat(10));
  eq(data.get('chat'), 'c'.repeat(10));
  eq(data.get('memory'), 'm'.repeat(50), '應自動補存');
  eq(isStorageFull(), false);
}));

test('補存用的是最新內容，不會蓋回舊的', () => quietly(() => {
  data.clear(); limit = 100;
  safeSetItem('chat', 'old'.repeat(50));
  safeSetItem('chat', 'new');
  safeSetItem('memory', 'ok');
  eq(data.get('chat'), 'new');
  eq(isStorageFull(), false);
}));

test('用量：圖片和文字分開算，總和一致，大的窗排前面', () => {
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(5000);
  const sessions = [
    { id: 'a', title: '文字窗', messages: [{ content: 'hi' }] },
    { id: 'b', title: '圖片窗', messages: [{ content: [{ type: 'image_url', image_url: { url: img } }] }, { content: null }] },
  ];
  const u = computeUsage({ 'vi-chat-sessions': JSON.stringify(sessions), 'vi-chat-memories': '[]' });
  eq(u.topSessions.map((s) => [s.id, s.images]), [['b', 1], ['a', 0]]);
  eq(u.parts.find((p) => p.label.includes('圖片')).size, img.length);
  eq(u.parts.reduce((n, p) => n + p.size, 0), u.used);
});

test('用量：對話資料壞掉也不丟錯', () => {
  ok(computeUsage({ 'vi-chat-sessions': '{壞掉' }).used > 0);
});

test('圖片：小圖不動、大圖縮到上限內且比例不變、超長截圖不超邊', () => {
  eq(fitSize(800, 600), { width: 800, height: 600 });
  const big = fitSize(4000, 3000);
  ok(big.width * big.height <= MAX_PIXELS * 1.01, '應在像素上限內');
  ok(Math.abs(big.width / big.height - 4 / 3) < 0.01, '比例應不變');
  ok(fitSize(100, 15000).height <= MAX_SIDE, '長邊應在上限內');
});

export default run;
