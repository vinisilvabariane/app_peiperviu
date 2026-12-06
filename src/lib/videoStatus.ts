import { api } from './api';
import { storage } from './format';

/* O player do Drive só toca depois que o Google termina de converter o vídeo (pode levar horas
   num arquivo grande). O Apps Script diz se a conversão já terminou (fn "getVideo").
   Vídeo que já ficou pronto não volta atrás: fica anotado no navegador e não pergunta de novo. */

const KEY = 'ppv-prontos-v1';
const MAX = 4000;
const ready = new Set<string>(storage.get<string[]>(KEY, []));

/** o Apps Script publicado ainda é o antigo, sem a função "getVideo": não adianta perguntar de novo */
let unsupported = false;

/** não precisa conferir: já se sabe que o Drive toca este vídeo (ou não tem a quem perguntar) */
export const knownReady = (id: string) => unsupported || ready.has(id);

/** true = pronto, false = ainda convertendo, null = não deu pra saber (script antigo, sem rede…) */
export type Readiness = boolean | null;

/** Pergunta pro Drive sobre vários vídeos de uma vez (o do episódio aberto e os próximos). */
export async function checkVideos(ids: string[]): Promise<Record<string, Readiness>> {
  const ask = [...new Set(ids)].filter((id) => !ready.has(id)).slice(0, 12);
  const out: Record<string, Readiness> = {};
  ids.forEach((id) => (out[id] = ready.has(id) ? true : null));
  if (!ask.length || unsupported) return out;
  try {
    const r = await api.videoStatus(ask);
    let changed = false;
    ask.forEach((id) => {
      const v = r && typeof r === 'object' ? (r as Record<string, unknown>)[id] : null;
      out[id] = v === true ? true : v === false ? false : null;
      if (v === true) {
        ready.add(id);
        changed = true;
      }
    });
    if (changed) storage.set(KEY, [...ready].slice(-MAX));
  } catch (err) {
    // script sem a função, sessão caída, sem rede: fica "não sei" e o player abre direto
    if (/fun[cç][aã]o inv[aá]lida/i.test(String(err))) unsupported = true;
  }
  return out;
}
