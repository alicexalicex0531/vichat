/**
 * 資料倉庫：真正負責「存」與「讀」的一層。
 *
 * 正常情況存在 IndexedDB（容量數百 MB 以上）；瀏覽器不給用時退回 localStorage（約 5MB）。
 * 開機時把全部內容讀進 cache，之後讀取都是同步的，各個 store 不必改成非同步。
 *
 * 鐵則：沒存進去絕不能靜默。寫不進去的內容留在 pending、升起警告，下次寫入時一起重試。
 */

export const KEY_PREFIX = 'vi-chat-';
const MODELS_CACHE = 'vi-chat-models-cache:'; // 可以重抓的暫存，留在 localStorage 就好
const MOVED_KEY = '__movedAt';                // 倉庫裡的「已搬完」記號
export const MOVED_MARKER = 'vichat-moved-to-idb'; // localStorage 裡的同一個記號
const KEEP_OLD_COPY_MS = 30 * 24 * 60 * 60 * 1000;

/** value 為 null 代表刪除。write 必須是「全部成功或全部不動」。 */
export type Changes = Map<string, string | null>;
export interface Backend {
  readAll(): Promise<Map<string, string>>;
  write(changes: Changes): Promise<void>;
}

let backend: Backend | null = null; // null = localStorage 模式
const cache = new Map<string, string>();
const pending: Changes = new Map();
let flushing: Promise<void> | null = null;

/* ---------------------------- 「存不進去」警告 ---------------------------- */

let storageFull = false;
const listeners = new Set<(full: boolean) => void>();

function setStorageFull(next: boolean): void {
  if (storageFull === next) return;
  storageFull = next;
  listeners.forEach((fn) => fn(next));
}

export function isStorageFull(): boolean {
  return storageFull;
}

/** 訂閱「有內容存不進去」狀態；回傳取消訂閱函式 */
export function onStorageFullChange(fn: (full: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* -------------------------------- 讀 / 寫 -------------------------------- */

export function usingBigStorage(): boolean {
  return backend !== null;
}

export function getItem(key: string): string | null {
  if (backend) return cache.get(key) ?? null;
  const waiting = pending.get(key);
  return waiting !== undefined ? waiting : localStorage.getItem(key);
}

/** 目前所有資料（含還沒存進去的最新內容） */
export function allItems(): Record<string, string> {
  if (backend) return Object.fromEntries(cache);
  const items = legacyItems();
  for (const [k, v] of pending) {
    if (v === null) delete items[k];
    else items[k] = v;
  }
  return items;
}

export function setItems(changes: Changes): void {
  for (const [k, v] of changes) {
    pending.delete(k); // 重新排到最後
    pending.set(k, v);
    if (v === null) cache.delete(k);
    else if (backend) cache.set(k, v);
  }
  if (backend) void flush();
  else flushLocal();
}

export function safeSetItem(key: string, value: string): void {
  setItems(new Map([[key, value]]));
}

/** 等所有寫入告一段落；回傳是否全部存好 */
export async function settled(): Promise<boolean> {
  if (backend) await flush();
  return pending.size === 0;
}

function flush(): Promise<void> {
  flushing ??= (async () => {
    while (pending.size > 0) {
      const batch: Changes = new Map(pending);
      try {
        await backend!.write(batch);
      } catch (err) {
        console.error('[ViChat] 資料寫入失敗，先留著等下次重試', err);
        setStorageFull(true);
        return;
      }
      // 寫入期間又有新內容的 key 留給下一輪
      for (const [k, v] of batch) if (pending.get(k) === v) pending.delete(k);
    }
    setStorageFull(false);
  })().finally(() => { flushing = null; });
  return flushing;
}

function flushLocal(): void {
  // 第二輪是給「前面的刪除 / 縮小騰出空間後就塞得下」的內容
  for (let round = 0; round < 2; round++) {
    for (const [k, v] of pending) {
      try {
        if (v === null) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
        pending.delete(k);
      } catch (err) {
        if (round === 1) console.error(`[ViChat] ${k} 寫入失敗`, err);
      }
    }
  }
  setStorageFull(pending.size > 0);
}

/* ------------------------------ 開機與搬家 ------------------------------ */

function legacyItems(): Record<string, string> {
  const items: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(KEY_PREFIX) && !k.startsWith(MODELS_CACHE)) items[k] = localStorage.getItem(k)!;
  }
  return items;
}

