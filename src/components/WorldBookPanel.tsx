import { useState } from 'react';
import { useWorldBookStore } from '../store/worldBookStore';
import { useCharacterStore } from '../store/characterStore';
import { groupWorldBook } from '../utils/entryGroups';
import EntryFolder from './EntryFolder';
import WorldBookEditor from './WorldBookEditor';
import type { WorldBookEntry } from '../types';

export default function WorldBookPanel() {
  const { entries, addEntry, updateEntry, deleteEntry, toggleEntry, setEnabledMany } = useWorldBookStore();
  const { characters } = useCharacterStore();
  const [editing, setEditing] = useState<WorldBookEntry | 'new' | null>(null);

  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const groups = groupWorldBook(entries, characters);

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
          ＋ 新增條目
        </button>
        <p className="text-xs text-zinc-600 px-1">
          聊天內容命中關鍵字時，條目會自動注入給 AI。掃描最近 4 條訊息。勾選框是整包開關。
        </p>
      </div>

      <div className="flex-1 overflow-y-auto">
        {entries.length === 0 && (
          <div className="text-center text-zinc-600 text-sm mt-8 px-4">
            還沒有世界書條目。
            <br />
            建立你的世界觀設定吧！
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
                className={`group px-3 py-2.5 mx-2 mb-1 rounded-lg cursor-pointer transition-colors border ${
                  e.enabled
                    ? 'text-zinc-300 hover:bg-zinc-800 border-transparent'
                    : 'text-zinc-600 hover:bg-zinc-800/50 border-transparent opacity-60'
                }`}
              >
                <div className="flex items-center gap-2">
                  {/* Enabled toggle */}
                  <input
                    type="checkbox"
                    checked={e.enabled}
                    onChange={() => toggleEntry(e.id)}
                    onClick={(ev) => ev.stopPropagation()}
                    className="accent-violet-500 w-4 h-4 shrink-0 cursor-pointer"
                    title={e.enabled ? '停用此條目' : '啟用此條目'}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate flex items-center gap-1.5">
                      <span className="truncate">{e.name}</span>
                      {e.alwaysOn && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-900/40 border border-amber-800 text-amber-300 shrink-0">
                          📌 常駐
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-600 truncate mt-0.5">
                      {e.keywords.length > 0 ? `🔑 ${e.keywords.join('、')}` : '沒有關鍵字'}
                    </div>
                  </div>
                  <button
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (confirm(`確定刪除條目「${e.name}」？`)) deleteEntry(e.id);
                    }}
                    className="opacity-60 lg:opacity-0 lg:group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-opacity px-1"
                    title="刪除條目"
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
        <WorldBookEditor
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
