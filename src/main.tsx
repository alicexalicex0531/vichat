import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initStorage } from './utils/kv';
import './index.css';

const root = createRoot(document.getElementById('root')!);

function StartupError({ error }: { error: unknown }) {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-700 rounded-2xl p-6 space-y-4">
        <h1 className="text-lg font-semibold">😵 資料一時打不開</h1>
        <p className="text-sm text-zinc-300">
          通常重新載入就好。請不要清除 App 資料或移除 App，不然對話會真的不見。
        </p>
        <button
          onClick={() => window.location.reload()}
          className="w-full px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg font-medium"
        >
          🔄 重新載入
        </button>
        <pre className="text-xs text-zinc-500 whitespace-pre-wrap break-words">{String(error)}</pre>
      </div>
    </div>
  );
}

// 各個 store 一被 import 就會讀資料，所以要先把倉庫打開，才能載入 App
initStorage()
  .then(() => import('./App'))
  .then(({ default: App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((error) => {
    console.error('[ViChat] 啟動失敗', error);
    root.render(<StartupError error={error} />);
  });
