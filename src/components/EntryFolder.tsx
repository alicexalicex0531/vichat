import type { ReactNode } from 'react';

interface Props {
  icon: string;
  title: string;
  subtitle?: string;
  total: number;
  enabledCount: number;
  open: boolean;
  onToggleOpen: () => void;
  onToggleAll: (enabled: boolean) => void;
  children: ReactNode;
}

/** 記憶庫 / 世界書共用的可收合資料夾，附整包開關 */
export default function EntryFolder({
  icon, title, subtitle, total, enabledCount, open, onToggleOpen, onToggleAll, children,
}: Props) {
  const anyOn = enabledCount > 0;
  return (
    <div className="mx-2 mb-2 border border-zinc-800 rounded-xl">
      <div className="flex items-center gap-2 pl-3">
        <input
          type="checkbox"
          checked={anyOn}
          ref={(el) => {
            if (el) el.indeterminate = anyOn && enabledCount < total;
          }}
          onChange={() => onToggleAll(!anyOn)}
          className="accent-violet-500 w-4 h-4 shrink-0 cursor-pointer"
          title={anyOn ? '整包關掉' : '整包打開'}
          aria-label={`${title} 總開關`}
        />
        <button
          onClick={onToggleOpen}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-2 py-2.5 pr-3 text-left"
        >
          <div className={`flex-1 min-w-0 ${anyOn ? 'text-zinc-200' : 'text-zinc-500'}`}>
            <div className="text-sm font-medium truncate">{icon} {title}</div>
            {subtitle && <div className="text-xs text-zinc-600 truncate mt-0.5">{subtitle}</div>}
          </div>
          <span className="text-xs text-zinc-500 shrink-0">
            {enabledCount < total ? `${enabledCount}/${total}` : total} 條
          </span>
          <span className="text-zinc-500 text-sm shrink-0">{open ? '▾' : '▸'}</span>
        </button>
      </div>
      {open && <div className="border-t border-zinc-800 pt-1">{children}</div>}
    </div>
  );
}
