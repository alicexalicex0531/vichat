import { create } from 'zustand';
import type { MemoryEntry } from '../types';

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
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(entries));
  } catch {
    console.warn('Failed to save memories to localStorage');
  }
}

function generateId(): string {
  return 'mem-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export type NewMemoryEntry = Omit<MemoryEntry, 'id' | 'createdAt' | 'updatedAt'>;

interface MemoryState {
  entries: MemoryEntry[];
  addEntry: (data: NewMemoryEntry) => string;
  updateEntry: (id: string, partial: Partial<Omit<MemoryEntry, 'id' | 'createdAt'>>) => void;
  deleteEntry: (id: string) => void;
  toggleEntry: (id: string) => void;
}

export const useMemoryStore = create<MemoryState>((set) => ({
  entries: loadEntries(),

  addEntry: (data) => {
    const id = generateId();
    set((state) => {
      const entry: MemoryEntry = {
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
}));
