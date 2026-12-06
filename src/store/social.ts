import { create } from 'zustand';
import { api, setAuth } from '../lib/api';
import { storage } from '../lib/format';
import { forgetMine } from '../lib/userData';
import type { Account, Comment, FeedData, Game, Review } from '../types';
import { useUi } from './ui';

/* Conta (apelido + senha numérica) e a comunidade: avaliações (os posts), curtidas e comentários.
   Sem conta o site não abre (o Apps Script recusa tudo sem o token). A conta fica neste navegador. */
const KEY = 'ppv-conta-v1';

/** id de um post: "apelido em minúsculas|id do jogo" (o mesmo que o Apps Script usa) */
export const postId = (r: Pick<Review, 'nick' | 'jogo'>) => r.nick.toLowerCase() + '|' + r.jogo;

interface SocialState {
  me: Account | null;
  reviews: Review[];
  /** post -> apelidos de quem curtiu */
  likes: Record<string, string[]>;
  /** post -> comentários, do mais velho pro mais novo */
  comments: Record<string, Comment[]>;
  status: 'idle' | 'loading' | 'ok' | 'error';
  error: string;
  /** baixa a comunidade (uma vez por visita, ou de novo com force) */
  load: (force?: boolean) => Promise<void>;
  /** entra ou cria a conta; devolve a mensagem de erro, ou '' se deu certo */
  login: (nick: string, pin: string) => Promise<string>;
  logout: () => void;
  /** salva a avaliação de quem está logado; devolve a mensagem de erro, ou '' */
  rate: (g: Game, nota: number, texto: string, zerou: boolean) => Promise<string>;
  unrate: (g: Game) => Promise<string>;
  toggleLike: (post: string) => Promise<void>;
  comment: (post: string, texto: string) => Promise<string>;
  uncomment: (c: Comment) => Promise<void>;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const msg = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  // Apps Script antigo (sem as funções novas): avisa o que fazer em vez de "função inválida"
  return /função inválida|doPost|Unexpected token|JSON/i.test(m) ? 'O servidor está desatualizado: publique a versão nova do Apps Script.' : m;
};
const toast = (t: string) => useUi.getState().toast(t);

function group<T extends { post: string }>(list: T[]): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  list.forEach((x) => (out[x.post] ||= []).push(x));
  return out;
}

export const useSocial = create<SocialState>((set, get) => {
  const me = storage.get<Account | null>(KEY, null);
  setAuth(me?.token || '', () => get().logout());

  return {
    me,
    reviews: [],
    likes: {},
    comments: {},
    status: 'idle',
    error: '',

    async load(force = false) {
      if (!get().me || get().status === 'loading' || (get().status === 'ok' && !force)) return;
      set({ status: 'loading', error: '' });
      try {
        const raw: FeedData | Review[] = await api.feed();
        // Apps Script antigo manda só a lista de avaliações: mostra elas, sem curtidas nem comentários
        const d: FeedData = Array.isArray(raw) ? { avaliacoes: raw, curtidas: [], comentarios: [] } : raw;
        const likes: Record<string, string[]> = {};
        d.curtidas.forEach((l) => (likes[l.post] ||= []).push(l.nick));
        set({ reviews: d.avaliacoes, likes, comments: group(d.comentarios), status: 'ok' });
      } catch (e) {
        set({ status: 'error', error: msg(e) });
      }
    },

    async login(nick, pin) {
      try {
        const r = await api.login(nick.trim(), pin);
        const me = { nick: r.nick, token: r.token };
        storage.set(KEY, me);
        setAuth(me.token);
        set({ me, status: 'idle' });
        toast(r.novo ? 'Conta criada. Bem-vindo, ' + r.nick + '!' : 'Oi de novo, ' + r.nick + '!');
        return '';
      } catch (e) {
        return msg(e);
      }
    },

    logout() {
      forgetMine();
      storage.remove(KEY);
      setAuth('');
      set({ me: null, reviews: [], likes: {}, comments: {}, status: 'idle' });
    },

    async rate(g, nota, texto, zerou) {
      const me = get().me;
      if (!me) return 'Entre pra avaliar.';
      try {
        const r = await api.rate({ jogo: g.key, titulo: g.title, console: g.short, nota, zerou, texto: texto.trim() });
        set({ reviews: [r, ...get().reviews.filter((x) => !(x.jogo === g.key && same(x.nick, me.nick)))] });
        toast('Avaliação publicada');
        return '';
      } catch (e) {
        return msg(e);
      }
    },

    async unrate(g) {
      const me = get().me;
      if (!me) return 'Entre pra avaliar.';
      try {
        await api.unrate(g.key);
        const post = postId({ nick: me.nick, jogo: g.key });
        const { [post]: _l, ...likes } = get().likes;
        const { [post]: _c, ...comments } = get().comments;
        set({ reviews: get().reviews.filter((x) => !(x.jogo === g.key && same(x.nick, me.nick))), likes, comments });
        toast('Avaliação apagada');
        return '';
      } catch (e) {
        return msg(e);
      }
    },

    async toggleLike(post) {
      const me = get().me;
      if (!me) return;
      const flip = () => {
        const list = get().likes[post] || [];
        const on = list.some((n) => same(n, me.nick));
        set({ likes: { ...get().likes, [post]: on ? list.filter((n) => !same(n, me.nick)) : [...list, me.nick] } });
      };
      flip(); // na hora; se o servidor recusar, desfaz
      try {
        await api.like(post);
      } catch (e) {
        flip();
        toast(msg(e));
      }
    },

    async comment(post, texto) {
      try {
        const c = await api.comment(post, texto.trim());
        set({ comments: { ...get().comments, [post]: [...(get().comments[post] || []), c] } });
        return '';
      } catch (e) {
        return msg(e);
      }
    },

    async uncomment(c) {
      try {
        await api.uncomment(c.id);
        set({ comments: { ...get().comments, [c.post]: (get().comments[c.post] || []).filter((x) => x.id !== c.id) } });
      } catch (e) {
        toast(msg(e));
      }
    },
  };
});

export const isMine = (r: { nick: string }, me: Account | null) => !!me && same(r.nick, me.nick);
