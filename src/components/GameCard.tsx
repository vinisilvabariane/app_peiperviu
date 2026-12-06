import { Check, ChevronDown, Play, X } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import { fmtSize } from '../lib/format';
import { epSummary, watchPath } from '../lib/games';
import { useUi } from '../store/ui';
import { isWatched, useWatching } from '../store/watching';
import type { Episode, Game } from '../types';
import { FavButton } from './FavButton';
import { Poster } from './Poster';
import { WatchedButton } from './WatchedButton';

/** Card de filme/série: só o pôster. Passando o mouse, ele cresce e mostra nome, ano e os atalhos
    (assistir, minha lista, detalhes). Clicar no pôster abre os detalhes.
    resume = episódio onde parou (fileira "Continuar assistindo"): aparece embaixo e o play vai direto nele.
    continuing = está na fileira "Continuar assistindo": ganha o X pra tirar de lá.
    bare/play ficaram por compatibilidade com as fileiras antigas. */
export const GameCard = memo(function GameCard({
  game: g,
  resume,
  continuing,
  pct,
  className = '',
}: {
  game: Game;
  bare?: boolean;
  play?: boolean;
  resume?: Episode;
  continuing?: boolean;
  /** quanto do vídeo já foi (0 a 1), quando o player do site contou */
  pct?: number;
  className?: string;
}) {
  const openGame = useUi((s) => s.openGame);
  const seen = useWatching((s) => isWatched(g, s.watched));
  const meta = [g.year, g.kind === 'series' ? epSummary(g) : g.size ? fmtSize(g.size) : ''].filter(Boolean).join(' · ');
  const round = 'grid size-9 shrink-0 place-items-center rounded-full transition hover:scale-110';

  return (
    <div className={'group relative [contain:layout_style] ' + className}>
      <div className="relative transition-transform duration-300 ease-out group-hover:z-10 group-hover:scale-[1.06] group-focus-within:scale-[1.06]">
        <button onClick={() => openGame(g.key)} aria-label={`${g.title}${g.year ? ', ' + g.year : ''}, ${g.consoleName}`} className="block w-full rounded-md">
          <Poster game={g} />
        </button>

        {/* já assistido: selo no canto */}
        {seen && (
          <span title="Assistido" className="pointer-events-none absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-fg text-ink shadow-md">
            <Check size={14} strokeWidth={3.2} />
          </span>
        )}

        {continuing && (
          <button
            onClick={() => useWatching.getState().forget(g)}
            title="Remover de Continuar assistindo"
            aria-label={'Remover ' + g.title + ' de Continuar assistindo'}
            className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-black/75 text-white opacity-0 ring-1 ring-white/25 transition group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-black [@media(hover:none)]:opacity-100"
          >
            <X size={16} strokeWidth={2.6} />
          </button>
        )}

        {/* camada do hover: em tela de toque não aparece (o toque já abre os detalhes) */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-end rounded-md bg-linear-to-t from-black via-black/55 to-transparent to-65% p-2.5 opacity-0 transition duration-200 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden">
          <div className="line-clamp-2 text-[13px] leading-tight font-bold text-white">{g.title}</div>
          {meta && <div className="mt-0.5 truncate font-mono text-[10.5px] text-white/65">{meta}</div>}
          <div className="pointer-events-auto mt-2 flex items-center gap-1.5">
            <Link to={watchPath(g, resume)} aria-label={'Assistir ' + g.title} title="Assistir" className={round + ' bg-fg text-ink'}>
              <Play size={15} strokeWidth={2.6} fill="currentColor" className="translate-x-px" />
            </Link>
            <FavButton game={g} />
            <WatchedButton game={g} />
            <button onClick={() => openGame(g.key)} title="Detalhes" aria-label={'Detalhes de ' + g.title} className={round + ' ml-auto bg-white/15 text-white ring-1 ring-white/30 ring-inset'}>
              <ChevronDown size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>

      {(resume || pct != null) && (
        <div className="mt-2 flex items-center gap-2 text-[12px]">
          <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/15">
            <span className="block h-full bg-tag" style={{ width: Math.max(6, (pct ?? (resume ? (g.eps.indexOf(resume) + 1) / g.eps.length : 0)) * 100) + '%' }} />
          </span>
          {resume && <span className="shrink-0 font-mono text-muted">{resume.season != null && resume.ep != null ? `T${resume.season}:E${resume.ep}` : resume.label}</span>}
        </div>
      )}
    </div>
  );
});
