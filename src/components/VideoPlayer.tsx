import { Download, LoaderCircle, RefreshCw, TriangleAlert, Wrench } from 'lucide-react';
import { MoviPlayer, type MoviElement } from 'movi-player/react/slim';
// o leitor de vídeo (FFmpeg) vai num arquivo à parte, que o navegador guarda; sem ele o player só toca o que o navegador já sabe
import wasmUrl from 'movi-player/movi.wasm?url';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sessionExpired, USE_MOCK, videoUrl } from '../lib/api';
import { fmtSize } from '../lib/format';
import { fileDownloadUrl } from '../lib/games';
import { useWatching } from '../store/watching';
import type { Episode, Game } from '../types';
import { btnSoft } from './ui';

/* O vídeo em si: o player do próprio site (é o único). Ele lê o arquivo original, que chega pela ponte
   de vídeo (cloudflare/worker.js), e por isso enxerga tudo que está lá dentro: as faixas de áudio
   (dublado, original) e as legendas embutidas, que dá pra trocar no menu do player.

   O que ele decide sozinho ao abrir:
   - áudio em português, se o arquivo tiver (mesmo quando não é a primeira faixa);
   - sem dublagem, liga a legenda em português do arquivo;
   - começa de onde a pessoa parou, com o volume na metade na primeira vez (depois lembra o que ela escolher). */

const ACCENT = '#e8323c'; // o vermelho do site (--color-tag)
const SAVE_MS = 5_000; // de quanto em quanto tempo anota onde está (no navegador)
const SYNC_MS = 60_000; // de quanto em quanto tempo manda pra planilha
const DONE = 0.95; // passou disso, conta como assistido
/** o aviso de erro é o do site, em português (a opção existe no player, mas ficou de fora dos tipos dele) */
const NO_ERROR_SCREEN = { noerrorscreen: true } as object;

interface Props {
  game: Game;
  ep: Episode;
  /** próximo episódio da série: o "continuar assistindo" já aponta pra ele quando este acaba */
  next?: Episode;
  /** o vídeo chegou no fim */
  onEnded?: () => void;
}

export default function VideoPlayer(props: Props) {
  return <Player key={props.ep.id} {...props} />;
}

/* ---- faixas: o que é português ---- */

const PT = /^(pt|por|pob|ptb)([-_]|$)|portugu|brasil|dublado/i;
const UNKNOWN = /^(|und|unk|mis|zxx)$/i;
interface Lang {
  language?: string;
  label?: string;
}
const isPt = (t: Lang) => PT.test(t.language || '') || PT.test(t.label || '');

/** Escolhe o áudio e a legenda de partida. Depois disso quem manda é a pessoa, pelo menu do player. */
function pickTracks(el: MoviElement) {
  const audios = Array.from(el.audioTracks || []);
  let active = audios.find((a) => a.enabled);
  const dub = audios.find(isPt);
  if (dub && !(active && isPt(active))) {
    dub.enabled = true;
    active = dub;
  }
  // legenda: só quando dá pra saber que o áudio não é em português (faixa sem idioma marcado fica como está)
  if (!active || isPt(active) || UNKNOWN.test(active.language || '')) return;
  const subs = el.player?.getSubtitleTracks() || [];
  const sub = subs.find((s) => isPt(s) && s.subtitleType === 'text') || subs.find(isPt);
  if (sub) void el.player?.selectSubtitleTrack(sub.id);
}

/* ---- quando não toca: descobre o motivo perguntando pra ponte ---- */

interface Fail {
  title: string;
  text: string;
  /** vale tentar com o decodificador mais lento, que entende mais formatos */
  software?: boolean;
}

/** O navegador consegue tocar HEVC (o formato dos filmes em 4K) pela placa de vídeo? Sem isso, só resta o modo lento. */
async function playsHevc(): Promise<boolean> {
  try {
    if (!('VideoDecoder' in window)) return false;
    return !!(await VideoDecoder.isConfigSupported({ codec: 'hev1.2.4.L153.B0', codedWidth: 3840, codedHeight: 2160 })).supported;
  } catch {
    return false;
  }
}

