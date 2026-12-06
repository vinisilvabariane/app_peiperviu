import type { ApiConsole, ApiEp, ApiFile, Comment, MyData, Review, SyncOp } from '../types';
import { applyOps } from '../lib/sync';
import { hash } from '../lib/format';

/* Dados de exemplo: usados com VITE_USE_MOCK=1, pra mexer no site sem depender do Drive.
   "Nome/arquivo" = título numa pasta; "Nome/Temporada 1/arquivo" = série com temporadas. */
const DAY = 864e5;
const now = Date.now();

const eps = (show: string, tag: string, seasons: number[]) =>
  seasons.flatMap((n, si) => Array.from({ length: n }, (_, i) => `${show}/Temporada ${si + 1}/${tag}.S${String(si + 1).padStart(2, '0')}E${String(i + 1).padStart(2, '0')}.1080p.WEB-DL.mkv`));

const data: Record<string, string[]> = {
  Filmes: [
    'Matrix (1999).mkv',
    'Interestelar.2014.1080p.BluRay.x264.DUAL-AUDIO.mkv',
    'Interestelar.2014.1080p.BluRay.x264.DUAL-AUDIO.srt',
    'Duna Parte Dois (2024)/Duna.Parte.Dois.2024.2160p.WEB-DL.mkv',
    'Duna Parte Dois (2024)/Duna.Parte.Dois.2024.2160p.WEB-DL.srt',
    'Cidade de Deus (2002) Nacional.mp4',
    'O Poderoso Chefão (1972).mkv',
    'Homem-Aranha no Aranhaverso (2018) Dublado.mp4',
    'Vingadores Ultimato 2019 1080p.mkv',
    'Toy Story (1995) DUBLADO.mp4',
    'Parasita (2019).mkv',
    'Mad Max Estrada da Furia 2015.mkv',
    'Jurassic Park (1993).mkv',
    'Star Wars Uma Nova Esperanca (1977).mkv',
  ],
  Séries: [
    ...eps('Breaking Bad', 'Breaking.Bad', [7, 13]),
    ...eps('Dark', 'Dark', [10, 8]),
    ...eps('Ruptura (Severance)', 'Severance', [9]),
    'Chernobyl/Chernobyl.E01.1080p.mkv',
    'Chernobyl/Chernobyl.E02.1080p.mkv',
    'Chernobyl/Chernobyl.E03.1080p.mkv',
    ...eps('The Office (2005)', 'The.Office.US', [6, 22]),
  ],
  Animes: [...eps('Cowboy Bebop', 'Cowboy.Bebop', [26]), ...eps('Naruto Dublado', 'Naruto', [12])],
  Documentários: ['Free Solo (2018).mkv', 'Nosso Planeta/Nosso.Planeta.E01.mkv', 'Nosso Planeta/Nosso.Planeta.E02.mkv'],
};

const consoles: ApiConsole[] = Object.keys(data).map((name, i) => ({ id: 'c' + i, name }));

function games(id: string): ApiFile[] {
  const name = consoles.find((c) => c.id === id)!.name;
  const out: ApiFile[] = [];
  const folders = new Map<string, ApiFile>();
  data[name].forEach((f, i) => {
    const parts = f.split('/');
    const file = parts.pop()!;
    const size = Math.round((300 + (hash(f) % 3500)) * 1024 * 1024);
    const updated = now - (hash(f) % 300) * DAY;
    if (!parts.length) {
      if (/\.(srt|ass|vtt)$/i.test(file)) return;
      out.push({ id: id + '_' + i, file, size, updated, path: [] });
      return;
    }
    const top = parts[0];
    let t = folders.get(top);
    if (!t) {
      t = { id: id + '_f' + folders.size, file: top, size: 0, updated: 0, folder: true, path: [], eps: [] };
      folders.set(top, t);
      out.push(t);
    }
    const ep: ApiEp = { id: id + '_' + i, file, size, updated, path: parts.slice(1) };
    t.eps!.push(ep);
    t.size = (t.size || 0) + size;
    t.updated = Math.max(t.updated, updated);
  });
  return out;
}

const later = <T,>(v: T | (() => T)) =>
  new Promise<T>((res, rej) =>
    setTimeout(() => {
      try {
        res(typeof v === 'function' ? (v as () => T)() : v);
      } catch (e) {
        rej(e);
      }
    }, 150 + Math.random() * 500),
  );

/* Listas de cada pessoa (assistidos, continuar, minha lista): no localStorage, pra durar como a planilha. */
const MEUS_KEY = 'ppv-mock-meus';
const meus = (): Record<string, MyData> => JSON.parse(localStorage.getItem(MEUS_KEY) || '{}');
const vazio = (): MyData => ({ assistidos: [], continuar: [], lista: [] });
const quem = (token: unknown) => String(token || '').split('.')[0].toLowerCase();

