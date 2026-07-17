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

async function exportNative(session: ChatSession, md: string): Promise<void> {
  const filename = `${getSafeFilename(session.title)}.md`;

  // Write the file to the cache directory
  const result = await Filesystem.writeFile({
    path: filename,
    data: md,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });

  // Open the system share sheet so user can save/send anywhere
  await Share.share({
    title: session.title,
    text: `匯出對話：${session.title}`,
    url: result.uri,
    dialogTitle: '匯出對話',
  });
}

function exportBrowser(session: ChatSession, md: string): void {
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${getSafeFilename(session.title)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadMarkdown(session: ChatSession): Promise<void> {
  const md = sessionToMarkdown(session);

  if (Capacitor.isNativePlatform()) {
    try {
      await exportNative(session, md);
    } catch (err) {
      // If native share fails (e.g. user cancelled), silently ignore
      console.warn('Native export failed, falling back to browser download:', err);
      try {
        exportBrowser(session, md);
      } catch { /* ignore */ }
    }
  } else {
    exportBrowser(session, md);
  }
}
