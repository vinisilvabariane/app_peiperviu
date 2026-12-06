import type { MyData, SyncOp } from '../types';
import { api } from './api';
import { storage } from './format';

/* Fila de mudanças pra planilha (assistidos, "continuar assistindo", Minha lista).
   A tela muda na hora; as mudanças esperam um instante, vão juntas num POST só e,
   se a internet cair, ficam guardadas no navegador e saem na próxima chance. */

const KEY = 'ppv-fila-v1';
const LOTE = 200;

let queue: SyncOp[] = storage.get<SyncOp[]>(KEY, []);
let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;

const save = () => storage.set(KEY, queue);
const schedule = (ms: number) => {
  clearTimeout(timer);
  timer = setTimeout(flush, ms);
};

export function enqueue(...ops: SyncOp[]) {
  const t = Date.now();
  ops.forEach((o) => {
    // o player manda onde parou de tempos em tempos: só a última posição de cada título precisa ir
    const prev = queue[queue.length - 1];
    if (!busy && prev && o.l === 'continuar' && o.a === 'add' && prev.l === 'continuar' && prev.a === 'add' && prev.jogo === o.jogo) queue.pop();
    queue.push({ t, ...o });
  });
  save();
  schedule(700);
}

export async function flush() {
  if (busy || !queue.length) return;
  busy = true;
  const batch = queue.slice(0, LOTE);
  try {
    await api.save(batch);
    queue = queue.slice(batch.length);
    save();
    if (queue.length) schedule(0);
  } catch {
    schedule(20_000); // tenta de novo mais tarde
  } finally {
    busy = false;
  }
}

/** mudanças que ainda não chegaram na planilha */
export const pendingOps = () => queue.slice();

/** saiu da conta: o que estava na fila não é de mais ninguém */
export function clearQueue() {
  clearTimeout(timer);
  queue = [];
  save();
}

/** Aplica mudanças numa cópia das listas, com a mesma regra do Apps Script. */
export function applyOps(data: MyData, ops: SyncOp[]): MyData {
  const out: MyData = { assistidos: [...data.assistidos], continuar: [...data.continuar], lista: [...data.lista] };
  ops.forEach((o) => {
    const ep = o.ep || '';
    out[o.l] = out[o.l].filter((r) => !(r.jogo === o.jogo && (o.l !== 'assistidos' || ep === '*' || r.ep === ep)));
    if (o.a === 'add') out[o.l].push({ t: o.t || Date.now(), jogo: o.jogo, ep: ep === '*' ? '' : ep, ...(o.s ? { s: o.s, d: o.d || 0 } : {}) });
  });
  return out;
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => flush());
  // fechando ou trocando de aba: manda o que falta
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}
