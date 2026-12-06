import type { Game } from '../types';
import { coverWords, knownOverview, nearWord } from './covers';
import { norm, storage } from './format';

/* Sinopse: a do TMDB (quando o pôster veio de lá) ou o resumo do artigo na Wikipédia
   (português; se não achar, inglês). Só aceita o artigo se for de filme/série e o nome bater.
   Fica guardada no navegador por 30 dias. */

export interface Synopsis {
  text: string;
  title: string;
  lang: 'pt' | 'en';
  url: string;
}

const TTL = 30 * 864e5;
const MISS_TTL = 7 * 864e5;
const inflight: Record<string, Promise<Synopsis | null>> = {};

function wordsOk(title: string, wikiTitle: string): boolean {
  const want = coverWords(title).filter((w) => w.length > 1 || /\d/.test(w));
  const have = coverWords(wikiTitle.replace(/\([^)]*\)/g, ' '));
  if (!want.length) return false;
  const miss = want.filter((w) => !have.some((h) => nearWord(w, h))).length;
  return miss === 0 || (want.length >= 3 && miss === 1);
}

interface WikiPage {
  index: number;
  title: string;
  description?: string;
  extract?: string;
}

function isRight(p: WikiPage, g: Game, lang: 'pt' | 'en'): boolean {
  if (/^(lista|list of)\b/i.test(p.title)) return false;
  const d = (p.description || '') + ' ' + p.title + ' ' + (p.extract || '').slice(0, 260);
  if (g.kind === 'series') return lang === 'pt' ? /s[eé]rie|novela|anime|programa de televis/i.test(d) : /series|television|sitcom|anime|show/i.test(d);
  return lang === 'pt' ? /\bfilme\b|longa-metragem|document[aá]rio/i.test(d) : /\bfilm\b|movie|documentary/i.test(d);
}

const clean = (t: string) => String(t).replace(/\s*\(\s*\)/g, '').replace(/\s+([,.])/g, '$1').replace(/\s{2,}/g, ' ').trim();

async function search(g: Game, lang: 'pt' | 'en'): Promise<Synopsis | null> {
  const word = g.kind === 'series' ? (lang === 'pt' ? ' série' : ' TV series') : lang === 'pt' ? ' filme' : ' film';
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=5` +
    `&gsrsearch=${encodeURIComponent(g.title + (g.year ? ' ' + g.year : '') + word)}` +
    '&prop=extracts|description&exintro=1&explaintext=1&exsentences=5&exlimit=5';
  const r = await fetch(url);
  if (!r.ok) throw new Error('Wikipédia ' + r.status);
  const j = await r.json();
  const pages: WikiPage[] = j.query?.pages ? Object.values(j.query.pages) : [];
  pages.sort((a, b) => a.index - b.index);
  const good = pages.filter((p) => p.extract && isRight(p, g, lang) && wordsOk(g.title, p.title));
  const pg = (g.year && good.find((p) => (p.description || '').includes(String(g.year)) || p.title.includes(String(g.year)))) || good[0];
  if (!pg) return null;
  return {
    text: clean(pg.extract!),
    title: pg.title,
    lang,
    url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, '_'))}`,
  };
}

export function getSynopsis(g: Game): Promise<Synopsis | null> {
  const tmdb = knownOverview(g);
  if (tmdb) return Promise.resolve({ text: tmdb, title: g.title, lang: 'pt', url: '' });
  const k = 'ppv-sinopse-v1:' + norm(g.title) + (g.year || '') + g.kind;
  const c = storage.get<{ t: number; d: Synopsis | null } | null>(k, null);
  if (c && Date.now() - c.t < (c.d ? TTL : MISS_TTL)) return Promise.resolve(c.d);
  if (!inflight[k]) {
    inflight[k] = search(g, 'pt')
      .then((d) => d || search(g, 'en'))
      .then((d) => {
        storage.set(k, { t: Date.now(), d });
        return d;
      })
      .finally(() => delete inflight[k]);
  }
  return inflight[k];
}

export const wikiSearchUrl = (g: Game) =>
  'https://pt.wikipedia.org/w/index.php?search=' + encodeURIComponent(g.title + (g.year ? ' ' + g.year : '') + (g.kind === 'series' ? ' série' : ' filme'));
