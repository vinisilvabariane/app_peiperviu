import { create } from 'zustand';
import { storage } from '../lib/format';
import type { SortKey } from '../types';

const NAV_KEY = 'ppv-menu-lateral';

interface UiState {
  /** jogo aberto no modal de detalhes */
  modalKey: string | null;
  openGame: (key: string) => void;
  closeGame: () => void;

  /** menu lateral aberto */
  menuOpen: boolean;
  setMenu: (open: boolean) => void;

  /** no computador: navegação numa barra de ícones à esquerda, em vez da barra de cima */
  navSide: boolean;
  setNavSide: (side: boolean) => void;

  sort: SortKey;
  setSort: (s: SortKey) => void;

  toastMsg: { text: string; id: number } | null;
  toast: (text: string) => void;
}

export const useUi = create<UiState>((set) => ({
  modalKey: null,
  openGame: (key) => set({ modalKey: key }),
  closeGame: () => set({ modalKey: null }),

  menuOpen: false,
  setMenu: (menuOpen) => set({ menuOpen }),

  navSide: storage.get<boolean>(NAV_KEY, false),
  setNavSide: (navSide) => {
    storage.set(NAV_KEY, navSide);
    set({ navSide });
  },

  sort: 'az',
  setSort: (sort) => set({ sort }),

  toastMsg: null,
  toast: (text) => set({ toastMsg: { text, id: Date.now() } }),
}));
