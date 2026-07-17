import { useState } from 'react';
import type { WorldBookEntry } from '../types';
import type { NewWorldBookEntry } from '../store/worldBookStore';
import { useCharacterStore } from '../store/characterStore';

interface Props {
  entry?: WorldBookEntry; // undefined = 新增模式
  onSave: (data: NewWorldBookEntry) => void;
  onClose: () => void;
}

export default function WorldBookEditor({ entry, onSave, onClose }: Props) {
  const { characters } = useCharacterStore();
  const [name, setName] = useState(entry?.name || '');
  const [keywordsText, setKeywordsText] = useState(entry?.keywords.join(', ') || '');
  const [content, setContent] = useState(entry?.content || '');
  const [alwaysOn, setAlwaysOn] = useState(entry?.alwaysOn ?? false);
  const [characterId, setCharacterId] = useState(entry?.characterId || '');
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    if (!name.trim()) {
      setError('條目名稱不能是空的！');
      return;
    }
    if (!content.trim()) {
      setError('內容不能是空的 — 這是要注入給 AI 的知識！');
      return;
    }
    const keywords = keywordsText
      .split(/[,，、\n]/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (!alwaysOn && keywords.length === 0) {
      setError('請至少填一個關鍵字，或勾選「常駐」');
      return;
    }
    onSave({
      name: name.trim(),
      keywords,
      content: content.trim(),
      enabled: entry?.enabled ?? true,
      alwaysOn,
      characterId: characterId || undefined,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4">
        <h3 className="text-lg font-semibold text-zinc-100">
          {entry ? '✏️ 編輯條目' : '📖 新增世界書條目'}
        </h3>

        {/* Name */}
        <div>
          <label className="text-sm text-zinc-400">條目名稱 *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：月光城"
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Keywords */}
        <div>
          <label className="text-sm text-zinc-400">
            觸發關鍵字（逗號分隔；聊天提到就注入）
          </label>
          <input
            type="text"
            value={keywordsText}
            onChange={(e) => setKeywordsText(e.target.value)}
            placeholder="月光城, 首都, 銀之塔"
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 text-sm"
          />
        </div>

        {/* Content */}
        <div>
          <label className="text-sm text-zinc-400">內容 *（注入給 AI 的知識）</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={'月光城是王國的首都，建在懸崖上，中央有座會發光的銀之塔。城民以月相計時。'}
            rows={5}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600 text-sm"
          />
        </div>

        {/* Always on */}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={alwaysOn}
            onChange={(e) => setAlwaysOn(e.target.checked)}
            className="accent-violet-500 w-4 h-4"
          />
          <span className="text-sm text-zinc-300">📌 常駐（不需關鍵字，每次都注入）</span>
        </label>

        {/* Character binding */}
        <div>
          <label className="text-sm text-zinc-400">生效範圍</label>
          <select
            value={characterId}
            onChange={(e) => setCharacterId(e.target.value)}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 text-sm"
          >
            <option value="">🌍 全域（所有對話）</option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                🎭 只在「{c.name}」的對話
              </option>
            ))}
          </select>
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
            {entry ? '儲存' : '建立條目'}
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
