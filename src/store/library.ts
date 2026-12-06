import { create } from 'zustand';
import { consoleInfo, isPtBr } from '../data/consoles';
import { api } from '../lib/api';
import { initCovers, warmCovers } from '../lib/covers';
import { parseEpisode, parseName } from '../lib/format';
import { idb } from '../lib/idb';
import type { ApiConsole, ApiEp, ApiFile, Episode, Game, GameConsole } from '../types';
import { useUi } from './ui';

interface LibraryState {
  /** as categorias (pastas da raiz do Drive) */
  consoles: GameConsole[];
  /** o mesmo que consoles (o nome ficou do Arcádia, onde a RECOMPS ficava de fora) */
  shelf: GameConsole[];
  byId: Record<string, GameConsole>;
  /** todos os títulos já carregados, de todas as categorias */
  all: Game[];
  byKey: Record<string, Game>;
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  /** true enquanto confere o Drive (primeira carga ou atualização em segundo plano) */
  refreshing: boolean;
  /** muda quando uma lista de capas termina de carregar (as telas redesenham) */
  coverTick: number;
  /** semente da sessão: embaralha destaques de um jeito estável */
  seed: number;
  load: (force?: boolean) => Promise<void>;
}

/* Cópia do acervo guardada no navegador (IndexedDB).
   Com ela o site abre na hora mostrando a última lista conhecida, e o Drive é conferido
   em segundo plano. Sem ela, cada visita esperava ~36 chamadas ao Apps Script e
   redesenhava a tela inteira a cada console que chegava. */
const SNAPSHOT_KEY = 'acervo-filmes-v1';
/** Por quanto tempo a cópia vale sem conferir o Drive de novo. */
const FRESH_MS = 12 * 60 * 60 * 1000;
interface Snapshot {
  t: number;
  consoles: { id: string; name: string; files: ApiFile[] }[];
}

function toConsole(c: ApiConsole): GameConsole {
  return {
    id: c.id,
    name: c.name.trim(),
    info: consoleInfo(c.name),
    ptbr: isPtBr(c.name),
    games: null,
  };
}

const VIDEO = /\.(mkv|mp4|m4v|avi|mov|wmv|webm|ts|m2ts|mpg|mpeg|flv|3gp|ogv)$/i;
const noExt = (f: string) => f.replace(/\.[a-z0-9]{2,4}$/i, '').toLowerCase();

/** Vídeos de um título, com temporada/episódio e as legendas de mesmo nome. */
function toEpisodes(eps: ApiEp[], seriesHint: boolean): Episode[] {
  const subs = eps.filter((e) => !VIDEO.test(e.file));
  const vids = eps.filter((e) => VIDEO.test(e.file));
  const list = vids.map((v) => {
    const pe = parseEpisode(v.file, v.path);
    const base = noExt(v.file);
    const mine = subs.filter((s) => s.path.join('/') === v.path.join('/') && (noExt(s.file).startsWith(base) || vids.length === 1));
    let label: string;
    if (pe.ep != null) label = (pe.season != null ? 'T' + pe.season + ' · ' : '') + 'Episódio ' + pe.ep + (pe.name ? ' · ' + pe.name : '');
    else label = parseName(v.file).title;
    return { id: v.id, file: v.file, size: v.size, season: pe.season, ep: pe.ep, label, path: v.path, subs: mine.map((s) => ({ id: s.id, file: s.file })) };
  });
  if (seriesHint || list.length > 1)
    list.sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.ep ?? 1e4) - (b.ep ?? 1e4) || a.file.localeCompare(b.file, 'pt-BR', { numeric: true }));
  return list;
}

function toGames(c: GameConsole, files: ApiFile[]): Game[] {
  return files.map((f) => {
    const p = parseName(f.file, f.folder);
    const eps: Episode[] = f.folder ? toEpisodes(f.eps || [], c.info.kind === 'series') : [{ id: f.id, file: f.file, size: f.size || 0, season: null, ep: null, label: p.title, path: [], subs: [] }];
    // série = mais de um vídeo com cara de episódio (ou a pasta da categoria é de séries e tem vários vídeos)
    const epLike = eps.filter((e) => e.ep != null).length;
    const kind = eps.length > 1 && (epLike >= 2 || c.info.kind === 'series') ? 'series' : eps.length > 1 ? c.info.kind : f.folder && c.info.kind === 'series' ? 'series' : 'movie';
    // filme numa pasta com o vídeo e extras: as tags de qualidade vêm do maior vídeo
    const main = eps.reduce<Episode | undefined>((m, e) => (!m || e.size > m.size ? e : m), undefined);
    const tags = p.tags.length || !main ? p.tags : parseName(main.file).tags;
    return {
      id: f.id,
      key: f.id,
      file: f.file,
      size: f.size || 0,
      updated: f.updated,
      folder: !!f.folder,
      path: [],
      base: p.base,
      ext: f.folder ? (main ? (/\.([a-z0-9]{2,4})$/i.exec(main.file)?.[1] || '').toLowerCase() : '') : p.ext,
      title: p.title,
      year: p.year,
      kind,
      eps,
      tags,
      consoleId: c.id,
      consoleName: c.name,
      short: c.info.short,
      color: c.info.color,
      pt: c.ptbr || isPtBr(p.base) || (!!main && isPtBr(main.file)),
    };
  });
}

