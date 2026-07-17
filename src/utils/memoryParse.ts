export interface ExtractedMemory {
  name: string;
  keywords: string[];
  content: string;
}

/** 從模型回應中解析記憶 JSON（容忍 markdown fence 與前後雜訊） */
export function parseMemoriesJson(raw: string): ExtractedMemory[] {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();

  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end <= start) return [];

  try {
    const arr = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(
        (x): x is Record<string, unknown> =>
          !!x && typeof x === 'object' &&
          typeof (x as Record<string, unknown>).name === 'string' &&
          typeof (x as Record<string, unknown>).content === 'string',
      )
      .map((x) => ({
        name: String(x.name).trim().slice(0, 50),
        keywords: Array.isArray(x.keywords)
          ? x.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 8)
          : [],
        content: String(x.content).trim().slice(0, 500),
      }))
      .filter((x) => x.name && x.content && x.keywords.length > 0)
      .slice(0, 5);
  } catch {
    return [];
  }
}
