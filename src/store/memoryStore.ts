import { create } from 'zustand';
import type { MemoryEntry } from '../types';
import { safeSetItem } from '../utils/storage';

const MEMORY_KEY = 'vi-chat-memories';

function loadEntries(): MemoryEntry[] {
  try {
    const raw = localStorage.getItem(MEMORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveEntries(entries: MemoryEntry[]): void {
  safeSetItem(MEMORY_KEY, JSON.stringify(entries));
}

function generateId(): string {
  return 'mem-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export type NewMemoryEntry = Omit<MemoryEntry, 'id' | 'createdAt' | 'updatedAt'> & {
  createdAt?: number; // 省略 = 現在
};

interface MemoryState {
  entries: MemoryEntry[];
  addEntry: (data: NewMemoryEntry) => string;
  updateEntry: (id: string, partial: Partial<Omit<MemoryEntry, 'id' | 'createdAt'>>) => void;
  deleteEntry: (id: string) => void;
  toggleEntry: (id: string) => void;
  setEnabledMany: (ids: string[], enabled: boolean) => void;
}

export const useMemoryStore = create<MemoryState>((set) => ({
  entries: loadEntries(),

  addEntry: (data) => {
    const id = generateId();
    set((state) => {
      const entry: MemoryEntry = {
        ...data,
        id,
        createdAt: data.createdAt ?? Date.now(),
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
