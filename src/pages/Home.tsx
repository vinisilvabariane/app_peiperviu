import { Info, Play } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FavButton } from '../components/FavButton';
import { GameCard } from '../components/GameCard';
import { HeroBackdrop } from '../components/HeroBackdrop';
import { Poster, THUMB_IMG_W } from '../components/Poster';
import { CARD_W, GameRail, LazyMount, Rail } from '../components/Rail';
import { cvar, PtFlag, Tag } from '../components/ui';
import { HOME_TINT } from '../data/consoles';
import { FRANCHISES } from '../data/franchises';
import { hasCover } from '../lib/covers';
import { hash, norm, plural } from '../lib/format';
import { byNewest, consolePath, epSummary, franchiseGames, pickCovers, rowOrder, watchPath } from '../lib/games';
import { getSynopsis } from '../lib/synopsis';
import { useTint } from '../lib/useTint';
import { useFavs } from '../store/favorites';
import { useLibrary, useStillLoading } from '../store/library';
import { useUi } from '../store/ui';
import { entryPct, resumeEp, shortEp, useWatching } from '../store/watching';
import type { Game, GameConsole } from '../types';

/* Página inicial: o destaque do dia no topo e, embaixo, as prateleiras. */

/** Sinopse do título em destaque (TMDB ou Wikipédia, com cache). Vazio enquanto busca ou se não achar. */
function useSynopsisText(g: Game | undefined): string {
  const [text, setText] = useState('');
  useEffect(() => {
    let alive = true;
    setText('');
    if (g) getSynopsis(g).then((d) => alive && setText(d?.text || ''), () => {});
    return () => {
      alive = false;
    };
  }, [g]);
  return text;
}

/* botões do destaque: duas pílulas, a vermelha pra assistir e a clara pra saber mais */
const heroBtn = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-7 text-base font-bold whitespace-nowrap transition active:scale-[.97]';

/** Destaque do topo: o texto à esquerda e a imagem sangrando pela direita, deixando a primeira fileira aparecer na mesma tela.
    Troca sozinho a cada 9 s; os traços embaixo mostram quanto falta pro próximo. */
