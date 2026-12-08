import { mockCall, mockPost } from '../data/mock';
import type { Account, ApiConsole, ApiFile, Comment, FeedData, MyData, Review, SyncOp } from '../types';

/* Ponte com o Apps Script que lê as pastas do Drive.
   Dá pra trocar a URL (ou ligar os dados de exemplo) pelo .env.local — veja .env.example.
   Cole aqui a URL do Web App (termina em /exec) depois de implantar o apps-script/Code.gs. */
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbzxQEvQYHgBjJRwC5a_p2da25k2jjtgcHdT5YzmQCMXxbbwenRcL_FJrTh_eSJNLWnZ/exec';
const NO_API = 'O site ainda não foi ligado ao Apps Script: cole a URL do Web App em src/lib/api.ts (DEFAULT_API_URL) ou em VITE_API_URL.';

const API_URL: string = import.meta.env.VITE_API_URL || DEFAULT_API_URL;

/* Ponte de vídeo (cloudflare/worker.js): é dela que o player pega os vídeos. Ela busca o arquivo no Drive
   como dono, então o limite de download do Google pra quem não tem conta não atrapalha. */
const DEFAULT_VIDEO_URL = 'https://peiperviu-video.vinisilvabariane10.workers.dev';
const VIDEO_URL: string = (import.meta.env.VITE_VIDEO_URL || DEFAULT_VIDEO_URL).replace(/\/+$/, '');
export const USE_MOCK: boolean = import.meta.env.VITE_USE_MOCK === '1';

const TIMEOUT_MS = 120_000;

/* Login: o Apps Script só responde com o token de quem entrou.
   A store da conta passa o token pra cá e diz o que fazer quando ele não vale mais. */
let token = '';
let onExpired: () => void = () => {};
export function setAuth(t: string, expired?: () => void) {
  token = t;
  if (expired) onExpired = expired;
}
/** endereço do vídeo pro player: a ponte só entrega pra quem está logado no site */
export const videoUrl = (id: string) => VIDEO_URL + '/v/' + encodeURIComponent(id) + '?t=' + encodeURIComponent(token);
/** a ponte de vídeo recusou o login: a sessão acabou */
export const sessionExpired = () => onExpired();
/** recusa de login: a sessão acabou (segredo trocado, conta apagada…) */
const expired = (m: string) => /sessão expirou/i.test(m);

async function call<T>(fn: string, a?: string | boolean, b?: string | boolean): Promise<T> {
  if (USE_MOCK) return mockCall(fn, a, token) as Promise<T>;
  if (!API_URL) throw new Error(NO_API);

  let url = API_URL + '?fn=' + encodeURIComponent(fn) + '&t=' + encodeURIComponent(token);
  if (a !== undefined) url += '&a=' + encodeURIComponent(a);
  if (b !== undefined) url += '&b=' + encodeURIComponent(b);

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (j && j.error) {
      if (expired(j.error)) onExpired();
      throw new Error(j.error);
    }
    return j as T;
  } finally {
    clearTimeout(timer);
  }
}

/* Gravações vão por POST, com o corpo em texto puro: assim o navegador não faz a consulta
   prévia de CORS (que o Apps Script não responde) e a senha não aparece no endereço. */
async function post<T>(body: Record<string, unknown>): Promise<T> {
  if (USE_MOCK) return mockPost({ token, ...body }) as Promise<T>;
  if (!API_URL) throw new Error(NO_API);
  let r: Response;
  try {
    r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token, ...body }) });
  } catch {
    throw new Error('Sem conexão com o servidor. Tente de novo.');
  }
  if (!r.ok) throw new Error('O servidor respondeu com erro ' + r.status + '.');
  const j = await r.json();
  if (j && j.error) {
    if (expired(j.error)) onExpired();
    throw new Error(j.error);
  }
  return j as T;
}

export const api = {
  /** force = manda o Apps Script esquecer o cache e reler o Drive */
  consoles: (force = false) => call<ApiConsole[]>(force ? 'clearCache' : 'getConsoles', false),
  games: (consoleId: string) => call<ApiFile[]>('getGames', consoleId, false),
  feed: () => call<FeedData>('getFeed'),
  /** entra com o apelido; se ele não existe, cria a conta */
  login: (nick: string, pin: string) => post<Account & { novo: boolean }>({ fn: 'entrar', nick, pin }),
  rate: (r: Pick<Review, 'jogo' | 'titulo' | 'console' | 'nota' | 'zerou' | 'texto'>) => post<Review>({ fn: 'avaliar', ...r }),
  unrate: (jogo: string) => post<{ ok: true }>({ fn: 'apagarAvaliacao', jogo }),
  like: (postId: string) => post<{ curtiu: boolean }>({ fn: 'curtir', post: postId }),
  comment: (postId: string, texto: string) => post<Comment>({ fn: 'comentar', post: postId, texto }),
  uncomment: (id: string) => post<{ ok: true }>({ fn: 'apagarComentario', id }),
  /** assistidos, "continuar assistindo" e Minha lista de quem está logado */
  mine: () => call<MyData>('getMeus'),
  save: (ops: SyncOp[]) => post<{ ok: true }>({ fn: 'salvar', ops }),
};
