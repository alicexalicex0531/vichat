import { create } from 'zustand';
import type { ApiProvider, Settings } from '../types';
import { loadSettings, saveSettings } from '../utils/storage';

interface SettingsState {
  settings: Settings;
  updateSettings: (partial: Partial<Settings>) => void;
  addProvider: (provider: Omit<ApiProvider, 'id'>) => string;
  removeProvider: (id: string) => void;
  updateProvider: (id: string, partial: Partial<Omit<ApiProvider, 'id'>>) => void;
  setActiveProvider: (id: string) => void;
}

function generateProviderId(): string {
  return 'provider-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: loadSettings(),

  updateSettings: (partial) =>
    set((state) => {
      const updated = { ...state.settings, ...partial };
      saveSettings(updated);
      return { settings: updated };
    }),

  addProvider: (provider) => {
    const id = generateProviderId();
    set((state) => {
      const newProvider: ApiProvider = { ...provider, id };
      const providers = [...state.settings.providers, newProvider];
      const updated = { ...state.settings, providers };
      saveSettings(updated);
      return { settings: updated };
    });
    return id;
  },

  removeProvider: (id) =>
    set((state) => {
      // 不允許刪到沒有 provider
      if (state.settings.providers.length <= 1) {
        return state;
      }
      const providers = state.settings.providers.filter((p) => p.id !== id);
      let activeProviderId = state.settings.activeProviderId;
      if (activeProviderId === id) {
        activeProviderId = providers[0].id;
      }
      const updated = { ...state.settings, providers, activeProviderId };
      saveSettings(updated);
      return { settings: updated };
    }),

  updateProvider: (id, partial) =>
    set((state) => {
      const providers = state.settings.providers.map((p) =>
        p.id === id ? { ...p, ...partial } : p,
      );
      const updated = { ...state.settings, providers };
      saveSettings(updated);
      return { settings: updated };
    }),

  setActiveProvider: (id) =>
    set((state) => {
      if (!state.settings.providers.find((p) => p.id === id)) return state;
      const updated = { ...state.settings, activeProviderId: id };
      saveSettings(updated);
      return { settings: updated };
    }),
}));
