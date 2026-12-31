import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { ChatSession } from '../types';

function getMessageText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('');
  }
  return '';
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleString('zh-TW', { hour12: false });
}

export function sessionToMarkdown(session: ChatSession): string {
  const lines: string[] = [];
  lines.push(`# ${session.title}`);
  lines.push('');
  lines.push(`> 建立時間：${formatTimestamp(session.createdAt)}`);
  lines.push(`> 最後更新：${formatTimestamp(session.updatedAt)}`);
  lines.push(`> 訊息數：${session.messages.length}`);
  lines.push('');
  lines.push('---');
  lines.push('');

  for (const msg of session.messages) {
    const text = getMessageText(msg.content);
    if (msg.role === 'user') {
      lines.push(`### 🙋 我 — ${formatTimestamp(msg.timestamp)}`);
    } else if (msg.role === 'assistant') {
      const modelTag = msg.model ? ` (${msg.model})` : '';
      lines.push(`### 🤖 AI${modelTag} — ${formatTimestamp(msg.timestamp)}`);
    } else {
      lines.push(`### ⚙️ 系統 — ${formatTimestamp(msg.timestamp)}`);
    }
    lines.push('');
    lines.push(text);
    lines.push('');
  }

  return lines.join('\n');
}

function getSafeFilename(title: string): string {
  return title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 50) || 'chat';
}

interface TextFile {
  filename: string;
  text: string;
  mime: string;
  title: string;
}

/** 寫成暫存檔，再開系統的分享選單讓使用者決定存哪裡 */
async function exportNative({ filename, text, title }: TextFile): Promise<void> {
  const result = await Filesystem.writeFile({
    path: filename,
    data: text,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  await Share.share({ title, text: title, url: result.uri, dialogTitle: title });
}

function exportBrowser({ filename, text, mime }: TextFile): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** 手機開分享選單、電腦直接下載。使用者在手機上取消分享時會丟錯。 */
export async function exportTextFile(file: TextFile): Promise<void> {
  if (Capacitor.isNativePlatform()) await exportNative(file);
  else exportBrowser(file);
}

export async function downloadMarkdown(session: ChatSession): Promise<void> {
  const file: TextFile = {
    filename: `${getSafeFilename(session.title)}.md`,
    text: sessionToMarkdown(session),
    mime: 'text/markdown',
    title: `匯出對話：${session.title}`,
  };
  try {
    await exportTextFile(file);
  } catch (err) {
    // If native share fails (e.g. user cancelled), silently ignore
    console.warn('Native export failed, falling back to browser download:', err);
    try {
      exportBrowser(file);
    } catch { /* ignore */ }
  }
}
