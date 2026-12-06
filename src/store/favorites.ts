import { create } from 'zustand';
import { storage } from '../lib/format';
import { enqueue } from '../lib/sync';
import type { MyData } from '../types';
import { useUi } from './ui';

/* Favoritos ("Minha lista") de quem está logado: no navegador pra abrir rápido,
   e na planilha (aba "minha lista") pela fila de lib/sync. */
const KEY = 'ppv-favoritos-v1';
type Saved = { k: string; t: number }[];

interface FavState {
  /** chave do título -> quando foi adicionado */
  favs: Record<string, number>;
  toggle: (key: string, nome?: string) => void;
  hydrate: (d: MyData) => void;
  reset: () => void;
}

const persist = (favs: Record<string, number>) => storage.set(KEY, Object.entries(favs).map(([k, t]) => ({ k, t })));

export const useFavs = create<FavState>((set, get) => ({
  favs: Object.fromEntries(storage.get<Saved>(KEY, []).map((f) => [f.k, f.t])),
  toggle(key, nome = '') {
    const favs = { ...get().favs };
    const on = !favs[key];
    if (on) favs[key] = Date.now();
    else delete favs[key];
    set({ favs });
    persist(favs);
    enqueue({ l: 'lista', a: on ? 'add' : 'del', jogo: key, nome });
    useUi.getState().toast(on ? 'Adicionado à Minha lista' : 'Removido da Minha lista');
  },
  hydrate(d) {
    const favs = Object.fromEntries(d.lista.map((r) => [r.jogo, r.t]));
    set({ favs });
    persist(favs);
  },
  reset() {
    set({ favs: {} });
    persist({});
  },
}));
