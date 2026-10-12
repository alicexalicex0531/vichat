import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import ChatPage from './pages/ChatPage';
import SettingsPage from './pages/SettingsPage';
import ErrorBoundary from './components/ErrorBoundary';
import { useChatStore } from './store/chatStore';

// 最外層的防護罩：任何地方渲染出錯，都顯示這個說明畫面，而不是一片空白
function CrashScreen({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-700 rounded-2xl p-6 space-y-4">
        <h1 className="text-lg font-semibold">😵 畫面顯示出了點問題</h1>
        <p className="text-sm text-zinc-300">
          別擔心，<span className="text-violet-300">你的對話資料都還存在這台裝置裡</span>，
          只是畫面一時畫不出來。請不要清除 App 資料或移除 App。
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => window.location.reload()}
            className="flex-1 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
          >
            🔄 重新載入
          </button>
          <button
            onClick={() => {
              // 先離開目前開著的對話，不然回去又會畫到同一則出問題的內容
              useChatStore.getState().setActiveChat(null);
              window.location.hash = '#/chat';
              reset();
            }}
            className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors text-zinc-300"
          >
            回對話列表
          </button>
        </div>
        <pre className="text-xs text-zinc-500 bg-zinc-950 border border-zinc-800 rounded-lg p-2 whitespace-pre-wrap break-words">
          {error.message}
        </pre>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary fallback={(error, reset) => <CrashScreen error={error} reset={reset} />}>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/chat" replace />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/chat/:sessionId" element={<ChatPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </HashRouter>
    </ErrorBoundary>
  );
}
