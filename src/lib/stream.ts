import { USE_MOCK } from './api';

/* Player do site: o <video> do navegador puxa o arquivo original direto da API do Drive.
   Precisa de uma chave da API do Google (VITE_DRIVE_KEY) e dos vídeos compartilhados como
   "qualquer pessoa com o link". Sem chave, o site fica só com o player do Drive. */

const KEY: string = import.meta.env.VITE_DRIVE_KEY || '';

/** vídeo de exemplo pro modo de exemplo (os ids do mock não existem no Drive) */
const SAMPLE = 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_5MB.mp4';

/** dá pra usar o player do site? */
export const HAS_STREAM = USE_MOCK || !!KEY;

const mediaUrl = (id: string) => 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?alt=media&key=' + KEY;

/** endereço do arquivo original, pro <video> */
export const streamUrl = (id: string) => (USE_MOCK ? SAMPLE : mediaUrl(id));

/** O <video> não diz por que falhou (erro de rede e formato viram o mesmo código): pergunta pro Drive. */
export async function whyFailed(id: string): Promise<string> {
  try {
    const r = await fetch(streamUrl(id), { headers: { Range: 'bytes=0-1' } });
    if (r.ok) return 'Este navegador não toca o formato deste arquivo.';
    if (r.status === 404) return 'O arquivo não foi encontrado no Drive.';
    if (r.status === 403) return 'O Google não liberou o arquivo: ele precisa estar compartilhado como “qualquer pessoa com o link”, ou bateu no limite de acessos do dia.';
    return 'O Drive respondeu com erro (' + r.status + ').';
  } catch {
    return 'Não deu pra falar com o Drive. Confira a internet.';
  }
}

/* ---------- legendas ---------- */

/** "Filme.pt-BR.srt" -> "pt-BR" */
export function subLang(file: string): string {
  return file.match(/\.([a-z]{2,3}(?:[-_][a-z]{2,4})?)(?:\.forced)?\.(srt|ass|ssa|vtt)$/i)?.[1]?.replace('_', '-') || '';
}

const LANGS: Record<string, string> = { pt: 'Português', 'pt-br': 'Português', por: 'Português', en: 'Inglês', eng: 'Inglês', es: 'Espanhol', spa: 'Espanhol' };
export function subLabel(file: string, i: number, n: number): string {
  const l = subLang(file);
  const name = LANGS[l.toLowerCase()] || LANGS[l.slice(0, 2).toLowerCase()] || l.toUpperCase();
  const forced = /\.forced\./i.test(file) ? ' (forçada)' : '';
  return (name || (n > 1 ? 'Legenda ' + (i + 1) : 'Legenda')) + forced;
}

/** legenda costuma vir em UTF-8 ou no Latin-1 do Windows: tenta um, cai no outro */
function decode(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf);
  }
}

/** SRT -> WebVTT: só muda a vírgula dos milissegundos e põe o cabeçalho */
export function srtToVtt(srt: string): string {
  const body = srt
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/(\d+):(\d{2}):(\d{2})[,.](\d{1,3})/g, (_m, h, m, s, ms) => `${h.padStart(2, '0')}:${m}:${s}.${ms.padEnd(3, '0')}`)
    .trim();
  return 'WEBVTT\n\n' + body + '\n';
}

/** ASS/SSA -> WebVTT: só o texto das falas (cores e posições ficam de fora) */
export function assToVtt(ass: string): string {
  const lines = ass.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let fmt: string[] = [];
  const cues: string[] = [];
  const time = (t: string) => {
    const [h, m, s] = t.trim().split(':');
    const [sec, cs = '0'] = s.split('.');
    return `${h.padStart(2, '0')}:${m.padStart(2, '0')}:${sec.padStart(2, '0')}.${(cs + '00').slice(0, 3)}`;
  };
  for (const line of lines) {
    if (/^Format:/i.test(line) && !fmt.length) fmt = line.slice(7).split(',').map((f) => f.trim().toLowerCase());
    if (!/^Dialogue:/i.test(line) || !fmt.length) continue;
    const parts = line.slice(9).split(',');
    const text = parts.slice(fmt.length - 1).join(',');
    const get = (k: string) => parts[fmt.indexOf(k)] || '';
    const clean = text
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\N/gi, '\n')
      .replace(/\\h/g, ' ')
      .trim();
    if (clean) cues.push(`${time(get('start'))} --> ${time(get('end'))}\n${clean}`);
  }
  return 'WEBVTT\n\n' + cues.join('\n\n') + '\n';
}

/** Baixa a legenda do Drive e devolve um endereço local em WebVTT, pro <track>. */
export async function loadSub(id: string, file: string): Promise<string> {
  if (USE_MOCK) return URL.createObjectURL(new Blob([srtToVtt('1\n00:00:01,000 --> 00:00:05,000\nLegenda de exemplo (' + file + ')')], { type: 'text/vtt' }));
  const r = await fetch(mediaUrl(id));
  if (!r.ok) throw new Error('legenda: ' + r.status);
  const text = decode(await r.arrayBuffer());
  const ext = file.split('.').pop()?.toLowerCase();
  const vtt = ext === 'vtt' ? text : ext === 'ass' || ext === 'ssa' ? assToVtt(text) : srtToVtt(text);
  return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
}
