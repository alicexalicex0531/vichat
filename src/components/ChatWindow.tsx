import { useState, useRef, useEffect, useCallback } from 'react';
import { useChatStore } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import { useCharacterStore } from '../store/characterStore';
import { usePersonaStore } from '../store/personaStore';
import { useWorldBookStore } from '../store/worldBookStore';
import { useMemoryStore } from '../store/memoryStore';
import {
  getTriggeredEntriesDetailed,
  getTriggeredMemoriesDetailed,
  selectWithinBudget,
} from '../utils/worldbook';
import { estimateTokens } from '../utils/tokens';
import { diaryOf, formatDate } from '../utils/entryGroups';
import { sendMessage, summarizeChat, extractMemories } from '../utils/openrouter';
import { downloadMarkdown } from '../utils/export';
import { fileToDataUrl } from '../utils/characterCard';
import { shrinkImage } from '../utils/imageResize';
import MessageBubble from './MessageBubble';
import ErrorBoundary from './ErrorBoundary';
import type { Message, MessageContent } from '../types';

interface FileAttachment {
  file: File;
  type: 'image' | 'document';
  preview?: string;
  extractedText?: string;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** 把每輪注入的結果印到 console，除錯時開 F12 就知道發生什麼事 */
function logInjection(
  label: string,
  sel: { included: Array<{ name: string; content: string }>; skipped: Array<{ name: string; content: string }>; usedTokens: number },
  triggeredCount: number,
) {
  if (triggeredCount === 0) return;
  console.debug(
    `[ViChat] ${label}注入 ${sel.included.length}/${triggeredCount} 條，${sel.usedTokens} tokens`,
  );
  if (sel.skipped.length > 0) {
    const list = sel.skipped
      .map((e) => `${e.name}(${estimateTokens(e.content)}t)`)
      .join('、');
    console.debug(`[ViChat] ${label}略過：${list}`);
  }
}

// 觸控裝置（手機/平板）沒有實體 Shift 鍵，Enter 應該換行、用送出鈕送出。
// 桌機（精細指標）維持 Enter 送出、Shift+Enter 換行。
function detectTouchDevice(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches;
}

export default function ChatWindow() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [isTouch] = useState(detectTouchDevice);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { sessions, activeChatId, addMessage, createSession, updateSessionTitle, updateSessionScenario, updateSessionSummary, clearSessionSummary, updateMessageContent, deleteMessage, addMessageVariant, switchMessageVariant } = useChatStore();
  const { settings } = useSettingsStore();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [openDiaryId, setOpenDiaryId] = useState<string | null>(null);
  const [memoryNotice, setMemoryNotice] = useState<string | null>(null);
  const [budgetNotice, setBudgetNotice] = useState<string | null>(null);
  const [showScenarioEditor, setShowScenarioEditor] = useState(false);
  const [scenarioDraft, setScenarioDraft] = useState('');

  const activeSession = sessions.find((s) => s.id === activeChatId);
  const { entries: memoryEntries, deleteEntry: deleteMemory } = useMemoryStore();
  const diary = activeSession ? diaryOf(memoryEntries, activeSession.id) : [];
  const { characters } = useCharacterStore();
  const activeCharacter = activeSession?.characterId
    ? characters.find((c) => c.id === activeSession.characterId)
    : undefined;
  const { personas, activePersonaId } = usePersonaStore();
  const activePersona = activeCharacter && activePersonaId
    ? personas.find((p) => p.id === activePersonaId)
    : undefined;

  const startEditingTitle = () => {
    if (activeSession) {
      setTitleDraft(activeSession.title);
      setIsEditingTitle(true);
    }
  };

  const saveTitle = () => {
    const trimmed = titleDraft.trim();
    if (activeSession && trimmed) {
      updateSessionTitle(activeSession.id, trimmed);
    }
    setIsEditingTitle(false);
  };

  const handleExport = () => {
    if (activeSession) {
      downloadMarkdown(activeSession);
    }
  };

  const openScenarioEditor = () => {
    if (!activeSession) return;
    setScenarioDraft(activeSession.scenarioPrompt || '');
    setShowScenarioEditor(true);
  };

  const saveScenario = () => {
    if (activeSession) {
      updateSessionScenario(activeSession.id, scenarioDraft);
    }
    setShowScenarioEditor(false);
  };