async function explain(src: string, software: boolean, el: MoviElement | null): Promise<Fail> {
  let status = 0;
  try {
    status = (await fetch(src, { method: 'HEAD' })).status;
  } catch {
    status = 0;
  }
  if (status === 401) {
    sessionExpired();
    return { title: 'Sua sessão expirou', text: 'Entre de novo no site pra continuar assistindo.' };
  }
  if (status === 404) return { title: 'Não achei este vídeo', text: 'O arquivo saiu do acervo ou mudou de lugar. Recarregue o catálogo e tente de novo.' };
  if (status === 429) return { title: 'O Google segurou este vídeo', text: 'Muita gente baixou do acervo hoje e o Google limitou por um tempo. Costuma voltar em algumas horas.' };
  if (status === 200) {
    // filme em 4K (HEVC): o modo compatível até abre, mas engasga; o certo é um navegador que use a placa de vídeo
    const video = el?.player?.getVideoTracks()[0];
    const heavy = !!video && /hevc|h265/i.test(video.codec || '') && (video.width || 0) > 1920;
    if (heavy && !(await playsHevc()))
      return {
        title: 'Este navegador não toca filme em 4K',
        text: 'Este filme está em 4K, num formato que este navegador não consegue tocar. Abra o site no Google Chrome, neste mesmo aparelho, que ele costuma tocar. Se não der, baixe o arquivo.',
      };
    return {
      title: 'Este navegador não tocou o vídeo',
      text: 'O arquivo chegou, mas o formato dele não rodou aqui. Navegador atualizado (Chrome, Edge ou Firefox) costuma resolver; se não, dá pra baixar.',
      software: software && !heavy,
    };
  }
  return { title: 'O vídeo não chegou', text: 'Não consegui falar com o servidor de vídeo. Veja sua internet e tente de novo.' };
}

