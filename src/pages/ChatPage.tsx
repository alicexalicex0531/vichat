import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useChatStore } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import NavTabs, { type PanelTab } from '../components/NavTabs';
import CharactersPanel from '../components/CharactersPanel';
import WorldBookPanel from '../components/WorldBookPanel';
import MemoryPanel from '../components/MemoryPanel';
import StorageWarningBanner from '../components/StorageWarningBanner';
import { useCharacterStore } from '../store/characterStore';
import { fetchModels, type ModelInfo } from '../utils/openrouter';
import { getActiveProvider } from '../utils/storage';

export default function ChatPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { sessions, activeChatId, setActiveChat, createSession } = useChatStore();
  const { settings, updateSettings } = useSettingsStore();
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>('chats');
  const [showModelSwitch, setShowModelSwitch] = useState(false);
  const [pendingModel, setPendingModel] = useState('');
  const [modelList, setModelList] = useState<ModelInfo[]>([]);
  const activeProvider = getActiveProvider(settings);

  // Fetch models from current provider (refetch when provider changes)
  useEffect(() => {
    let cancelled = false;
    fetchModels(activeProvider)
      .then((data) => { if (!cancelled) setModelList(data); })
      .catch(() => { if (!cancelled) setModelList([]); });
    return () => { cancelled = true; };
  }, [activeProvider.id, activeProvider.baseUrl, activeProvider.apiKey]);

  // Sync URL param with store
  useEffect(() => {
    if (sessionId && sessionId !== activeChatId) {
      const exists = sessions.some((s) => s.id === sessionId);
      if (exists) {
        setActiveChat(sessionId);
      } else {
        navigate('/chat', { replace: true });
      }
    }
  }, [sessionId, activeChatId, sessions, setActiveChat, navigate]);

  const handleModelChange = (newModel: string) => {
    if (newModel === settings.selectedModel) return;

    const activeSession = sessions.find((s) => s.id === activeChatId);
    if (activeSession && activeSession.messages.length > 0) {
      setPendingModel(newModel);
      setShowModelSwitch(true);
    } else {
      updateSettings({ selectedModel: newModel });
    }
  };

  const handleModelSwitchContinue = () => {
    // Insert a divider message
    if (activeChatId) {
      const dividerMsg = {
        id: Date.now().toString(36) + 'divider',
        role: 'system' as const,
        content: `───── 已切換至 ${pendingModel.split('/').pop()} ─────`,
        timestamp: Date.now(),
      };
      useChatStore.getState().addMessage(activeChatId, dividerMsg);
    }
    updateSettings({ selectedModel: pendingModel });
    setShowModelSwitch(false);
  };

  const handleModelSwitchNewChat = () => {
    updateSettings({ selectedModel: pendingModel });
    const newId = createSession();
    navigate(`/chat/${newId}`);
    setShowModelSwitch(false);
  };

  const handleStartCharacterChat = (characterId: string) => {
    const character = useCharacterStore.getState().characters.find((c) => c.id === characterId);
    if (!character) return;

    const id = createSession({ characterId, title: character.name });
    if (character.firstMessage?.trim()) {
      useChatStore.getState().addMessage(id, {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        role: 'assistant',
        content: character.firstMessage.trim(),
        timestamp: Date.now(),
      });
    }
    setActiveTab('chats');
    setPanelOpen(false);
    navigate(`/chat/${id}`);
  };

  const renderPanel = () => {
    switch (activeTab) {
      case 'chats':
        return <Sidebar onClose={() => setPanelOpen(false)} />;
      case 'characters':
        return <CharactersPanel onStartChat={handleStartCharacterChat} />;
      case 'worldbook':
        return <WorldBookPanel />;
      case 'memory':
        return <MemoryPanel />;
    }
  };

  return (
    <div className="h-screen bg-zinc-950 text-zinc-100 flex overflow-hidden">
      {/* Desktop: icon rail + middle panel */}
      <div className="hidden lg:flex h-full shrink-0">
        <NavTabs active={activeTab} onChange={setActiveTab} orientation="vertical" />
        <div className="w-64 h-full border-r border-zinc-800">
          {renderPanel()}
        </div>
      </div>

      {/* Mobile: full-screen panel with bottom tab bar */}
      {panelOpen && (
        <div className="fixed inset-0 z-40 lg:hidden bg-zinc-950 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 shrink-0">
            <span className="font-medium text-zinc-200">ViChat</span>
            <button
              onClick={() => setPanelOpen(false)}
              className="text-zinc-400 hover:text-zinc-200 text-xl px-2"
            >
              ✕
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">{renderPanel()}</div>
          <NavTabs active={activeTab} onChange={setActiveTab} orientation="horizontal" />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <StorageWarningBanner />
        {/* Top bar for mobile */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-zinc-800">
          <button
            onClick={() => setPanelOpen(true)}
            className="text-zinc-400 hover:text-zinc-200 text-xl"
          >
            ☰
          </button>
          <span className="text-sm text-zinc-400 truncate flex-1">ViChat</span>
          <select
            value={settings.selectedModel}
            onChange={(e) => handleModelChange(e.target.value)}
            className="text-xs bg-zinc-800 text-zinc-400 border border-zinc-700 rounded px-2 py-1 max-w-[160px]"
          >
            {modelList.some((m) => m.id === settings.selectedModel) ? null : (
              <option value={settings.selectedModel}>
                {settings.selectedModel.split('/').pop()}
              </option>
            )}
            {modelList.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>

        <ChatWindow />
      </div>

      {/* Model switch dialog */}
      {showModelSwitch && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 max-w-md w-full space-y-4">
            <h3 className="text-lg font-semibold text-zinc-100">
              要怎麼繼續？
            </h3>
            <p className="text-sm text-zinc-400">
              即將從{' '}
              <span className="text-zinc-200">
                {settings.selectedModel.split('/').pop()}
              </span>{' '}
              切換到{' '}
              <span className="text-violet-400">
                {pendingModel.split('/').pop()}
              </span>
            </p>
            <div className="space-y-2">
              <button
                onClick={handleModelSwitchContinue}
                className="w-full px-4 py-3 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 rounded-xl text-left transition-colors"
              >
                <div className="font-medium">✅ 帶著歷史繼續</div>
                <div className="text-xs text-zinc-500 mt-1">
                  保留目前所有對話記錄，新模型會讀到前面的歷史
                </div>
              </button>
              <button
                onClick={handleModelSwitchNewChat}
                className="w-full px-4 py-3 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 rounded-xl text-left transition-colors"
              >
                <div className="font-medium">🆕 開新對話</div>
                <div className="text-xs text-zinc-500 mt-1">
                  以目前選擇的模型開一個全新的空白對話
                </div>
              </button>
            </div>
            <button
              onClick={() => setShowModelSwitch(false)}
              className="w-full text-center text-sm text-zinc-500 hover:text-zinc-300 mt-2"
            >
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
