import type { CharacterCard } from '../types';

/**
 * SillyTavern 角色卡匯入工具。
 * 支援：
 * - JSON（v1 平面格式 / v2、v3 的 { spec, data } 格式）
 * - PNG（角色卡藏在 tEXt chunk，keyword 為 "chara" 或 "ccv3"，內容為 base64 JSON）
 */

interface STCardData {
  name?: string;
  description?: string;
  personality?: string;
  scenario?: string;
  first_mes?: string;
  mes_example?: string;
}

export type NewCharacter = Omit<CharacterCard, 'id' | 'createdAt' | 'updatedAt'>;

/** 把 ST 卡 JSON（v1/v2/v3）正規化成我們的 CharacterCard 欄位 */
export function normalizeSTCard(json: unknown): NewCharacter | null {
  if (!json || typeof json !== 'object') return null;
  const obj = json as Record<string, unknown>;
  const data = (
    obj.data && typeof obj.data === 'object' ? obj.data : obj
  ) as STCardData;

  if (!data.name || typeof data.name !== 'string') return null;

  const descParts: string[] = [];
  if (data.description) descParts.push(String(data.description));
  if (data.personality) descParts.push(`【個性】\n${String(data.personality)}`);
  if (data.scenario) descParts.push(`【場景】\n${String(data.scenario)}`);

  return {
    name: data.name,
    description: descParts.join('\n\n'),
    firstMessage: data.first_mes ? String(data.first_mes) : undefined,
    exampleDialogs: data.mes_example ? String(data.mes_example) : undefined,
  };
}

export interface STBookEntry {
  name: string;
  keywords: string[];
  content: string;
  enabled: boolean;
  alwaysOn: boolean;
}

/** 從 ST 卡 JSON 抽出內嵌世界書（character_book.entries） */
export function extractSTBookEntries(json: unknown): STBookEntry[] {
  if (!json || typeof json !== 'object') return [];
  const obj = json as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;
  const book = data.character_book as Record<string, unknown> | undefined;
  const rawEntries = book?.entries;
  if (!Array.isArray(rawEntries)) return [];

  const result: STBookEntry[] = [];
  for (const raw of rawEntries) {
    if (!raw || typeof raw !== 'object') continue;
    const e = raw as Record<string, unknown>;
    const content = typeof e.content === 'string' ? e.content.trim() : '';
    if (!content) continue;
    const keys = Array.isArray(e.keys)
      ? e.keys.map((k) => String(k).trim()).filter(Boolean)
      : [];
    const name =
      (typeof e.comment === 'string' && e.comment.trim()) ||
      (typeof e.name === 'string' && e.name.trim()) ||
      keys[0] ||
      '未命名條目';
    result.push({
      name,
      keywords: keys,
      content,
      enabled: e.enabled !== false, // 預設啟用
      alwaysOn: e.constant === true,
    });
  }
  return result;
}

function bytesToBinaryString(bytes: Uint8Array): string {
  let s = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    s += String.fromCharCode(...bytes.subarray(i, Math.min(i + CHUNK, bytes.length)));
  }
  return s;
}

/** 從 PNG 檔的 tEXt chunk 抽出角色卡 JSON（找 keyword "chara" 或 "ccv3"） */
export function extractPngCharaJson(buffer: ArrayBuffer): unknown | null {
  const bytes = new Uint8Array(buffer);

  // PNG 檔頭簽名
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 8) return null;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== sig[i]) return null;
  }

  let offset = 8;
  let fallback: unknown | null = null;

  while (offset + 12 <= bytes.length) {
    const length =
      ((bytes[offset] << 24) >>> 0) +
      (bytes[offset + 1] << 16) +
      (bytes[offset + 2] << 8) +
      bytes[offset + 3];
    const type = String.fromCharCode(
      bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7],
    );
    const dataStart = offset + 8;
    if (dataStart + length > bytes.length) break;

    if (type === 'tEXt') {
      const data = bytes.subarray(dataStart, dataStart + length);
      const nullIdx = data.indexOf(0);
      if (nullIdx > 0) {
        const keyword = String.fromCharCode(...data.subarray(0, nullIdx));
        if (keyword === 'chara' || keyword === 'ccv3') {
          try {
            const b64 = bytesToBinaryString(data.subarray(nullIdx + 1));
            const jsonBytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
            const jsonStr = new TextDecoder('utf-8').decode(jsonBytes);
            const parsed = JSON.parse(jsonStr);
            // ccv3 優先度高於 chara（新版規格）
            if (keyword === 'ccv3') return parsed;
            fallback = parsed;
          } catch { /* 壞掉的 chunk，繼續找下一個 */ }
        }
      }
    }

    if (type === 'IEND') break;
    offset = dataStart + length + 4; // +4 = CRC
  }

  return fallback;
}

/** File → dataURL */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('檔案讀取失敗'));
    reader.readAsDataURL(file);
  });
}

/** 縮小圖片再存（避免 base64 頭像塞爆 localStorage） */
export function downscaleImage(dataUrl: string, maxDim = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas unsupported'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('圖片載入失敗'));
    img.src = dataUrl;
  });
}
