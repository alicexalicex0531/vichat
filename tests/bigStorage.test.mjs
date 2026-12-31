// 搬家到大倉庫：絕不掉資料
import { createSuite, eq, ok } from './_helper.mjs';

const root = new URL('../src/', import.meta.url);
const kvUrl = new URL('utils/kv.ts', root).href;
const { test, run } = createSuite('大倉庫搬家');

function fakeLocal(init = {}) {
  const target = { ...init };
  const api = {
    getItem: (k) => (k in target ? target[k] : null),
    setItem: (k, v) => { target[k] = v; },
    removeItem: (k) => { delete target[k]; },
    key: (i) => Object.keys(target)[i] ?? null,
    get length() { return Object.keys(target).length; },
  };
  globalThis.localStorage = new Proxy(target, { get: (t, p) => (p in api ? api[p] : t[p]) });
  return target;
}
function fakeBackend(over = {}) {
  const data = new Map();
  const b = {
    data, writes: [], fail: false,
    readAll: async () => new Map(data),
    write: async (c) => {
      if (b.fail) throw new Error('quota');
      b.writes.push([...c.keys()]);
      for (const [k, v] of c) v === null ? data.delete(k) : data.set(k, v);
    },
    ...over,
  };
  return b;
}
let n = 0;
const freshKv = () => import(`${kvUrl}?t=${n++}`); // 每次都拿全新的模組狀態
const quietly = async (fn) => {
  const { error, warn } = console;
  console.error = console.warn = () => {};
  try { await fn(); } finally { console.error = error; console.warn = warn; }
};
const session = (id, text, createdAt = 0) => ({ id, title: id, messages: [{ id: 'm', role: 'user', content: text, timestamp: 0 }], createdAt, updatedAt: createdAt });

test('第一次開：全部複製過去，舊的那份原封不動', async () => {
  const old = { 'vi-chat-sessions': '[1]', 'vi-chat-settings': '{}', 'vi-chat-models-cache:x': 'big' };
  const local = fakeLocal(old);
  const b = fakeBackend();
  const kv = await freshKv();
  await kv.initStorage(async () => b);
  eq(kv.usingBigStorage(), true);
  eq(kv.getItem('vi-chat-sessions'), '[1]');
  eq(b.data.has('vi-chat-models-cache:x'), false, '模型清單暫存不用搬');
  for (const k of Object.keys(old)) eq(local[k], old[k]);
});

test('第二次開：用倉庫的新資料，不會被舊抽屜蓋回去', async () => {
  fakeLocal({ 'vi-chat-settings': 'old' });
  const b = fakeBackend();
  const kv1 = await freshKv();
  await kv1.initStorage(async () => b);
  kv1.safeSetItem('vi-chat-settings', 'new');
  eq(await kv1.settled(), true);
  const kv2 = await freshKv();
  await kv2.initStorage(async () => b);
  eq(kv2.getItem('vi-chat-settings'), 'new');
});

test('搬移中途失敗或核對不一致：繼續用舊的，下次再搬', () => quietly(async () => {
  for (const bad of [fakeBackend({ write: async () => { throw new Error('x'); } }), fakeBackend({ readAll: async () => new Map() })]) {
    const local = fakeLocal({ 'vi-chat-sessions': 'keep' });
    const kv = await freshKv();
    await kv.initStorage(async () => bad);
    eq(kv.usingBigStorage(), false);
    eq(kv.getItem('vi-chat-sessions'), 'keep');
    kv.safeSetItem('vi-chat-sessions', 'later');
    eq(local['vi-chat-sessions'], 'later');
    const good = fakeBackend();
    const kv2 = await freshKv();
    await kv2.initStorage(async () => good);
    eq(kv2.getItem('vi-chat-sessions'), 'later', '下次要搬最新的');
  }
}));

