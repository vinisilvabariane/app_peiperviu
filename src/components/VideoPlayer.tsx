import { Clapperboard, Download, LoaderCircle, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fmtSize } from '../lib/format';
import { fileDownloadUrl, previewUrl } from '../lib/games';
import { checkVideos, knownReady } from '../lib/videoStatus';
import type { Episode, Game } from '../types';
import { useBlurBg } from './Poster';
import { btnSoft } from './ui';

/* O vídeo em si: o player do próprio Drive, num iframe (é o único player do site).
   O Drive só toca depois de converter o arquivo, o que leva de minutos a horas. Enquanto isso,
   em vez da mensagem cinza dele, entra a tela "preparando" (Processing): ela confere de tempos
   em tempos e troca sozinha pro player quando o vídeo fica pronto.
   A primeira conferência não atrasa nada: o player já vai carregando por baixo de uma cortina. */

const RECHECK_S = 60; // intervalo entre as conferências, com a tela aberta
const GIVE_UP_MS = 6000; // script sem resposta: abre a cortina mesmo assim

type State = 'checking' | 'ready' | 'processing';

interface Props {
  game: Game;
  ep: Episode;
  /** próximos episódios: a conferência já pergunta por eles junto, pra abrirem sem espera */
  upcoming?: Episode[];
  /** muda pra recarregar o player do zero (botão "Recarregar o vídeo" da ajuda) */
  attempt?: number;
}

export function VideoPlayer(props: Props) {
  return <Player key={props.ep.id + ':' + (props.attempt || 0)} {...props} />;
}

function Player({ game: g, ep, upcoming = [] }: Props) {
  const [state, setState] = useState<State>(() => (knownReady(ep.id) ? 'ready' : 'checking'));
  const [left, setLeft] = useState(RECHECK_S);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const ids = useRef([ep.id, ...upcoming.map((e) => e.id)]);

  const check = useCallback(async () => {
    setBusy(true);
    const v = (await checkVideos(ids.current))[ep.id];
    if (!alive.current) return;
    setBusy(false);
    setLeft(RECHECK_S);
    // "não sei" só abre o player na primeira conferência; depois de saber que está convertendo, espera um "pronto"
    setState((s) => (s === 'ready' || v === true ? 'ready' : v === false ? 'processing' : s === 'checking' ? 'ready' : s));
  }, [ep.id]);

  useEffect(() => {
    alive.current = true;
    check();
    const giveUp = setTimeout(() => setState((s) => (s === 'checking' ? 'ready' : s)), GIVE_UP_MS);
    return () => {
      alive.current = false;
      clearTimeout(giveUp);
    };
  }, [check]);

  // contagem pra próxima conferência (parada com a aba escondida)
  useEffect(() => {
    if (state !== 'processing') return;
    const t = setInterval(() => document.visibilityState === 'visible' && setLeft((n) => n - 1), 1000);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state === 'processing' && left <= 0 && !busy) check();
  }, [state, left, busy, check]);

  if (state === 'processing') return <Processing game={g} ep={ep} busy={busy} left={left} onCheck={check} onForce={() => setState('ready')} />;
  return (
    <div className="relative aspect-video w-full bg-black lg:aspect-auto lg:h-full">
      <iframe
        src={previewUrl(ep.id)}
        title={g.kind === 'series' ? g.title + ' · ' + ep.label : g.title}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        className="absolute inset-0 size-full border-0"
      />
      {state === 'checking' && (
        <div role="status" className="absolute inset-0 grid place-items-center bg-black">
          <span className="flex items-center gap-3 text-sm font-semibold text-fg/80">
            <LoaderCircle size={20} className="animate-spin" />
            Abrindo a sessão…
          </span>
        </div>
      )}
    </div>
  );
}

interface ProcessingProps {
  game: Game;
  ep: Episode;
  busy: boolean;
  left: number;
  onCheck: () => void;
  onForce: () => void;
}

/** Tela de espera: o pôster desfocado ao fundo, a película correndo e o que dá pra fazer enquanto isso. */
function Processing({ game: g, ep, busy, left, onCheck, onForce }: ProcessingProps) {
  const bg = useBlurBg(g);
  const size = fmtSize(ep.size);

  return (
    <div className="relative grid min-h-[min(72dvh,560px)] w-full place-items-center overflow-hidden bg-ink lg:h-full">
      {bg && <img src={bg} alt="" aria-hidden className="absolute inset-0 size-full scale-125 object-cover opacity-45 blur-2xl" />}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent,var(--color-ink)_78%)]" />

      <div role="status" aria-live="polite" className="relative w-full max-w-xl animate-rise px-6 py-10 text-center text-fg">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-white/[.07] ring-1 ring-white/15">
          <Clapperboard size={28} strokeWidth={1.8} />
        </div>
        <div className="sticker mt-6">Na sala de montagem</div>
        <h2 className="display mt-3 text-[clamp(28px,4.2vw,46px)]">Este vídeo ainda está sendo preparado</h2>
        <p className="mx-auto mt-4 max-w-[46ch] text-[15px] leading-relaxed text-muted [&_b]:font-semibold [&_b]:text-fg">
          O Google Drive converte cada vídeo antes de liberar o player
          {size && (
            <>
              , e este tem <b>{size}</b>
            </>
          )}
          . {ep.size > 8 * 1024 ** 3 ? 'Arquivo grande assim leva algumas horas.' : 'Costuma levar de alguns minutos a uma hora.'} Quando ficar pronto, ele começa aqui sozinho.
        </p>

        {/* a película correndo: o trabalho continua, mesmo sem dar pra saber quanto falta */}
        <div className="mx-auto mt-7 h-9 max-w-sm overflow-hidden rounded-sm bg-black/50 ring-1 ring-white/10 [mask-image:linear-gradient(90deg,transparent,#000_16%,#000_84%,transparent)]">
          <div className="filmstrip h-full w-[calc(100%+48px)] animate-reel" />
        </div>
        <p className="mt-3 font-mono text-xs text-muted">{busy ? 'Conferindo com o Drive…' : left > 0 ? `Confere de novo em ${left} s` : 'Conferindo…'}</p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
          <a className={btnSoft} href={fileDownloadUrl(ep.id)} target="_blank" rel="noopener">
            <Download size={17} strokeWidth={2.5} />
            Baixar{size ? ' · ' + size : ''}
          </a>
          <button className={btnSoft} onClick={onCheck} disabled={busy}>
            <RefreshCw size={16} strokeWidth={2.5} className={busy ? 'animate-spin' : ''} />
            Conferir agora
          </button>
        </div>
        <button onClick={onForce} className="mt-5 text-[13px] font-semibold text-muted underline decoration-white/25 underline-offset-4 transition hover:text-fg">
          Tentar tocar mesmo assim
        </button>
      </div>
    </div>
  );
}
