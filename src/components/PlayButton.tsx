import { Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { watchPath } from '../lib/games';
import { useUi } from '../store/ui';
import { resumeEp, shortEp, useWatching } from '../store/watching';
import type { Game } from '../types';
import { btnGo } from './ui';

/** Botão "Assistir": abre o player do Drive dentro do site (série: o primeiro episódio). */
export function PlayButton({ game, className = '' }: { game: Game; className?: string }) {
  const closeGame = useUi((s) => s.closeGame);
  const entry = useWatching((s) => s.last[game.key]);
  if (!game.eps.length) return null;
  const resume = resumeEp(game, entry);
  return (
    <Link to={watchPath(game, resume)} onClick={closeGame} className={btnGo + ' ' + className} aria-label={(resume ? 'Continuar ' : 'Assistir ') + game.title}>
      <Play size={17} strokeWidth={2.6} fill="currentColor" />
      {resume ? 'Continuar ' + shortEp(resume) : 'Assistir'}
    </Link>
  );
}
