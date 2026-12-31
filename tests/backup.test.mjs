// 一鍵備份 / 還原
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const { buildBackup, planRestore } = await import(new URL('utils/backup.ts', root).href);
const { test, run } = createSuite('備份還原');

const S = (id, updatedAt, title = id) => ({ id, title, messages: [], createdAt: updatedAt, updatedAt });
const items = {
  'vi-chat-sessions': JSON.stringify([S('a', 5), S('b', 3)]),
  'vi-chat-memories': JSON.stringify([{ id: 'm', name: '記憶', updatedAt: 1 }]),
  'vi-chat-personas': JSON.stringify({ personas: [{ id: 'p', name: '分身', updatedAt: 1 }], activePersonaId: 'p' }),
  'vi-chat-settings': JSON.stringify({ providers: [{ id: 'or', name: 'OR', baseUrl: 'u', apiKey: 'sk-SECRET' }], activeProviderId: 'or', apiKey: 'sk-OLD', systemPrompt: '我是 vi', globalMemory: '' }),
};

test('備份檔裡沒有任何 API 金鑰', () => {
  const text = buildBackup(items);
  ok(!text.includes('sk-'), '不應出現金鑰');
  ok(text.includes('"baseUrl":"u"'), '來源本身要留著');
});

test('全新手機：全部補回來', () => {
  const plan = planRestore({}, buildBackup(items));
  eq(plan.sessions.map((s) => s.id), ['a', 'b']);
  eq(plan.items['vi-chat-memories'], items['vi-chat-memories']);
  eq(JSON.parse(plan.items['vi-chat-personas']).activePersonaId, 'p');
  eq(JSON.parse(plan.items['vi-chat-settings']).systemPrompt, '我是 vi');
});

test('同一支手機：沒有變化就什麼都不動', () => {
  const plan = planRestore(items, buildBackup(items));
  eq(plan.summary, '');
  eq(Object.keys(plan.items).filter((k) => k !== 'vi-chat-settings'), []);
});

test('合併：補回被刪的、不蓋掉較新的、不刪後來新增的', () => {
  const now = { ...items, 'vi-chat-sessions': JSON.stringify([S('new', 9), S('a', 8, '較新的 a')]) };
  const plan = planRestore(now, buildBackup(items));
  eq(plan.sessions.map((s) => s.title), ['new', '較新的 a', 'b']);
  eq(plan.summary, '對話 1');
});

test('還原不會動到現在的金鑰和自我介紹', () => {
  const mine = JSON.stringify({ providers: [{ id: 'or', apiKey: 'sk-NOW' }], systemPrompt: '現在的', globalMemory: '' });
  const plan = planRestore({ 'vi-chat-settings': mine }, buildBackup(items));
  const s = JSON.parse(plan.items['vi-chat-settings'] ?? mine);
  eq([s.providers[0].apiKey, s.systemPrompt], ['sk-NOW', '現在的']);
});

test('選錯檔案：丟出看得懂的錯誤', () => {
  for (const bad of ['', '{}', '不是 json', '{"app":"Other","data":{}}']) {
    let msg = '';
    try { planRestore(items, bad); } catch (e) { msg = e.message; }
    ok(msg.includes('不是 ViChat 的備份檔'), `「${bad}」應報錯`);
  }
});

export default run;
