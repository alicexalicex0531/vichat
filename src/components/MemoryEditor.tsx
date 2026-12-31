import { useState } from 'react';
import type { MemoryEntry } from '../types';
import type { NewMemoryEntry } from '../store/memoryStore';
import { useCharacterStore } from '../store/characterStore';
import { useChatStore } from '../store/chatStore';
import { formatDate } from '../utils/entryGroups';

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
  const { sessions } = useChatStore();
  // 生效範圍：'' = 一般對話共用、char:<id> = 角色共用、session:<id> = 只給那一窗
  const [scope, setScope] = useState(
    entry?.sessionId
      ? `session:${entry.sessionId}`
      : entry?.characterId ? `char:${entry.characterId}` : '',
  );
  const isDiary = entry?.kind === 'diary';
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
    // 日記允許沒有關鍵字（純紀錄，不會自動觸發）
    if (keywords.length === 0 && !isDiary) {
      setError('請至少填一個觸發關鍵字');
      return;
    }
    const sessionId = scope.startsWith('session:') ? scope.slice(8) : undefined;
    const session = sessions.find((s) => s.id === sessionId);
    const characterId = sessionId
      ? (session ? session.characterId : entry?.characterId)
      : scope.startsWith('char:') ? scope.slice(5) : undefined;
    onSave({
      name: name.trim(),
      keywords,
      content: content.trim(),
      enabled: entry?.enabled ?? true,
      source: entry?.source ?? 'manual',
      kind: entry?.kind,
      sessionId,
      characterId,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4">
        <h3 className="text-lg font-semibold text-zinc-100">
          {isDiary ? '📅 編輯日記' : entry ? '✏️ 編輯記憶' : '🧠 新增記憶'}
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
          <label className="text-sm text-zinc-400">觸發關鍵字{isDiary ? '' : ' *'}（逗號分隔）</label>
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
          <label className="text-sm text-zinc-400">誰讀得到這條記憶？</label>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 text-sm"
          >
            <optgroup label="共用">
              <option value="">🌍 所有一般對話</option>
              {characters.map((c) => (
                <option key={c.id} value={`char:${c.id}`}>
                  🌍 「{c.name}」的每一窗
                </option>
              ))}
            </optgroup>
            <optgroup label="只給某一窗">
              {sessions.map((s) => (
                <option key={s.id} value={`session:${s.id}`}>
                  {s.characterId ? '🎭' : '💬'} {s.title}（{formatDate(s.createdAt)}）
                </option>
              ))}
              {entry?.sessionId && !sessions.some((s) => s.id === entry.sessionId) && (
                <option value={`session:${entry.sessionId}`}>🗑 已刪除的對話（AI 讀不到）</option>
              )}
            </optgroup>
          </select>
          <p className="text-xs text-zinc-600 mt-1">
            選「只給某一窗」就不會跟其他窗混在一起；一般對話和角色扮演的記憶也互不相通。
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
