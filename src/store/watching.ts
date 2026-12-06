import { create } from 'zustand';
import { storage } from '../lib/format';
import { enqueue } from '../lib/sync';
import type { Episode, Game, MyData } from '../types';
import { useUi } from './ui';

/* "Continuar assistindo" e "Assistidos" de quem está logado.
   O player do Drive não conta em que minuto você parou, então "continuar" guarda o último episódio
   aberto; "assistido" é você quem marca (o título inteiro ou episódio por episódio).
   Fica no navegador pra abrir rápido e vai pra planilha pela fila (lib/sync). */

const KEY = 'ppv-assistindo-v2';
const MAX = 40;

interface Entry {
  /** id do episódio (ou do vídeo do filme) aberto por último */
  ep: string;
  t: number;
  /** onde parou e duração do vídeo, em segundos (guardado por um player antigo do site; o do Drive não conta) */
  s?: number;
  d?: number;
}

interface WatchingState {
  /** título -> último aberto ("Continuar assistindo") */
  last: Record<string, Entry>;
  /** assistidos: id do título (inteiro) ou do episódio -> quando marcou */
  watched: Record<string, number>;
  /** abriu no player: entra (ou sobe) no "Continuar assistindo" */
  open: (g: Game, ep: Episode) => void;
  /** tira do "Continuar assistindo" */
  forget: (g: Game) => void;
  /** o player do site conta onde você está; sync = manda pra planilha também (não a cada segundo) */
  progress: (g: Game, ep: Episode, s: number, d: number, sync: boolean) => void;
  /** chegou no fim: marca como assistido e o "continuar" vai pro próximo episódio (ou sai) */
  finish: (g: Game, ep: Episode, next?: Episode) => void;
  /** marca ou desmarca o título inteiro como assistido */
  setWatched: (g: Game, on: boolean) => void;
  /** marca ou desmarca episódios (um ou uma temporada inteira) */
  setEpsWatched: (g: Game, eps: Episode[], on: boolean) => void;
  /** troca tudo pelo que veio da planilha */
  hydrate: (d: MyData) => void;
  reset: () => void;
}

type Saved = Pick<WatchingState, 'last' | 'watched'>;
const old = storage.get<{ last?: Record<string, Entry> } | null>('ppv-assistindo-v1', null);
const saved = storage.get<Saved>(KEY, { last: old?.last || {}, watched: {} });
const persist = (s: Saved) => storage.set(KEY, { last: s.last, watched: s.watched });
const toast = (t: string) => useUi.getState().toast(t);

