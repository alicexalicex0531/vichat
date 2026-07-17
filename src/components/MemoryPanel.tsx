import { useState } from 'react';
import { useMemoryStore } from '../store/memoryStore';
import { useCharacterStore } from '../store/characterStore';
import MemoryEditor from './MemoryEditor';
import type { MemoryEntry } from '../types';

export default function MemoryPanel() {
  const { entries, addEntry, updateEntry, deleteEntry, toggleEntry } = useMemoryStore();
  const { characters } = useCharacterStore();
  const [editing, setEditing] = useState<MemoryEntry | 'new' | null>(null);

  const contextLabel = (e: MemoryEntry) => {
    if (!e.characterId) return '💬 一般對話';
    const c = characters.find((ch) => ch.id === e.characterId);
    return `🎭 ${c?.name || '（已刪除的角色）'}`;
  };

  return (
    <div className="w-full h-full bg-zinc-900 flex flex-col">
      <div className="p-3 space-y-2">
        <button
          onClick={() => setEditing('new')}
          className="w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
        >
          ＋ 新增記憶
        </button>
        <p className="text-xs text-zinc-600 px-1">
          按對話裡的「🧠 摘要」時，AI 會自動抽取值得記住的事實存到這裡。聊天提到關鍵字時自動回憶。
        </p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {entries.length === 0 && (
          <div className="text-center text-zinc-600 text-sm mt-8 px-4">
            還沒有記憶。
            <br />
            在對話裡按「🧠 摘要」，AI 會自動記住重要的事！
          </div>
        )}
        {entries.map((e) => (
          <div
            key={e.id}
            onClick={() => setEditing(e)}
            className={`group px-3 py-2.5 mx-2 mb-1 rounded-lg cursor-pointer transition-colors border border-transparent ${
              e.enabled
                ? 'text-zinc-300 hover:bg-zinc-800'
                : 'text-zinc-600 hover:bg-zinc-800/50 opacity-60'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={e.enabled}
                onChange={() => toggleEntry(e.id)}
                onClick={(ev) => ev.stopPropagation()}
                className="accent-violet-500 w-4 h-4 shrink-0 cursor-pointer"
                title={e.enabled ? '停用此記憶' : '啟用此記憶'}
              />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate flex items-center gap-1.5">
                  {e.name}
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
                      e.source === 'auto'
                        ? 'bg-sky-900/40 border border-sky-800 text-sky-300'
                        : 'bg-zinc-800 border border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {e.source === 'auto' ? '🤖 自動' : '✍️ 手動'}
                  </span>
                </div>
                <div className="text-xs text-zinc-600 truncate mt-0.5">
                  {contextLabel(e)}
                  {e.keywords.length > 0 && ` ・ ${e.keywords.join('、')}`}
                </div>
              </div>
              <button
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (confirm(`確定刪除記憶「${e.name}」？`)) deleteEntry(e.id);
                }}
                className="opacity-60 lg:opacity-0 lg:group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-opacity px-1"
                title="刪除記憶"
              >
                🗑
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <MemoryEditor
          entry={editing === 'new' ? undefined : editing}
          onSave={(data) => {
            if (editing === 'new') {
              addEntry(data);
            } else {
              updateEntry(editing.id, data);
            }
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