  const handleSummarize = async () => {
    if (!activeSession || summarizing) return;
    setSummarizing(true);
    setError(null);
    try {
      const latestSettings = useSettingsStore.getState().settings;
      // 用摘要前的 session 快照，讓摘要與記憶抽取讀同一段「新訊息」範圍
      const sessionSnapshot = activeSession;
      const { summary, upToMessageId } = await summarizeChat(sessionSnapshot, latestSettings);
      const memStore = useMemoryStore.getState();
      const saveToWindow = {
        enabled: true,
        source: 'auto' as const,
        sessionId: sessionSnapshot.id,
        characterId: sessionSnapshot.characterId,
      };

      // 舊版只有一份會被覆蓋的摘要：第一次寫日記前，先把它收進日記留底
      if (sessionSnapshot.summary && !sessionSnapshot.diaryStarted) {
        memStore.addEntry({
          ...saveToWindow,
          kind: 'diary',
          name: '之前的摘要',
          keywords: [],
          content: sessionSnapshot.summary,
          createdAt: sessionSnapshot.summaryUpdatedAt,
        });
      }
      updateSessionSummary(sessionSnapshot.id, summary, upToMessageId);
      setShowSummary(true);

      // 順便寫日記 + 抽取記憶（失敗不影響摘要）
      const extracted = await extractMemories(sessionSnapshot, latestSettings).catch(
        () => ({ diary: null, memories: [] }),
      );
      // AI 沒照格式給日記時，用剛產生的摘要代替 —— 每按一次一定留下一筆
      memStore.addEntry({
        ...saveToWindow,
        kind: 'diary',
        ...(extracted.diary ?? { name: '這次的摘要', keywords: [], content: summary }),
      });

      // 同一窗內同名的記憶不重複加（不同窗各記各的）
      const known = new Set(
        useMemoryStore.getState().entries
          .filter((e) => e.sessionId === sessionSnapshot.id && e.kind !== 'diary')
          .map((e) => e.name),
      );
      let added = 0;
      for (const m of extracted.memories) {
        if (known.has(m.name)) continue;
        known.add(m.name);
        memStore.addEntry({ ...saveToWindow, ...m });
        added++;
      }
      setMemoryNotice(
        `📅 日記多了一筆${added > 0 ? `，也記住了 ${added} 條記憶` : ''}（只有這一窗讀得到）`,
      );
      setTimeout(() => setMemoryNotice(null), 6000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '摘要失敗');
    } finally {
      setSummarizing(false);
    }
  };

