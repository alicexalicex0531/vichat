import { useState, useEffect, useRef, useMemo } from 'react';
import { fetchModels, type ModelInfo } from '../utils/openrouter';
import type { ApiProvider } from '../types';

interface Props {
  value: string;
  onChange: (model: string) => void;
  provider: ApiProvider;
}

function formatPrice(price?: string): string {
  if (!price) return '';
  const n = parseFloat(price) * 1_000_000;
  if (n === 0) return '免費';
  if (n < 0.01) return '<$0.01/M';
  return `$${n.toFixed(2)}/M`;
}

function formatContext(len?: number): string {
  if (!len) return '';
  if (len >= 1_000_000) return `${(len / 1_000_000).toFixed(1)}M`;
  return `${Math.round(len / 1000)}K`;
}

export default function ModelSelector({ value, onChange, provider }: Props) {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Refetch when provider changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setModels([]);

    fetchModels(provider)
      .then((data) => {
        if (!cancelled) {
          setModels(data);
          if (data.length === 0) {
            setError('此來源回傳空清單，請手動輸入模型 ID');
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setModels([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [provider.id, provider.baseUrl, provider.apiKey]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Focus search input when opening
  useEffect(() => {
    if (isOpen && searchInputRef.current && models.length > 0) {
      searchInputRef.current.focus();
    }
  }, [isOpen, models.length]);

  // If no models available, default to showing manual input
  useEffect(() => {
    if (!loading && models.length === 0 && error) {
      setShowCustom(true);
    }
  }, [loading, models.length, error]);

  const filtered = useMemo(() => {
    if (!search.trim()) return models;
    const terms = search.toLowerCase().split(/\s+/);
    return models.filter((m) => {
      const text = `${m.id} ${m.name}`.toLowerCase();
      return terms.every((t) => text.includes(t));
    });
  }, [models, search]);

  const selectedModel = models.find((m) => m.id === value);
  const displayName = selectedModel?.name || value.split('/').pop() || value || '(未選擇)';
  const noModelList = !loading && models.length === 0;

  const handleConfirmCustom = () => {
    if (customInput.trim()) {
      onChange(customInput.trim());
      setCustomInput('');
      setShowCustom(false);
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      {/* Selected model button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-zinc-800 text-zinc-100 border border-zinc-600 rounded-lg px-3 py-2.5 text-left flex items-center justify-between hover:border-zinc-500 transition-colors focus:outline-none focus:border-violet-500"
      >
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{displayName}</div>
          <div className="text-xs text-zinc-500 truncate">{value || '請選擇或輸入模型 ID'}</div>
        </div>
        <div className="flex items-center gap-2 ml-2 shrink-0">
          {selectedModel?.context_length && (
            <span className="text-xs text-zinc-500">
              {formatContext(selectedModel.context_length)}
            </span>
          )}
          <span className="text-zinc-500">{isOpen ? '▲' : '▼'}</span>
        </div>
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full bg-zinc-900 border border-zinc-600 rounded-lg shadow-2xl overflow-hidden">
          {/* Loading */}
          {loading && (
            <div className="px-3 py-4 text-center text-zinc-500 text-sm">
              載入「{provider.name}」的模型清單中...
            </div>
          )}

          {/* Error / no model list — manual input becomes primary */}
          {noModelList && (
            <div className="p-3 border-b border-zinc-700 bg-amber-900/10">
              <div className="text-xs text-amber-300 mb-2">
                ⚠️ 此 API 來源無法列出模型清單
              </div>
              <div className="text-xs text-zinc-400 mb-2">{error}</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="例如 claude-sonnet-4-5"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmCustom(); }}
                  className="flex-1 bg-zinc-800 text-zinc-100 border border-zinc-700 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:border-violet-500"
                  autoFocus
                />
                <button
                  onClick={handleConfirmCustom}
                  className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-md text-sm transition-colors"
                >
                  使用
                </button>
              </div>
            </div>
          )}

          {/* Search */}
          {!noModelList && !loading && (
            <div className="p-2 border-b border-zinc-700">
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋模型... (例如 claude, gpt, gemini)"
                className="w-full bg-zinc-800 text-zinc-100 border border-zinc-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:border-violet-500 placeholder-zinc-500"
              />
            </div>
          )}

          {/* Model list */}
          {!noModelList && (
            <div className="max-h-72 overflow-y-auto">
              {filtered.length === 0 && !loading && (
                <div className="px-3 py-4 text-center text-zinc-500 text-sm">
                  找不到符合的模型
                </div>
              )}
              {filtered.map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onChange(m.id);
                    setIsOpen(false);
                    setSearch('');
                  }}
                  className={`w-full text-left px-3 py-2.5 hover:bg-zinc-800 transition-colors border-b border-zinc-800/50 last:border-b-0 ${
                    m.id === value ? 'bg-violet-600/20 border-l-2 border-l-violet-500' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-200 truncate">{m.name}</span>
                    {m.context_length && (
                      <span className="text-xs text-zinc-500 ml-2 shrink-0">
                        {formatContext(m.context_length)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-xs text-zinc-500 truncate">{m.id}</span>
                    {m.pricing?.prompt && (
                      <span className="text-xs text-zinc-600 ml-2 shrink-0">
                        {formatPrice(m.pricing.prompt)}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Custom input toggle (only when model list is available) */}
          {!noModelList && !loading && (
            <div className="border-t border-zinc-700 p-2">
              {!showCustom ? (
                <button
                  onClick={() => setShowCustom(true)}
                  className="w-full text-left text-sm text-zinc-400 hover:text-zinc-200 px-2 py-1.5 rounded hover:bg-zinc-800 transition-colors"
                >
                  ✏️ 手動輸入模型 ID...
                </button>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="輸入模型 ID"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmCustom(); }}
                    className="flex-1 bg-zinc-800 text-zinc-100 border border-zinc-700 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:border-violet-500"
                    autoFocus
                  />
                  <button
                    onClick={handleConfirmCustom}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-md text-sm transition-colors"
                  >
                    確認
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
