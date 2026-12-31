import { useRef, useState } from 'react';
import { buildBackup, planRestore } from '../utils/backup';
import { exportTextFile } from '../utils/export';
import { setItems, settled } from '../utils/kv';
import { readSnapshot, saveSessions } from '../utils/storage';

function timestamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

export default function BackupPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const handleBackup = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await exportTextFile({
        filename: `ViChat-backup-${timestamp()}.json`,
        text: buildBackup(readSnapshot()),
        mime: 'application/json',
        title: 'ViChat 備份',
      });
      setMessage({ ok: true, text: '備份檔做好了！請確認它真的有存到雲端硬碟或資料夾裡。' });
    } catch {
      setMessage({ ok: false, text: '備份檔沒有存出去（可能是取消了分享），再按一次就好。' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const plan = planRestore(readSnapshot(), await file.text());
      if (!plan.summary) {
        setMessage({ ok: true, text: '備份裡的東西這裡都有了，沒有需要補的。' });
        return;
      }
      if (!confirm(`要從備份補回：${plan.summary}\n\n現有的資料不會被刪除。確定嗎？`)) return;
      saveSessions(plan.sessions);
      setItems(new Map(Object.entries(plan.items)));
      if (!(await settled())) throw new Error('空間不夠，沒有全部存進去。先不要關掉 App，騰出空間後再試一次。');
      alert(`還原完成！補回了：${plan.summary}`);
      window.location.reload(); // 讓畫面重新讀取補回來的資料
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : '還原失敗' });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="mb-5 pb-5 border-b border-zinc-800 text-sm">
      <p className="text-zinc-500 mb-3">
        把對話、角色、分身、世界書、記憶和設定存成一個檔案。換手機或不小心刪掉時，可以用它補回來。
        <br />
        <span className="text-amber-400">🔑 為了安全，備份不含 API 金鑰</span>，換新手機要重新貼一次。
      </p>
      <div className="flex gap-2">
        <button
          onClick={handleBackup}
          disabled={busy}
          className="flex-1 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 text-white rounded-lg transition-colors font-medium"
        >
          💾 一鍵備份
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex-1 px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors text-zinc-300"
        >
          📂 從備份還原
        </button>
      </div>
      {/* 不限制副檔名：有些手機的檔案管理員會把 .json 變成灰色不能選 */}
      <input ref={fileRef} type="file" className="hidden" onChange={(e) => handleRestore(e.target.files?.[0])} />
      {message && (
        <p className={`mt-3 ${message.ok ? 'text-green-400' : 'text-red-400'}`}>
          {message.ok ? '✅' : '⚠️'} {message.text}
        </p>
      )}
    </div>
  );
}
