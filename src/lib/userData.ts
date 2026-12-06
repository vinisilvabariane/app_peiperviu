import { useFavs } from '../store/favorites';
import { useWatching } from '../store/watching';
import type { SyncOp } from '../types';
import { api } from './api';
import { storage } from './format';
import { applyOps, clearQueue, enqueue, flush, pendingOps } from './sync';

/* Assistidos, "continuar assistindo" e Minha lista: a planilha manda.
   Ao entrar, baixa o que é da pessoa (somando o que ainda está na fila) e troca o que há no navegador. */

const SYNCED = 'ppv-sincronizado-v1';

export async function pullMine(nick: string) {
  let remote;
  try {
    remote = await api.mine();
  } catch {
    return; // sem internet ou Apps Script antigo: fica com o que está no navegador
  }
  const who = nick.toLowerCase();
  const done = storage.get<string[]>(SYNCED, []);
  const empty = !remote.assistidos.length && !remote.continuar.length && !remote.lista.length;

  // primeira vez desta conta com a planilha: leva junto o que já estava salvo neste navegador
  if (empty && !done.includes(who)) {
    const ops: SyncOp[] = [];
    Object.entries(useFavs.getState().favs).forEach(([jogo, t]) => ops.push({ l: 'lista', a: 'add', jogo, t }));
    Object.entries(useWatching.getState().last).forEach(([jogo, e]) => ops.push({ l: 'continuar', a: 'add', jogo, ep: e.ep, t: e.t }));
    if (ops.length) enqueue(...ops);
  } else {
    const d = applyOps(remote, pendingOps());
    useWatching.getState().hydrate(d);
    useFavs.getState().hydrate(d);
  }
  if (!done.includes(who)) storage.set(SYNCED, [...done, who]);
  flush();
}

/** saiu da conta: manda o que falta e limpa o que era dela neste navegador */
export function forgetMine() {
  flush();
  clearQueue();
  useWatching.getState().reset();
  useFavs.getState().reset();
}
