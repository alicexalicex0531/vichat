import type { ChatSession, Settings } from '../types';
import { sanitizeSessions } from './messageContent.ts';

/**
 * 一鍵備份 / 還原（純函式）。items 的格式與舊版 localStorage 相同：key → JSON 字串。
 *
 * - 備份檔不含 API 金鑰：檔案會被傳到雲端或 LINE，外流等於錢包外流
 * - 還原是「合併」：缺的補回來、同一筆取較新的，絕不刪除現有資料
 */

type Items = Record<string, string>;
type Row = { id: string; updatedAt?: number };

const LISTS = {
  'vi-chat-characters': '角色',
  'vi-chat-memories': '記憶',
  'vi-chat-worldbook': '世界書',
} as const;
const SESSIONS = 'vi-chat-sessions';
const PERSONAS = 'vi-chat-personas';
const SETTINGS = 'vi-chat-settings';

function parse(json: string | undefined): unknown {
  try {
    return json ? JSON.parse(json) : undefined;
  } catch {
    return undefined;
  }
}

const rows = (x: unknown): Row[] =>
  Array.isArray(x) ? x.filter((r) => !!r && typeof r === 'object' && typeof r.id === 'string') : [];

export function buildBackup(items: Items, now = Date.now()): string {
  const data: Record<string, unknown> = {};
  for (const key of [SESSIONS, PERSONAS, SETTINGS, ...Object.keys(LISTS)]) {
    const value = parse(items[key]);
    if (value !== undefined) data[key] = value;
  }
  const settings = data[SETTINGS] as Settings | undefined;
  if (settings) {
    data[SETTINGS] = {
      ...settings,
      apiKey: undefined, // 舊格式欄位
      providers: (settings.providers ?? []).map((p) => ({ ...p, apiKey: '' })),
    };
  }
  return JSON.stringify({ app: 'ViChat', version: 1, exportedAt: now, data });
}

function mergeRows(current: Row[], incoming: Row[]): { merged: Row[]; changed: number } {
  const byId = new Map(current.map((r) => [r.id, r]));
  let changed = 0;
  for (const r of incoming) {
    const mine = byId.get(r.id);
    if (mine && (mine.updatedAt ?? 0) >= (r.updatedAt ?? 0)) continue;
    byId.set(r.id, r);
    changed++;
  }
  return { merged: [...byId.values()], changed };
}

export interface RestorePlan {
  sessions: ChatSession[];
  /** 對話以外要寫回去的 key → JSON */
  items: Items;
  /** 例如「對話 3、記憶 5」；空字串 = 沒有需要補的 */
  summary: string;
}

export function planRestore(current: Items, fileText: string): RestorePlan {
  const file = parse(fileText) as { app?: string; data?: Record<string, unknown> } | undefined;
  if (file?.app !== 'ViChat' || !file.data || typeof file.data !== 'object') {
    throw new Error('這不是 ViChat 的備份檔，或檔案已經損壞。你現有的資料沒有被動到。');
  }
  const { data } = file;
  const items: Items = {};
  const counts: string[] = [];
  const note = (label: string, n: number) => { if (n > 0) counts.push(`${label} ${n}`); };

  const s = mergeRows(rows(parse(current[SESSIONS])), sanitizeSessions(data[SESSIONS]).sessions);
  note('對話', s.changed);
  const sessions = (s.merged as ChatSession[]).sort((a, b) => b.createdAt - a.createdAt);

  for (const [key, label] of Object.entries(LISTS)) {
    const r = mergeRows(rows(parse(current[key])), rows(data[key]));
    note(label, r.changed);
    if (r.changed > 0) items[key] = JSON.stringify(r.merged);
  }

  type Personas = { personas?: unknown; activePersonaId?: string | null };
  const mineP = parse(current[PERSONAS]) as Personas | undefined;
  const fileP = data[PERSONAS] as Personas | undefined;
  const p = mergeRows(rows(mineP?.personas), rows(fileP?.personas));
  note('分身', p.changed);
  if (p.changed > 0) {
    items[PERSONAS] = JSON.stringify({
      personas: p.merged,
      activePersonaId: mineP?.activePersonaId ?? fileP?.activePersonaId ?? null,
    });
  }

  // 設定：現在有填的一律不動，只補「空的」和「缺的來源」
  const fileS = data[SETTINGS] as Partial<Settings> | undefined;
  const mineS = parse(current[SETTINGS]) as Partial<Settings> | undefined;
  if (fileS && typeof fileS === 'object') {
    const mineProviders = rows(mineS?.providers);
    const missing = rows(fileS.providers).filter((x) => !mineProviders.some((m) => m.id === x.id));
    const next = {
      ...fileS,
      ...mineS,
      providers: [...mineProviders, ...missing],
      systemPrompt: mineS?.systemPrompt || fileS.systemPrompt || '',
      globalMemory: mineS?.globalMemory || fileS.globalMemory || '',
    };
    if (JSON.stringify(next) !== JSON.stringify(mineS)) {
      items[SETTINGS] = JSON.stringify(next);
      if (
        missing.length > 0 || !mineS ||
        next.systemPrompt !== (mineS.systemPrompt ?? '') || next.globalMemory !== (mineS.globalMemory ?? '')
      ) counts.push('設定');
    }
  }

  return { sessions, items, summary: counts.join('、') };
}
