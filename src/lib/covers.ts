import type { Game } from '../types';
import { norm, storage } from './format';

/* Pôsteres dos filmes e séries.
   1. TMDB (themoviedb.org), se tiver chave em VITE_TMDB_KEY: pôster em português e sinopse.
   2. Senão, Wikipédia (português, depois inglês): a imagem principal do artigo do filme/série.
   O resultado fica guardado no navegador (achou e não achou), e as imagens passam pelo
   wsrv.nl, que entrega no tamanho certo e em WebP (bem mais leve). */

const TMDB_KEY: string = import.meta.env.VITE_TMDB_KEY || '';
export const HAS_TMDB = !!TMDB_KEY;

const KEY = 'ppv-capas-v1';
const MISS_TTL = 7 * 864e5;

interface Found {
  /** url da imagem original ('' = não achou) */
  img: string;
  /** sinopse em português (só o TMDB manda junto) */
  text?: string;
  /** imagem larga de fundo (só o TMDB tem) */
  bg?: string;
  /** quando não achou (pra tentar de novo depois de uns dias) */
  t?: number;
}

let known: Record<string, Found> = {};
let onChange: () => void = () => {};
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => storage.set(KEY, known), 800);
};

/** chave do título no cache: nome + ano + tipo */
export const metaKey = (g: Pick<Game, 'title' | 'year' | 'kind'>) => norm(g.title) + '@' + (g.year || '') + '@' + g.kind;

/* ---------- comparação de nomes ---------- */

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'o', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'um', 'uma']);
/** palavras do nome, sem acento e sem as palavras vazias */
export function coverWords(s: string): string[] {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w));
}
/** mesma palavra, com uma letra de diferença de tolerância (nomes longos) */
export function nearWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}
function wordsOk(want: string, have: string): boolean {
  const w = coverWords(want);
  const h = coverWords(have.replace(/\([^)]*\)/g, ' '));
  if (!w.length) return false;
  const miss = w.filter((x) => !h.some((y) => nearWord(x, y))).length;
  return miss === 0 || (w.length >= 4 && miss === 1);
}

/* ---------- TMDB ---------- */

interface TmdbItem {
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
}

async function fromTmdb(g: Game): Promise<Found | null> {
  const type = g.kind === 'series' ? 'tv' : 'movie';
  const yearParam = g.year ? (type === 'tv' ? '&first_air_date_year=' : '&year=') + g.year : '';
  const url = `https://api.themoviedb.org/3/search/${type}?api_key=${TMDB_KEY}&language=pt-BR&include_adult=false&query=${encodeURIComponent(g.title)}${yearParam}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('TMDB ' + r.status);
  let list: TmdbItem[] = (await r.json()).results || [];
  // com o ano errado no nome não acha nada: tenta sem o ano
  if (!list.length && g.year) {
    const r2 = await fetch(url.replace(yearParam, ''));
    if (r2.ok) list = (await r2.json()).results || [];
  }
  const ok = list.filter((x) => x.poster_path && [x.title, x.name, x.original_title, x.original_name].some((n) => n && wordsOk(g.title, n)));
  const pick = ok[0] || list.find((x) => x.poster_path);
  if (!pick) return null;
  return {
    img: 'https://image.tmdb.org/t/p/w500' + pick.poster_path,
    text: pick.overview || undefined,
    bg: pick.backdrop_path ? 'https://image.tmdb.org/t/p/w1280' + pick.backdrop_path : undefined,
  };
}

/* ---------- Wikipédia ---------- */

interface WikiPage {
  index: number;
  title: string;
  description?: string;
  thumbnail?: { source: string };
}

const IS_MOVIE: Record<'pt' | 'en', RegExp> = {
  pt: /\bfilme\b|longa-metragem|curta-metragem|document[aá]rio|anima[cç][aã]o/i,
  en: /\bfilm\b|\bmovie\b|documentary|animated/i,
};
const IS_SERIES: Record<'pt' | 'en', RegExp> = {
  pt: /s[eé]rie|telenovela|novela|anime|programa de televis[aã]o|minissérie/i,
  en: /\bseries\b|television|tv show|sitcom|anime|miniseries|soap opera/i,
};

async function wikiSearch(g: Game, lang: 'pt' | 'en'): Promise<string | null> {
  const word = g.kind === 'series' ? (lang === 'pt' ? ' série' : ' TV series') : lang === 'pt' ? ' filme' : ' film';
  const q = g.title + (g.year ? ' ' + g.year : '') + word;
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=6` +
    `&gsrsearch=${encodeURIComponent(q)}&prop=pageimages|description&piprop=thumbnail&pithumbsize=600&pilicense=any`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Wikipédia ' + r.status);
  const j = await r.json();
  const pages: WikiPage[] = j.query?.pages ? Object.values(j.query.pages) : [];
  pages.sort((a, b) => a.index - b.index);
  const kindRe = g.kind === 'series' ? IS_SERIES[lang] : IS_MOVIE[lang];
  const good = pages.filter((p) => p.thumbnail && !/^(lista|list of)\b/i.test(p.title) && wordsOk(g.title, p.title) && kindRe.test((p.description || '') + ' ' + p.title));
  // com ano: prefere o artigo daquele ano ("Duna (2021)" e não o de 1984)
  const withYear = g.year ? good.find((p) => (p.description || '').includes(String(g.year)) || p.title.includes(String(g.year))) : undefined;
  return (withYear || good[0])?.thumbnail?.source || null;
}

