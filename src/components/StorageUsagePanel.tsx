import { formatSize, STORAGE_LIMIT, type StorageUsage } from '../utils/storageUsage';

export default function StorageUsagePanel({ usage }: { usage: StorageUsage }) {
  const { used, percent, parts, topSessions } = usage;
  const bar = percent >= 90 ? 'bg-red-500' : percent >= 70 ? 'bg-amber-500' : 'bg-violet-500';
  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="flex justify-between mb-1">
          <span className="text-zinc-300">已用約 {formatSize(used)}</span>
          <span className="text-zinc-500">上限約 {formatSize(STORAGE_LIMIT)}</span>
        </div>
        <div className="h-3 bg-zinc-800 rounded-full overflow-hidden">
          <div className={`h-full ${bar}`} style={{ width: `${Math.max(1, percent)}%` }} />
        </div>
        <p className={`text-xs mt-2 ${percent >= 70 ? 'text-amber-400' : 'text-zinc-500'}`}>
          {percent >= 70
            ? '⚠️ 快滿了！先「📥 匯出」重要對話，再刪掉有圖片的訊息或舊對話。'
            : '👍 空間還夠。這是 ViChat 自己的小抽屜，跟手機剩多少空間無關。'}
        </p>
      </div>

      <ul className="space-y-1">
        {parts.map((p) => (
          <li key={p.label} className="flex justify-between text-zinc-400">
            <span>{p.label}</span>
            <span className="font-mono text-zinc-500">{formatSize(p.size)}</span>
          </li>
        ))}
      </ul>

      {topSessions.length > 0 && (
        <div>
          <div className="text-zinc-500 text-xs mb-1">最佔位子的聊天窗</div>
          <ul className="space-y-1">
            {topSessions.map((s) => (
              <li key={s.id} className="flex justify-between gap-3 text-zinc-400">
                <span className="truncate">
                  {s.title}
                  {s.images > 0 && `（📷 ${s.images} 張）`}
                </span>
                <span className="font-mono text-zinc-500 shrink-0">{formatSize(s.size)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
