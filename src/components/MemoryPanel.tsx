import { useState } from 'react';
import { useMemoryStore } from '../store/memoryStore';
import { useCharacterStore } from '../store/characterStore';
import { useChatStore } from '../store/chatStore';
import { formatDate, groupMemories } from '../utils/entryGroups';
import EntryFolder from './EntryFolder';
import MemoryEditor from './MemoryEditor';
import type { MemoryEntry } from '../types';

export default function MemoryPanel() {
  const { entries, addEntry, updateEntry, deleteEntry, toggleEntry, setEnabledMany } = useMemoryStore();
  const { characters } = useCharacterStore();
  const [editing, setEditing] = useState<MemoryEntry | 'new' | null>(null);

  const { sessions } = useChatStore();
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const groups = groupMemories(entries, sessions, characters);

  const toggleOpen = (key: string) =>
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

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
          在對話裡按「🧠 摘要」，AI 會把日記和重點存進那一窗的資料夾，只有那一窗讀得到。勾選框是整包開關。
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
        {groups.map((g) => (
          <EntryFolder
            key={g.key}
            icon={g.icon}
            title={g.title}
            subtitle={g.subtitle}
            total={g.entries.length}
            enabledCount={g.entries.filter((e) => e.enabled).length}
            open={openKeys.has(g.key)}
            onToggleOpen={() => toggleOpen(g.key)}
            onToggleAll={(on) => setEnabledMany(g.entries.map((e) => e.id), on)}
          >
            {g.entries.map((e) => (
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
                      <span className="truncate">{e.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
                          e.kind === 'diary'
                            ? 'bg-violet-900/40 border border-violet-800 text-violet-300'
                            : e.source === 'auto'
                            ? 'bg-sky-900/40 border border-sky-800 text-sky-300'
                            : 'bg-zinc-800 border border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {e.kind === 'diary'
                          ? `📅 ${formatDate(e.createdAt)}`
                          : e.source === 'auto' ? '🤖 自動' : '✍️ 手動'}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-600 truncate mt-0.5">
                      {e.keywords.length > 0 ? `🔑 ${e.keywords.join('、')}` : '沒有關鍵字，不會自動觸發'}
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
          </EntryFolder>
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