function setMarker(value: string): void {
  try {
    localStorage.setItem(MOVED_MARKER, value);
  } catch {
    // 舊抽屜滿到連記號都放不下：清掉可以重抓的模型清單暫存再試
    for (const k of Object.keys(localStorage)) if (k.startsWith(MODELS_CACHE)) localStorage.removeItem(k);
    localStorage.setItem(MOVED_MARKER, value);
  }
}

/**
 * App 啟動前呼叫一次。第一次會把 localStorage 的資料複製進倉庫：
 * 複製 → 讀回來逐筆核對 → 全對才打上「已搬完」。中途失敗就繼續用舊的，下次再試。
 */
export async function initStorage(open: () => Promise<Backend> = openIndexedDb): Promise<void> {
  const movedBefore = localStorage.getItem(MOVED_MARKER) !== null;
  try {
    const b = await open();
    let items = await b.readAll();

    if (!items.has(MOVED_KEY)) {
      const old = Object.entries(legacyItems());
      await b.write(new Map(old));
      items = await b.readAll();
      if (old.some(([k, v]) => items.get(k) !== v)) throw new Error('搬移後核對不一致');
      const now = String(Date.now());
      setMarker(now);
      await b.write(new Map([[MOVED_KEY, now]]));
      items.set(MOVED_KEY, now);
    } else if (!movedBefore) {
      // 資料已經在倉庫了，記號補不上也不能退回舊抽屜
      try { setMarker(items.get(MOVED_KEY)!); } catch { /* 下次開機再補 */ }
    }

    // 舊抽屜的那份留 30 天當保險，之後才清掉
    if (Date.now() - Number(items.get(MOVED_KEY)) > KEEP_OLD_COPY_MS) {
      for (const k of Object.keys(legacyItems())) localStorage.removeItem(k);
    }

    items.delete(MOVED_KEY);
    cache.clear();
    for (const [k, v] of items) cache.set(k, v);
    backend = b;
  } catch (err) {
    // 已經搬過家卻打不開倉庫：不能拿舊抽屜的過期資料頂替，讓畫面請使用者重試
    if (movedBefore) throw err;
    localStorage.removeItem(MOVED_MARKER); // 這次沒搬成，別留下「已搬完」的記號
    console.warn('[ViChat] 大倉庫無法使用，繼續用原本的儲存方式', err);
  }
}

/* ------------------------------- IndexedDB ------------------------------- */

const STORE = 'kv';

function connect(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('資料庫開啟逾時')), 10_000);
    const req = indexedDB.open('vichat', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { clearTimeout(timer); resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
  });
}

export async function openIndexedDb(): Promise<Backend> {
  let db: IDBDatabase | null = await connect();
  // 請瀏覽器不要在空間吃緊時自動清掉；給不給由瀏覽器決定，不影響使用
  void navigator.storage?.persist?.().catch(() => {});

  /** 連線可能被系統收掉（手機放背景很久），斷了就重連一次 */
  const run = async <T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => () => T): Promise<T> => {
    for (let attempt = 0; ; attempt++) {
      let tx: IDBTransaction;
      try {
        db ??= await connect();
        tx = db.transaction(STORE, mode);
      } catch (err) {
        db = null;
        if (attempt === 0) continue;
        throw err;
      }
      return new Promise<T>((resolve, reject) => {
        const result = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(result());
        tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('資料庫交易失敗'));
      });
    }
  };

  return {
    readAll: () =>
      run('readonly', (s) => {
        const keys = s.getAllKeys();
        const values = s.getAll();
        return () => new Map(keys.result.map((k, i) => [String(k), values.result[i] as string]));
      }),
    write: (changes) =>
      run('readwrite', (s) => {
        for (const [k, v] of changes) {
          if (v === null) s.delete(k);
          else s.put(v, k);
        }
        return () => undefined;
      }),
  };
}

// 開發時改到這個檔案，記憶體裡的狀態會被重置，直接整頁重載最安全
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
