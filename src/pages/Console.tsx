import { Download, Info } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConsolePicker } from '../components/ConsolePicker';
import { FavButton } from '../components/FavButton';
import { GameGrid } from '../components/GameGrid';
import { PlayButton } from '../components/PlayButton';
import { GameRail } from '../components/Rail';
import { btnPlay, EmptyBox, SectionHead, SortTabs, Tag } from '../components/ui';
import { HeroBackdrop } from '../components/HeroBackdrop';
import { HOME_TINT, isPtBr } from '../data/consoles';
import { fmtSize, plural } from '../lib/format';
import { consolePath, downloadUrl, epSummary, pickCovers, sortList, totalSize } from '../lib/games';
import { useTint } from '../lib/useTint';
import { useLibrary } from '../store/library';
import { useUi } from '../store/ui';
import type { Game, GameConsole } from '../types';

/** Destaque grande no topo da página da categoria, com o seletor de categoria logo abaixo da barra. */
function Billboard({ game: g, console: c, head }: { game: Game; console: GameConsole; head?: ReactNode }) {
  const openGame = useUi((s) => s.openGame);
  return (
    <section className="relative isolate flex min-h-[520px] flex-col h-[min(80vh,700px)]">
      <HeroBackdrop game={g} />
      <div className="relative z-20 pt-16 rail:pt-6">{head}</div>
      <div key={g.key} className="gutter relative mt-auto w-full animate-rise pb-14">
        <div className="max-w-[min(600px,58vw)] max-sm:max-w-none">
          <span className="sticker">Em destaque · {c.name.trim()}</span>
          <h2 className="display mt-4 line-clamp-3 text-[clamp(40px,6vw,84px)] [text-shadow:0_2px_24px_#0009]">{g.title}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-fg/80">
            {g.year && <span className="font-semibold text-fg">{g.year}</span>}
            <span>{g.kind === 'series' ? epSummary(g) : g.size > 0 ? fmtSize(g.size) : ''}</span>
            {g.tags.map((t, i) => (
              <Tag key={i}>{t}</Tag>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <PlayButton game={g} className="h-12! px-7 text-base" />
            <button className={btnPlay + ' h-12! px-6 text-base'} onClick={() => openGame(g.key)}>
              <Info size={20} strokeWidth={2.2} />
              Mais informações
            </button>
            <FavButton game={g} />
            <a className="ml-1 inline-flex items-center gap-1.5 text-sm font-semibold text-fg/70 hover:text-fg" href={downloadUrl(g)} target="_blank" rel="noopener">
              <Download size={16} strokeWidth={2.4} />
              Baixar
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Página de uma categoria (pasta da raiz do Drive: Filmes, Séries…). */
export function ConsolePage() {
  const { id = '' } = useParams();
  const consoles = useLibrary((s) => s.shelf);
  const c = useLibrary((s) => s.byId[id]);
  const status = useLibrary((s) => s.status);
  const sort = useUi((s) => s.sort);
  const navigate = useNavigate();
  useLibrary((s) => s.coverTick);
  useTint(c ? c.info.color : HOME_TINT);

  const [featured, setFeatured] = useState<Game | null>(null);
  useEffect(() => setFeatured(null), [id]);

  const games = c?.games;
  const sorted = useMemo(() => (games ? sortList(games, sort) : []), [games, sort]);

  const chips = (
    <ConsolePicker
      label="Trocar de categoria"
      consoles={consoles}
      selected={[id]}
      onPick={(x) => navigate(consolePath(x))}
      all={{ label: 'Todas as categorias', onPick: () => navigate('/consoles') }}
      stepper
    />
  );

  if (!c) {
    return (
      <div className="gutter py-24">
        <EmptyBox>
          {status === 'loading' ? (
            'Carregando…'
          ) : (
            <>
              Categoria não encontrada.{' '}
              <Link to="/consoles" className="font-bold text-fg underline">
                Ver todas
              </Link>
            </>
          )}
        </EmptyBox>
      </div>
    );
  }
  if (!games) {
    return (
      <>
        <div className="pt-16 rail:pt-6">{chips}</div>
        <div className="gutter py-6">
          <EmptyBox>Carregando {c.name}…</EmptyBox>
        </div>
      </>
    );
  }
  if (!games.length) {
    return (
      <>
        <div className="pt-16 rail:pt-6">{chips}</div>
        <div className="gutter py-6">
          <EmptyBox>
            <b>{c.name}</b> ainda está vazia. Coloque vídeos nessa pasta do Drive e clique em recarregar.
          </EmptyBox>
        </div>
      </>
    );
  }

  const f = featured && games.includes(featured) ? featured : pickCovers(games, 1)[0] || games[0];
  const pt = c.ptbr ? [] : games.filter((g) => g.pt || isPtBr(g.base));
  const series = games.filter((g) => g.kind === 'series').length;

  return (
    <>
      <Billboard game={f} console={c} head={chips} />
      <GameRail title="Dublados e nacionais" games={pt.slice(0, 30)} count={pt.length} />
      <section className="gutter relative mt-4">
        <SectionHead
          title={'Tudo em ' + c.name}
          note={[series && series < games.length ? plural(games.length - series, 'filme', 'filmes') + ' · ' + plural(series, 'série', 'séries') : plural(games.length, 'título', 'títulos'), fmtSize(totalSize(games))].join(' · ')}
        >
          <SortTabs />
        </SectionHead>
        <GameGrid games={sorted} resetKey={id + sort} />
      </section>
    </>
  );
}