/** Tudo que se calcula a partir da lista de categorias (índices, lista geral). */
function derive(consoles: GameConsole[]) {
  const all = consoles.flatMap((c) => c.games || []);
  return {
    consoles,
    shelf: consoles,
    byId: Object.fromEntries(consoles.map((c) => [c.id, c])),
    all,
    byKey: Object.fromEntries(all.map((g) => [g.key, g])),
  };
}

function fromSnapshot(snap: Snapshot): GameConsole[] {
  return snap.consoles.map((s) => {
    const c = toConsole(s);
    c.games = toGames(c, s.files);
    return c;
  });
}

let loadId = 0;

export const useLibrary = create<LibraryState>((set, get) => {
  // Capas chegando: avisa as telas no máximo a cada 1,5 s (cada pôster já se atualiza sozinho;
  // isso é só pra fileiras que escolhem quem aparece primeiro). Antes era a cada 250 ms e travava a rolagem.
  let pending = false;
  initCovers(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      set((s) => ({ coverTick: s.coverTick + 1 }));
    }, 1500);
  });
  /** Resolve em segundo plano as capas que ainda faltam (na primeira visita: todas). */
  const startCovers = (consoles: GameConsole[]) => warmCovers(consoles.flatMap((c) => c.games || []));

  return {
    consoles: [],
    shelf: [],
    byId: {},
    all: [],
    byKey: {},
    status: 'loading',
    error: null,
    refreshing: false,
    coverTick: 0,
    seed: Math.floor(Math.random() * 1e6),

    async load(force = false) {
      const myLoad = ++loadId;
      const current = () => myLoad === loadId;
      set({ refreshing: true });

      // 1. Abre na hora com a cópia guardada (se tiver).
      const snap = await idb.get<Snapshot>(SNAPSHOT_KEY);
      if (!current()) return;
      const hadSnapshot = !!snap?.consoles?.length;
      if (hadSnapshot && get().status !== 'ready') {
        const consoles = fromSnapshot(snap!);
        set({ ...derive(consoles), status: 'ready', error: null });
        startCovers(consoles);
      }

      // 2. Cópia recente: fica com ela e não incomoda o Drive. O botão de recarregar força a conferência.
      if (hadSnapshot && !force && Date.now() - snap!.t < FRESH_MS) {
        set({ refreshing: false });
        return;
      }

      // 3. Confere o Drive.
      try {
        const list = await api.consoles(force);
        if (!current()) return;
        const fresh = list.map(toConsole);
        const files = new Map<string, ApiFile[]>();
        const failed = new Set<string>();

        if (!hadSnapshot) {
          // Primeira visita: mostra os consoles conforme chegam (juntando as chegadas a cada ~0,4 s).
          set({ ...derive(fresh), status: 'ready', error: null });
        }
        let flushTimer: ReturnType<typeof setTimeout> | undefined;
        const flush = () => {
          flushTimer = undefined;
          if (!current()) return;
          set(derive(get().consoles.map((c) => (c.games || !files.has(c.id) ? c : { ...c, games: toGames(c, files.get(c.id)!) }))));
        };

        await Promise.all(
          fresh.map(async (c) => {
            try {
              files.set(c.id, await api.games(c.id));
            } catch (err) {
              console.error(c.name, err);
              failed.add(c.id);
              // falhou agora: mantém o que já se sabia desse console em vez de esvaziar
              files.set(c.id, snap?.consoles.find((s) => s.id === c.id)?.files || []);
            }
            if (!hadSnapshot && !flushTimer) flushTimer = setTimeout(flush, 400);
          }),
        );
        clearTimeout(flushTimer);
        if (!current()) return;

        const next: Snapshot = { t: Date.now(), consoles: list.map((c) => ({ id: c.id, name: c.name, files: files.get(c.id) || [] })) };
        if (!hadSnapshot) {
          flush();
          startCovers(get().consoles);
        } else if (JSON.stringify(next.consoles) !== JSON.stringify(snap!.consoles)) {
          // Já estava na tela pela cópia: só redesenha (uma vez) se algo mudou no Drive.
          const consoles = fromSnapshot(next);
          set(derive(consoles));
          startCovers(consoles);
          if (!force) useUi.getState().toast('Acervo atualizado');
        }
        idb.set(SNAPSHOT_KEY, next);
        if (force) useUi.getState().toast(failed.size ? `Recarregado, mas ${failed.size} categoria(s) não responderam` : 'Lista recarregada do Drive');
      } catch (err) {
        if (!current()) return;
        if (hadSnapshot) useUi.getState().toast('Sem resposta do Drive: mostrando a última lista salva');
        else set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
      } finally {
        if (current()) set({ refreshing: false });
      }
    },
  };
});

/** true se alguma categoria ainda não chegou */
export const useStillLoading = () => useLibrary((s) => s.status === 'loading' || s.consoles.some((c) => !c.games));
