import { useState } from 'react';
import type { MemoryEntry } from '../types';
import type { NewMemoryEntry } from '../store/memoryStore';
import { useCharacterStore } from '../store/characterStore';

interface Props {
  entry?: MemoryEntry; // undefined = 新增模式
  onSave: (data: NewMemoryEntry) => void;
  onClose: () => void;
}

export default function MemoryEditor({ entry, onSave, onClose }: Props) {
  const { characters } = useCharacterStore();
  const [name, setName] = useState(entry?.name || '');
  const [keywordsText, setKeywordsText] = useState(entry?.keywords.join(', ') || '');
  const [content, setContent] = useState(entry?.content || '');
  const [characterId, setCharacterId] = useState(entry?.characterId || '');
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    if (!name.trim()) {
      setError('記憶標題不能是空的！');
      return;
    }
    if (!content.trim()) {
      setError('記憶內容不能是空的！');
      return;
    }
    const keywords = keywordsText
      .split(/[,，、\n]/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (keywords.length === 0) {
      setError('請至少填一個觸發關鍵字');
      return;
    }
    onSave({
      name: name.trim(),
      keywords,
      content: content.trim(),
      enabled: entry?.enabled ?? true,
      source: entry?.source ?? 'manual',
      sessionId: entry?.sessionId,
      characterId: characterId || undefined,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4">
        <h3 className="text-lg font-semibold text-zinc-100">
          {entry ? '✏️ 編輯記憶' : '🧠 新增記憶'}
        </h3>

        <div>
          <label className="text-sm text-zinc-400">記憶標題 *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：vi 的生日"
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500"
          />
        </div>

        <div>
          <label className="text-sm text-zinc-400">觸發關鍵字 *（逗號分隔）</label>
          <input
            type="text"
            value={keywordsText}
            onChange={(e) => setKeywordsText(e.target.value)}
            placeholder="生日, 慶祝"
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 text-sm"
          />
        </div>

        <div>
          <label className="text-sm text-zinc-400">記憶內容 *</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="vi 的生日是 5 月 31 日，喜歡草莓蛋糕。"
            rows={4}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600 text-sm"
          />
        </div>

        <div>
          <label className="text-sm text-zinc-400">生效情境</label>
          <select
            value={characterId}
            onChange={(e) => setCharacterId(e.target.value)}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 text-sm"
          >
            <option value="">💬 一般對話</option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                🎭 「{c.name}」的對話
              </option>
            ))}
          </select>
          <p className="text-xs text-zinc-600 mt-1">
            記憶採嚴格隔離：一般對話的記憶不會出現在角色扮演，反之亦然。
          </p>
        </div>

        {error && (
          <div className="px-3 py-2 bg-red-900/30 border border-red-700 rounded-lg text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            onClick={handleSave}
            className="flex-1 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
          >
            {entry ? '儲存' : '建立記憶'}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors text-zinc-300"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
}
