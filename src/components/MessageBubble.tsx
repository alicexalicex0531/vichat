import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Message } from '../types';

interface Props {
  message: Message;
  onEdit?: (newText: string) => void;       // 有傳才顯示 ✏️
  onDelete?: () => void;                    // 有傳才顯示 🗑
  onRegenerate?: () => void;                // 有傳才顯示 🔄（最後一則才會傳）
  onSwitchVariant?: (index: number) => void; // 版本切換 ◀ ▶
  regenerating?: boolean;                   // 這一則正在重新生成中
}

// 動作列按鈕共用樣式：手機常駐淡顯示、桌機 hover 才出現
const ACTION_BTN =
  'px-1.5 py-1 text-xs text-zinc-500 hover:text-zinc-200 active:text-violet-400 transition-colors flex items-center gap-0.5 disabled:text-zinc-700';

export default function MessageBubble({
  message,
  onEdit,
  onDelete,
  onRegenerate,
  onSwitchVariant,
  regenerating,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const isUser = message.role === 'user';
  const content = typeof message.content === 'string'
    ? message.content
    : message.content
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('');

  const images = typeof message.content !== 'string'
    ? message.content.filter((c) => c.type === 'image_url')
    : [];

  const variants = message.variants;
  const variantIndex = message.variantIndex ?? (variants ? variants.length - 1 : 0);
  const hasVariants = !isUser && !!variants && variants.length > 1;

  const handleCopy = async () => {
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(content);
      } else {
        // Fallback for non-secure contexts (file://, http://)
        const textarea = document.createElement('textarea');
        textarea.value = content;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const startEditing = () => {
    setDraft(content);
    setEditing(true);
  };

  const saveEdit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== content) {
      onEdit?.(trimmed);
    }
    setEditing(false);
  };

  return (
    <div className={`group flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div
        className={`max-w-[80%] flex flex-col ${isUser ? 'items-end' : 'items-start'} ${
          editing ? 'w-full' : ''
        }`}
      >
        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser
              ? 'bg-violet-600 text-white'
              : 'bg-zinc-800 text-zinc-100 border border-zinc-700'
          } ${editing ? 'w-full' : ''} ${regenerating ? 'opacity-50' : ''}`}
        >
          {images.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {images.map((img, i) => (
                <img
                  key={i}
                  src={img.image_url?.url}
                  alt="uploaded"
                  className="max-w-[200px] max-h-[200px] rounded-lg object-cover"
                />
              ))}
            </div>
          )}

          {editing ? (
            <div className="w-full">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={Math.min(12, Math.max(3, draft.split('\n').length + 1))}
                autoFocus
                className="w-full bg-zinc-900 text-zinc-100 border border-violet-400 rounded-lg px-2 py-1.5 text-sm resize-y focus:outline-none"
              />
              <div className="flex gap-2 mt-1.5">
                <button
                  onClick={saveEdit}
                  className="px-3 py-1 bg-violet-500 hover:bg-violet-400 text-white rounded-md text-xs transition-colors"
                >
                  儲存
                </button>
                <button
                  onClick={() => setEditing(false)}
                  className="px-3 py-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-200 rounded-md text-xs transition-colors"
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div className="prose prose-invert prose-sm max-w-none break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
              <ReactMarkdown>{content}</ReactMarkdown>
            </div>
          )}

          {!isUser && message.model && !editing && (
            <div className="mt-2 text-xs text-zinc-500 text-right">
              {message.model}
            </div>
          )}
        </div>

        {/* 動作列：手機常駐淡顯示、桌機 hover 才出現 */}
        {!editing && (
          <div className="mt-1 flex items-center gap-0.5 opacity-70 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
            {regenerating ? (
              <span className="px-1.5 py-1 text-xs text-violet-400 animate-pulse">
                ⏳ 重新生成中...
              </span>
            ) : (
              <>
                {/* 版本切換（AI 回覆有多版本時） */}
                {hasVariants && (
                  <>
                    <button
                      onClick={() => onSwitchVariant?.(variantIndex - 1)}
                      disabled={variantIndex <= 0}
                      className={ACTION_BTN}
                      title="上一版"
                    >
                      ◀
                    </button>
                    <span className="text-[10px] text-zinc-500 px-0.5 whitespace-nowrap">
                      {variantIndex + 1}/{variants!.length}
                    </span>
                    <button
                      onClick={() => onSwitchVariant?.(variantIndex + 1)}
                      disabled={variantIndex >= variants!.length - 1}
                      className={ACTION_BTN}
                      title="下一版"
                    >
                      ▶
                    </button>
                  </>
                )}

                {onRegenerate && (
                  <button
                    onClick={onRegenerate}
                    className={ACTION_BTN}
                    title={isUser ? '讓 AI 接著回覆（不用重貼訊息）' : '重新生成這則回覆'}
                  >
                    <span>🔄</span>
                    <span>重跑</span>
                  </button>
                )}

                <button onClick={handleCopy} className={ACTION_BTN} title="複製內容">
                  {copied ? (
                    <>
                      <span>✓</span>
                      <span>已複製</span>
                    </>
                  ) : (
                    <>
                      <span>📋</span>
                      <span>複製</span>
                    </>
                  )}
                </button>

                {onEdit && (
                  <button onClick={startEditing} className={ACTION_BTN} title="編輯內容">
                    <span>✏️</span>
                    <span>編輯</span>
                  </button>
                )}

                {onDelete && (
                  <button
                    onClick={onDelete}
                    className="px-1.5 py-1 text-xs text-zinc-500 hover:text-red-400 active:text-red-400 transition-colors flex items-center gap-0.5"
                    title="刪除這則訊息"
                  >
                    <span>🗑</span>
                    <span>刪除</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