test('搬完後倉庫打不開：丟錯，不拿過期資料頂替', async () => {
  fakeLocal({ 'vi-chat-sessions': 'stale' });
  const kv = await freshKv();
  await kv.initStorage(async () => fakeBackend());
  const kv2 = await freshKv();
  let threw = false;
  await kv2.initStorage(async () => { throw new Error('locked'); }).catch(() => { threw = true; });
  eq(threw, true);
});

test('舊的那份滿 30 天才清掉', async () => {
  const local = fakeLocal({ 'vi-chat-settings': 'a' });
  const b = fakeBackend();
  await (await freshKv()).initStorage(async () => b);
  await (await freshKv()).initStorage(async () => b);
  ok('vi-chat-settings' in local, '還沒到期不能清');
  b.data.set('__movedAt', String(Date.now() - 31 * 86400_000));
  const kv = await freshKv();
  await kv.initStorage(async () => b);
  ok(!('vi-chat-settings' in local), '到期應清掉');
  eq(kv.getItem('vi-chat-settings'), 'a');
});

test('寫入失敗：警告亮起、內容還在，下次一起補存', () => quietly(async () => {
  fakeLocal();
  const b = fakeBackend();
  const kv = await freshKv();
  await kv.initStorage(async () => b);
  b.fail = true;
  kv.safeSetItem('vi-chat-a', '1');
  eq(await kv.settled(), false);
  eq(kv.isStorageFull(), true);
  eq(kv.allItems()['vi-chat-a'], '1', '備份要拿得到還沒存進去的內容');
  b.fail = false;
  kv.safeSetItem('vi-chat-b', '2');
  eq(await kv.settled(), true);
  eq(kv.isStorageFull(), false);
  eq([b.data.get('vi-chat-a'), b.data.get('vi-chat-b')], ['1', '2']);
}));

// 這裡開始用 storage.ts 真正 import 的那一份 kv
test('對話：換成一窗一筆，之後只重寫有變的那窗', async () => {
  const kv = await import(kvUrl);
  const st = await import(new URL('utils/storage.ts', root).href);
  const local = fakeLocal({ 'vi-chat-sessions': JSON.stringify([session('a', '1', 2), session('b', '2', 1)]) });
  const b = fakeBackend();
  await kv.initStorage(async () => b);

  const list = st.loadSessions();
  eq(list.map((s) => s.id), ['a', 'b']);
  st.saveSessions(list);
  await kv.settled();
  eq([...b.data.keys()].filter((k) => k.startsWith('vi-chat')).sort(), ['vi-chat-session-index', 'vi-chat-session:a', 'vi-chat-session:b']);
  ok('vi-chat-sessions' in local, '舊抽屜保險還在');

  b.writes.length = 0;
  const changed = [list[0], { ...list[1], title: '改名' }];
  st.saveSessions(changed);
  await kv.settled();
  eq(b.writes, [['vi-chat-session:b']]);
  eq(st.loadSessions(), changed, '重新讀取應與存進去的一致');
  eq(JSON.parse(st.readSnapshot()['vi-chat-sessions']), changed);

  st.saveSessions([changed[1]]);
  await kv.settled();
  eq(b.data.has('vi-chat-session:a'), false, '刪掉的窗要真的刪掉');
});

test('對話：一窗壞掉不連累其他窗，原始資料保留', () => quietly(async () => {
  const kv = await import(kvUrl);
  const st = await import(new URL('utils/storage.ts', root).href);
  kv.setItems(new Map([['vi-chat-session-index', '["bad","ok"]'], ['vi-chat-session:bad', '{壞'], ['vi-chat-session:ok', JSON.stringify(session('ok', 'x'))]]));
  const list = st.loadSessions();
  ok(list.some((s) => s.id === 'ok') && !list.some((s) => s.id === 'bad'));
  st.saveSessions(list);
  await kv.settled();
  eq(kv.getItem('vi-chat-session:bad'), '{壞');
}));

export default run;
