import { create } from 'zustand';
import type { UserPersona } from '../types';

const PERSONAS_KEY = 'vi-chat-personas';

interface PersistedState {
  personas: UserPersona[];
  activePersonaId: string | null;
}

function load(): PersistedState {
  try {
    const raw = localStorage.getItem(PERSONAS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        personas: Array.isArray(parsed.personas) ? parsed.personas : [],
        activePersonaId: parsed.activePersonaId ?? null,
      };
    }
  } catch { /* ignore */ }
  return { personas: [], activePersonaId: null };
}

function save(state: PersistedState): void {
  try {
    localStorage.setItem(PERSONAS_KEY, JSON.stringify(state));
  } catch {
    console.warn('Failed to save personas to localStorage');
  }
}

function generateId(): string {
  return 'persona-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

interface PersonaState extends PersistedState {
  addPersona: (data: Omit<UserPersona, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updatePersona: (id: string, partial: Partial<Omit<UserPersona, 'id' | 'createdAt'>>) => void;
  deletePersona: (id: string) => void;
  setActivePersona: (id: string | null) => void;
}

export const usePersonaStore = create<PersonaState>((set) => ({
  ...load(),

  addPersona: (data) => {
    const id = generateId();
    set((state) => {
      const persona: UserPersona = {
        ...data,
        id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const next = {
        personas: [persona, ...state.personas],
        // 第一個建立的分身自動設為使用中
        activePersonaId: state.activePersonaId ?? id,
      };
      save(next);
      return next;
    });
    return id;
  },

  updatePersona: (id, partial) =>
    set((state) => {
      const personas = state.personas.map((p) =>
        p.id === id ? { ...p, ...partial, updatedAt: Date.now() } : p,
      );
      const next = { personas, activePersonaId: state.activePersonaId };
      save(next);
      return next;
    }),

  deletePersona: (id) =>
    set((state) => {
      const personas = state.personas.filter((p) => p.id !== id);
      const activePersonaId =
        state.activePersonaId === id ? null : state.activePersonaId;
      const next = { personas, activePersonaId };
      save(next);
      return next;
    }),

  setActivePersona: (id) =>
    set((state) => {
      const next = { personas: state.personas, activePersonaId: id };
      save(next);
      return next;
    }),
}));
