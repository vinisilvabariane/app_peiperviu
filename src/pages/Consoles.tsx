import { GameRail, LazyMount } from '../components/Rail';
import { PageHero } from '../components/ui';
import { HOME_TINT } from '../data/consoles';
import { fmtNum, plural } from '../lib/format';
import { consolePath, rowOrder } from '../lib/games';
import { useTint } from '../lib/useTint';
import { useLibrary, useStillLoading } from '../store/library';

/** Categorias: uma fileira de pôsteres por pasta do Drive, com "Ver tudo". */
export function Consoles() {
  useTint(HOME_TINT);
  const consoles = useLibrary((s) => s.shelf);
  const loading = useStillLoading();

  return (
    <>
      <PageHero title="Categorias" tag={consoles.length ? fmtNum(consoles.reduce((n, c) => n + (c.games?.length || 0), 0)) + ' títulos' : undefined}>
        {consoles.length ? (
          <>
            <b>{plural(consoles.length, 'categoria', 'categorias')}</b> no acervo{loading && ', e ainda chegando mais'}.
          </>
        ) : (
          'Lendo suas pastas no Drive…'
        )}
      </PageHero>
      <div className="mt-2 pb-10">
        {consoles.length ? (
          consoles.map((c, i) => {
            const rail = <GameRail title={c.name} games={c.games ? rowOrder(c.games).slice(0, 20) : null} count={c.games?.length} more={consolePath(c.id)} />;
            return i < 3 ? <div key={c.id}>{rail}</div> : <LazyMount key={c.id}>{rail}</LazyMount>;
          })
        ) : (
          <GameRail title="Carregando" games={null} />
        )}
      </div>
    </>
  );
}
