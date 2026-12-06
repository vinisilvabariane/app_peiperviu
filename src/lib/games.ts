import type { Episode, Franchise, Game, GameConsole, SortKey } from '../types';
import { hasCover } from './covers';
import { hash, norm } from './format';

/** baixar: o vídeo (filme solto ou com um vídeo só) ou a pasta inteira no Drive */
export const downloadUrl = (g: Game) =>
  g.folder && g.eps.length !== 1 ? 'https://drive.google.com/drive/folders/' + g.id : fileDownloadUrl(g.eps[0]?.id || g.id);
export const fileDownloadUrl = (id: string) => 'https://drive.google.com/uc?export=download&id=' + id;
export const driveUrl = (g: Game) =>
  g.folder ? 'https://drive.google.com/drive/folders/' + g.id : 'https://drive.google.com/file/d/' + g.id + '/view';
/** player do próprio Drive (dá pra pôr num iframe) */
export const previewUrl = (id: string) => 'https://drive.google.com/file/d/' + id + '/preview';

/** página de assistir: o título e, se for série, o episódio */
export const watchPath = (g: Game, ep?: Episode) => '/assistir/' + encodeURIComponent(g.key) + (ep && ep.id !== g.eps[0]?.id ? '/' + encodeURIComponent(ep.id) : '');

/** "T1 · 10 episódios" / "3 temporadas · 24 episódios" */
export function epSummary(g: Game): string {
  if (g.kind !== 'series') return '';
  const seasons = new Set(g.eps.map((e) => e.season ?? e.path[0] ?? 0)).size;
  const n = g.eps.length;
  return (seasons > 1 ? seasons + ' temporadas · ' : '') + n + (n === 1 ? ' episódio' : ' episódios');
}

/** caminho da página de uma categoria */
export const consolePath = (id: string, path: string[] = []) => '/console/' + encodeURIComponent(id) + path.map((p) => '/' + encodeURIComponent(p)).join('');

export function sortList(list: Game[], sort: SortKey): Game[] {
  const l = list.slice();
  if (sort === 'recent') l.sort((a, b) => b.updated - a.updated);
  else if (sort === 'size') l.sort((a, b) => b.size - a.size);
  else l.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  return l;
}

export const byNewest = (list: Game[], n: number) => list.slice().sort((a, b) => b.updated - a.updated).slice(0, n);
export const totalSize = (list: Game[]) => list.reduce((s, g) => s + g.size, 0);

/** (do Arcádia: DLC e update. Aqui nada fica de fora.) */
export const isExtra = (_g: Game) => false;

/* Escolhe n jogos com capa olhando só uma amostra da lista (no máximo 60 jogos),
   em vez de procurar a capa de todos: com milhares de ROMs isso travava a tela. */
export function pickCovers(list: Game[], n: number, seed = 0): Game[] {
  const len = list.length;
  const out: Game[] = [];
  if (!len) return out;
  const start = (hash(list[0].consoleId) + seed) % len;
  const step = Math.max(1, Math.floor(len / Math.max(n * 6, 1)));
  for (let i = 0; out.length < n && i < Math.min(len, 60); i++) {
    const g = list[(start + i * step + Math.floor((i * step) / len)) % len];
    if (!out.includes(g) && hasCover(g)) out.push(g);
  }
  for (let i = 0; out.length < n && i < len; i++) {
    const g = list[(start + i) % len];
    if (!out.includes(g)) out.push(g);
  }
  return out;
}

/** Ordem das fileiras: com capa primeiro, depois os mais recentes (olha só os 150 mais recentes). */
export function rowOrder(list: Game[]): Game[] {
  const l = list.length > 150 ? byNewest(list, 150) : list.slice();
  return l.sort((a, b) => Number(hasCover(b)) - Number(hasCover(a)) || b.updated - a.updated);
}

export function inPath(g: Game, path: string[]): boolean {
  if (g.path.length < path.length) return false;
  return path.every((p, i) => g.path[i] === p);
}

export interface Subfolder {
  name: string;
  items: Game[];
}
export function subfolders(list: Game[], path: string[]): Subfolder[] {
  const map = new Map<string, Subfolder>();
  list.forEach((g) => {
    if (g.path.length <= path.length) return;
    const name = g.path[path.length];
    if (!map.has(name)) map.set(name, { name, items: [] });
    map.get(name)!.items.push(g);
  });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

const franchiseKeys = new WeakMap<Game, string>();
function franchiseKey(g: Game): string {
  let k = franchiseKeys.get(g);
  if (k == null) {
    k = ' ' + (g.title + ' ' + g.base).toLowerCase().normalize('NFD').replace(/[^\x00-\x7F]/g, '').replace(/[^a-z0-9]+/g, ' ') + ' ';
    franchiseKeys.set(g, k);
  }
  return k;
}

/* Jogos de cada franquia. Testar ~40 expressões em milhares de títulos custa caro, então o
   resultado fica guardado enquanto a lista do acervo for a mesma: voltar pro Início ou abrir
   Franquias de novo não refaz a conta. Quem recebe a lista não pode alterá-la (use .slice()). */
const franchiseCache = new WeakMap<Game[], { playable: Game[]; byId: Map<string, Game[]> }>();
export function franchiseGames(all: Game[], f: Franchise): Game[] {
  let cache = franchiseCache.get(all);
  if (!cache) franchiseCache.set(all, (cache = { playable: all, byId: new Map() }));
  let list = cache.byId.get(f.id);
  if (!list) cache.byId.set(f.id, (list = cache.playable.filter((g) => f.re.test(franchiseKey(g)))));
  return list;
}

/** consoles (sem repetir) dos jogos de uma lista, na ordem em que aparecem */
export function consolesOf(list: Game[], byId: Record<string, GameConsole>): GameConsole[] {
  const seen = new Set<string>();
  const out: GameConsole[] = [];
  list.forEach((g) => {
    if (seen.has(g.consoleId) || !byId[g.consoleId]) return;
    seen.add(g.consoleId);
    out.push(byId[g.consoleId]);
  });
  return out;
}

/* Texto de busca de cada título (nome, arquivo, ano e categoria, tudo "simplificado").
   Só é montado na primeira busca: montar pra todos ao abrir o site atrasava a abertura. */
const searchKey = (g: Game) => (g.searchKey ??= norm([g.title, g.base, g.year || '', g.consoleName, g.short].join(' ')));

export function searchGames(all: Game[], q: string): Game[] {
  const terms = q.toLowerCase().split(/\s+/).map(norm).filter(Boolean);
  return all.filter((g) => {
    const key = searchKey(g);
    return terms.every((t) => key.includes(t));
  });
}
