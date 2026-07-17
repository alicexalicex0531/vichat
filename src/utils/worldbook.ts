import type { MemoryEntry, Message, WorldBookEntry } from '../types';

/**
 * 世界書觸發引擎。
 *
 * 規則：
 * - 只考慮 enabled 的條目
 * - 綁定範圍：條目無 characterId = 全域（所有對話）；有 characterId = 只在該角色的對話生效
 * - alwaysOn 條目：符合綁定範圍就注入，不需關鍵字
 * - 一般條目：掃描最近 SCAN_DEPTH 條訊息的文字，任一關鍵字命中（不分大小寫、子字串）就注入
 */

export const SCAN_DEPTH = 4;

function messageToText(m: Message): string {
  if (typeof m.content === 'string') return m.content;
  if (Array.isArray(m.content)) {
    return m.content
      .filter((c) => c.type === 'text')
      .map((c) => c.text || '')
      .join(' ');
  }
  return '';
}

function buildScanText(recentMessages: Message[]): string {
  return recentMessages
    .slice(-SCAN_DEPTH)
    .map(messageToText)
    .join('\n')
    .toLowerCase();
}

function keywordsHit(keywords: string[], scanText: string): boolean {
  return keywords.some((k) => {
    const kw = k.trim().toLowerCase();
    return kw.length > 0 && scanText.includes(kw);
  });
}

export function getTriggeredEntries(
  entries: WorldBookEntry[],
  recentMessages: Message[],
  characterId?: string,
): WorldBookEntry[] {
  const scanText = buildScanText(recentMessages);

  return entries.filter((e) => {
    if (!e.enabled) return false;
    // 綁定範圍檢查：全域條目到處生效；綁定條目只在該角色對話生效
    if (e.characterId && e.characterId !== characterId) return false;
    // 常駐條目直接注入
    if (e.alwaysOn) return true;
    // 關鍵字比對
    return keywordsHit(e.keywords, scanText);
  });
}

/**
 * 記憶條目的觸發 — 與世界書不同，採「嚴格情境隔離」：
 * - characterId undefined 的記憶（來自一般對話）只在一般對話觸發
 * - characterId = X 的記憶只在角色 X 的對話觸發
 * 避免現實記憶滲入角色扮演、或故事記憶滲入現實對話。
 */
export function getTriggeredMemories(
  entries: MemoryEntry[],
  recentMessages: Message[],
  characterId?: string,
): MemoryEntry[] {
  const scanText = buildScanText(recentMessages);

  return entries.filter((e) => {
    if (!e.enabled) return false;
    if ((e.characterId ?? null) !== (characterId ?? null)) return false;
    return keywordsHit(e.keywords, scanText);
  });
}

/** 把觸發的條目組成注入 system prompt 的文字區塊 */
export function buildWorldInfoText(entries: Array<{ name: string; content: string }>): string {
  return entries
    .map((e) => `### ${e.name}\n${e.content.trim()}`)
    .join('\n\n');
}
