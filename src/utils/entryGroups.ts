import type { CharacterCard, ChatSession, MemoryEntry, WorldBookEntry } from '../types';

/**
 * 把記憶庫 / 世界書的平鋪清單分成「資料夾」。純函式，方便單元測試。
 */

export interface EntryGroup<T> {
  key: string;
  icon: string;
  title: string;
  subtitle?: string;
  entries: T[];
}

type SessionLike = Pick<ChatSession, 'id' | 'title' | 'characterId' | 'createdAt'>;
type CharacterLike = Pick<CharacterCard, 'id' | 'name'>;

export const DELETED_CHARACTER = '（已刪除的角色）';

export function formatDate(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())}`;
}

/** 日記（每次摘要留下的紀錄）排前面、新的在上；其餘維持原順序 */
export function sortMemories(entries: MemoryEntry[]): MemoryEntry[] {
  const diary = entries
    .filter((e) => e.kind === 'diary')
    .sort((a, b) => b.createdAt - a.createdAt);
  return [...diary, ...entries.filter((e) => e.kind !== 'diary')];
}

/** 某一窗的日記，新的在上 */
export function diaryOf(entries: MemoryEntry[], sessionId: string): MemoryEntry[] {
  return entries
    .filter((e) => e.kind === 'diary' && e.sessionId === sessionId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** 記憶庫：每窗一個資料夾 → 共用記憶 → 已刪除的對話。空資料夾不列出。 */
export function groupMemories(
  entries: MemoryEntry[],
  sessions: SessionLike[],
  characters: CharacterLike[],
): EntryGroup<MemoryEntry>[] {
  const nameOf = (id: string) => characters.find((c) => c.id === id)?.name || DELETED_CHARACTER;
  const groups: EntryGroup<MemoryEntry>[] = [];

  for (const s of sessions) {
    groups.push({
      key: `session:${s.id}`,
      icon: s.characterId ? '🎭' : '💬',
      title: s.title,
      subtitle: `${s.characterId ? `${nameOf(s.characterId)} ・ ` : ''}${formatDate(s.createdAt)} 開的窗`,
      entries: entries.filter((e) => e.sessionId === s.id),
    });
  }

  const shared = entries.filter((e) => !e.sessionId);
  groups.push({
    key: 'shared',
    icon: '🌍',
    title: '一般對話共用',
    subtitle: '所有普通聊天窗都讀得到',
    entries: shared.filter((e) => !e.characterId),
  });
  for (const id of new Set(shared.map((e) => e.characterId))) {
    if (!id) continue;
    groups.push({
      key: `char:${id}`,
      icon: '🌍',
      title: `「${nameOf(id)}」共用`,
      subtitle: '這個角色的每一窗都讀得到',
      entries: shared.filter((e) => e.characterId === id),
    });
  }

  const alive = new Set(sessions.map((s) => s.id));
  groups.push({
    key: 'orphan',
    icon: '🗑',
    title: '已刪除的對話',
    subtitle: '原本的窗已刪除，AI 不會再讀到',
    entries: entries.filter((e) => e.sessionId && !alive.has(e.sessionId)),
  });

  return groups
    .filter((g) => g.entries.length > 0)
    .map((g) => ({ ...g, entries: sortMemories(g.entries) }));
}

/** 世界書：全域一個資料夾，之後每個角色一個 */
export function groupWorldBook(
  entries: WorldBookEntry[],
  characters: CharacterLike[],
): EntryGroup<WorldBookEntry>[] {
  const alive = new Set(characters.map((c) => c.id));
  return [
    {
      key: 'global',
      icon: '🌍',
      title: '全域',
      subtitle: '所有對話都會掃描',
      entries: entries.filter((e) => !e.characterId),
    },
    ...characters.map((c) => ({
      key: `char:${c.id}`,
      icon: '🎭',
      title: c.name,
      entries: entries.filter((e) => e.characterId === c.id),
    })),
    {
      key: 'orphan',
      icon: '🗑',
      title: DELETED_CHARACTER,
      entries: entries.filter((e) => e.characterId && !alive.has(e.characterId)),
    },
  ].filter((g) => g.entries.length > 0);
}
