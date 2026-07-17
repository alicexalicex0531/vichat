import { useNavigate } from 'react-router-dom';

export type PanelTab = 'chats' | 'characters' | 'worldbook' | 'memory';

const TABS: Array<{ id: PanelTab; icon: string; label: string }> = [
  { id: 'chats', icon: '💬', label: '對話' },
  { id: 'characters', icon: '🎭', label: '角色' },
  { id: 'worldbook', icon: '📖', label: '世界書' },
  { id: 'memory', icon: '🧠', label: '記憶庫' },
];

interface Props {
  active: PanelTab;
  onChange: (tab: PanelTab) => void;
  orientation: 'vertical' | 'horizontal';
}

export default function NavTabs({ active, onChange, orientation }: Props) {
  const navigate = useNavigate();
  const isVertical = orientation === 'vertical';

  const tabClass = (isActive: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 transition-colors ${
      isVertical ? 'w-full py-3' : 'flex-1 py-2'
    } ${
      isActive
        ? 'text-violet-400 ' + (isVertical ? 'bg-violet-600/10 border-l-2 border-violet-500' : 'bg-violet-600/10')
        : 'text-zinc-500 hover:text-zinc-300 ' + (isVertical ? 'border-l-2 border-transparent' : '')
    }`;

  const settingsButton = (
    <button
      onClick={() => navigate('/settings')}
      className={`flex flex-col items-center justify-center gap-0.5 text-zinc-500 hover:text-zinc-300 transition-colors ${
        isVertical ? 'w-full py-3 border-l-2 border-transparent' : 'flex-1 py-2'
      }`}
    >
      <span className="text-xl">⚙️</span>
      <span className="text-[10px]">設定</span>
    </button>
  );

  if (isVertical) {
    return (
      <div className="w-16 h-full bg-zinc-900 border-r border-zinc-800 flex flex-col items-center">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => onChange(t.id)} className={tabClass(active === t.id)}>
            <span className="text-xl">{t.icon}</span>
            <span className="text-[10px]">{t.label}</span>
          </button>
        ))}
        <div className="mt-auto w-full">{settingsButton}</div>
      </div>
    );
  }

  return (
    <div className="w-full bg-zinc-900 border-t border-zinc-800 flex items-stretch shrink-0">
      {TABS.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)} className={tabClass(active === t.id)}>
          <span className="text-xl">{t.icon}</span>
          <span className="text-[10px]">{t.label}</span>
        </button>
      ))}
      {settingsButton}
    </div>
  );
}
