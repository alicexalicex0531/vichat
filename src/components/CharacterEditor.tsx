import { useState, useRef } from 'react';
import type { CharacterCard } from '../types';
import { fileToDataUrl, downscaleImage } from '../utils/characterCard';

interface Props {
  character?: CharacterCard; // undefined = 新增模式
  onSave: (data: Omit<CharacterCard, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onClose: () => void;
}

export default function CharacterEditor({ character, onSave, onClose }: Props) {
  const [name, setName] = useState(character?.name || '');
  const [avatar, setAvatar] = useState(character?.avatar || '');
  const [description, setDescription] = useState(character?.description || '');
  const [firstMessage, setFirstMessage] = useState(character?.firstMessage || '');
  const [exampleDialogs, setExampleDialogs] = useState(character?.exampleDialogs || '');
  const [error, setError] = useState<string | null>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const small = await downscaleImage(dataUrl, 256);
      setAvatar(small);
    } catch {
      setError('頭像圖片處理失敗');
    }
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError('角色名字不能是空的！');
      return;
    }
    if (!description.trim()) {
      setError('角色設定不能是空的，AI 需要知道要扮演什麼！');
      return;
    }
    onSave({
      name: name.trim(),
      avatar: avatar.trim() || undefined,
      description: description.trim(),
      firstMessage: firstMessage.trim() || undefined,
      exampleDialogs: exampleDialogs.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4">
        <h3 className="text-lg font-semibold text-zinc-100">
          {character ? '✏️ 編輯角色' : '🎭 新增角色'}
        </h3>

        {/* Avatar */}
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
            {avatar.startsWith('data:') ? (
              <img src={avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-3xl">{avatar || '🎭'}</span>
            )}
          </div>
          <div className="flex-1 space-y-1.5">
            <input
              type="text"
              value={avatar.startsWith('data:') ? '' : avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="貼一個 emoji 當頭像（例如 🐱）"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-violet-500"
            />
            <div className="flex gap-2">
              <button
                onClick={() => avatarFileRef.current?.click()}
                className="text-xs px-2 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded transition-colors text-zinc-300"
              >
                🖼 上傳圖片
              </button>
              {avatar && (
                <button
                  onClick={() => setAvatar('')}
                  className="text-xs px-2 py-1 text-zinc-500 hover:text-red-400 transition-colors"
                >
                  清除
                </button>
              )}
            </div>
            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleAvatarUpload(e.target.files)}
            />
          </div>
        </div>

        {/* Name */}
        <div>
          <label className="text-sm text-zinc-400">名字 *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="角色的名字"
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Description */}
        <div>
          <label className="text-sm text-zinc-400">角色設定 *（個性、背景、說話方式）</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={'例如：\n你是一隻高傲但內心柔軟的黑貓，說話帶著「喵」的口癖，喜歡吐槽但會偷偷關心人。'}
            rows={6}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600 text-sm"
          />
        </div>

        {/* First message */}
        <div>
          <label className="text-sm text-zinc-400">開場白（選填 — 開新對話時角色先說這句）</label>
          <textarea
            value={firstMessage}
            onChange={(e) => setFirstMessage(e.target.value)}
            placeholder="哼，又是你喵？…想聊什麼，本喵勉強聽聽。"
            rows={3}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600 text-sm"
          />
        </div>

        {/* Example dialogs */}
        <div>
          <label className="text-sm text-zinc-400">對話範例（選填 — 讓 AI 模仿語氣）</label>
          <textarea
            value={exampleDialogs}
            onChange={(e) => setExampleDialogs(e.target.value)}
            placeholder={'使用者：今天好累喔\n角色：累就趴下喵。本喵可以勉強讓你摸摸尾巴，就一下。'}
            rows={4}
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600 text-sm"
          />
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
            {character ? '儲存' : '建立角色'}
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
