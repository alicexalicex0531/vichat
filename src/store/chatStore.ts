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