export function mockCall(fn: string, a?: unknown, token?: string): Promise<unknown> {
  if (fn === 'getMeus') return later(() => meus()[quem(token)] || vazio());
  if (fn === 'getFeed') return later(() => ({ avaliacoes: [...reviews].sort((x, y) => y.t - x.t), curtidas: [...likes], comentarios: [...comments] }));
  // modo de exemplo: "?processando" no endereço finge que o Drive ainda está convertendo os vídeos
  if (fn === 'getVideo') return later(() => Object.fromEntries(String(a).split(',').map((id) => [id, !/processando/.test(location.href)])));
  return later(fn === 'getGames' ? games(String(a)) : consoles);
}

/* Contas e avaliações de exemplo, só na memória (somem ao recarregar). Senha de todos: 1234. */
const users: Record<string, string> = { ana: '1234', beto: '1234' };
const reviews: Review[] = [
  { t: now - 3600e3, nick: 'Ana', jogo: 'c0_1', titulo: 'Interestelar', console: 'Filmes', nota: 5, zerou: true, texto: 'Chorei na cena das mensagens. De novo.' },
  { t: now - 26 * 3600e3, nick: 'Beto', jogo: 'c0_1', titulo: 'Interestelar', console: 'Filmes', nota: 4, zerou: true, texto: '' },
  { t: now - 3 * DAY, nick: 'Beto', jogo: 'c1_f0', titulo: 'Breaking Bad', console: 'Séries', nota: 5, zerou: false, texto: 'Na segunda temporada e já viciado.' },
];

const likes: { nick: string; post: string }[] = [
  { nick: 'Beto', post: 'ana|c0_1' },
  { nick: 'Ana', post: 'beto|c1_f0' },
];
const comments: Comment[] = [
  { id: 'k1', t: now - 50 * 60e3, nick: 'Beto', post: 'ana|c0_1', texto: 'A trilha do Hans Zimmer faz metade do trabalho' },
  { id: 'k2', t: now - 2 * DAY, nick: 'Ana', post: 'beto|c1_f0', texto: 'Espera a terceira!' },
];

export function mockPost(b: Record<string, unknown>): Promise<unknown> {
  return later(() => {
    const nick = String(b.token || '').split('.')[0];
    if (b.fn === 'entrar') {
      const n = String(b.nick).trim();
      const k = n.toLowerCase();
      if (users[k] && users[k] !== b.pin) throw new Error('Senha errada pra esse apelido.');
      const novo = !users[k];
      users[k] = String(b.pin);
      return { nick: n, token: n + '.mock', novo };
    }
    if (b.fn === 'avaliar') {
      const r: Review = { t: Date.now(), nick, jogo: String(b.jogo), titulo: String(b.titulo), console: String(b.console), nota: Number(b.nota), zerou: !!b.zerou, texto: String(b.texto || '') };
      const i = reviews.findIndex((x) => x.nick.toLowerCase() === nick.toLowerCase() && x.jogo === r.jogo);
      if (i >= 0) reviews.splice(i, 1);
      reviews.push(r);
      return r;
    }
    if (b.fn === 'apagarAvaliacao') {
      const i = reviews.findIndex((x) => x.nick.toLowerCase() === nick.toLowerCase() && x.jogo === b.jogo);
      if (i >= 0) reviews.splice(i, 1);
      return { ok: true };
    }
    if (b.fn === 'curtir') {
      const i = likes.findIndex((x) => x.nick.toLowerCase() === nick.toLowerCase() && x.post === b.post);
      if (i >= 0) likes.splice(i, 1);
      else likes.push({ nick, post: String(b.post) });
      return { curtiu: i < 0 };
    }
    if (b.fn === 'comentar') {
      const c: Comment = { id: Math.random().toString(36).slice(2, 10), t: Date.now(), nick, post: String(b.post), texto: String(b.texto) };
      comments.push(c);
      return c;
    }
    if (b.fn === 'salvar') {
      const all = meus();
      all[quem(b.token)] = applyOps(all[quem(b.token)] || vazio(), b.ops as SyncOp[]);
      localStorage.setItem(MEUS_KEY, JSON.stringify(all));
      return { ok: true };
    }
    if (b.fn === 'apagarComentario') {
      const i = comments.findIndex((x) => x.id === b.id);
      if (i >= 0) comments.splice(i, 1);
      return { ok: true };
    }
    throw new Error('função inválida');
  });
}
