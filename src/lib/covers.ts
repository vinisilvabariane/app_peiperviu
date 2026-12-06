import type { Game } from '../types';
import { norm, storage } from './format';

/* Pôsteres dos filmes e séries.
   1. TMDB (themoviedb.org), se tiver chave em VITE_TMDB_KEY: pôster em português e sinopse.
   2. Sem chave: animes no AniList, séries no TVmaze e filmes na Wikipédia (português, depois inglês).
      Título em português que essas bases não conhecem ("Arquivo X") passa antes pela Wikipédia,
      que devolve o nome original ("The X-Files") pra procurar de novo.
   Só entra imagem em pé: logotipo deitado, cortado no formato de pôster, ficava irreconhecível.
   O resultado fica guardado no navegador (achou e não achou), e as imagens passam pelo
   wsrv.nl, que entrega no tamanho certo e em WebP (bem mais leve). */

const TMDB_KEY: string = import.meta.env.VITE_TMDB_KEY || '';
export const HAS_TMDB = !!TMDB_KEY;

const KEY = 'ppv-capas-v3'; // v3: guarda também a imagem larga de fundo (AniList e TVmaze)
const MISS_TTL = 7 * 864e5;

interface Found {
  /** url da imagem original ('' = não achou) */
  img: string;
  /** sinopse em português (só o TMDB manda junto) */
  text?: string;
  /** imagem larga de fundo do destaque (TMDB, AniList ou TVmaze) */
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
    .replace(/[̀-ͯ]/g, '')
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
/** os dois nomes têm as mesmas palavras ("Homem Aranha De Volta ao Lar" = "Homem-Aranha: De Volta ao Lar") */
const sameWords = (a: string, b: string) => wordsOk(a, b) && wordsOk(b, a);
/** pôster é em pé; logotipo e cena de episódio são deitados */
const upright = (w?: number, h?: number) => !!w && !!h && h >= w * 1.15;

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

/* ---------- AniList: animes, pelo nome em qualquer língua ---------- */

interface AniMedia {
  title: { romaji?: string | null; english?: string | null; native?: string | null };
  synonyms?: string[] | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  bannerImage?: string | null;
}
const ANI_QUERY = 'query($s:String){Page(perPage:6){media(search:$s,type:ANIME,isAdult:false){title{romaji english native} synonyms coverImage{extraLarge large} bannerImage}}}';

async function fromAniList(title: string): Promise<Found | null> {
  const r = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: ANI_QUERY, variables: { s: title.slice(0, 120) } }),
  });
  if (!r.ok) throw new Error('AniList ' + r.status);
  const list: AniMedia[] = (await r.json()).data?.Page?.media || [];
  const names = (m: AniMedia) => [m.title.english, m.title.romaji, m.title.native, ...(m.synonyms || [])].filter((n): n is string => !!n);
  const pick = list.find((m) => names(m).some((n) => sameWords(title, n))) || list.find((m) => names(m).some((n) => wordsOk(title, n)));
  const img = pick?.coverImage?.extraLarge || pick?.coverImage?.large;
  return img ? { img, bg: pick?.bannerImage || undefined } : null;
}

/* ---------- TVmaze: séries (e animes que o AniList não achou) ---------- */

interface MazeHit {
  show: { id: number; name: string; premiered?: string | null; image?: { medium?: string; original?: string } | null };
}
interface MazeImage {
  type?: string;
  main?: boolean;
  resolutions?: { original?: { url?: string } };
}

/** imagem larga da série (a "background" do TVmaze); sem ela, ou se a busca falhar, fica só o pôster */
async function mazeBackground(id: number): Promise<string | undefined> {
  try {
    const r = await fetch('https://api.tvmaze.com/shows/' + id + '/images');
    if (!r.ok) return undefined;
    const list = ((await r.json()) as MazeImage[]).filter((x) => x.type === 'background' && x.resolutions?.original?.url);
    return (list.find((x) => x.main) || list[0])?.resolutions?.original?.url;
  } catch {
    return undefined;
  }
}

