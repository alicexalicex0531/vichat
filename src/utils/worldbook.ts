import type { MemoryEntry, Message, WorldBookEntry } from '../types';
// 用完整副檔名，讓 Vite 與（跑單元測試的）Node 都解析得到
import { estimateTokens } from './tokens.ts';

/**
 * 世界書 / 記憶庫的觸發引擎。
 *
 * 規則：
 * - 只考慮 enabled 的條目
 * - 綁定範圍：條目無 characterId = 全域（所有對話）；有 characterId = 只在該角色的對話生效
 * - alwaysOn 條目：符合綁定範圍就注入，不需關鍵字
 * - 一般條目：掃描最近 SCAN_DEPTH 條訊息的文字，任一關鍵字命中（不分大小寫、子字串）就注入
 *
 * 本檔案全部是純函式（無副作用），方便單元測試。
 * 命中次數的寫回由呼叫端（ChatWindow）負責。
 */

export const SCAN_DEPTH = 4;

/** 一次關鍵字命中：index 0 = 掃描窗口中「最新」的那一則訊息 */
export interface KeywordHit {
  keyword: string;
  index: number;
}

/** 觸發結果：條目本身 + 它是怎麼被命中的（給排序評分用） */
export interface TriggerResult<T> {
  entry: T;
  hits: KeywordHit[];
}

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

/** 回傳掃描窗口（字串陣列），index 0 = 最新一則 */
function buildScanWindow(recentMessages: Message[]): string[] {
  return recentMessages
    .slice(-SCAN_DEPTH)
    .map((m) => messageToText(m).toLowerCase())
    .reverse();
}

/** 找出每個關鍵字「最靠近當下」的命中位置（同一關鍵字只記一次） */
function findHits(keywords: string[], window: string[]): KeywordHit[] {
  const hits: KeywordHit[] = [];
  for (const raw of keywords) {
    const kw = raw.trim().toLowerCase();
    if (!kw) continue;
    for (let i = 0; i < window.length; i++) {
      if (window[i].includes(kw)) {
        hits.push({ keyword: kw, index: i });
        break;
      }
    }
  }
  return hits;
}

/* ------------------------------------------------------------------ *
 * 觸發（詳細版：含命中資訊）
 * ------------------------------------------------------------------ */

export function getTriggeredEntriesDetailed(
  entries: WorldBookEntry[],
  recentMessages: Message[],
  characterId?: string,
): TriggerResult<WorldBookEntry>[] {
  const window = buildScanWindow(recentMessages);
  const results: TriggerResult<WorldBookEntry>[] = [];

  for (const e of entries) {
    if (!e.enabled) continue;
    // 綁定範圍檢查：全域條目到處生效；綁定條目只在該角色對話生效
    if (e.characterId && e.characterId !== characterId) continue;

    const hits = findHits(e.keywords, window);
    // 常駐條目不需命中；一般條目要有命中
    if (e.alwaysOn || hits.length > 0) {
      results.push({ entry: e, hits });
    }
  }
  return results;
}

/**
 * 記憶條目的觸發 — 與世界書不同，採「嚴格情境隔離」：
 * - 有 sessionId 的記憶只在那一窗觸發（摘要自動產生的都屬於這種）
 * - 沒有 sessionId 的是共用記憶，再依 characterId 分：
 *   undefined 只在一般對話觸發；X 只在角色 X 的對話觸發
 * 避免現實記憶滲入角色扮演、或故事記憶滲入現實對話。
 */
export function getTriggeredMemoriesDetailed(
  entries: MemoryEntry[],
  recentMessages: Message[],
  characterId?: string,
  sessionId?: string,
): TriggerResult<MemoryEntry>[] {
  const window = buildScanWindow(recentMessages);
  const results: TriggerResult<MemoryEntry>[] = [];

  for (const e of entries) {
    if (!e.enabled) continue;
    if (e.sessionId) {
      if (e.sessionId !== sessionId) continue;
    } else if ((e.characterId ?? null) !== (characterId ?? null)) {
      continue;
    }

    const hits = findHits(e.keywords, window);
    if (hits.length > 0) results.push({ entry: e, hits });
  }
  return results;
}

