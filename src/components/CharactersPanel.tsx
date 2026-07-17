import { useState, useRef } from 'react';
import { useCharacterStore } from '../store/characterStore';
import { usePersonaStore } from '../store/personaStore';
import CharacterEditor from './CharacterEditor';
import PersonaEditor from './PersonaEditor';
import {
  normalizeSTCard,
  extractPngCharaJson,
  extractSTBookEntries,
  fileToDataUrl,
  downscaleImage,
} from '../utils/characterCard';
import { useWorldBookStore } from '../store/worldBookStore';
import type { CharacterCard, UserPersona } from '../types';

interface Props {
  onStartChat: (characterId: string) => void;
}

export default function CharactersPanel({ onStartChat }: Props) {
  const { characters, addCharacter, updateCharacter, deleteCharacter } = useCharacterStore();
  const {
    personas,
    activePersonaId,
    addPersona,
    updatePersona,
    deletePersona,
    setActivePersona,
  } = usePersonaStore();
  const [view, setView] = useState<'characters' | 'personas'>('characters');
  const [editing, setEditing] = useState<CharacterCard | 'new' | null>(null);
  const [editingPersona, setEditingPersona] = useState<UserPersona | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const importBookEntries = (json: unknown, characterId: string): number => {
    const bookEntries = extractSTBookEntries(json);
    const { addEntry } = useWorldBookStore.getState();
    for (const e of bookEntries) {
      addEntry({ ...e, characterId });
    }
    return bookEntries.length;
  };

  const handleImport = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      let json: unknown;
      let avatar: string | undefined;

      if (file.name.toLowerCase().endsWith('.json') || file.type === 'application/json') {
        json = JSON.parse(await file.text());
      } else if (file.name.toLowerCase().endsWith('.png') || file.type === 'image/png') {
        const buf = await file.arrayBuffer();
        json = extractPngCharaJson(buf);
        if (!json) throw new Error('這張 PNG 裡沒有角色卡資料');
        // 用 PNG 本身當頭像（縮小後儲存）
        try {
          const dataUrl = await fileToDataUrl(file);
          avatar = await downscaleImage(dataUrl, 256);
        } catch { /* 頭像失敗不影響匯入 */ }
      } else {
        throw new Error('請選擇 .json 或 .png 角色卡檔案');
      }

      const norm = normalizeSTCard(json);
      if (!norm) throw new Error('無法辨識的角色卡格式');
      const newId = addCharacter({ ...norm, avatar });

      // 內嵌世界書一併匯入（綁定到這個角色）
      const bookCount = importBookEntries(json, newId);
      showNotice(
        bookCount > 0
          ? `✅ 匯入成功：${norm.name}（含 ${bookCount} 條世界書，見 📖 分頁）`
          : `✅ 匯入成功：${norm.name}`,
      );
    } catch (err) {
      showNotice(`❌ 匯入失敗：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (importFileRef.current) importFileRef.current.value = '';
    }
  };

  const handleDelete = (c: CharacterCard) => {
    if (confirm(`確定刪除角色「${c.name}」？已建立的對話不會被刪除，但會失去角色設定。`)) {
      deleteCharacter(c.id);
    }
  };

  return (
    <div className="w-full h-full bg-zinc-900 flex flex-col">
      {/* View toggle */}
      <div className="px-3 pt-3 flex gap-1 bg-zinc-950/40 rounded-lg mx-3 mt-0 p-1" style={{ marginTop: '0.75rem' }}>
        <button
          onClick={() => setView('characters')}
          className={`flex-1 px-2 py-1.5 rounded-md text-xs transition-colors ${
            view === 'characters'
              ? 'bg-violet-600 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          🎭 角色
        </button>
        <button
          onClick={() => setView('personas')}
          className={`flex-1 px-2 py-1.5 rounded-md text-xs transition-colors ${
            view === 'personas'
              ? 'bg-violet-600 text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          👤 我的分身
        </button>
      </div>

      {view === 'personas' ? (
        <>
          {/* Persona view */}
          <div className="p-3 space-y-2">
            <button
              onClick={() => setEditingPersona('new')}
              className="w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
            >
              ＋ 新增分身
            </button>
            <p className="text-xs text-zinc-600 px-1">
              角色扮演對話會用「使用中」的分身當作你的人設，不會讀設定頁的「關於你」。
            </p>
          </div>
          <div className="flex-1 overflow-y-auto">
            {/* 不使用分身 */}
            <label className="flex items-center gap-2.5 px-3 py-2.5 mx-2 mb-1 rounded-lg cursor-pointer text-zinc-400 hover:bg-zinc-800 transition-colors">
              <input
                type="radio"
                checked={activePersonaId === null}
                onChange={() => setActivePersona(null)}
                className="accent-violet-500 w-4 h-4"
              />
              <span className="text-sm">（不使用分身）</span>
            </label>
            {personas.map((p) => (
              <div
                key={p.id}
                onClick={() => setEditingPersona(p)}
                className={`group px-3 py-2.5 mx-2 mb-1 rounded-lg cursor-pointer transition-colors ${
                  p.id === activePersonaId
                    ? 'bg-violet-600/15 border border-violet-700 text-zinc-200'
                    : 'text-zinc-300 hover:bg-zinc-800 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    checked={p.id === activePersonaId}
                    onChange={() => setActivePersona(p.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="accent-violet-500 w-4 h-4 shrink-0"
                    title="設為使用中"
                  />
                  <div className="w-9 h-9 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
                    {p.avatar?.startsWith('data:') ? (
                      <img src={p.avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-lg">{p.avatar || '👤'}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {p.name}
                      {p.id === activePersonaId && (
                        <span className="ml-1.5 text-[10px] text-violet-400">使用中</span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-600 truncate">
                      {p.description.slice(0, 40)}
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`確定刪除分身「${p.name}」？`)) deletePersona(p.id);
                    }}
                    className="opacity-60 lg:opacity-0 lg:group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-opacity px-1"
                    title="刪除分身"
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))}
            {personas.length === 0 && (
              <div className="text-center text-zinc-600 text-sm mt-6 px-4">
                還沒有分身。
                <br />
                建一個角色扮演用的「你」吧！
              </div>
            )}
          </div>
          {editingPersona && (
            <PersonaEditor
              persona={editingPersona === 'new' ? undefined : editingPersona}
              onSave={(data) => {
                if (editingPersona === 'new') {
                  addPersona(data);
                } else {
                  updatePersona(editingPersona.id, data);
                }
                setEditingPersona(null);
              }}
              onClose={() => setEditingPersona(null)}
            />
          )}
        </>
      ) : (
      <>
      {/* Action buttons */}
      <div className="p-3 space-y-2">
        <button
          onClick={() => setEditing('new')}
          className="w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
        >
          ＋ 新增角色
        </button>
        <button
          onClick={() => importFileRef.current?.click()}
          className="w-full px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-dashed border-zinc-600 hover:border-violet-500 rounded-lg text-sm text-zinc-300 transition-colors"
        >
          📥 匯入 ST 角色卡（.json / .png）
        </button>
        <input
          ref={importFileRef}
          type="file"
          accept=".json,.png,application/json,image/png"
          className="hidden"
          onChange={(e) => handleImport(e.target.files)}
        />
      </div>

      {notice && (
        <div className="mx-3 mb-2 px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-xs text-zinc-300">
          {notice}
        </div>
      )}

      {/* Character list */}
      <div className="flex-1 overflow-y-auto">
        {characters.length === 0 && (
          <div className="text-center text-zinc-600 text-sm mt-8 px-4">
            還沒有角色。
            <br />
            建一個，或匯入現成的 ST 角色卡！
          </div>
        )}
        {characters.map((c) => (
          <div
            key={c.id}
            onClick={() => setEditing(c)}
            className="group px-3 py-2.5 mx-2 mb-1 rounded-lg cursor-pointer transition-colors text-zinc-300 hover:bg-zinc-800"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
                {c.avatar?.startsWith('data:') ? (
                  <img src={c.avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xl">{c.avatar || '🎭'}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{c.name}</div>
                <div className="text-xs text-zinc-600 truncate">
                  {c.description.slice(0, 40)}
                </div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(c);
                }}
                className="opacity-60 lg:opacity-0 lg:group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-opacity px-1"
                title="刪除角色"
              >
                🗑
              </button>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onStartChat(c.id);
              }}
              className="mt-2 w-full px-3 py-1.5 bg-zinc-800 hover:bg-violet-600/30 border border-zinc-700 hover:border-violet-500 rounded-lg text-xs text-zinc-300 hover:text-violet-200 transition-colors"
            >
              💬 開始對話
            </button>
          </div>
        ))}
      </div>

      {/* Editor modal */}
      {editing && (
        <CharacterEditor
          character={editing === 'new' ? undefined : editing}
          onSave={(data) => {
            if (editing === 'new') {
              addCharacter(data);
            } else {
              updateCharacter(editing.id, data);
            }
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      </>
      )}
    </div>
  );
}
