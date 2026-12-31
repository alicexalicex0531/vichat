// 記憶庫 / 世界書的資料夾分組
import { createSuite, eq } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const { groupMemories, groupWorldBook, diaryOf } = await import(new URL('utils/entryGroups.ts', root).href);

const { test, run } = createSuite('資料夾分組');

const sessions = [
  { id: 's1', title: '翻譯窗', createdAt: 0 },
  { id: 's2', title: '鬼扯窗', characterId: 'c1', createdAt: 0 },
  { id: 's3', title: '空窗', createdAt: 0 },
];
const characters = [{ id: 'c1', name: '阿明' }];
const m = (id, over) => ({ id, name: id, keywords: [], content: '', enabled: true, source: 'auto', createdAt: 0, updatedAt: 0, ...over });

test('記憶依窗分組，空窗不列出，每條只出現一次', () => {
  const entries = [
    m('a', { sessionId: 's1' }),
    m('b', { sessionId: 's2', characterId: 'c1' }),
    m('c', {}),
    m('d', { characterId: 'c1' }),
    m('e', { sessionId: 'gone' }),
    m('f', { characterId: 'gone-char' }),
  ];
  const g = groupMemories(entries, sessions, characters);
  eq(g.map((x) => x.key), ['session:s1', 'session:s2', 'shared', 'char:c1', 'char:gone-char', 'orphan']);
  eq(g.flatMap((x) => x.entries.map((e) => e.id)).sort(), ['a', 'b', 'c', 'd', 'e', 'f']);
});

test('日記排前面，新的在上', () => {
  const entries = [
    m('fact', { sessionId: 's1', createdAt: 9 }),
    m('old', { sessionId: 's1', kind: 'diary', createdAt: 1 }),
    m('new', { sessionId: 's1', kind: 'diary', createdAt: 5 }),
    m('other', { sessionId: 's2', kind: 'diary', createdAt: 7 }),
  ];
  eq(groupMemories(entries, sessions, characters)[0].entries.map((e) => e.id), ['new', 'old', 'fact']);
  eq(diaryOf(entries, 's1').map((e) => e.id), ['new', 'old']);
});

test('世界書依角色分組，已刪除角色的條目不會消失', () => {
  const w = [m('g'), m('x', { characterId: 'c1' }), m('y', { characterId: 'gone' })];
  eq(groupWorldBook(w, characters).map((x) => [x.key, x.entries.length]), [['global', 1], ['char:c1', 1], ['orphan', 1]]);
});

export default run;
