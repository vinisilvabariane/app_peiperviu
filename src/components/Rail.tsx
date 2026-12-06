import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fmtNum } from '../lib/format';
import type { Game } from '../types';
import { GameCard } from './GameCard';

interface RailProps {
  title: string;
  count?: number | null;
  /** destino do "Ver tudo" */
  more?: string;
  moreLabel?: string;
  className?: string;
  /** altura do pé das capas (onde fica a tábua da prateleira); sem isso, não tem tábua */
  shelf?: string;
  children: ReactNode;
}

/** Fileira que rola de lado, com o nome em cima e setas nas beiradas (só no computador). */
export function Rail({ title, count, more, moreLabel = 'Ver tudo', className = 'mt-6', shelf, children }: RailProps) {
  const rail = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => rail.current?.scrollBy({ left: rail.current.clientWidth * 0.85 * dir, behavior: 'smooth' });
  // setas: faixa da altura da fileira, escurecendo a beirada; aparecem com o mouse em cima
  const arrow =
    'absolute inset-y-4 z-20 hidden w-[clamp(16px,4vw,60px)] place-items-center text-fg opacity-0 transition group-hover/rail:opacity-100 hover:bg-black/60 focus-visible:opacity-100 sm:grid [@media(hover:none)]:!hidden';

  return (
    <section className={className + ' [contain-intrinsic-size:auto_400px] [content-visibility:auto]'}>
      <div className="group/head gutter flex items-baseline gap-3">
        <h3 className="plate text-xl whitespace-nowrap sm:text-[26px]">{title}</h3>
        {count != null && <span className="font-mono text-xs text-muted">{fmtNum(count)}</span>}
        {more && (
          <Link to={more} className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-muted transition group-hover/head:text-fg hover:underline focus-visible:text-fg [@media(hover:none)]:ml-auto">
            {moreLabel}
            <ChevronRight size={16} strokeWidth={2.6} />
          </Link>
        )}
      </div>
      <div className="group/rail relative">
        <button className={arrow + ' left-0 rounded-r-md'} onClick={() => scroll(-1)} aria-label="Voltar">
          <ChevronLeft size={30} strokeWidth={2.2} />
        </button>
        {/* py: espaço pro card crescer no hover sem ser cortado pela rolagem */}
        <div ref={rail} className={'no-scrollbar gutter flex snap-x gap-2.5 overflow-x-auto scroll-smooth py-4 sm:gap-3 [scroll-padding-inline:clamp(16px,4vw,60px)] ' + (shelf || '')}>
          {children}
        </div>
        <button className={arrow + ' right-0 rounded-l-md'} onClick={() => scroll(1)} aria-label="Avançar">
          <ChevronRight size={30} strokeWidth={2.2} />
        </button>
      </div>
    </section>
  );
}

/* Só monta o conteúdo quando a fileira chega perto da tela.
   A página inicial tem dezenas de fileiras: montar (e baixar as capas de) todas de uma vez travava a rolagem. */
export function LazyMount({ children, height = 390 }: { children: ReactNode; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (shown || !ref.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown(true), { rootMargin: '600px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown]);
  return shown ? <>{children}</> : <div ref={ref} aria-hidden className="mt-6" style={{ height }} />;
}

/** largura das capas nas fileiras */
export const CARD_W = 'w-[132px] shrink-0 snap-start sm:w-[168px] xl:w-[196px] 2xl:w-[212px]';
/** pé das capas de CARD_W: 8px de respiro em cima + altura da capa (3:4) */
const CARD_SHELF = '';

/** Fileira de jogos. `games` null = ainda carregando (mostra esqueletos). */
export function GameRail({ games, play, ...rest }: Omit<RailProps, 'children'> & { games: Game[] | null; play?: boolean }) {
  if (games && !games.length) return null;
  return (
    <Rail shelf={CARD_SHELF} {...rest}>
      {games
        ? games.map((g) => <GameCard key={g.key} game={g} play={play} className={CARD_W} />)
        : Array.from({ length: 8 }, (_, i) => (
            <div key={i} className={CARD_W}>
              <div className="aspect-[2/3] animate-pulse rounded-md bg-ink-3" />
            </div>
          ))}
    </Rail>
  );
}