export const useWatching = create<WatchingState>((set, get) => {
  const put = (patch: Partial<Saved>) => {
    set(patch);
    persist({ last: get().last, watched: get().watched });
  };
  const dropLast = (g: Game) => {
    if (!get().last[g.key]) return;
    const last = { ...get().last };
    delete last[g.key];
    put({ last });
    enqueue({ l: 'continuar', a: 'del', jogo: g.key });
  };

  return {
    last: saved.last || {},
    watched: saved.watched || {},

    open(g, ep) {
      const prev = get().last[g.key];
      if (prev?.ep === ep.id && Date.now() - prev.t < 60_000) return; // recarregou a página: não manda de novo
      const keep = prev?.ep === ep.id && prev.s ? { s: prev.s, d: prev.d } : {}; // mesmo episódio: não perde onde parou
      const last = { ...get().last, [g.key]: { ep: ep.id, t: Date.now(), ...keep } };
      Object.keys(last)
        .sort((a, b) => last[b].t - last[a].t)
        .slice(MAX)
        .forEach((k) => delete last[k]);
      put({ last });
      enqueue({ l: 'continuar', a: 'add', jogo: g.key, ep: ep.id, nome: g.title, epNome: g.kind === 'series' ? ep.label : '', ...keep });
    },

    progress(g, ep, s, d, sync) {
      s = Math.round(s);
      d = Math.round(d);
      const last = { ...get().last, [g.key]: { ep: ep.id, t: Date.now(), s, d } };
      put({ last });
      if (sync) enqueue({ l: 'continuar', a: 'add', jogo: g.key, ep: ep.id, nome: g.title, epNome: g.kind === 'series' ? ep.label : '', s, d });
    },

    finish(g, ep, next) {
      const watched = { ...get().watched };
      if (g.kind === 'series') {
        if (!watched[ep.id] && !watched[g.key]) {
          watched[ep.id] = Date.now();
          put({ watched });
          enqueue({ l: 'assistidos', a: 'add', jogo: g.key, ep: ep.id, nome: g.title, epNome: ep.label });
        }
        if (next) {
          put({ last: { ...get().last, [g.key]: { ep: next.id, t: Date.now() } } });
          enqueue({ l: 'continuar', a: 'add', jogo: g.key, ep: next.id, nome: g.title, epNome: next.label });
        } else dropLast(g);
      } else {
        if (!watched[g.key]) {
          watched[g.key] = Date.now();
          put({ watched });
          enqueue({ l: 'assistidos', a: 'add', jogo: g.key, nome: g.title });
        }
        dropLast(g);
      }
    },

    forget(g) {
      dropLast(g);
      toast('Removido de Continuar assistindo');
    },

    setWatched(g, on) {
      const watched = { ...get().watched };
      if (on) {
        watched[g.key] = Date.now();
        put({ watched });
        enqueue({ l: 'assistidos', a: 'add', jogo: g.key, nome: g.title });
        dropLast(g); // terminou: sai do "continuar"
        toast('Marcado como assistido');
      } else {
        delete watched[g.key];
        g.eps.forEach((e) => delete watched[e.id]);
        put({ watched });
        enqueue({ l: 'assistidos', a: 'del', jogo: g.key, ep: '*' });
        toast('Removido dos assistidos');
      }
    },

    setEpsWatched(g, eps, on) {
      const watched = { ...get().watched };
      const ops: Parameters<typeof enqueue> = [];
      // desmarcar um episódio de um título marcado inteiro: vira "todos os outros episódios"
      if (!on && watched[g.key]) {
        delete watched[g.key];
        ops.push({ l: 'assistidos', a: 'del', jogo: g.key });
        g.eps
          .filter((e) => !eps.includes(e) && !watched[e.id])
          .forEach((e) => {
            watched[e.id] = Date.now();
            ops.push({ l: 'assistidos', a: 'add', jogo: g.key, ep: e.id, nome: g.title, epNome: e.label });
          });
      }
      eps.forEach((e) => {
        if (on === !!watched[e.id]) return;
        if (on) watched[e.id] = Date.now();
        else delete watched[e.id];
        ops.push({ l: 'assistidos', a: on ? 'add' : 'del', jogo: g.key, ep: e.id, nome: g.title, epNome: e.label });
      });
      put({ watched });
      if (ops.length) enqueue(...ops);
      if (eps.length > 1) toast(on ? 'Temporada marcada como assistida' : 'Temporada desmarcada');
    },

    hydrate(d) {
      const last: Record<string, Entry> = {};
      d.continuar.forEach((r) => (last[r.jogo] = { ep: r.ep, t: r.t, ...(r.s ? { s: r.s, d: r.d } : {}) }));
      const watched: Record<string, number> = {};
      d.assistidos.forEach((r) => (watched[r.ep || r.jogo] = r.t));
      put({ last, watched });
    },

    reset() {
      put({ last: {}, watched: {} });
    },
  };
});

/** O título está assistido: marcado inteiro, ou (série) com todos os episódios marcados. */
export const isWatched = (g: Game, w: Record<string, number>) => !!w[g.key] || (g.kind === 'series' && g.eps.length > 0 && g.eps.every((e) => w[e.id]));

/** O episódio está assistido (ou o título inteiro foi marcado). */
export const epWatched = (g: Game, e: Episode, w: Record<string, number>) => !!(w[e.id] || w[g.key]);

/** Onde continuar uma série: o último episódio aberto (o player do Drive não diz se você terminou). */
export type { Entry as WatchEntry };

export function resumeEp(g: Game, entry: Entry | undefined): Episode | undefined {
  if (!entry || g.kind !== 'series') return undefined;
  return g.eps.find((e) => e.id === entry.ep);
}

/** quanto do vídeo já foi (0 a 1), quando o player do site contou */
export const entryPct = (e: Entry | undefined) => (e?.s && e.d ? Math.min(1, e.s / e.d) : undefined);

/** 1:02:03 / 12:34 */
export function fmtClock(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** "T1:E3" curtinho, pro botão e pro card */
export const shortEp = (e: Episode) => (e.season != null && e.ep != null ? `T${e.season}:E${e.ep}` : e.label);
