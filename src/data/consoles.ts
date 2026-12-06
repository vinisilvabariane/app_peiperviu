import type { ConsoleInfo } from '../types';
import { hash, norm } from '../lib/format';

/* Categorias conhecidas (pastas da raiz do Drive): cor, selo e o tipo de conteúdo.
   A chave é o nome da pasta "normalizado": minúsculas, só letras e números,
   sem o que estiver entre parênteses. Pasta com outro nome também funciona: ganha uma cor
   própria e o tipo é adivinhado pelo nome. */
interface KnownCategory extends ConsoleInfo {
  keys: string[];
}

export const CATEGORIES: KnownCategory[] = [
  { keys: ['filmes', 'filme', 'movies', 'movie', 'cinema'], short: 'FILME', color: '#d6402b', kind: 'movie' },
  { keys: ['series', 'serie', 'tv', 'tvshows', 'seriados'], short: 'SÉRIE', color: '#2f5fd0', kind: 'series' },
  { keys: ['animes', 'anime'], short: 'ANIME', color: '#d23c8a', kind: 'series' },
  { keys: ['desenhos', 'desenho', 'cartoons', 'animacoes', 'animacao'], short: 'DESENHO', color: '#e08a1e', kind: 'series' },
  { keys: ['documentarios', 'documentario', 'docs', 'documentaries'], short: 'DOC', color: '#3a8f5c', kind: 'movie' },
  { keys: ['infantil', 'kids', 'criancas'], short: 'KIDS', color: '#1fa3b8', kind: 'movie' },
  { keys: ['novelas', 'novela'], short: 'NOVELA', color: '#b0472f', kind: 'series' },
  { keys: ['doramas', 'dorama', 'kdramas', 'kdrama'], short: 'DORAMA', color: '#8a52c9', kind: 'series' },
  { keys: ['shows', 'musica', 'musicais', 'concertos'], short: 'SHOW', color: '#6d5a2f', kind: 'movie' },
  { keys: ['especiais', 'standup', 'comedia'], short: 'ESPECIAL', color: '#5b6576', kind: 'movie' },
];

export const HOME_TINT = '#d6402b';

/** dublado / com áudio ou legenda em português */
export function isPtBr(s: string): boolean {
  return /pt[\s_.-]?br|brazil|brasil|portugu|dublad|dual[\s_.-]?audio|nacional/i.test(s);
}

export function consoleInfo(folderName: string): ConsoleInfo {
  const clean = folderName.replace(/\([^)]*\)/g, ' ').replace(/\bpt[\s_-]?br\b/gi, ' ').trim();
  const base = norm(clean);
  const known = CATEGORIES.find((c) => c.keys.includes(base));
  if (known) return { short: known.short, color: known.color, kind: known.kind };
  const kind = /s[eé]rie|anime|desenho|novela|dorama|temporada|season|tv/i.test(clean) ? 'series' : 'movie';
  const short = clean.split(/\s+/)[0]?.slice(0, 8).toUpperCase() || '?';
  return { short, color: `hsl(${hash(folderName) % 360} 55% 45%)`, kind };
}