/* ------------------------------------------------------------------ *
 * 觸發（簡單版：只要條目）— 維持原本簽章，既有測試與呼叫端不受影響
 * ------------------------------------------------------------------ */

export function getTriggeredEntries(
  entries: WorldBookEntry[],
  recentMessages: Message[],
  characterId?: string,
): WorldBookEntry[] {
  return getTriggeredEntriesDetailed(entries, recentMessages, characterId).map((r) => r.entry);
}

export function getTriggeredMemories(
  entries: MemoryEntry[],
  recentMessages: Message[],
  characterId?: string,
  sessionId?: string,
): MemoryEntry[] {
  return getTriggeredMemoriesDetailed(entries, recentMessages, characterId, sessionId).map((r) => r.entry);
}

/* ------------------------------------------------------------------ *
 * 排序評分與預算
 * ------------------------------------------------------------------ */

/** 參與預算競爭的條目需要的最小形狀（世界書與記憶共用） */
export interface BudgetableEntry {
  id: string;
  name: string;
  content: string;
  alwaysOn?: boolean;
  source?: 'auto' | 'manual';
  createdAt: number;
}

/**
 * 相關度評分。刻意「不」用時間當主因子 —— 否則久遠但重要的設定
 * 會被昨天的瑣事擠掉。命中越多關鍵字、命中位置越接近當下，代表越相關。
 */
export function scoreEntry(entry: BudgetableEntry, hits: KeywordHit[]): number {
  if (hits.length === 0) return 0;

  // 命中不同關鍵字的數量（同一關鍵字已在 findHits 去重）
  let score = hits.length * 10;

  // 最靠近當下的那次命中（index 越小越新）
  const nearest = Math.min(...hits.map((h) => h.index));
  score += (SCAN_DEPTH - nearest) * 5;

  // 使用者親手寫的優先於 AI 自動抽的
  if (entry.source === 'manual') score += 15;

  // 長關鍵字命中比短關鍵字可信
  const avgLen = hits.reduce((sum, h) => sum + h.keyword.length, 0) / hits.length;
  score += avgLen * 2;

  return score;
}

export interface BudgetSelection<T> {
  included: T[];
  skipped: T[];
  usedTokens: number;
}

/**
 * 依評分挑出塞得進預算的條目。
 *
 * - 常駐（alwaysOn）條目是使用者的明示意圖，不參與競爭、直接納入並先扣預算。
 *   即使常駐本身就超過預算也全數納入（只 warn）。
 * - 其餘依分數由高到低，逐條嘗試塞入。
 * - 塞不下時用 continue 而非 break —— 排在後面的短條目可能還塞得進去。
 * - 條目不切半：整條納入或整條略過。
 */
export function selectWithinBudget<T extends BudgetableEntry>(
  results: Array<TriggerResult<T>>,
  budget: number,
): BudgetSelection<T> {
  const included: T[] = [];
  const skipped: T[] = [];
  let used = 0;

  const cost = (e: T) => estimateTokens(e.content);

  const alwaysOn = results.filter((r) => r.entry.alwaysOn);
  const rest = results.filter((r) => !r.entry.alwaysOn);

  // 1. 常駐條目先扣
  for (const r of alwaysOn) {
    included.push(r.entry);
    used += cost(r.entry);
  }
  if (used > budget) {
    console.warn(
      `[ViChat] 常駐條目就佔了 ${used} tokens，已超過預算 ${budget}。常駐是明示意圖，全數保留。`,
    );
  }

  // 2. 其餘依分數排序（同分時新的優先）
  const sorted = [...rest].sort((a, b) => {
    const diff = scoreEntry(b.entry, b.hits) - scoreEntry(a.entry, a.hits);
    if (diff !== 0) return diff;
    return b.entry.createdAt - a.entry.createdAt;
  });

  // 3. 逐條嘗試塞入
  for (const r of sorted) {
    const c = cost(r.entry);
    if (used + c <= budget) {
      included.push(r.entry);
      used += c;
    } else {
      skipped.push(r.entry);
    }
  }

  return { included, skipped, usedTokens: used };
}

/** 把條目組成注入 system prompt 的文字區塊 */
export function buildWorldInfoText(entries: Array<{ name: string; content: string }>): string {
  return entries
    .map((e) => `### ${e.name}\n${e.content.trim()}`)
    .join('\n\n');
}