async function fromTvmaze(title: string, year?: number | null): Promise<Found | null> {
  const r = await fetch('https://api.tvmaze.com/search/shows?q=' + encodeURIComponent(title));
  if (!r.ok) throw new Error('TVmaze ' + r.status);
  const list = ((await r.json()) as MazeHit[]).filter((x) => x.show?.image && wordsOk(title, x.show.name));
  const exact = list.filter((x) => sameWords(title, x.show.name));
  const pool = exact.length ? exact : list;
  const pick = (year && pool.find((x) => x.show.premiered?.startsWith(String(year)))) || pool[0];
  const img = pick?.show.image?.original || pick?.show.image?.medium;
  return img ? { img, bg: await mazeBackground(pick!.show.id) } : null;
}

/* ---------- Wikipédia: o pôster do artigo (se for em pé) e o nome original do título ---------- */

interface WikiPage {
  index: number;
  title: string;
  description?: string;
  thumbnail?: { source: string; width?: number; height?: number };
  langlinks?: { '*': string }[];
  redirects?: { title: string }[];
}
interface WikiHit {
  /** pôster em pé do artigo, se tiver */
  img?: string;
  /** nome do artigo em inglês (costuma ser o nome original), sem o "(film)" do fim */
  en?: string;
}

const IS_MOVIE: Record<'pt' | 'en', RegExp> = {
  pt: /\bfilme\b|longa-metragem|curta-metragem|document[aá]rio|anima[cç][aã]o/i,
  en: /\bfilm\b|\bmovie\b|documentary|animated/i,
};
const IS_SERIES: Record<'pt' | 'en', RegExp> = {
  pt: /s[eé]rie|telenovela|novela|anime|mang[aá]|programa de televis[aã]o|minissérie/i,
  en: /\bseries\b|television|tv show|sitcom|anime|manga|miniseries|soap opera/i,
};
const noParens = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, '').trim();