export function Hero({ picks, label = 'Destaque de hoje' }: { picks: Game[]; label?: string }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const openGame = useUi((s) => s.openGame);
  const last = useWatching((s) => s.last);
  const g: Game | undefined = picks[idx % Math.max(1, picks.length)];
  const synopsis = useSynopsisText(g);
  useTint(g ? g.color : HOME_TINT);

  useEffect(() => {
    if (picks.length < 2 || paused) return;
    const t = setInterval(() => {
      // pausa com o modal aberto ou com a aba escondida
      if (document.hidden || useUi.getState().modalKey) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      setIdx((i) => (i + 1) % picks.length);
    }, 9000);
    return () => clearInterval(t);
  }, [picks.length, paused, idx]);

  // a altura deixa a primeira fileira de capas na mesma tela; o respiro de cima é da barra e do seletor
  const frame = 'relative isolate flex min-h-[470px] items-center overflow-hidden h-[min(62vh,620px)] max-sm:h-[70vh] max-sm:min-h-[520px] max-sm:items-end';
  const inner = 'gutter relative w-full pt-(--hero-top) pb-12 max-sm:pb-10';
  if (!g) {
    return (
      <section className={frame}>
        <div className={inner + ' animate-pulse'}>
          <div className="max-w-xl space-y-4">
            <div className="h-3 w-40 rounded bg-ink-3" />
            <div className="h-16 w-full rounded bg-ink-3" />
            <div className="h-4 w-2/3 rounded bg-ink-3" />
            <div className="h-12 w-72 rounded-full bg-ink-3" />
          </div>
        </div>
      </section>
    );
  }
  const resume = resumeEp(g, last[g.key]);

  return (
    <section className={frame} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <HeroBackdrop game={g} />

      <div key={g.key} className={inner + ' animate-rise'}>
        <div className="max-w-[min(600px,46vw)] max-sm:max-w-none">
          <span className="sticker">{label}</span>
          <h1 className="display mt-4 line-clamp-2 text-[clamp(40px,5.6vw,84px)] [text-shadow:0_2px_24px_#0009] max-sm:line-clamp-3">{g.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[15px] text-fg/80">
            <span className="font-semibold text-fg">{g.consoleName}</span>
            {g.year && (
              <>
                <span className="text-fg/35">•</span>
                <span>{g.year}</span>
              </>
            )}
            {g.kind === 'series' && (
              <>
                <span className="text-fg/35">•</span>
                <span>{epSummary(g)}</span>
              </>
            )}
            {g.tags.slice(0, 2).map((t, i) => (
              <Tag key={i}>{t}</Tag>
            ))}
            {g.pt && <PtFlag />}
          </div>
          {/* em tela baixa a sinopse sai, pra sobrar lugar pros botões */}
          {synopsis && <p className="mt-3.5 line-clamp-2 max-w-xl animate-fade text-[15px] leading-relaxed text-fg/75 [@media(max-height:760px)]:hidden">{synopsis}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to={watchPath(g, resume)} className={heroBtn + ' bg-tag text-on-tag shadow-[0_10px_30px_-10px_var(--color-tag)] hover:brightness-110'}>
              <Play size={19} strokeWidth={2.4} fill="currentColor" />
              {resume ? 'Continuar ' + shortEp(resume) : 'Assistir'}
            </Link>
            <button onClick={() => openGame(g.key)} className={heroBtn + ' bg-fg/90 text-ink hover:bg-white'}>
              <Info size={19} strokeWidth={2.3} />
              Mais informações
            </button>
            <FavButton game={g} />
          </div>
        </div>
      </div>

      {/* quais são os destaques: um traço por título, o atual enchendo até trocar */}
      {picks.length > 1 && (
        <div role="tablist" aria-label="Destaques" className="gutter absolute right-0 bottom-5 flex gap-1.5 max-lg:hidden">
          {picks.map((p, i) => (
            <button key={p.key} role="tab" aria-selected={i === idx} aria-label={p.title} title={p.title} onClick={() => setIdx(i)} className="group/dot py-3">
              <span className={'block h-[3px] overflow-hidden rounded-full bg-white/25 transition-all duration-300 group-hover/dot:bg-white/50 ' + (i === idx ? 'w-10' : 'w-5')}>
                {i === idx && <span key={idx + String(paused)} className={'block h-full bg-fg ' + (paused ? 'w-full' : 'origin-left animate-[fill_9s_linear_both]')} />}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Top 10: o número fica numa etiqueta dourada no canto do pôster. */
function TopTen({ games }: { games: Game[] }) {
  if (games.length < 5) return null;
  return (
    <Rail title="Top 10 de hoje" className="relative z-10 mt-6">
      {games.map((g, i) => (
        <div key={g.key} className={'relative ' + CARD_W}>
          <GameCard game={g} />
          <span aria-label={i + 1 + 'º lugar'} className="seal pointer-events-none absolute top-0 left-2 z-20 h-9 min-w-8 rounded-t-none px-1.5 text-xl sm:h-11 sm:min-w-10 sm:text-[26px]">
            {i + 1}
          </span>
        </div>
      ))}
    </Rail>
  );
}
/** Cartão largo de categoria ou saga: nome grande à esquerda e três pôsteres em leque saindo pela direita. */
function WideTile({ to, color, covers, title, note }: { to: string; color: string; covers: Game[]; title: string; note: string }) {
  return (
    <Link
      to={to}
      style={cvar(color)}
      className="group/tile relative flex h-[118px] w-[236px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-lg bg-[linear-gradient(120deg,color-mix(in_srgb,var(--c)_55%,#000),color-mix(in_srgb,var(--c)_20%,var(--color-ink-2)))] p-4 ring-1 ring-white/10 ring-inset transition duration-300 hover:-translate-y-1 hover:ring-white/30 sm:h-[132px] sm:w-[272px]"
    >
      <div aria-hidden className="absolute inset-y-0 right-0 w-[60%]">
        {covers.slice(0, 3).map((g, i) => (
          <div
            key={g.key}
            style={{ right: 10 + i * 34, zIndex: 3 - i, rotate: (i - 1) * -7 + 'deg' }}
            className="absolute bottom-[-16%] w-[68px] origin-bottom transition-transform duration-300 group-hover/tile:-translate-y-2 sm:w-[76px]"
          >
            <Poster game={g} w={THUMB_IMG_W} className="shadow-(--sh-3)" />
          </div>
        ))}
      </div>
      <div aria-hidden className="absolute inset-0 bg-linear-to-r from-black/60 via-black/20 via-45% to-transparent" />
      <span className="plate relative max-w-[62%] text-[21px] leading-[1.05] text-white">{title}</span>
      <span className="relative mt-1 font-mono text-[11px] text-white/70">{note}</span>
    </Link>
  );
}

/** "Continuar assistindo": o que você abriu por último, com o episódio onde parou. */
function ContinueRail() {
  const last = useWatching((s) => s.last);
  const byKey = useLibrary((s) => s.byKey);
  const list = useMemo(
    () =>
      Object.entries(last)
        .sort((a, b) => b[1].t - a[1].t)
        .map(([k, e]) => ({ g: byKey[k], e }))
        .filter((x) => x.g)
        .slice(0, 20),
    [last, byKey],
  );
  if (!list.length) return null;
  return (
    <Rail title="Continuar assistindo" className="mt-2">
      {list.map(({ g, e }) => (
        <GameCard key={g.key} game={g} resume={resumeEp(g, e)} pct={entryPct(e)} continuing className={CARD_W} />
      ))}
    </Rail>
  );
}

/** Fileira de coleções (franquias). Só calcula depois que o acervo todo chegou: são ~40 buscas na lista inteira. */
function Collections() {
  const all = useLibrary((s) => s.all);
  const loading = useStillLoading();
  const coverTick = useLibrary((s) => s.coverTick);
  const list = useMemo(
    () =>
      loading
        ? []
        : FRANCHISES.map((f) => ({ f, games: franchiseGames(all, f) }))
            .filter((x) => x.games.length >= 3)
            .sort((a, b) => b.games.length - a.games.length)
            .slice(0, 14) // as 14 maiores...
            .sort((a, b) => a.f.name.localeCompare(b.f.name, 'pt')) // ...mostradas em ordem alfabética
            .map((x) => ({ ...x, cover: pickCovers(x.games, 1)[0] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, loading, coverTick],
  );
  if (!list.length) return null;
  return (
    <Rail title="Sagas e universos" more="/franquias" moreLabel="Ver todas">
      {list.map(({ f, games, cover }) => (
        <WideTile key={f.id} to={'/franquia/' + f.id} color={f.color} covers={cover ? [cover, ...pickCovers(games.filter((x) => x !== cover), 2)] : []} title={f.name} note={plural(games.length, 'título', 'títulos')} />
      ))}
    </Rail>
  );
}

/** Fileira de uma categoria. Separada (e com memo) pra só redesenhar quando ela muda. */
const ConsoleRow = memo(function ConsoleRow({ console: c }: { console: GameConsole }) {
  const coverTick = useLibrary((s) => s.coverTick);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const row = useMemo(() => (c.games ? rowOrder(c.games).slice(0, 18) : null), [c.games, coverTick]);
  return <GameRail title={c.name} games={row} count={c.games?.length} more={c.games ? consolePath(c.id) : undefined} />;
});

export function Home() {
  const consoles = useLibrary((s) => s.shelf);
  const all = useLibrary((s) => s.all);
  const byKey = useLibrary((s) => s.byKey);
  const seed = useLibrary((s) => s.seed);
  const coverTick = useLibrary((s) => s.coverTick);
  const favs = useFavs((s) => s.favs);

  // Destaques: um título com capa de cada categoria, em ordem embaralhada por sessão.
  // Depois de achar 6, congela (senão o destaque pula a cada categoria que chega).
  const frozen = useRef<Game[] | null>(null);
  const picks = useMemo(() => {
    if (!all.length) frozen.current = null;
    if (frozen.current) return frozen.current;
    const out: Game[] = [];
    consoles
      .filter((c) => c.games?.length)
      .sort((a, b) => hash(a.id + seed) - hash(b.id + seed))
      .forEach((c) => {
        if (out.length >= 6) return;
        const p = pickCovers(c.games!, 1, seed)[0];
        if (p && hasCover(p)) out.push(p);
      });
    if (!out.length && all.length) out.push(all[seed % all.length]);
    if (out.length >= 6) frozen.current = out;
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consoles, all, seed, coverTick]);

  // Top 10 do dia: sorteio que muda à meia-noite (o mesmo o dia todo, em qualquer aparelho).
  // Prioriza as franquias: no máximo um título de cada, em ordem sorteada; se faltar, completa com o resto.
  const loadingAll = useStillLoading();
  const top10 = useMemo(() => {
    if (loadingAll) return [];
    const day = new Date().toLocaleDateString('sv'); // AAAA-MM-DD no fuso do aparelho
    const out: Game[] = [];
    const seen = new Set<string>();
    const take = (g: Game | undefined) => {
      const k = norm(g?.title || '');
      if (!g || seen.has(k) || out.length >= 10) return;
      seen.add(k);
      out.push(g);
    };
    FRANCHISES.map((f) => ({ f, games: franchiseGames(all, f) }))
      .filter((x) => x.games.length)
      .sort((a, b) => hash(a.f.id + day) - hash(b.f.id + day))
      .forEach(({ games }) => take(pickCovers(games, 1, hash(day))[0]));
    if (out.length < 10) {
      const rest = all;
      pickCovers(rest, 20, hash(day)).forEach(take);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, loadingAll, coverTick]);
  const pt = useMemo(() => {
    const list = all.filter((g) => g.pt);
    return { total: list.length, row: rowOrder(list).slice(0, 20) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, coverTick]);
  const recent = useMemo(() => byNewest(all, 20), [all]);
  const favList = useMemo(
    () => Object.keys(favs).map((k) => byKey[k]).filter(Boolean).sort((a, b) => favs[b.key] - favs[a.key]),
    [favs, byKey],
  );

  return (
    <>
      <Hero picks={picks} />
      {/* as fileiras começam logo abaixo do destaque, encostadas na base dele */}
      <div className="relative z-10 -mt-4">
        <ContinueRail />
        <Collections />
        <TopTen games={top10} />

      <GameRail title="Minha lista" games={favList.slice(0, 30)} count={favList.length} more="/minha-lista" />
      <GameRail title="Chegaram agora" games={recent} />

      {consoles.length > 0 && (
        <Rail title="Categorias" count={consoles.length} more="/consoles" moreLabel="Ver todas">
          {consoles.map((c) => (
            <WideTile key={c.id} to={consolePath(c.id)} color={c.info.color} covers={c.games ? pickCovers(c.games, 3) : []} title={c.name} note={c.games ? plural(c.games.length, 'título', 'títulos') : 'carregando…'} />
          ))}
        </Rail>
      )}

      <LazyMount>
        <GameRail title="Dublados e nacionais" games={pt.row} count={pt.total} />
      </LazyMount>
      {consoles.map((c) =>
        c.games && !c.games.length ? null : (
          <LazyMount key={c.id}>
            <ConsoleRow console={c} />
          </LazyMount>
        ),
      )}
      </div>
    </>
  );
}
