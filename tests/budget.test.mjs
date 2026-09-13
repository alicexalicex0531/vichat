// 注入預算、排序評分、token 估算
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const wb = await import(new URL('utils/worldbook.ts', root).href);
const tk = await import(new URL('utils/tokens.ts', root).href);

const { scoreEntry, selectWithinBudget, getTriggeredEntriesDetailed, SCAN_DEPTH } = wb;
const { estimateTokens } = tk;

const { test, run } = createSuite('注入預算');

let seq = 0;
// 產生一個「內容剛好約 n tokens」的條目（用中文，1 字 ≈ 1.5 token）
const entryOf = (over = {}) => ({
  id: `e${++seq}`,
  name: `條目${seq}`,
  content: '內',
  alwaysOn: false,
  createdAt: seq,
  ...over,
});
const result = (entry, hits = [{ keyword: '關鍵字', index: 0 }]) => ({ entry, hits });
// 約 n tokens 的中文內容
const textOf = (tokens) => '內'.repeat(Math.round(tokens / 1.5));

// ---- token 估算 ----

test('token 估算：純中文', () => {
  ok(estimateTokens('你好世界') >= 6, '4 個中文字應約 6 tokens');
});

test('token 估算：純英文', () => {
  eq(estimateTokens('abcd'), 1, '4 個 ASCII 約 1 token');
});

test('token 估算：中英混合 + 空字串', () => {
  ok(estimateTokens('hello 你好') > estimateTokens('hello'), '加中文應變多');
  eq(estimateTokens(''), 0);
});

// ---- 預算 ----

test('預算充足時全部納入', () => {
  const rs = [result(entryOf()), result(entryOf()), result(entryOf())];
  const { included, skipped } = selectWithinBudget(rs, 10000);
  eq(included.length, 3);
  eq(skipped.length, 0);
});

test('預算不足時砍掉低分條目', () => {
  const high = entryOf({ content: textOf(60) });
  const low = entryOf({ content: textOf(60) });
  const rs = [
    result(low, [{ keyword: '短', index: 3 }]),                                   // 低分
    result(high, [{ keyword: '長關鍵字', index: 0 }, { keyword: '另一個', index: 0 }]), // 高分
  ];
  const { included, skipped } = selectWithinBudget(rs, 70);
  eq(included.length, 1);
  eq(included[0].id, high.id, '應留下高分的');
  eq(skipped[0].id, low.id);
});

test('常駐條目不被砍，且先扣預算', () => {
  const always = entryOf({ alwaysOn: true, content: textOf(60) });
  const normal = entryOf({ content: textOf(60) });
  const { included, skipped } = selectWithinBudget([result(normal), result(always)], 70);
  eq(included.length, 1);
  eq(included[0].id, always.id, '常駐應優先保留');
  eq(skipped[0].id, normal.id);
});

test('常駐條目本身超預算 → 仍全數納入', () => {
  const a1 = entryOf({ alwaysOn: true, content: textOf(100) });
  const a2 = entryOf({ alwaysOn: true, content: textOf(100) });
  const { included, skipped } = selectWithinBudget([result(a1), result(a2)], 50);
  eq(included.length, 2, '常駐是明示意圖，不該被砍');
  eq(skipped.length, 0);
});

test('長條目塞不下，後面短條目仍塞得下（continue 而非 break）', () => {
  // 高分但很長 → 塞不下；低分但很短 → 應該還是塞得進去
  const longHigh = entryOf({ content: textOf(500) });
  const shortLow = entryOf({ content: textOf(10) });
  const rs = [
    result(longHigh, [{ keyword: '一', index: 0 }, { keyword: '二', index: 0 }, { keyword: '三', index: 0 }]),
    result(shortLow, [{ keyword: '四', index: 3 }]),
  ];
  const { included, skipped } = selectWithinBudget(rs, 100);
  eq(included.length, 1, '短的應該塞得進去');
  eq(included[0].id, shortLow.id);
  eq(skipped[0].id, longHigh.id);
});

test('命中關鍵字越多分數越高', () => {
  const e = entryOf();
  const many = scoreEntry(e, [{ keyword: 'aa', index: 0 }, { keyword: 'bb', index: 0 }]);
  const few = scoreEntry(e, [{ keyword: 'aa', index: 0 }]);
  ok(many > few, `多命中應較高：${many} vs ${few}`);
});

test('在最新一則命中者分數較高', () => {
  const e = entryOf();
  const newest = scoreEntry(e, [{ keyword: 'aa', index: 0 }]);
  const oldest = scoreEntry(e, [{ keyword: 'aa', index: 3 }]);
  ok(newest > oldest, `越新應越高：${newest} vs ${oldest}`);
});

test('手動來源加權生效', () => {
  const hits = [{ keyword: 'aa', index: 0 }];
  const manual = scoreEntry(entryOf({ source: 'manual' }), hits);
  const auto = scoreEntry(entryOf({ source: 'auto' }), hits);
  ok(manual > auto, `手動應優先：${manual} vs ${auto}`);
});

test('分數相同時較新的條目優先', () => {
  const older = entryOf({ content: textOf(60), createdAt: 100 });
  const newer = entryOf({ content: textOf(60), createdAt: 200 });
  const hits = [{ keyword: 'aa', index: 0 }];
  const { included } = selectWithinBudget([result(older, hits), result(newer, hits)], 70);
  eq(included.length, 1);
  eq(included[0].createdAt, 200, '同分應留新的');
});

test('included + skipped 無重複、無遺漏', () => {
  const rs = Array.from({ length: 8 }, () => result(entryOf({ content: textOf(40) })));
  const { included, skipped } = selectWithinBudget(rs, 100);
  eq(included.length + skipped.length, 8, '總數應守恆');
  const ids = [...included, ...skipped].map((e) => e.id);
  eq(new Set(ids).size, 8, '不應有重複');
});

test('沒有命中的條目分數為 0', () => {
  eq(scoreEntry(entryOf(), []), 0);
});

// ---- 命中資訊 ----

test('詳細觸發會回報命中的關鍵字與位置', () => {
  const msg = (c) => ({ id: 'x', role: 'user', content: c, timestamp: 0 });
  const e = {
    id: 'w1', name: '月光城', keywords: ['月光城', '銀之塔'], content: 'x',
    enabled: true, alwaysOn: false, createdAt: 0, updatedAt: 0,
  };
  // 最新一則提到銀之塔，前一則提到月光城
  const rs = getTriggeredEntriesDetailed([e], [msg('我們去月光城'), msg('抬頭看見銀之塔')]);
  eq(rs.length, 1);
  eq(rs[0].hits.length, 2, '兩個關鍵字都該命中');
  const tower = rs[0].hits.find((h) => h.keyword === '銀之塔');
  const city = rs[0].hits.find((h) => h.keyword === '月光城');
  eq(tower.index, 0, '銀之塔在最新一則');
  eq(city.index, 1, '月光城在前一則');
});

test('SCAN_DEPTH 維持 4（規格要求不調整）', () => {
  eq(SCAN_DEPTH, 4);
});

export default run;
