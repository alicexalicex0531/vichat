import { create } from 'zustand';
import type { WorldBookEntry } from '../types';
import { safeSetItem } from '../utils/storage';

const WORLDBOOK_KEY = 'vi-chat-worldbook';

function loadEntries(): WorldBookEntry[] {
  try {
    const raw = localStorage.getItem(WORLDBOOK_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveEntries(entries: WorldBookEntry[]): void {
  safeSetItem(WORLDBOOK_KEY, JSON.stringify(entries));
}

function generateId(): string {
  return 'wb-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export type NewWorldBookEntry = Omit<WorldBookEntry, 'id' | 'createdAt' | 'updatedAt'>;

interface WorldBookState {
  entries: WorldBookEntry[];
  addEntry: (data: NewWorldBookEntry) => string;
  updateEntry: (id: string, partial: Partial<Omit<WorldBookEntry, 'id' | 'createdAt'>>) => void;
  deleteEntry: (id: string) => void;
  toggleEntry: (id: string) => void;
  setEnabledMany: (ids: string[], enabled: boolean) => void;
}

export const useWorldBookStore = create<WorldBookState>((set) => ({
  entries: loadEntries(),

  addEntry: (data) => {
    const id = generateId();
    set((state) => {
      const entry: WorldBookEntry = {
        ...data,
        id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const entries = [entry, ...state.entries];
      saveEntries(entries);
      return { entries };
    });
    return id;
  },

  updateEntry: (id, partial) =>
    set((state) => {
      const entries = state.entries.map((e) =>
        e.id === id ? { ...e, ...partial, updatedAt: Date.now() } : e,
      );
      saveEntries(entries);
      return { entries };
    }),

  deleteEntry: (id) =>
    set((state) => {
      const entries = state.entries.filter((e) => e.id !== id);
      saveEntries(entries);
      return { entries };
    }),

  toggleEntry: (id) =>
    set((state) => {
      const entries = state.entries.map((e) =>
        e.id === id ? { ...e, enabled: !e.enabled, updatedAt: Date.now() } : e,
      );
      saveEntries(entries);
      return { entries };
    }),

  setEnabledMany: (ids, enabled) =>
    set((state) => {
      const target = new Set(ids);
      const entries = state.entries.map((e) =>
        target.has(e.id) && e.enabled !== enabled ? { ...e, enabled, updatedAt: Date.now() } : e,
      );
      saveEntries(entries);
      return { entries };
    }),
}));
