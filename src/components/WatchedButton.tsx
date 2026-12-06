import { Check } from 'lucide-react';
import { isWatched, useWatching } from '../store/watching';
import type { Game } from '../types';

/** Marca/desmarca o título inteiro como assistido. "icon" = bolinha (card e tela do título). */
export function WatchedButton({ game, className = '' }: { game: Game; className?: string }) {
  const on = useWatching((s) => isWatched(game, s.watched));
  const setWatched = useWatching((s) => s.setWatched);
  const label = on ? 'Remover dos assistidos' : 'Marcar como assistido';
  return (
    <button
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => setWatched(game, !on)}
      className={
        'grid size-9 place-items-center rounded-full transition hover:scale-110 ' +
        (on ? 'bg-fg text-ink' : 'bg-black/70 text-white ring-1 ring-white/30 ring-inset hover:bg-black/85') +
        ' ' +
        className
      }
    >
      <Check key={String(on)} size={18} strokeWidth={on ? 3 : 2.4} className={on ? 'animate-pop' : ''} />
    </button>
  );
}
