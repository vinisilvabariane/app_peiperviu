/** minúsculas, sem acento, só letras e números */
export function norm(s: string): string {
  return String(s).toLowerCase().normalize('NFD').replace(/[^\x00-\x7F]/g, '').replace(/[^a-z0-9]/g, '');
}

export function hash(s: string): number {
  let h = 0;
  s = String(s);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function rnd(n: number): number {
  return Math.floor(Math.random() * n);
}

export function fmtSize(bytes: number): string {
  if (!bytes) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let b = bytes;
  let i = 0;
  while (b >= 1024 && i < u.length - 1) {
    b /= 1024;
    i++;
  }
  return (b < 10 && i ? b.toFixed(1).replace('.', ',') : Math.round(b)) + ' ' + u[i];
}

export function fmtNum(n: number): string {
  return n.toLocaleString('pt-BR');
}

export function plural(n: number, one: string, many: string): string {
  return fmtNum(n) + ' ' + (n === 1 ? one : many);
}

export function fmtDate(t: number): string {
  return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ---------- nomes de arquivo de filme e série ----------
   "Interestelar.2014.1080p.BluRay.x264.DUAL-AUDIO.mkv" -> título "Interestelar", ano 2014,
   tags ["1080p", "Dual áudio"]. Tudo que vem depois do ano ou da primeira marca técnica sai. */

/** marcas técnicas: onde elas começam, o título acabou */
const JUNK =
  /\b(2160p|1080p|720p|480p|4k|uhd|hdr10?|dv|blu-?ray|bdrip|brrip|web-?dl|web-?rip|webrip|web|hdtv|hdrip|dvdrip|dvd|remux|x26[45]|h\.?26[45]|hevc|avc|xvid|divx|aac|ac3|eac3|ddp?5\.?1|dts|atmos|10bit|dual|dublado|legendado|leg|dub|nacional|pt-?br|multi|extended|unrated|imax|proper|repack|complet[ao]|temporada|season|s\d{1,2}(e\d{1,3})?)\b/i;
const QUALITY = /\b(2160p|4k|1080p|720p|480p)\b/i;

/** sobra no fim de um nome cortado: espaço, traço ou parêntese/colchete/chave que abriu e não fechou */
const OPEN_END = /[\s\-–([{]+$/;

const titleCase = (s: string) => (s === s.toLowerCase() ? s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : s);

/** Separa título, ano, tags (qualidade, áudio) e extensão a partir do nome do arquivo ou da pasta. */
export function parseName(file: string, isFolder?: boolean) {
  const m = isFolder ? null : /\.([a-z0-9]{2,4})$/i.exec(file);
  const base = m ? file.slice(0, m.index) : file;
  const ext = isFolder ? 'pasta' : m ? m[1].toLowerCase() : '';

  // pontos e _ no lugar de espaços ("Matrix.1999.1080p")
  let s = base;
  if (!/\s/.test(s) || (s.match(/\./g) || []).length >= 3) s = s.replace(/[._]+/g, ' ');
  s = s.replace(/_/g, ' ');

  const tags: string[] = [];
  const q = QUALITY.exec(s);
  if (q) tags.push(q[1].toLowerCase() === '4k' ? '4K' : q[1].toLowerCase());
  if (/dual[\s-]?(audio|áudio)?\b/i.test(s)) tags.push('Dual áudio');
  else if (/dublad|\bdub\b|nacional/i.test(s)) tags.push('Dublado');
  else if (/legendad|\bleg\b/i.test(s)) tags.push('Legendado');

  // ano: o primeiro que não está no começo ("2012 (2009)" é o filme 2012, de 2009)
  let year: number | null = null;
  let cut = s.length;
  const years = [...s.matchAll(/(^|[\s([{-])((?:19[0-9]|20[0-4])\d)(?=$|[\s)\]}-])/g)];
  const y = years.find((x) => (x.index || 0) + x[1].length > 0) || null;
  if (y) {
    year = Number(y[2]);
    cut = Math.min(cut, (y.index || 0) + y[1].length);
  }
  const j = JUNK.exec(s);
  if (j && j.index > 0) cut = Math.min(cut, j.index);

  let title = s
    .slice(0, cut)
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ') // [YTS.MX], {grupo}
    .replace(/\(([^)]*)\)/g, (_, inner: string) => (/^\d{4}$/.test(inner) ? ' ' : ' (' + inner + ') '))
    .replace(OPEN_END, '') // "Filme [1080p]" cortado no 1080p deixava "Filme ["
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) title = s.replace(/\s+/g, ' ').trim() || base;
  title = titleCase(title).replace(/\s*\(\s*\)/g, '');
  return { base, ext, tags, title, year };
}

/** Temporada e episódio pelo nome do arquivo (S01E02, 1x02, "Episódio 2") e da pasta ("Temporada 1"). */
export function parseEpisode(file: string, path: string[]): { season: number | null; ep: number | null; name: string } {
  const b = file.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[._]+/g, ' ');
  let season: number | null = null;
  let ep: number | null = null;
  let rest = '';
  let m = /\bS(\d{1,2})\s?E(\d{1,3})\b/i.exec(b) || /\b(\d{1,2})x(\d{2,3})\b/i.exec(b);
  if (m) {
    season = Number(m[1]);
    ep = Number(m[2]);
    rest = b.slice((m.index || 0) + m[0].length);
  } else if ((m = /\b(?:ep(?:is[oó]dio)?|e|cap(?:[ií]tulo)?)\s?(\d{1,4})\b/i.exec(b))) {
    ep = Number(m[1]);
    rest = b.slice((m.index || 0) + m[0].length);
  }
  if (season == null) {
    for (const p of path) {
      const t = /\b(?:temporada|season|temp|s)\s?(\d{1,2})\b|^(\d{1,2})[ªa]?\s?temporada/i.exec(p);
      if (t) season = Number(t[1] || t[2]);
    }
  }
  // nome do episódio: o que sobra depois do número, até a primeira marca técnica
  const j = JUNK.exec(rest);
  const name = (j ? rest.slice(0, j.index) : rest)
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ') // [grupo], {tag}
    .replace(/^[\s\-–:.]+|[\s\-–:.([{]+$/g, '') // "Paraíso [1080p]" cortado no 1080p deixava "Paraíso ["
    .replace(/\s+/g, ' ')
    .trim();
  return { season, ep, name: ep != null && name.length > 1 && name.length < 70 ? name : '' };
}

/** localStorage que nunca estoura erro (modo privado, sem espaço, etc.) */
export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* sem acesso ou sem espaço: segue sem guardar */
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ok */
    }
  },
};
