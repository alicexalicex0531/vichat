import { useState, useRef } from 'react';
import type { UserPersona } from '../types';
import { fileToDataUrl, downscaleImage } from '../utils/characterCard';

interface Props {
  persona?: UserPersona; // undefined = 新增模式
  onSave: (data: Omit<UserPersona, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onClose: () => void;
}

export default function PersonaEditor({ persona, onSave, onClose }: Props) {
  const [name, setName] = useState(persona?.name || '');
  const [avatar, setAvatar] = useState(persona?.avatar || '');
  const [description, setDescription] = useState(persona?.description || '');
  const [error, setError] = useState<string | null>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      setAvatar(await downscaleImage(dataUrl, 256));
    } catch {
      setError('頭像圖片處理失敗');
    }
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError('分身的名字不能是空的！');
      return;
    }
    if (!description.trim()) {
      setError('人設不能是空的 — 至少寫一句這個分身是誰！');
      return;
    }
    onSave({
      name: name.trim(),
      avatar: avatar.trim() || undefined,
      description: description.trim(),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-4">
        <h3 className="text-lg font-semibold text-zinc-100">
          {persona ? '✏️ 編輯分身' : '👤 新增分身'}
        </h3>
        <p className="text-xs text-zinc-500">
          分身是你在角色扮演裡的「使用者角色」。角色扮演對話會用這個人設，不會讀設定頁的「關於你」。
        </p>

        {/* Avatar */}
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
            {avatar.startsWith('data:') ? (
              <img src={avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-3xl">{avatar || '👤'}</span>
            )}
          </div>
          <div className="flex-1 space-y-1.5">
            <input
              type="text"
              value={avatar.startsWith('data:') ? '' : avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="貼一個 emoji 當頭像（例如 🦊）"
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
            placeholder="這個分身的名字"
            className="w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Description */}
        <div>
          <label className="text-sm text-zinc-400">人設 *（這個分身是誰）</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={'例如：\n流浪的吟遊詩人，帶著一把舊魯特琴，喜歡收集各地的傳說故事。'}
            rows={5}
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
            {persona ? '儲存' : '建立分身'}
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
