import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../store/settingsStore';
import { clearModelsCache } from '../utils/openrouter';
import { getActiveProvider } from '../utils/storage';
import { httpFetch } from '../utils/httpFetch';
import { detectSafetyRoute, maxTokensParamName, type SafetyRoute } from '../utils/requestParams';
import { formatSize, readUsage, type StorageUsage } from '../utils/storageUsage';
import BackupPanel from '../components/BackupPanel';
import ModelSelector from '../components/ModelSelector';
import StorageUsagePanel from '../components/StorageUsagePanel';
import type { ApiProvider } from '../types';

export default function SettingsPage() {
  const navigate = useNavigate();
  const {
    settings,
    updateSettings,
    addProvider,
    removeProvider,
    updateProvider,
    setActiveProvider,
  } = useSettingsStore();
  const [saved, setSaved] = useState(false);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  useEffect(() => { readUsage().then(setUsage); }, []); // 進設定頁時算一次就夠
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());

  const activeProvider = getActiveProvider(settings);

  const handleSave = (partial: Parameters<typeof updateSettings>[0]) => {
    updateSettings(partial);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const toggleKeyVisibility = (providerId: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(providerId)) next.delete(providerId);
      else next.add(providerId);
      return next;
    });
  };

  const handleAddProvider = () => {
    const id = addProvider({
      name: '新來源（請改名）',
      baseUrl: '',
      apiKey: '',
    });
    setActiveProvider(id);
  };

  const handleDeleteProvider = (id: string, name: string) => {
    if (settings.providers.length <= 1) {
      alert('至少要保留一個 API 來源');
      return;
    }
    if (confirm(`確定刪除「${name}」這個 API 來源？這只會刪掉設定，OpenRouter 那邊的 Key 還是有效。`)) {
      removeProvider(id);
      clearModelsCache(id);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    const key = activeProvider.apiKey.trim();
    const url = `${activeProvider.baseUrl.replace(/\/$/, '')}/chat/completions`;
    try {
      const res = await httpFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${key}`,
          'HTTP-Referer': 'https://vi-chat-local',
          'X-Title': 'ViChat',
        },
        body: JSON.stringify({
          model: settings.selectedModel,
          messages: [{ role: 'user', content: 'Hi' }],
          max_tokens: 16,
        }),
      });
      const data = await res.json() as { choices?: Array<{ message?: { content?: string } }>; error?: unknown };
      if (res.ok) {
        setTestResult(`✅ 連線成功！\n來源：${activeProvider.name}\n模型回覆：${data.choices?.[0]?.message?.content || '(空)'}`);
      } else {
        setTestResult(`❌ 錯誤 ${res.status}\n來源：${activeProvider.name}\n${JSON.stringify(data.error || data, null, 2)}\n\nKey 前 10 字元：${key.slice(0, 10)}...\nKey 長度：${key.length}`);
      }
    } catch (err) {
      setTestResult(`❌ 網路錯誤：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Header */}
      <div className="border-b border-zinc-800 px-6 py-4 flex items-center gap-4">
        <button
          onClick={() => navigate(-1)}
          className="text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          ← 返回
        </button>
        <h1 className="text-xl font-semibold">設定</h1>
        {saved && (
          <span className="text-green-400 text-sm ml-auto">已儲存 ✓</span>
        )}
      </div>

      <div className="max-w-2xl mx-auto p-6 space-y-3">
        {/* API Providers */}
        <Section icon="🔑" title="API 來源" defaultOpen>
          <p className="text-sm text-zinc-500 mb-3">
            管理你的 API 提供者（OpenRouter、Pioneer 等）。可同時存放多組，隨時切換。
            <br />
            <span className="text-violet-300">⚡ 目前使用中：</span>
            <span className="font-medium text-zinc-200">{activeProvider.name}</span>
          </p>

          <div className="space-y-3">
            {settings.providers.map((p) => (
              <ProviderCard
                key={p.id}
                provider={p}
                isActive={p.id === settings.activeProviderId}
                isOnlyOne={settings.providers.length === 1}
                showKey={revealedKeys.has(p.id)}
                onSetActive={() => setActiveProvider(p.id)}
                onUpdate={(partial) => updateProvider(p.id, partial)}
                onDelete={() => handleDeleteProvider(p.id, p.name)}
                onToggleKey={() => toggleKeyVisibility(p.id)}
              />
            ))}
          </div>

          <button
            onClick={handleAddProvider}
            className="mt-3 w-full px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-dashed border-zinc-600 hover:border-violet-500 rounded-lg text-sm text-zinc-300 transition-colors"
          >
            ＋ 新增 API 來源
          </button>

          <div className="mt-4">
            <button
              onClick={handleTestConnection}
              disabled={testing || !activeProvider.apiKey.trim()}
              className="px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white rounded-lg transition-colors text-sm"
            >
              {testing ? '測試中...' : `🔌 測試「${activeProvider.name}」連線`}
            </button>
            {testResult && (
              <pre className={`mt-2 p-3 rounded-lg text-sm whitespace-pre-wrap ${
                testResult.startsWith('✅')
                  ? 'bg-green-900/30 border border-green-700 text-green-300'
                  : 'bg-red-900/30 border border-red-700 text-red-300'
              }`}>
                {testResult}
              </pre>
            )}
          </div>
        </Section>

        {/* Model */}
        <Section icon="🤖" title="模型選擇" defaultOpen>
          <p className="text-sm text-zinc-500 mb-3">
            來源「{activeProvider.name}」的可用模型。若清單載不出來，可手動輸入模型 ID。
          </p>
          <ModelSelector
            value={settings.selectedModel}
            onChange={(model) => handleSave({ selectedModel: model })}
            provider={activeProvider}
          />
        </Section>

        {/* Context Window */}
        <Section icon="📏" title="歷史紀錄範圍">
          <p className="text-sm text-zinc-500 mb-3">
            AI 能讀到多少過去的對話。可以用「訊息條數」或「token 數」來限制。
          </p>

          {/* Mode toggle */}
          <div className="flex gap-2 mb-3">
            <button
              onClick={() => handleSave({ contextMode: 'messages' })}
              className={`flex-1 px-3 py-2 rounded-lg text-sm transition-colors ${
                settings.contextMode === 'messages'
                  ? 'bg-violet-600 text-white'
                  : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}
            >
              📨 按訊息數
            </button>
            <button
              onClick={() => handleSave({ contextMode: 'tokens' })}
              className={`flex-1 px-3 py-2 rounded-lg text-sm transition-colors ${
                settings.contextMode === 'tokens'
                  ? 'bg-violet-600 text-white'
                  : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
              }`}
            >
              🔢 按 Token 數
            </button>
          </div>

          {settings.contextMode === 'messages' ? (
            <div>
              <p className="text-xs text-zinc-500 mb-2">
                AI 會讀最近 {settings.contextSize} 條訊息。10 條大約是 5 個來回。
              </p>
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={settings.contextSize}
                  onChange={(e) => handleSave({ contextSize: parseInt(e.target.value) })}
                  className="flex-1 accent-violet-500"
                />
                <span className="text-xl font-mono w-12 text-center">{settings.contextSize}</span>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-xs text-zinc-500 mb-2">
                AI 會讀「總 token 數不超過此上限」的最近訊息。token 是估算值（中文 1 字 ≈ 1.5 token、英文 4 字 ≈ 1 token）。
              </p>
              <div className="flex items-center gap-4">
                <input
                  type="number"
                  min={500}
                  max={200000}
                  step={500}
                  value={settings.contextTokens}
                  onChange={(e) => {
                    const v = parseInt(e.target.value);
                    if (!isNaN(v) && v >= 100) handleSave({ contextTokens: v });
                  }}
                  className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 font-mono"
                />
                <span className="text-sm text-zinc-500 whitespace-nowrap">tokens</span>
              </div>
              <div className="flex gap-2 mt-2 flex-wrap">
                {[2000, 4000, 8000, 16000, 32000].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => handleSave({ contextTokens: preset })}
                    className={`text-xs px-2 py-1 rounded transition-colors ${
                      settings.contextTokens === preset
                        ? 'bg-violet-600/30 text-violet-200 border border-violet-500'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border border-zinc-700'
                    }`}
                  >
                    {preset >= 1000 ? `${preset / 1000}K` : preset}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Section>

        {/* Thinking Mode */}
        {/* Injection budgets */}
        <Section icon="📚" title="世界書 / 記憶注入上限">
          <p className="text-sm text-zinc-500 mb-4">
            每輪對話最多塞多少「世界書設定」和「記憶」給 AI。
            超過上限時，<span className="text-zinc-300">相關度較低</span>的條目會被略過
            （常駐 📌 條目永遠保留，不會被砍）。
            <br />
            <span className="text-zinc-600">
              條目變多時這個設定能避免某一輪突然塞爆、費用暴衝。
            </span>
          </p>

          <BudgetSlider
            label="📖 世界書上限"
            value={settings.worldBookBudget}
            onChange={(v) => handleSave({ worldBookBudget: v })}
          />
          <div className="h-4" />
          <BudgetSlider
            label="🧠 記憶庫上限"
            value={settings.memoryBudget}
            onChange={(v) => handleSave({ memoryBudget: v })}
          />
        </Section>

        <Section icon="💭" title="思考模式">
          <p className="text-sm text-zinc-500 mb-3">
            控制模型的「思考」行為（例如 Gemini 2.5 / Claude extended thinking）。
            遇到回應被截斷時，試試「🙈 隱藏思考」最有效。
          </p>
          <div className="grid grid-cols-2 gap-2">
            {([
              { value: 'auto', label: '🎲 自動', desc: '讓模型自己決定（預設行為）' },
              { value: 'on', label: '✅ 強制開啟', desc: '要求模型思考（effort: medium）' },
              { value: 'off', label: '🚫 強制關閉', desc: '完全關閉思考（部分模型不允許）' },
              { value: 'hidden', label: '🙈 隱藏思考', desc: '思考但不顯示，避免截斷' },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleSave({ thinkingMode: opt.value })}
                className={`px-3 py-2.5 rounded-lg text-sm transition-colors text-left ${
                  settings.thinkingMode === opt.value
                    ? 'bg-violet-600 text-white'
                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                }`}
              >
                <div className="font-medium">{opt.label}</div>
                <div className={`text-xs mt-0.5 ${
                  settings.thinkingMode === opt.value ? 'text-violet-200' : 'text-zinc-500'
                }`}>
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs text-zinc-600 mt-2">
            💡 對應 OpenRouter 的 <code className="text-zinc-400">reasoning</code> 參數。
            其他 provider（Pioneer 等）可能會忽略此設定。
          </p>
        </Section>

        {/* Max output tokens */}
        <Section icon="✂️" title="每次回覆的長度上限（Max Tokens）">
          <p className="text-sm text-zinc-500 mb-3">
            AI 每一則回覆最多能寫多少 token。
            <span className="text-zinc-300">「不限制」</span>就是不送這個參數，交給模型自己決定（原本的行為）。
            <br />
            <span className="text-zinc-600">
              有些新模型一定要帶這個參數才肯回覆，遇到那種錯誤時再設一個數字就好。
              中文 1 字 ≈ 1.5 token，所以 2000 token 大約 1300 字。
            </span>
          </p>
          <div className="flex items-center gap-4">
            <input
              type="number"
              min={0}
              max={200000}
              step={256}
              value={settings.maxOutputTokens || ''}
              placeholder="不限制"
              onChange={(e) => {
                const v = parseInt(e.target.value);
                handleSave({ maxOutputTokens: isNaN(v) || v < 0 ? 0 : v });
              }}
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 focus:outline-none focus:border-violet-500 font-mono placeholder-zinc-600"
            />
            <span className="text-sm text-zinc-500 whitespace-nowrap">tokens</span>
          </div>
          <div className="flex gap-2 mt-2 flex-wrap">
            {[0, 1024, 2048, 4096, 8192, 16384].map((preset) => (
              <button
                key={preset}
                onClick={() => handleSave({ maxOutputTokens: preset })}
                className={`text-xs px-2 py-1 rounded transition-colors ${
                  (settings.maxOutputTokens || 0) === preset
                    ? 'bg-violet-600/30 text-violet-200 border border-violet-500'
                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border border-zinc-700'
                }`}
              >
                {preset === 0 ? '不限制' : `${preset / 1024}K`}
              </button>
            ))}
          </div>
          <p className="text-xs text-zinc-600 mt-2">
            💡 會自動用目前來源認得的名字送出：
            {maxTokensParamName(activeProvider) === 'max_completion_tokens' ? (
              <> OpenAI 官方 → <code className="text-zinc-400">max_completion_tokens</code></>
            ) : (
              <> 「{activeProvider.name}」→ <code className="text-zinc-400">max_tokens</code></>
            )}
            。思考型模型的「思考」也會吃這個額度，設太小可能被截斷。
          </p>
        </Section>

        {/* Google safety filter */}
        <Section icon="🛡️" title="Google Gemini 安全過濾">
          <p className="text-sm text-zinc-500 mb-3">
            寫小說劇情（打鬥、勒脖子之類）時，Gemini 常被 Google 的安全過濾擋下來。
            這裡可以把「騷擾 / 仇恨 / 色情 / 危險內容」四類的門檻一起調鬆。
          </p>
          <div className="grid grid-cols-2 gap-2">
            {([
              { value: 'default', label: '🎲 預設', desc: '不送設定，用 Google 自己的門檻' },
              { value: 'high', label: '🟡 只擋高風險', desc: 'BLOCK_ONLY_HIGH' },
              { value: 'none', label: '🟢 不擋', desc: 'BLOCK_NONE（部分帳號不允許）' },
              { value: 'off', label: '⚪ 完全關閉', desc: 'OFF（新版 Gemini 才支援）' },
            ] as const).map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleSave({ googleSafety: opt.value })}
                className={`px-3 py-2.5 rounded-lg text-sm transition-colors text-left ${
                  (settings.googleSafety ?? 'default') === opt.value
                    ? 'bg-violet-600 text-white'
                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                }`}
              >
                <div className="font-medium">{opt.label}</div>
                <div className={`text-xs mt-0.5 ${
                  (settings.googleSafety ?? 'default') === opt.value ? 'text-violet-200' : 'text-zinc-500'
                }`}>
                  {opt.desc}
                </div>
              </button>
            ))}
          </div>
          <SafetyRouteNote route={detectSafetyRoute(activeProvider, settings.selectedModel)} providerName={activeProvider.name} />
        </Section>

        {/* System Prompt */}
        <Section icon="👤" title="我的自我介紹（System Prompt）">
          <p className="text-sm text-zinc-500 mb-3">
            每次對話開始時，這段文字會先傳給 AI，讓 AI 知道你是誰
          </p>
          <textarea
            value={settings.systemPrompt}
            onChange={(e) => handleSave({ systemPrompt: e.target.value })}
            placeholder="你是一個正在與 AI 聊天的使用者。請用繁體中文回答。"
            rows={4}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600"
          />
        </Section>

        {/* Global Memory */}
        <Section icon="🧠" title="永久記憶（關於你）">
          <p className="text-sm text-zinc-500 mb-3">
            「一般對話」中 AI 每次都會讀到這段內容，永遠不會忘記。適合放關於你的固定資訊。
            <br />
            <span className="text-zinc-600">
              ※ 角色扮演對話不會讀這裡 — 會改用角色分頁裡的「👤 我的分身」。
            </span>
          </p>
          <div className="text-xs text-zinc-600 mb-2">
            💡 範例：
          </div>
          <pre className="text-xs text-zinc-500 bg-zinc-900/50 border border-zinc-800 rounded-md p-2 mb-3 whitespace-pre-wrap">
{`• 我叫 Vi，是個前端工程師
• 喜歡喝拿鐵、養了一隻黑貓
• 偏好簡潔有重點的回答
• 不喜歡被叫「親愛的」之類的稱呼`}
          </pre>
          <textarea
            value={settings.globalMemory}
            onChange={(e) => handleSave({ globalMemory: e.target.value })}
            placeholder="關於你的事，AI 永遠會記得..."
            rows={6}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600"
          />
        </Section>

        {/* Backup + storage usage */}
        <Section icon="💾" title={`備份與儲存空間${usage ? `（已用 ${formatSize(usage.used)}）` : ''}`}>
          <BackupPanel />
          {usage && <StorageUsagePanel usage={usage} />}
        </Section>

        {/* Provider-specific quick links */}
        {activeProvider.baseUrl.includes('openrouter.ai') && (
          <Section icon="🌐" title="OpenRouter 快捷連結">
            <div className="flex flex-wrap gap-3">
              <a href="https://openrouter.ai/activity" target="_blank" rel="noopener noreferrer"
                className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg text-sm text-zinc-300 hover:text-zinc-100 transition-colors">
                💰 查看用量與帳單
              </a>
              <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer"
                className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg text-sm text-zinc-300 hover:text-zinc-100 transition-colors">
                🔑 管理 API Keys
              </a>
              <a href="https://openrouter.ai/models" target="_blank" rel="noopener noreferrer"
                className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg text-sm text-zinc-300 hover:text-zinc-100 transition-colors">
                🤖 瀏覽所有模型
              </a>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

// 告訴使用者：以「目前的來源 + 模型」來說，安全設定到底會不會送出去
function SafetyRouteNote({ route, providerName }: { route: SafetyRoute; providerName: string }) {
  const text: Record<SafetyRoute, { tone: string; msg: ReactNode }> = {
    vertex: {
      tone: 'text-green-400',
      msg: <>✅ 目前來源是 Vertex AI，會照這裡的設定送出。</>,
    },
    openrouter: {
      tone: 'text-green-400',
      msg: (
        <>
          ✅ 目前是 OpenRouter 上的 Gemini 模型，會一起送出設定。
          <span className="text-zinc-500">（OpenRouter 沒有正式寫進文件，若沒效果可能是它沒轉交給 Google）</span>
        </>
      ),
    },
    'gemini-api': {
      tone: 'text-amber-400',
      msg: (
        <>
          ⚠️ Google AI Studio 的通用格式端點目前不接受安全設定（送了會整個被拒絕），
          所以這個來源不會送出。
        </>
      ),
    },
    none: {
      tone: 'text-zinc-500',
      msg: (
        <>
          💤 目前來源「{providerName}」＋這個模型用不到這個設定（只對 Vertex AI，
          或 OpenRouter 上 <code className="text-zinc-400">google/</code> 開頭的模型有作用）。
        </>
      ),
    },
  };
  const t = text[route];
  return (
    <p className={`text-xs mt-3 ${t.tone}`}>
      {t.msg}
      <br />
      <span className="text-zinc-600">
        ※ Google 有少數「完全禁止」的類別不管怎麼調都會擋，這個設定只能放寬可調整的那四類。
      </span>
    </p>
  );
}

function BudgetSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-sm text-zinc-400">{label}</label>
        <span className="text-sm font-mono text-zinc-300">{value} tokens</span>
      </div>
      <input
        type="range"
        min={200}
        max={4000}
        step={100}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="w-full accent-violet-500"
      />
      <div className="flex justify-between text-[10px] text-zinc-600 mt-0.5">
        <span>200（很省）</span>
        <span>4000（很寬鬆）</span>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  defaultOpen = false,
  children,
}: {
  icon: string;
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border border-zinc-800 rounded-xl">
      <button
        onClick={() => setOpen(!open)}
        className={`w-full flex items-center justify-between px-4 py-3 bg-zinc-900/60 hover:bg-zinc-900 transition-colors text-left ${
          open ? 'rounded-t-xl' : 'rounded-xl'
        }`}
      >
        <span className="font-medium text-zinc-200">
          {icon} {title}
        </span>
        <span className="text-zinc-500 text-sm">{open ? '▾' : '▸'}</span>
      </button>
      {open && <div className="p-4">{children}</div>}
    </section>
  );
}

interface ProviderCardProps {
  provider: ApiProvider;
  isActive: boolean;
  isOnlyOne: boolean;
  showKey: boolean;
  onSetActive: () => void;
  onUpdate: (partial: Partial<Omit<ApiProvider, 'id'>>) => void;
  onDelete: () => void;
  onToggleKey: () => void;
}

function ProviderCard({
  provider,
  isActive,
  isOnlyOne,
  showKey,
  onSetActive,
  onUpdate,
  onDelete,
  onToggleKey,
}: ProviderCardProps) {
  return (
    <div className={`rounded-lg border p-3 space-y-2 transition-colors ${
      isActive
        ? 'border-violet-500 bg-violet-900/10'
        : 'border-zinc-700 bg-zinc-900/40'
    }`}>
      {/* Top row: radio + name + delete */}
      <div className="flex items-center gap-2">
        <input
          type="radio"
          checked={isActive}
          onChange={onSetActive}
          className="accent-violet-500 w-4 h-4 cursor-pointer"
          title="設為使用中"
        />
        <input
          type="text"
          value={provider.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          placeholder="名稱"
          className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-sm font-medium focus:outline-none focus:border-violet-500"
        />
        {!isOnlyOne && (
          <button
            onClick={onDelete}
            className="text-zinc-500 hover:text-red-400 transition-colors text-sm px-2"
            title="刪除此來源"
          >
            🗑
          </button>
        )}
      </div>

      {/* Base URL */}
      <div>
        <label className="text-xs text-zinc-500">Base URL</label>
        <input
          type="text"
          value={provider.baseUrl}
          onChange={(e) => onUpdate({ baseUrl: e.target.value })}
          placeholder="https://api.openrouter.ai/v1 之類的"
          className={`w-full bg-zinc-800 border rounded px-2 py-1 text-sm font-mono focus:outline-none focus:border-violet-500 ${
            !provider.baseUrl.trim() || provider.baseUrl.includes('example.com')
              ? 'border-amber-500'
              : 'border-zinc-700'
          }`}
        />
        {(!provider.baseUrl.trim() || provider.baseUrl.includes('example.com')) && (
          <p className="text-xs text-amber-400 mt-1">
            ⚠️ 請填入真實的 API URL，例如：
            <br />
            • OpenRouter：<code className="text-zinc-300">https://openrouter.ai/api/v1</code>
            <br />
            • Pioneer：<code className="text-zinc-300">https://api.pioneer.ai/v1</code>
          </p>
        )}
      </div>

      {/* API Key */}
      <div>
        <label className="text-xs text-zinc-500">API Key</label>
        <div className="flex gap-2">
          <input
            type={showKey ? 'text' : 'password'}
            value={provider.apiKey}
            onChange={(e) => onUpdate({ apiKey: e.target.value })}
            placeholder="sk-..."
            className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-sm focus:outline-none focus:border-violet-500"
          />
          <button
            onClick={onToggleKey}
            className="px-3 py-1 bg-zinc-800 border border-zinc-700 rounded hover:bg-zinc-700 transition-colors text-xs"
          >
            {showKey ? '隱藏' : '顯示'}
          </button>
        </div>
      </div>
    </div>
  );
}
