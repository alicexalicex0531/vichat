// 記憶 JSON 解析 + 記憶觸發的情境隔離
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const mp = await import(new URL('utils/memoryParse.ts', root).href);
const wb = await import(new URL('utils/worldbook.ts', root).href);

const { parseMemoriesJson, parseExtractionJson } = mp;
const { getTriggeredMemories } = wb;

const { test, run } = createSuite('記憶庫');

const msg = (content) => ({ id: 'x', role: 'user', content, timestamp: 0 });
const mem = (over) => ({
  id: 'm1',
  name: '記憶',
  keywords: ['生日'],
  content: 'c',
  enabled: true,
  source: 'auto',
  characterId: undefined,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

// ---- parseMemoriesJson ----

test('乾淨 JSON 可解析', () => {
  const r = parseMemoriesJson('[{"name":"生日","keywords":["生日"],"content":"5月31日"}]');
  eq(r.length, 1);
  eq(r[0].name, '生日');
});

test('包在 markdown fence 裡也能解析', () => {
  const r = parseMemoriesJson('好的！\n```json\n[{"name":"A","keywords":["aaa"],"content":"b"}]\n```\n以上');
  eq(r.length, 1);
});

test('前後有雜訊也能解析', () => {
  const r = parseMemoriesJson('以下是記憶：[{"name":"A","keywords":["aaa"],"content":"b"}] 這樣');
  eq(r.length, 1);
});

test('空陣列回傳空', () => {
  eq(parseMemoriesJson('[]').length, 0);
});

test('壞掉的 JSON 回傳空（不丟錯）', () => {
  eq(parseMemoriesJson('不是 JSON').length, 0);
});

test('超過 5 條會截斷成 5 條', () => {
  const six = JSON.stringify(
    Array.from({ length: 6 }, (_, i) => ({ name: `n${i}`, keywords: ['kkk'], content: 'c' })),
  );
  eq(parseMemoriesJson(six).length, 5);
});

test('缺 keywords 的條目被過濾掉', () => {
  const r = parseMemoriesJson('[{"name":"A","content":"b"},{"name":"B","keywords":["kkk"],"content":"c"}]');
  eq(r.length, 1);
  eq(r[0].name, 'B');
});

// ---- 情境隔離 ----

test('一般記憶在一般對話會觸發', () => {
  eq(getTriggeredMemories([mem({})], [msg('我生日快到了')], undefined).length, 1);
});

test('一般記憶不會滲入角色對話', () => {
  eq(getTriggeredMemories([mem({})], [msg('我生日快到了')], 'char-A').length, 0);
});

test('角色記憶只在該角色對話觸發', () => {
  eq(getTriggeredMemories([mem({ characterId: 'char-A' })], [msg('生日')], 'char-A').length, 1, '同角色應觸發');
  eq(getTriggeredMemories([mem({ characterId: 'char-A' })], [msg('生日')], 'char-B').length, 0, '跨角色不應觸發');
  eq(getTriggeredMemories([mem({ characterId: 'char-A' })], [msg('生日')], undefined).length, 0, '不應滲入一般對話');
});

test('停用的記憶不觸發', () => {
  eq(getTriggeredMemories([mem({ enabled: false })], [msg('生日')], undefined).length, 0);
});

// ---- 每窗專屬 ----

test('有 sessionId 的記憶只在那一窗觸發', () => {
  const m = [mem({ sessionId: 'win-A' })];
  eq(getTriggeredMemories(m, [msg('生日')], undefined, 'win-A').length, 1, '同一窗應觸發');
  eq(getTriggeredMemories(m, [msg('生日')], undefined, 'win-B').length, 0, '別的普通窗不應觸發');
  eq(getTriggeredMemories(m, [msg('生日')], undefined).length, 0, '沒有窗資訊時不應觸發');
});

test('同一角色的兩窗，記憶互不相通', () => {
  const m = [mem({ sessionId: 'win-A', characterId: 'char-A' })];
  eq(getTriggeredMemories(m, [msg('生日')], 'char-A', 'win-A').length, 1);
  eq(getTriggeredMemories(m, [msg('生日')], 'char-A', 'win-B').length, 0);
});

test('手動共用記憶（無 sessionId）每窗都讀得到', () => {
  const m = [mem({ source: 'manual' })];
  eq(getTriggeredMemories(m, [msg('生日')], undefined, 'win-A').length, 1);
  eq(getTriggeredMemories(m, [msg('生日')], undefined, 'win-B').length, 1);
});

// ---- 日記 + 記憶 ----

const good = { diary: { name: '吵架', keywords: ['吵架'], content: '主角吵架' }, memories: [{ name: 'A', keywords: ['aa'], content: 'b' }] };

test('日記與記憶一起解析（含 fence）', () => {
  const r = parseExtractionJson('好的\n```json\n' + JSON.stringify(good) + '\n```');
  eq(r.diary, good.diary);
  eq(r.memories, good.memories);
});

test('模型只回舊格式陣列時，記憶仍救得回來', () => {
  const r = parseExtractionJson(JSON.stringify(good.memories));
  eq(r.diary, null);
  eq(r.memories.length, 1);
});

test('壞掉或被截斷的回應不丟錯', () => {
  eq(parseExtractionJson('不是 JSON'), { diary: null, memories: [] });
  eq(parseExtractionJson(JSON.stringify(good).slice(0, 40)), { diary: null, memories: [] });
});

export default run;