async function wikiFind(g: Game, lang: 'pt' | 'en'): Promise<WikiHit | null> {
  const word = g.kind === 'series' ? (lang === 'pt' ? ' série' : ' TV series') : lang === 'pt' ? ' filme' : ' film';
  const q = g.title + (g.year ? ' ' + g.year : '') + word;
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=6` +
    `&gsrsearch=${encodeURIComponent(q)}&prop=pageimages|description|langlinks|redirects&piprop=thumbnail&pithumbsize=600&pilicense=any` +
    `&lllang=en&lllimit=max&rdprop=title&rdlimit=max`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Wikipédia ' + r.status);
  const j = await r.json();
  const pages: WikiPage[] = j.query?.pages ? Object.values(j.query.pages) : [];
  pages.sort((a, b) => a.index - b.index);
  const kindRe = g.kind === 'series' ? IS_SERIES[lang] : IS_MOVIE[lang];
  // o artigo certo tem o nome do título, ou um redirecionamento com esse nome ("Arquivo X" -> "The X-Files")
  const named = (p: WikiPage) => wordsOk(g.title, p.title) || (p.redirects || []).some((rd) => sameWords(g.title, rd.title));
  const right = pages.filter((p) => !/^(lista|list of)\b/i.test(p.title) && kindRe.test((p.description || '') + ' ' + p.title));
  let good = right.filter(named);
  // série com subtítulo na pasta ("Mashle Magia e Músculos"): serve o artigo que é o começo do nome ("Mashle")
  if (!good.length && g.kind === 'series') {
    const full = norm(g.title);
    good = right.filter((p) => norm(noParens(p.title)).length >= 5 && full.startsWith(norm(noParens(p.title))));
  }
  // com ano: prefere o artigo daquele ano ("Duna (2021)" e não o de 1984)
  const withYear = g.year ? good.find((p) => (p.description || '').includes(String(g.year)) || p.title.includes(String(g.year))) : undefined;
  const pick = withYear || good.find((p) => upright(p.thumbnail?.width, p.thumbnail?.height)) || good[0];
  if (!pick) return null;
  const t = pick.thumbnail;
  const en = lang === 'en' ? pick.title : pick.langlinks?.[0]?.['*'];
  return { img: t && upright(t.width, t.height) ? t.source : undefined, en: en ? noParens(en) : undefined };
}

/** imagem principal de um artigo da Wikipédia em inglês, pelo nome exato (só se for em pé) */
async function wikiImage(title: string): Promise<string | null> {
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=600&pilicense=any&titles=' +
    encodeURIComponent(title);
  const r = await fetch(url);
  if (!r.ok) throw new Error('Wikipédia ' + r.status);
  const pages: WikiPage[] = Object.values((await r.json()).query?.pages || {});
  const t = pages[0]?.thumbnail;
  return t && upright(t.width, t.height) ? t.source : null;
}

/* ---------- sem chave: junta as três fontes ---------- */

/** Fonte fora do ar não pode virar "não achei" guardado por dias: anota a falha e tenta na próxima visita. */
async function fromFree(g: Game): Promise<Found | null> {
  let failed = false;
  const soft = <T,>(p: Promise<T | null>): Promise<T | null> =>
    p.catch(() => {
      failed = true;
      return null;
    });
  const anime = g.short === 'ANIME';
  /** séries e animes: bases feitas pra isso, que sempre devolvem pôster de verdade */
  const shows = async (title: string) => (anime ? await soft(fromAniList(title)) : null) || (await soft(fromTvmaze(title, g.year)));

  let found: Found | null = null;
  if (g.kind === 'series') {
    // "Ruptura (Severance)": tenta o nome inteiro, depois o de dentro dos parênteses e o de fora
    const two = /^(.+?)\s*\(([^)]+)\)\s*$/.exec(g.title);
    for (const t of two ? [g.title, two[2], two[1]] : [g.title]) {
      found = await shows(t);
      if (found) break;
    }
  }
  if (!found) {
    const pt = await soft(wikiFind(g, 'pt'));
    const hit = pt?.img || pt?.en ? pt : (await soft(wikiFind(g, 'en'))) || pt;
    // a Wikipédia sabe o nome original: procura de novo com ele
    if (hit?.en && g.kind === 'series' && norm(hit.en) !== norm(g.title)) found = await shows(hit.en);
    if (!found && hit?.img) found = { img: hit.img };
    // artigo em português sem pôster (ou só com logotipo): o artigo em inglês costuma ter
    if (!found && hit?.en) {
      const img = await soft(wikiImage(hit.en));
      if (img) found = { img };
    }
  }
  if (!found && failed) throw new Error('fonte de capas fora do ar');
  return found;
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
    (HAS_TMDB ? fromTmdb(g).catch(() => null).then((f) => f || fromFree(g)) : fromFree(g))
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
        setTimeout(pump, HAS_TMDB ? 60 : 400);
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

/* O wsrv.nl não entrega imagem do AniList (domínio bloqueado) nem da Wikipédia (ela limita o wsrv):
   essas vão direto da origem, que já manda num tamanho razoável. */
const DIRECT = /^https:\/\/([\w-]+\.)*(anilist\.co|wikimedia\.org)\//;
/** a imagem veio sem passar pelo wsrv, então não está borrada: quem usa de fundo borra no CSS */
export const isSharp = (url: string) => !url.startsWith('https://wsrv.nl/');
/** O AniList só libera CORS pra quem manda a origem, e o navegador guarda a resposta sem ela (a do fundo
    borrado) e depois barra o pôster. Imagem de lá vai sempre sem CORS (o service worker não guarda). */
export const corsOk = (url: string) => !/^https:\/\/([\w-]+\.)*anilist\.co\//.test(url);

/** URLs pra tentar, em ordem (o Poster passa pra próxima se uma falhar). Vazio = sem pôster ainda. */
export function coverUrls(g: Game, w = 320, blur = false): string[] {
  const f = known[metaKey(g)];
  if (!f) {
    want(g);
    return [];
  }
  if (!f.img) return [];
  if (DIRECT.test(f.img)) return [f.img];
  return [proxy(f.img, w, blur), f.img];
}

/** imagem larga pro fundo do destaque; sem ela, nada (o destaque usa o pôster) */
export function backdropUrl(g: Game, w = 1280): string | undefined {
  const bg = known[metaKey(g)]?.bg;
  return bg ? (DIRECT.test(bg) ? bg : proxy(bg, w, false)) : undefined;
}

export function initCovers(change: () => void): void {
  onChange = change;
  known = storage.get<Record<string, Found>>(KEY, {});
  storage.remove('ppv-capas-v1');
  storage.remove('ppv-capas-v2');
}

/** Busca em segundo plano os pôsteres que faltam (os primeiros da lista primeiro). */
export function warmCovers(games: Game[]): void {
  games.forEach(want);
}
