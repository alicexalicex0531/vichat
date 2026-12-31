import { create } from 'zustand';
import type { ChatSession, Message } from '../types';
import { loadSessions, saveSessions } from '../utils/storage';

interface ChatState {
  sessions: ChatSession[];
  activeChatId: string | null;
  createSession: (opts?: { characterId?: string; title?: string }) => string;
  deleteSession: (id: string) => void;
  addMessage: (sessionId: string, message: Message) => void;
  setActiveChat: (id: string | null) => void;
  updateSessionTitle: (sessionId: string, title: string) => void;
  updateMessageContent: (sessionId: string, messageId: string, newText: string) => void;
  deleteMessage: (sessionId: string, messageId: string) => void;
  addMessageVariant: (sessionId: string, messageId: string, content: string, model?: string) => void;
  switchMessageVariant: (sessionId: string, messageId: string, index: number) => void;
  updateSessionScenario: (sessionId: string, scenarioPrompt: string) => void;
  updateSessionSummary: (sessionId: string, summary: string, upToMessageId: string) => void;
  clearSessionSummary: (sessionId: string) => void;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export const useChatStore = create<ChatState>((set) => ({
  sessions: loadSessions(),
  activeChatId: null,

  createSession: (opts) => {
    const id = generateId();
    const session: ChatSession = {
      id,
      title: opts?.title || '新對話',
      characterId: opts?.characterId,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    set((state) => {
      const sessions = [session, ...state.sessions];
      saveSessions(sessions);
      return { sessions, activeChatId: id };
    });
    return id;
  },

  deleteSession: (id) =>
    set((state) => {
      const sessions = state.sessions.filter((s) => s.id !== id);
      saveSessions(sessions);
      return {
        sessions,
        activeChatId: state.activeChatId === id ? null : state.activeChatId,
      };
    }),

  addMessage: (sessionId, message) =>
    set((state) => {
      const sessions = state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const messages = [...s.messages, message];
        const title =
          s.messages.length === 0 && message.role === 'user' && s.title === '新對話'
            ? (typeof message.content === 'string'
                ? message.content
                : '新對話'
              ).slice(0, 20)
            : s.title;
        return { ...s, messages, title, updatedAt: Date.now() };
      });
      saveSessions(sessions);
      return { sessions };
    }),

  setActiveChat: (id) => set({ activeChatId: id }),

  updateSessionTitle: (sessionId, title) =>
    set((state) => {
      const sessions = state.sessions.map((s) =>
        s.id === sessionId ? { ...s, title } : s,
      );
      saveSessions(sessions);
      return { sessions };
    }),

  updateMessageContent: (sessionId, messageId, newText) =>
    set((state) => {
      const sessions = state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const messages = s.messages.map((m) => {
          if (m.id !== messageId) return m;

          let content: Message['content'];
          if (!Array.isArray(m.content)) {
            content = newText;
          } else {
            // 陣列內容（含圖片）：只更新第一個文字片段
            let replaced = false;
            content = m.content.map((part) => {
              if (part.type === 'text' && !replaced) {
                replaced = true;
                return { ...part, text: newText };
              }
              return part;
            });
            if (!replaced) {
              content = [...content, { type: 'text', text: newText }];
            }
          }

          // 若這則訊息有多版本，也同步更新目前顯示的那一版
          let variants = m.variants;
          if (variants && typeof content === 'string') {
            const idx = m.variantIndex ?? variants.length - 1;
            variants = variants.map((v, i) =>
              i === idx ? { ...v, content: content as string } : v,
            );
          }

          return { ...m, content, variants };
        });
        return { ...s, messages, updatedAt: Date.now() };
      });
      saveSessions(sessions);
      return { sessions };
    }),

  deleteMessage: (sessionId, messageId) =>
    set((state) => {
      const sessions = state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          messages: s.messages.filter((m) => m.id !== messageId),
          updatedAt: Date.now(),
        };
      });
      saveSessions(sessions);
      return { sessions };
    }),

  addMessageVariant: (sessionId, messageId, content, model) =>
    set((state) => {
      const sessions = state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const messages = s.messages.map((m) => {
          if (m.id !== messageId) return m;
          // 第一次重跑時，把原本的內容先收進版本清單
          const existing =
            m.variants ??
            [{ content: typeof m.content === 'string' ? m.content : '', model: m.model }];
          const variants = [...existing, { content, model }];
          return {
            ...m,
            content,
            model,
            variants,
            variantIndex: variants.length - 1,
          };
        });
        return { ...s, messages, updatedAt: Date.now() };
      });
      saveSessions(sessions);
      return { sessions };
    }),

  switchMessageVariant: (sessionId, messageId, index) =>
    set((state) => {
      const sessions = state.sessions.map((s) => {
        if (s.id !== sessionId) return s;
        const messages = s.messages.map((m) => {
          if (m.id !== messageId) return m;
          if (!m.variants || index < 0 || index >= m.variants.length) return m;
          const v = m.variants[index];
          return { ...m, content: v.content, model: v.model, variantIndex: index };
        });
        return { ...s, messages };
      });
      saveSessions(sessions);
      return { sessions };
    }),

  updateSessionScenario: (sessionId, scenarioPrompt) =>
    set((state) => {
      const sessions = state.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, scenarioPrompt: scenarioPrompt.trim() || undefined }
          : s,
      );
      saveSessions(sessions);
      return { sessions };
    }),

  updateSessionSummary: (sessionId, summary, upToMessageId) =>
    set((state) => {
      const sessions = state.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              summary,
              summaryUpdatedAt: Date.now(),
              summaryUpToMessageId: upToMessageId,
              diaryStarted: true,
            }
          : s,
      );
      saveSessions(sessions);
      return { sessions };
    }),

  clearSessionSummary: (sessionId) =>
    set((state) => {
      const sessions = state.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              summary: undefined,
              summaryUpdatedAt: undefined,
              summaryUpToMessageId: undefined,
            }
          : s,
      );
      saveSessions(sessions);
      return { sessions };
    }),
}));
