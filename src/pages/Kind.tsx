import { useMemo, useRef } from 'react';
import { GameRail, LazyMount } from '../components/Rail';
import { EmptyBox } from '../components/ui';
import { HOME_TINT } from '../data/consoles';
import { hasCover } from '../lib/covers';
import { byNewest, pickCovers, rowOrder } from '../lib/games';
import { useTint } from '../lib/useTint';
import { useLibrary, useStillLoading } from '../store/library';
import type { Game } from '../types';
import { Hero } from './Home';

export type Section = 'movie' | 'series' | 'anime';

const isAnime = (g: Game) => g.short === 'ANIME';

/** O que entra em cada vitrine. Anime tem a sua: não repete em Filmes nem em Séries. */
const SECTIONS: Record<Section, { has: (g: Game) => boolean; seed: number; hero: string; dubbed: string; empty: string }> = {
  movie: {
    has: (g) => g.kind === 'movie' && !isAnime(g),
    seed: 3,
    hero: 'Filme em destaque',
    dubbed: 'Filmes dublados e nacionais',
    empty: 'Ainda não tem filmes no acervo. Coloque os vídeos numa categoria do Drive e clique em recarregar.',
  },
  series: {
    has: (g) => g.kind === 'series' && !isAnime(g),
    seed: 7,
    hero: 'Série em destaque',
    dubbed: 'Séries dubladas',
    empty: 'Ainda não tem séries no acervo. Coloque uma pasta por série numa categoria do Drive e clique em recarregar.',
  },
  anime: {
    has: isAnime,
    seed: 11,
    hero: 'Anime em destaque',
    dubbed: 'Animes dublados',
    empty: 'Ainda não tem animes no acervo. Coloque uma pasta por anime na categoria "Animes" do Drive e clique em recarregar.',
  },
};

/** Vitrine "Filmes", "Séries" ou "Animes": o acervo filtrado, com destaque e uma fileira por categoria. */
export function KindPage({ section }: { section: Section }) {
  const all = useLibrary((s) => s.all);
  const consoles = useLibrary((s) => s.shelf);
  const seed = useLibrary((s) => s.seed);
  const coverTick = useLibrary((s) => s.coverTick);
  const loading = useStillLoading();
  useTint(HOME_TINT);
  const { has, seed: offset, hero, dubbed, empty } = SECTIONS[section];

  const list = useMemo(() => all.filter(has), [all, has]);
  const frozen = useRef<Game[] | null>(null);
  const picks = useMemo(() => {
    if (frozen.current?.length && frozen.current.every(has)) return frozen.current;
    const out = pickCovers(list.filter(hasCover), 5, seed + offset);
    if (!out.length && list.length) out.push(list[seed % list.length]);
    if (out.length >= 5) frozen.current = out;
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, seed, coverTick, section]);

  const rows = useMemo(
    () =>
      consoles
        .map((c) => ({ c, games: (c.games || []).filter(has) }))
        .filter((x) => x.games.length)
        .map((x) => ({ ...x, row: rowOrder(x.games).slice(0, 20) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [consoles, section, coverTick],
  );
  const recent = useMemo(() => byNewest(list, 20), [list]);
  const pt = useMemo(() => rowOrder(list.filter((g) => g.pt)).slice(0, 20), [list]);

  if (!loading && !list.length) {
    return (
      // o espaço em cima deixa livre a barra e o seletor de vitrines
      <div className="gutter pt-40 pb-28">
        <EmptyBox>{empty}</EmptyBox>
      </div>
    );
  }

  return (
    <>
      <Hero picks={picks} label={hero} />
      <div className="relative z-10 -mt-[clamp(64px,10vh,110px)]">
        <GameRail title="Chegaram agora" games={loading && !recent.length ? null : recent} />
        <GameRail title={dubbed} games={pt} count={pt.length} />
        {rows.map(({ c, row, games }) => (
          <LazyMount key={c.id}>
            <GameRail title={c.name} games={row} count={games.length} more={'/console/' + encodeURIComponent(c.id)} />
          </LazyMount>
        ))}
      </div>
    </>
  );
}