  const handleClearSummary = () => {
    if (activeSession && confirm('確定要清除這個對話的總摘要嗎？AI 將不再記得舊對話的脈絡。（📅 日記會留著）')) {
      clearSessionSummary(activeSession.id);
      setShowSummary(false);
    }
  };

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeSession?.messages.length, scrollToBottom]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height =
        Math.min(textareaRef.current.scrollHeight, 150) + 'px';
    }
  }, [input]);

  const handleFileSelect = async (files: FileList | null) => {
    if (!files) return;

    for (const file of Array.from(files)) {
      if (file.type.startsWith('image/')) {
        // Basic vision check for known non-vision models
        const noVision = ['llama', 'mistral', 'deepseek', 'qwen'];
        if (noVision.some((k) => settings.selectedModel.toLowerCase().includes(k))) {
          setError('此模型可能不支援圖片辨識。建議改用 Claude 或 GPT-4o 等支援視覺的模型。');
        }
        try {
          const preview = await shrinkImage(await fileToDataUrl(file));
          setAttachments((prev) => [...prev, { file, type: 'image', preview }]);
        } catch {
          setError(`「${file.name}」這張圖片讀不出來，請換成 JPG 或 PNG 再試一次。`);
        }
      } else if (file.type === 'application/pdf') {
        try {
          const pdfjsLib = await import('pdfjs-dist');
          pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
          const arrayBuffer = await file.arrayBuffer();
          const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          let text = '';
          for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            text += content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ') + '\n';
          }
          setAttachments((prev) => [
            ...prev,
            { file, type: 'document', extractedText: text },
          ]);
        } catch {
          setError('PDF 讀取失敗');
        }
      } else if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
        const text = await file.text();
        setAttachments((prev) => [
          ...prev,
          { file, type: 'document', extractedText: text },
        ]);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFileSelect(e.dataTransfer.files);
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;
    if (loading) return;

    let sessionId = activeChatId;
    if (!sessionId) {
      sessionId = createSession();
    }

    // Build user message content
    let userContent: string | MessageContent[];
    const imageAttachments = attachments.filter((a) => a.type === 'image');
    const docAttachments = attachments.filter((a) => a.type === 'document');

    let textContent = trimmed;
    if (docAttachments.length > 0) {
      const docTexts = docAttachments
        .map((a) => a.extractedText)
        .join('\n\n');
      textContent = `${trimmed}\n\n---以下是附加文件內容---\n${docTexts}`;
    }

    if (imageAttachments.length > 0) {
      userContent = [
        ...imageAttachments.map((a) => ({
          type: 'image_url' as const,
          image_url: { url: a.preview! },
        })),
        { type: 'text' as const, text: textContent },
      ];
    } else {
      userContent = textContent;
    }

    const userMsg: Message = {
      id: generateId(),
      role: 'user',
      content: userContent,
      timestamp: Date.now(),
    };

    addMessage(sessionId, userMsg);
    setInput('');
    setAttachments([]);
    setError(null);
    setLoading(true);

    try {
      const currentSession = useChatStore.getState().sessions.find((s) => s.id === sessionId);
      const allMessages = currentSession ? [...currentSession.messages] : [userMsg];
      const { reply, model } = await requestReply(allMessages, currentSession);
      const assistantMsg: Message = {
        id: generateId(),
        role: 'assistant',
        content: reply,
        timestamp: Date.now(),
        model,
      };
      addMessage(sessionId, assistantMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : '發生未知錯誤');
    } finally {
      setLoading(false);
    }
  };

  // 共用的「呼叫 AI 取得回覆」邏輯（送出、重跑、補回覆都走這裡）
  const requestReply = async (
    history: Message[],
    session: typeof activeSession,
  ): Promise<{ reply: string; model: string }> => {
    const latestSettings = useSettingsStore.getState().settings;
    const currentCharacter = session?.characterId
      ? useCharacterStore.getState().characters.find((c) => c.id === session.characterId)
      : undefined;
    const personaState = usePersonaStore.getState();
    const currentPersona = currentCharacter && personaState.activePersonaId
      ? personaState.personas.find((p) => p.id === personaState.activePersonaId)
      : undefined;
    // 觸發（含命中資訊）→ 依相關度排序 → 套用 token 預算
    const worldHits = getTriggeredEntriesDetailed(
      useWorldBookStore.getState().entries,
      history,
      session?.characterId,
    );
    const memoryHits = getTriggeredMemoriesDetailed(
      useMemoryStore.getState().entries,
      history,
      session?.characterId,
      session?.id,
    );

    const world = selectWithinBudget(worldHits, latestSettings.worldBookBudget);
    const memory = selectWithinBudget(memoryHits, latestSettings.memoryBudget);

    logInjection('世界書', world, worldHits.length);
    logInjection('記憶', memory, memoryHits.length);

    const totalSkipped = world.skipped.length + memory.skipped.length;
    if (totalSkipped > 0) {
      setBudgetNotice(`⚠️ 本輪有 ${totalSkipped} 條設定/記憶因超過注入上限被略過`);
      setTimeout(() => setBudgetNotice(null), 6000);
    }

    const reply = await sendMessage(
      history,
      latestSettings,
      session,
      currentCharacter,
      currentPersona,
      world.included,
      memory.included,
    );
    return { reply, model: latestSettings.selectedModel };
  };

  // 重跑：對「最後一則 AI 回覆」產生新版本（保留舊版可切換）
  const handleRegenerate = async (messageId: string) => {
    if (!activeSession || loading || regeneratingId) return;
    const idx = activeSession.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    setRegeneratingId(messageId);
    setError(null);
    try {
      const history = activeSession.messages.slice(0, idx);
      const { reply, model } = await requestReply(history, activeSession);
      addMessageVariant(activeSession.id, messageId, reply, model);
    } catch (err) {
      setError(err instanceof Error ? err.message : '重新生成失敗');
    } finally {
      setRegeneratingId(null);
    }
  };

  // 補回覆：最後一則是使用者訊息（例如上次 API 失敗），讓 AI 直接接著回，不用重貼
  const handleRetryReply = async () => {
    if (!activeSession || loading || regeneratingId) return;
    setError(null);
    setLoading(true);
    try {
      const history = [...activeSession.messages];
      const { reply, model } = await requestReply(history, activeSession);
      const assistantMsg: Message = {
        id: generateId(),
        role: 'assistant',
        content: reply,
        timestamp: Date.now(),
        model,
      };
      addMessage(activeSession.id, assistantMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成回覆失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // 觸控裝置：Enter 一律換行（用送出鈕送出）
    if (isTouch) return;
    // 桌機：Enter 送出、Shift+Enter 換行
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!activeSession) {
    return (
      <div className="flex-1 flex items-center justify-center text-zinc-500">
        <div className="text-center">
          <div className="text-4xl mb-4">💬</div>
          <p className="text-lg">選擇一個對話或建立新對話</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex-1 flex flex-col min-h-0"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center gap-2">
        {activeCharacter && (
          <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden shrink-0">
            {activeCharacter.avatar?.startsWith('data:') ? (
              <img src={activeCharacter.avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-lg">{activeCharacter.avatar || '🎭'}</span>
            )}
          </div>
        )}
        {isEditingTitle ? (
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveTitle();
              if (e.key === 'Escape') setIsEditingTitle(false);
            }}
            autoFocus
            className="flex-1 bg-zinc-800 border border-violet-500 rounded-lg px-3 py-1 text-zinc-100 focus:outline-none"
          />
        ) : (
          <button
            onClick={startEditingTitle}
            className="flex items-center gap-1.5 flex-1 min-w-0 mr-4 cursor-pointer hover:text-violet-300 text-zinc-100 transition-colors group/title"
            title="點擊修改聊天室名稱"
          >
            <span className="font-medium truncate">{activeSession.title}</span>
            <span className="text-xs text-zinc-500 shrink-0 group-hover/title:text-violet-300 border border-zinc-700 rounded px-1 leading-none py-0.5">✎</span>
          </button>
        )}
        <button
          onClick={openScenarioEditor}
          className={`text-xs px-2 py-1 rounded transition-colors whitespace-nowrap ${
            activeSession.scenarioPrompt
              ? 'text-amber-300 hover:text-amber-100 hover:bg-amber-900/30'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          }`}
          title={activeSession.scenarioPrompt ? '已設定劇本，點擊編輯' : '設定這一窗的劇本走向（懸疑/愛情/復仇…）'}
        >
          🎬 劇本
        </button>
        <button
          onClick={handleSummarize}
          disabled={activeSession.messages.length === 0 || summarizing}
          className={`text-xs px-2 py-1 rounded transition-colors whitespace-nowrap ${
            activeSession.summary
              ? 'text-violet-300 hover:text-violet-100 hover:bg-violet-900/30'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
          } disabled:text-zinc-700 disabled:hover:bg-transparent`}
          title={activeSession.summary ? '再記一次：更新總摘要，並多寫一筆日記' : '把對話濃縮成摘要，AI 會記得脈絡'}
        >
          {summarizing ? '🧠 摘要中...' : activeSession.summary ? '🧠 已記憶' : '🧠 摘要'}
        </button>
        <button
          onClick={handleExport}
          disabled={activeSession.messages.length === 0}
          className="text-xs px-2 py-1 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:text-zinc-700 disabled:hover:bg-transparent rounded transition-colors whitespace-nowrap"
          title="匯出整個對話成 Markdown 檔"
        >
          📥 匯出
        </button>
        {activePersona && (
          <span
            className="text-xs bg-violet-900/30 border border-violet-800 text-violet-300 px-2 py-1 rounded-full whitespace-nowrap"
            title={`你的分身：${activePersona.name}`}
          >
            👤 {activePersona.name}
          </span>
        )}
        <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-1 rounded-full whitespace-nowrap">
          {settings.selectedModel.split('/').pop()}
        </span>
      </div>

      {/* Summary + diary banner */}
      {(activeSession.summary || diary.length > 0) && (
        <div className="px-4 py-2 bg-violet-900/20 border-b border-violet-900/40 text-xs">
          <button
            onClick={() => setShowSummary(!showSummary)}
            aria-expanded={showSummary}
            className="text-violet-300 hover:text-violet-100 transition-colors text-left"
          >
            🧠 {showSummary ? '▼ 收起記憶' : `▶ 這一窗的記憶${diary.length > 0 ? `（📅 日記 ${diary.length} 筆）` : ''}`}
          </button>
          {showSummary && (
            <div className="mt-2 max-h-[45vh] overflow-y-auto space-y-3 text-zinc-300">
              {activeSession.summary && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-violet-300 font-medium">📌 總摘要（AI 每次都會讀）</span>
                    <button onClick={handleClearSummary} className="text-red-400 hover:text-red-300 px-1">
                      🗑 清除
                    </button>
                  </div>
                  <div className="whitespace-pre-wrap">{activeSession.summary}</div>
                </div>
              )}
              {diary.length > 0 && (
                <div>
                  <div className="text-violet-300 font-medium mb-1">📅 日記（聊到相關內容時，AI 才會翻出來）</div>
                  {diary.map((d) => (
                    <div key={d.id} className="border-t border-violet-900/40">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setOpenDiaryId(openDiaryId === d.id ? null : d.id)}
                          aria-expanded={openDiaryId === d.id}
                          className={`flex-1 min-w-0 truncate text-left py-2 hover:text-violet-200 ${d.enabled ? '' : 'opacity-50'}`}
                        >
                          {openDiaryId === d.id ? '▾' : '▸'} {formatDate(d.createdAt)} {d.name}
                          {!d.enabled && '（已停用）'}
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`確定刪除 ${formatDate(d.createdAt)} 的日記「${d.name}」？`)) deleteMemory(d.id);
                          }}
                          className="text-zinc-500 hover:text-red-400 px-2 py-1"
                          title="刪除這筆日記"
                        >
                          🗑
                        </button>
                      </div>
                      {openDiaryId === d.id && (
                        <div className="pb-2 pl-4 whitespace-pre-wrap">
                          {d.content}
                          <div className="text-zinc-500 mt-1">
                            {d.keywords.length > 0
                              ? `🔑 ${d.keywords.join('、')}`
                              : '沒有關鍵字，AI 不會自動翻到這筆（可到記憶庫補上）'}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeSession.messages.map((msg, i) => {
          const isLast = i === activeSession.messages.length - 1;
          const busy = loading || regeneratingId !== null;
          // 🔄 只出現在最後一則：AI 回覆 = 重跑新版本；使用者訊息 = 讓 AI 補回覆
          const canRegenerate = isLast && !busy && msg.role !== 'system';
          const removeMessage = () => {
            if (confirm('確定刪除這則訊息？')) {
              deleteMessage(activeSession.id, msg.id);
            }
          };
          return (
            // 每則訊息各自一個防護罩：萬一某一則畫不出來，只有它顯示錯誤，其他訊息照常
            <ErrorBoundary
              key={msg.id}
              fallback={() => (
                <div className="mb-4 mx-auto max-w-[80%] px-4 py-3 rounded-2xl bg-red-900/30 border border-red-700 text-red-200 text-sm">
                  <div>⚠️ 這則訊息的資料有問題，無法顯示。其他訊息不受影響。</div>
                  <button
                    onClick={removeMessage}
                    className="mt-2 px-3 py-1 bg-red-800/60 hover:bg-red-700 rounded-md text-xs transition-colors"
                  >
                    🗑 刪除這則壞掉的訊息
                  </button>
                </div>
              )}
            >
            <MessageBubble
              message={msg}
              onEdit={
                msg.role === 'system'
                  ? undefined
                  : (newText) => updateMessageContent(activeSession.id, msg.id, newText)
              }
              onDelete={removeMessage}
              onRegenerate={
                canRegenerate
                  ? msg.role === 'assistant'
                    ? () => handleRegenerate(msg.id)
                    : handleRetryReply
                  : undefined
              }
              onSwitchVariant={(index) =>
                switchMessageVariant(activeSession.id, msg.id, index)
              }
              regenerating={regeneratingId === msg.id}
            />
            </ErrorBoundary>
          );
        })}
        {loading && (
          <div className="flex justify-start mb-4">
            <div className="bg-zinc-800 border border-zinc-700 rounded-2xl px-4 py-3">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                <span className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                <span className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" />
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Error */}
      {error && (
        <div className="mx-4 mb-2 px-3 py-2 bg-red-900/50 border border-red-700 rounded-lg text-red-300 text-sm">
          {error}
          <button
            onClick={() => setError(null)}
            className="ml-2 text-red-400 hover:text-red-200"
          >
            ✕
          </button>
        </div>
      )}

      {/* Memory notice */}
      {memoryNotice && (
        <div className="mx-4 mb-2 px-3 py-2 bg-violet-900/30 border border-violet-700 rounded-lg text-violet-300 text-sm">
          {memoryNotice}
        </div>
      )}

      {/* Budget notice */}
      {budgetNotice && (
        <div className="mx-4 mb-2 px-3 py-2 bg-amber-900/30 border border-amber-700 rounded-lg text-amber-300 text-sm">
          {budgetNotice}
        </div>
      )}

      {/* Attachments preview */}
      {attachments.length > 0 && (
        <div className="mx-4 mb-2 flex gap-2 flex-wrap">
          {attachments.map((a, i) => (
            <div
              key={i}
              className="relative bg-zinc-800 border border-zinc-700 rounded-lg p-2 flex items-center gap-2"
            >
              {a.type === 'image' ? (
                <img
                  src={a.preview}
                  alt="preview"
                  className="w-12 h-12 object-cover rounded"
                />
              ) : (
                <span className="text-2xl">📄</span>
              )}
              <span className="text-xs text-zinc-400 max-w-[100px] truncate">
                {a.file.name}
              </span>
              <button
                onClick={() =>
                  setAttachments((prev) => prev.filter((_, j) => j !== i))
                }
                className="absolute -top-1 -right-1 w-5 h-5 bg-zinc-600 hover:bg-zinc-500 rounded-full text-xs flex items-center justify-center text-zinc-300"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="p-4 border-t border-zinc-800">
        <div className="flex items-end gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-zinc-400 hover:text-zinc-200 transition-colors"
            title="附加檔案"
          >
            📎
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/*,.pdf,.txt"
            multiple
            onChange={(e) => handleFileSelect(e.target.files)}
          />
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isTouch ? '輸入訊息...（Enter 換行，按 ▲ 送出）' : '輸入訊息... (Enter 送出, Shift+Enter 換行)'}
            rows={1}
            className="flex-1 bg-zinc-800 text-zinc-100 border border-zinc-700 rounded-xl px-4 py-3 resize-none focus:outline-none focus:border-violet-500 placeholder-zinc-500"
          />
          <button
            onClick={handleSend}
            disabled={loading || (!input.trim() && attachments.length === 0)}
            className="p-3 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white rounded-xl transition-colors"
          >
            ▲
          </button>
        </div>
      </div>

      {/* Scenario editor modal */}
      {showScenarioEditor && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-5 max-w-lg w-full space-y-4">
            <h3 className="text-lg font-semibold text-zinc-100">🎬 本窗劇本</h3>
            <p className="text-xs text-zinc-500">
              只對這一個聊天室生效。同一個角色可以在不同窗演不同的戲！
              AI 每次回應都會讀到這段指示。
            </p>
            <textarea
              value={scenarioDraft}
              onChange={(e) => setScenarioDraft(e.target.value)}
              placeholder={'例如：\n這是一齣懸疑劇。故事發生在暴風雨的山莊，昨晚有人失蹤了。請維持緊張詭譎的氣氛，逐步釋放線索，不要太快揭曉真相。'}
              rows={7}
              autoFocus
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 resize-y focus:outline-none focus:border-violet-500 placeholder-zinc-600 text-sm"
            />
            <div className="flex gap-2">
              <button
                onClick={saveScenario}
                className="flex-1 px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors font-medium"
              >
                儲存
              </button>
              {activeSession.scenarioPrompt && (
                <button
                  onClick={() => {
                    if (confirm('確定清除這一窗的劇本？')) {
                      updateSessionScenario(activeSession.id, '');
                      setShowScenarioEditor(false);
                    }
                  }}
                  className="px-4 py-2.5 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                >
                  清除
                </button>
              )}
              <button
                onClick={() => setShowScenarioEditor(false)}
                className="px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors text-zinc-300"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