function Player({ game: g, ep, next, onEnded }: Props) {
  const src = videoUrl(ep.id);
  const [attempt, setAttempt] = useState(0);
  const [opening, setOpening] = useState(true);
  const [fail, setFail] = useState<Fail | null>(null);
  const el = useRef<MoviElement | null>(null);

  // de onde continuar: o ponto guardado deste episódio (lido uma vez, antes do player nascer)
  const resume = useRef<number | undefined>(undefined);
  if (resume.current === undefined) {
    const e = useWatching.getState().last[g.key];
    resume.current = e && e.ep === ep.id && e.s && e.d && e.s > 20 && e.s < e.d * DONE ? Math.max(0, e.s - 3) : 0;
  }

  // anota onde está: no navegador a cada poucos segundos, na planilha de vez em quando e ao pausar ou sair
  const saved = useRef({ local: 0, sync: 0, s: 0 });
  const note = useCallback(
    (force: boolean) => {
      const p = el.current;
      if (!p) return;
      const s = p.currentTime || 0;
      const d = p.duration || 0;
      if (!(d > 0) || s < 5) return;
      const now = Date.now();
      const m = saved.current;
      if (!force && now - m.local < SAVE_MS) return;
      if (Math.abs(s - m.s) < 1) return;
      const sync = force || now - m.sync > SYNC_MS;
      m.local = now;
      m.s = s;
      if (sync) m.sync = now;
      const w = useWatching.getState();
      if (s / d >= DONE) w.finish(g, ep, next);
      else w.progress(g, ep, s, d, sync);
    },
    [g, ep, next]
  );
  useEffect(() => () => note(true), [note]);

  const fails = useCallback(
    (software: boolean) => {
      setOpening(false);
      explain(src, software, el.current).then(setFail);
    },
    [src]
  );

  const ready = useCallback(
    (p: MoviElement) => {
      el.current = p;
      p.addEventListener('loadedmetadata', () => pickTracks(p));
      p.addEventListener('canplay', () => setOpening(false));
      p.addEventListener('playing', () => setOpening(false));
      p.addEventListener('pause', () => note(true));
    },
    [note]
  );

  if (USE_MOCK && !import.meta.env.VITE_MOCK_VIDEO) {
    return (
      <Screen>
        <h2 className="display text-[clamp(24px,3.4vw,38px)]">Aqui entra o vídeo</h2>
        <p className="mx-auto mt-3 max-w-[44ch] text-[15px] leading-relaxed text-muted">Estes são dados de exemplo, sem arquivo de verdade por trás. No site publicado o player toca o vídeo do acervo.</p>
      </Screen>
    );
  }

  return (
    <div className="relative aspect-video w-full bg-black lg:aspect-auto lg:h-full">
      <MoviPlayer
        key={attempt}
        src={USE_MOCK ? import.meta.env.VITE_MOCK_VIDEO : src}
        className="absolute inset-0 block size-full"
        controls
        autoplay
        playsinline
        {...NO_ERROR_SCREEN}
        wasmurl={wasmUrl}
        volume={0.5}
        startat={resume.current || undefined}
        buffersize={96}
        themecolor={ACCENT}
        title={g.kind === 'series' ? g.title + ' · ' + ep.label : g.title}
        showtitle
        titlemode="fullscreen"
        onReady={ready}
        onTimeUpdate={() => note(false)}
        onEnded={() => {
          useWatching.getState().finish(g, ep, next);
          onEnded?.();
        }}
        onError={() => fails(false)}
        onErrorDisplay={(info) => fails(info.canTrySoftware)}
      />
      {opening && !fail && (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center bg-black">
          <span className="flex items-center gap-3 text-sm font-semibold text-fg/80">
            <LoaderCircle size={20} className="animate-spin" />
            Abrindo a sessão…
          </span>
        </div>
      )}
      {fail && (
        <div className="absolute inset-0 z-10 overflow-y-auto bg-ink">
          <Screen alert>
            <h2 className="display text-[clamp(24px,3.4vw,38px)]">{fail.title}</h2>
            <p className="mx-auto mt-3 max-w-[46ch] text-[15px] leading-relaxed text-muted">{fail.text}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                className={btnSoft}
                onClick={() => {
                  setFail(null);
                  setOpening(true);
                  setAttempt((n) => n + 1);
                }}
              >
                <RefreshCw size={16} strokeWidth={2.5} />
                Tentar de novo
              </button>
              {fail.software && (
                <button
                  className={btnSoft}
                  onClick={() => {
                    setFail(null);
                    void el.current?.enableSoftwareDecoding();
                  }}
                >
                  <Wrench size={16} strokeWidth={2.4} />
                  Tentar no modo compatível
                </button>
              )}
              <a className={btnSoft} href={fileDownloadUrl(ep.id)} target="_blank" rel="noopener">
                <Download size={17} strokeWidth={2.5} />
                Baixar{ep.size ? ' · ' + fmtSize(ep.size) : ''}
              </a>
            </div>
          </Screen>
        </div>
      )}
    </div>
  );
}

/** Tela cheia de recado no lugar do vídeo. */
function Screen({ alert, children }: { alert?: boolean; children: React.ReactNode }) {
  return (
    <div className="grid min-h-[min(60dvh,460px)] w-full place-items-center bg-ink lg:h-full">
      <div role={alert ? 'alert' : undefined} className="w-full max-w-xl animate-rise px-6 py-10 text-center text-fg">
        {alert && (
          <div className="mx-auto mb-5 grid size-14 place-items-center rounded-full bg-white/[.07] ring-1 ring-white/15">
            <TriangleAlert size={24} strokeWidth={1.9} className="text-gold" />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
