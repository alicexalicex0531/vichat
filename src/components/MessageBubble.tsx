import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Message } from '../types';

interface Props {
  message: Message;
}

export default function MessageBubble({ message }: Props) {
  const [copied, setCopied] = useState(false);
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

  return (
    <div className={`group flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div className={`max-w-[80%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
        <div
          className={`rounded-2xl px-4 py-3 ${
            isUser
              ? 'bg-violet-600 text-white'
              : 'bg-zinc-800 text-zinc-100 border border-zinc-700'
          }`}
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

          <div className="prose prose-invert prose-sm max-w-none break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
            <ReactMarkdown>{content}</ReactMarkdown>
          </div>

          {!isUser && message.model && (
            <div className="mt-2 text-xs text-zinc-500 text-right">
              {message.model}
            </div>
          )}
        </div>

        {/* Copy button — always visible on mobile, hover-only on desktop */}
        <button
          onClick={handleCopy}
          className="mt-1 px-2 py-1 text-xs text-zinc-500 hover:text-zinc-200 active:text-violet-400 opacity-70 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity flex items-center gap-1"
          title="複製內容"
        >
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
      </div>
    </div>
  );
}
