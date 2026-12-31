import { contentImages } from './messageContent.ts';

/**
 * 計算 localStorage 用了多少。純函式，傳入 key → value 的快照。
 * 瀏覽器與 Android WebView 的上限約為 5M 個字元（以字元計，不是位元組）。
 */
export const STORAGE_LIMIT = 5 * 1024 * 1024;

export interface StorageUsage {
  used: number;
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

export function computeUsage(items: Record<string, string>): StorageUsage {
  const sizes = new Map<string, number>();
  const add = (label: string, n: number) => sizes.set(label, (sizes.get(label) ?? 0) + n);
  let used = 0;
  let topSessions: StorageUsage['topSessions'] = [];

  for (const [key, value] of Object.entries(items)) {
    const size = key.length + value.length;
    used += size;
    if (key !== 'vi-chat-sessions') {
      add(PART_OF[key] ?? '⚙️ 其他（設定、模型清單）', size);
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
    percent: Math.min(100, Math.round((used / STORAGE_LIMIT) * 100)),
    parts: [...sizes].map(([label, size]) => ({ label, size })).filter((p) => p.size > 0).sort((a, b) => b.size - a.size),
    topSessions,
  };
}

export function readUsage(): StorageUsage {
  const items: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) items[key] = localStorage.getItem(key) ?? '';
  }
  return computeUsage(items);
}

export function formatSize(chars: number): string {
  const mb = chars / (1024 * 1024);
  return mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(chars / 1024))} KB`;
}
