import { useNavigate } from 'react-router-dom';
import { useChatStore } from '../store/chatStore';

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '剛剛';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return '昨天';
  if (days < 30) return `${days} 天前`;
  return new Date(ts).toLocaleDateString('zh-TW');
}

interface Props {
  onClose?: () => void;
}

export default function Sidebar({ onClose }: Props) {
  const navigate = useNavigate();
  const { sessions, activeChatId, createSession, deleteSession, setActiveChat } =
    useChatStore();

  const handleNewChat = () => {
    const id = createSession();
    navigate(`/chat/${id}`);
    onClose?.();
  };

  const handleSelect = (id: string) => {
    setActiveChat(id);
    navigate(`/chat/${id}`);
    onClose?.();
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('確定要刪除這個對話嗎？')) {
      deleteSession(id);
      if (activeChatId === id) {
        navigate('/chat');
      }
    }
  };

  return (
    <div className="w-full h-full bg-zinc-900 flex flex-col">
      {/* New chat button */}
      <div className="p-3">
        <button
          onClick={handleNewChat}
          className="w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
        >
          ＋ 新對話
        </button>
      </div>

      {/* Chat list */}
      <div className="flex-1 overflow-y-auto">
        {sessions.map((session) => (
          <div
            key={session.id}
            onClick={() => handleSelect(session.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              handleDelete(e, session.id);
            }}
            className={`group px-3 py-2.5 mx-2 mb-1 rounded-lg cursor-pointer transition-colors ${
              session.id === activeChatId
                ? 'bg-zinc-700/60 text-zinc-100'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm truncate flex-1">{session.title}</span>
              <button
                onClick={(e) => handleDelete(e, session.id)}
                className="opacity-60 lg:opacity-0 lg:group-hover:opacity-100 text-zinc-500 hover:text-red-400 ml-2 transition-opacity"
              >
                🗑
              </button>
            </div>
            <div className="text-xs text-zinc-600 mt-0.5">
              {relativeTime(session.updatedAt)}
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}
