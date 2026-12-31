import { usingBigStorage } from './kv.ts';
import { contentImages } from './messageContent.ts';
import { readSnapshot } from './storage.ts';

/**
 * 計算資料用了多少空間（以字元計）。
 * STORAGE_LIMIT 是退回 localStorage 時的上限：約 5M 個字元，不是位元組。
 */
export const STORAGE_LIMIT = 5 * 1024 * 1024;

export interface StorageUsage {
  used: number;
  limit: number; // 0 = 不知道
  percent: number;
  parts: { label: string; size: number }[];
  /** 最佔空間的聊天窗，大的在前 */
  topSessions: { id: string; title: string; size: number; images: number }[];
}

const PART_OF: Record<string, string> = {
  'vi-chat-characters': '🎭 角色與分身',
  'vi-chat-personas': '🎭 角色與分身',
  'vi-chat-memories': '🧠 記憶與世界書',
  'vi-chat-worldbook': '🧠 記憶與世界書',
};

export function computeUsage(items: Record<string, string>, limit = STORAGE_LIMIT): StorageUsage {
  const sizes = new Map<string, number>();
  const add = (label: string, n: number) => sizes.set(label, (sizes.get(label) ?? 0) + n);
  let used = 0;
  let topSessions: StorageUsage['topSessions'] = [];

  for (const [key, value] of Object.entries(items)) {
    const size = key.length + value.length;
    used += size;
    if (key !== 'vi-chat-sessions') {
      add(PART_OF[key] ?? '⚙️ 設定與其他', size);
      continue;
    }
    let imageSize = 0;
    try {
      const sessions = JSON.parse(value) as { id: string; title: string; messages?: { content: unknown }[] }[];
      topSessions = sessions
        .map((s) => {
          const images = (s.messages ?? []).flatMap((m) => contentImages(m.content));
          imageSize += images.reduce((n, i) => n + (i.image_url?.url.length ?? 0), 0);
          return { id: s.id, title: s.title, size: JSON.stringify(s).length, images: images.length };
        })
        .sort((a, b) => b.size - a.size)
        .slice(0, 3);
    } catch { /* 解析不了就只算總量 */ }
    add('📷 對話裡的圖片', imageSize);
    add('💬 對話文字', size - imageSize);
  }

  return {
    used,
    limit,
    percent: limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0,
    parts: [...sizes].map(([label, size]) => ({ label, size })).filter((p) => p.size > 0).sort((a, b) => b.size - a.size),
    topSessions,
  };
}

export async function readUsage(): Promise<StorageUsage> {
  let limit = STORAGE_LIMIT;
  if (usingBigStorage()) {
    // 中文在資料庫裡一個字佔 2 bytes，保守地把上限除以 2 換算成「字數」
    const quota = await navigator.storage?.estimate?.().then((e) => e.quota, () => undefined);
    limit = quota ? quota / 2 : 0; // 0 = 瀏覽器不肯說
  }
  return computeUsage(readSnapshot(), limit);
}

export function formatSize(chars: number): string {
  const mb = chars / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(chars / 1024))} KB`;
}
