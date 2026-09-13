// 世界書觸發引擎 + ST 角色卡內嵌世界書解析
import { pathToFileURL } from 'node:url';
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const wb = await import(new URL('utils/worldbook.ts', root).href);
const cc = await import(new URL('utils/characterCard.ts', root).href);

const { getTriggeredEntries, buildWorldInfoText } = wb;
const { extractSTBookEntries } = cc;

const { test, run } = createSuite('世界書');

const msg = (content) => ({ id: 'x', role: 'user', content, timestamp: 0 });
const entry = (over) => ({
  id: 'e1',
  name: '月光城',
  keywords: ['月光城'],
  content: '首都的設定',
  enabled: true,
  alwaysOn: false,
  characterId: undefined,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

test('關鍵字命中', () => {
  eq(getTriggeredEntries([entry({})], [msg('我們去月光城吧')]).length, 1);
});

test('沒提到關鍵字就不命中', () => {
  eq(getTriggeredEntries([entry({})], [msg('今天天氣真好')]).length, 0);
});

test('英文關鍵字大小寫不敏感', () => {
  const r = getTriggeredEntries([entry({ keywords: ['Moonlight'] })], [msg('go to MOONLIGHT city')]);
  eq(r.length, 1);
});

test('停用的條目不觸發', () => {
  eq(getTriggeredEntries([entry({ enabled: false })], [msg('月光城')]).length, 0);
});

test('常駐條目不需關鍵字也會注入', () => {
  const r = getTriggeredEntries([entry({ alwaysOn: true, keywords: [] })], [msg('隨便聊')]);
  eq(r.length, 1);
});

test('角色綁定：不同角色不觸發', () => {
  eq(getTriggeredEntries([entry({ characterId: 'char-A' })], [msg('月光城')], 'char-B').length, 0);
});

test('角色綁定：同角色觸發', () => {
  eq(getTriggeredEntries([entry({ characterId: 'char-A' })], [msg('月光城')], 'char-A').length, 1);
});

test('角色綁定條目不在一般對話觸發', () => {
  eq(getTriggeredEntries([entry({ characterId: 'char-A' })], [msg('月光城')], undefined).length, 0);
});

test('掃描深度：超過最近 4 條就不掃', () => {
  const old = msg('月光城');
  const recent = [msg('1'), msg('2'), msg('3'), msg('4')];
  eq(getTriggeredEntries([entry({})], [old, ...recent]).length, 0);
});

test('陣列型 content（含圖片）只掃文字部分', () => {
  const m = msg([
    { type: 'text', text: '看看月光城的照片' },
    { type: 'image_url', image_url: { url: 'x' } },
  ]);
  eq(getTriggeredEntries([entry({})], [m]).length, 1);
});

test('buildWorldInfoText 會把條目組成標題區塊', () => {
  const text = buildWorldInfoText([entry({}), entry({ name: '銀之塔', content: '塔的設定' })]);
  ok(text.includes('### 月光城'), '缺少月光城標題');
  ok(text.includes('### 銀之塔'), '缺少銀之塔標題');
});

test('ST 卡 v2 內嵌世界書解析', () => {
  const stCard = {
    spec: 'chara_card_v2',
    data: {
      name: '角色',
      character_book: {
        entries: [
          { keys: ['魔法', 'mana'], content: '魔力設定', comment: '魔法系統', enabled: true, constant: false },
          { keys: [], content: '常駐背景', constant: true },
          { keys: ['空的'], content: '' }, // 空內容應跳過
        ],
      },
    },
  };
  const book = extractSTBookEntries(stCard);
  eq(book.length, 2, '應只取到 2 條（空內容被跳過）');
  eq(book[0].name, '魔法系統');
  eq(book[0].keywords.length, 2);
  eq(book[1].alwaysOn, true, 'constant 應轉成 alwaysOn');
});

test('沒有 character_book 的卡回傳空陣列', () => {
  eq(extractSTBookEntries({ data: { name: 'x' } }).length, 0);
});

export default run;
