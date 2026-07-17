import { create } from 'zustand';
import type { CharacterCard } from '../types';

const CHARACTERS_KEY = 'vi-chat-characters';

function loadCharacters(): CharacterCard[] {
  try {
    const raw = localStorage.getItem(CHARACTERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveCharacters(characters: CharacterCard[]): void {
  try {
    localStorage.setItem(CHARACTERS_KEY, JSON.stringify(characters));
  } catch {
    console.warn('Failed to save characters to localStorage');
  }
}

function generateId(): string {
  return 'char-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

interface CharacterState {
  characters: CharacterCard[];
  addCharacter: (data: Omit<CharacterCard, 'id' | 'createdAt' | 'updatedAt'>) => string;
  updateCharacter: (id: string, partial: Partial<Omit<CharacterCard, 'id' | 'createdAt'>>) => void;
  deleteCharacter: (id: string) => void;
}

export const useCharacterStore = create<CharacterState>((set) => ({
  characters: loadCharacters(),

  addCharacter: (data) => {
    const id = generateId();
    set((state) => {
      const character: CharacterCard = {
        ...data,
        id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const characters = [character, ...state.characters];
      saveCharacters(characters);
      return { characters };
    });
    return id;
  },

  updateCharacter: (id, partial) =>
    set((state) => {
      const characters = state.characters.map((c) =>
        c.id === id ? { ...c, ...partial, updatedAt: Date.now() } : c,
      );
      saveCharacters(characters);
      return { characters };
    }),

  deleteCharacter: (id) =>
    set((state) => {
      const characters = state.characters.filter((c) => c.id !== id);
      saveCharacters(characters);
      return { characters };
    }),
}));
