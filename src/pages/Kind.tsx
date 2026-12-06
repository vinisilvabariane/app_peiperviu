import { useMemo, useRef } from 'react';
import { GameRail, LazyMount } from '../components/Rail';
import { EmptyBox } from '../components/ui';
import { HOME_TINT } from '../data/consoles';
import { hasCover } from '../lib/covers';
import { byNewest, pickCovers, rowOrder } from '../lib/games';
import { useTint } from '../lib/useTint';
import { useLibrary, useStillLoading } from '../store/library';
import type { Game, Kind } from '../types';
import { Hero } from './Home';

/** Página "Filmes" ou "Séries": o acervo inteiro filtrado por tipo, com destaque e uma fileira por categoria. */
export function KindPage({ kind }: { kind: Kind }) {
  const all = useLibrary((s) => s.all);
  const consoles = useLibrary((s) => s.shelf);
  const seed = useLibrary((s) => s.seed);
  const coverTick = useLibrary((s) => s.coverTick);
  const loading = useStillLoading();
  useTint(HOME_TINT);

  const list = useMemo(() => all.filter((g) => g.kind === kind), [all, kind]);
  const frozen = useRef<Game[] | null>(null);
  const picks = useMemo(() => {
    if (frozen.current?.length && frozen.current.every((g) => g.kind === kind)) return frozen.current;
    const out = pickCovers(list.filter(hasCover), 5, seed + (kind === 'series' ? 7 : 3));
    if (!out.length && list.length) out.push(list[seed % list.length]);
    if (out.length >= 5) frozen.current = out;
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, seed, coverTick, kind]);

  const rows = useMemo(
    () =>
      consoles
        .map((c) => ({ c, games: (c.games || []).filter((g) => g.kind === kind) }))
        .filter((x) => x.games.length)
        .map((x) => ({ ...x, row: rowOrder(x.games).slice(0, 20) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [consoles, kind, coverTick],
  );
  const recent = useMemo(() => byNewest(list, 20), [list]);
  const pt = useMemo(() => rowOrder(list.filter((g) => g.pt)).slice(0, 20), [list]);
  const word = kind === 'series' ? 'séries' : 'filmes';

  if (!loading && !list.length) {
    return (
      <div className="gutter py-28">
        <EmptyBox>
          Ainda não tem {word} no acervo. Coloque {kind === 'series' ? 'uma pasta por série' : 'os vídeos'} numa categoria do Drive e clique em recarregar.
        </EmptyBox>
      </div>
    );
  }

  return (
    <>
      <Hero picks={picks} label={kind === 'series' ? 'Série em destaque' : 'Filme em destaque'} />
      <div className="relative z-10 -mt-[clamp(64px,10vh,110px)]">
        <GameRail title="Chegaram agora" games={loading && !recent.length ? null : recent} />
        <GameRail title={kind === 'series' ? 'Séries dubladas' : 'Filmes dublados e nacionais'} games={pt} count={pt.length} />
        {rows.map(({ c, row, games }) => (
          <LazyMount key={c.id}>
            <GameRail title={c.name} games={row} count={games.length} more={'/console/' + encodeURIComponent(c.id)} />
          </LazyMount>
        ))}
      </div>
    </>
  );
}
