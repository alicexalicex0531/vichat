export interface ExtractedMemory {
  name: string;
  keywords: string[];
  content: string;
}

export interface Extraction {
  diary: ExtractedMemory | null; // 這一段對話的短摘要 + 之後撈回來用的關鍵字
  memories: ExtractedMemory[];
}

function stripFence(raw: string): string {
  const text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return fence ? fence[1].trim() : text;
}

function toEntry(x: unknown): ExtractedMemory | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (typeof o.name !== 'string' || typeof o.content !== 'string') return null;
  const entry = {
    name: o.name.trim().slice(0, 50),
    keywords: Array.isArray(o.keywords)
      ? o.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 8)
      : [],
    content: o.content.trim().slice(0, 500),
  };
  return entry.name && entry.content ? entry : null;
}

function toMemories(arr: unknown): ExtractedMemory[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map(toEntry)
    .filter((x): x is ExtractedMemory => !!x && x.keywords.length > 0)
    .slice(0, 5);
}

/** 從模型回應中解析記憶 JSON（容忍 markdown fence 與前後雜訊） */
export function parseMemoriesJson(raw: string): ExtractedMemory[] {
  const text = stripFence(raw);
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end <= start) return [];
  try {
    return toMemories(JSON.parse(text.slice(start, end + 1)));
  } catch {
    return [];
  }
}

/**
 * 解析「日記 + 記憶」的 JSON 物件。
 * 模型沒照格式、只回了記憶陣列時，仍然把記憶救回來。
 */
export function parseExtractionJson(raw: string): Extraction {
  const text = stripFence(raw);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  const bracket = text.indexOf('[');
  if (start !== -1 && end > start && (bracket === -1 || start < bracket)) {
    try {
      const o = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
      return { diary: toEntry(o.diary), memories: toMemories(o.memories) };
    } catch { /* 往下試陣列格式 */ }
  }
  return { diary: null, memories: parseMemoriesJson(raw) };
}