async function fromWiki(g: Game): Promise<Found | null> {
  const img = (await wikiSearch(g, 'pt')) || (await wikiSearch(g, 'en'));
  return img ? { img } : null;
}

/* ---------- fila: poucas buscas de cada vez, pra não ser bloqueado ---------- */

const queue: Game[] = [];
const queued = new Set<string>();
let running = 0;
const MAX_RUNNING = HAS_TMDB ? 4 : 2;

function pump() {
  while (running < MAX_RUNNING && queue.length) {
    const g = queue.shift()!;
    const k = metaKey(g);
    running++;
    (HAS_TMDB ? fromTmdb(g).catch(() => null).then((f) => f || fromWiki(g)) : fromWiki(g))
      .then((f) => {
        known[k] = f || { img: '', t: Date.now() };
        save();
        onChange();
      })
      .catch(() => {
        /* sem rede ou bloqueado: tenta na próxima visita */
      })
      .finally(() => {
        queued.delete(k);
        running--;
        setTimeout(pump, HAS_TMDB ? 60 : 250);
      });
  }
}

function want(g: Game) {
  const k = metaKey(g);
  const f = known[k];
  if (f && (f.img || Date.now() - (f.t || 0) < MISS_TTL)) return;
  if (queued.has(k)) return;
  queued.add(k);
  queue.push(g);
  pump();
}

/* ---------- o que o resto do site usa ---------- */

/** já tem pôster conhecido */
export function hasCover(g: Game): boolean {
  return !!known[metaKey(g)]?.img;
}

/** sinopse que veio junto do pôster (TMDB) */
export function knownOverview(g: Game): string | undefined {
  return known[metaKey(g)]?.text;
}

const proxy = (src: string, w: number, blur: boolean) =>
  'https://wsrv.nl/?url=' + encodeURIComponent(src) + (w ? '&w=' + w : '&w=64') + '&output=webp' + (blur ? '&blur=12' : '') + '&default=1';

/** URLs pra tentar, em ordem (o Poster passa pra próxima se uma falhar). Vazio = sem pôster ainda. */
export function coverUrls(g: Game, w = 320, blur = false): string[] {
  const f = known[metaKey(g)];
  if (!f) {
    want(g);
    return [];
  }
  if (!f.img) return [];
  return [proxy(f.img, w, blur), f.img];
}

/** imagem larga pro fundo do destaque: a do TMDB; sem ela, nada (o destaque usa o pôster) */
export function backdropUrl(g: Game, w = 1280): string | undefined {
  const bg = known[metaKey(g)]?.bg;
  return bg ? proxy(bg, w, false) : undefined;
}

export function initCovers(change: () => void): void {
  onChange = change;
  known = storage.get<Record<string, Found>>(KEY, {});
}

/** Busca em segundo plano os pôsteres que faltam (os primeiros da lista primeiro). */
export function warmCovers(games: Game[]): void {
  games.forEach(want);
}
