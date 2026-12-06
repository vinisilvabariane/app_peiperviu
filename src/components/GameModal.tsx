import { ArrowLeft, Download, SquareArrowOutUpRight } from 'lucide-react';
import { useBackCloses } from '../lib/useBackCloses';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FRANCHISES } from '../data/franchises';
import { fmtDate, fmtSize, hash } from '../lib/format';
import { downloadUrl, driveUrl, epSummary, franchiseGames } from '../lib/games';
import { useLibrary } from '../store/library';
import { useUi } from '../store/ui';
import { fmtClock, resumeEp, shortEp, useWatching } from '../store/watching';
import type { Game } from '../types';
import { Episodes } from './Episodes';
import { FavButton } from './FavButton';
import { GameCard } from './GameCard';
import { HeroBackdrop } from './HeroBackdrop';
import { PlayButton } from './PlayButton';
import { Synopsis } from './Synopsis';
import { WatchedButton } from './WatchedButton';
import { btnPlay, PtFlag, Tag } from './ui';

type TabId = 'eps' | 'more' | 'info';

/** Tela de um filme ou série, por cima da página (Esc ou a seta fecham): imagem grande com nome e
    botões, e embaixo as abas Episódios (séries), Sugestões e Detalhes. */
export function GameModal() {
  const key = useUi((s) => s.modalKey);
  const close = useUi((s) => s.closeGame);
  // o "voltar" do navegador fecha os detalhes em vez de sair da página
  useBackCloses('modal', key, (v) => useUi.setState({ modalKey: v }));
  const g = useLibrary((s) => (key ? s.byKey[key] : undefined));
  const c = useLibrary((s) => (g ? s.byId[g.consoleId] : undefined));
  const all = useLibrary((s) => s.all);
  const entry = useWatching((s) => (key ? s.last[key] : undefined));
  const scroller = useRef<HTMLDivElement>(null);
  const backBtn = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<TabId>('eps');

  // trava a rolagem da página de trás e volta pro topo a cada título
  useEffect(() => {
    if (!g) return;
    document.body.style.overflow = 'hidden';
    scroller.current?.scrollTo(0, 0);
    backBtn.current?.focus({ preventScroll: true });
    setTab(g.kind === 'series' ? 'eps' : 'more');
    return () => {
      document.body.style.overflow = '';
    };
  }, [g]);

  // Sugestões: primeiro os da mesma saga, depois os da mesma categoria (ordem fixa por título)
  const more = useMemo(() => {
    if (!g || !c?.games) return [];
    const saga = FRANCHISES.map((f) => franchiseGames(all, f)).filter((list) => list.includes(g)).flat();
    const same = c.games.slice();
    const start = hash(g.key) % Math.max(1, same.length);
    const rotated = same.slice(start).concat(same.slice(0, start));
    const out: Game[] = [];
    [...saga, ...rotated].forEach((x) => x !== g && !out.includes(x) && out.length < 18 && out.push(x));
    return out;
  }, [g, c, all]);

  if (!g || !c) return null;

  const tabs: [TabId, string][] = [...(g.kind === 'series' ? [['eps', 'Episódios'] as [TabId, string]] : []), ['more', 'Sugestões'], ['info', 'Detalhes']];
  const round = 'grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-fg ring-1 ring-white/25 ring-inset transition hover:bg-white/20';

  return (
    <div ref={scroller} role="dialog" aria-modal="true" aria-label={g.title} className="fixed inset-0 z-50 animate-fade overflow-y-auto overscroll-contain bg-ink">
      <button ref={backBtn} onClick={close} aria-label="Voltar" title="Voltar (Esc)" className={round + ' absolute top-4 left-[clamp(16px,4vw,60px)] z-20 bg-black/40'}>
        <ArrowLeft size={20} strokeWidth={2.4} />
      </button>

      {/* topo: a imagem do título com nome, informações e botões */}
      <section className="relative isolate flex min-h-[540px] flex-col justify-end h-[min(82vh,760px)]">
        <HeroBackdrop game={g} />
        <div className="gutter relative animate-rise pb-10">
          <div className="max-w-[min(640px,60vw)] max-sm:max-w-none">
            <span className="sticker">{g.consoleName}</span>
            <h2 className="display mt-4 text-[clamp(40px,6.5vw,92px)] [text-shadow:0_2px_24px_#0009]">{g.title}</h2>
            <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-fg/80">
              {g.year && <span className="font-semibold text-fg">{g.year}</span>}
              {g.kind === 'series' && (
                <>
                  {g.year && <span className="text-fg/35">•</span>}
                  <span>{epSummary(g)}</span>
                </>
              )}
              {g.kind !== 'series' && g.size > 0 && (
                <>
                  {g.year && <span className="text-fg/35">•</span>}
                  <span className="font-mono text-[13px]">{fmtSize(g.size)}</span>
                </>
              )}
              {g.tags.map((t, i) => (
                <Tag key={i}>{t}</Tag>
              ))}
              {g.pt && <PtFlag />}
            </div>
            <div className="mt-5 max-w-xl">
              <Synopsis game={g} />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <PlayButton game={g} className="h-12! text-base" />
              <a className={btnPlay + ' h-12! px-6 text-base'} href={downloadUrl(g)} target="_blank" rel="noopener">
                <Download size={19} strokeWidth={2.3} />
                {g.folder && g.eps.length !== 1 ? 'Baixar do Drive' : 'Baixar'}
              </a>
              <div className="[&>button]:size-11">
                <FavButton game={g} />
              </div>
              <WatchedButton game={g} className="size-11!" />
              <a className={round} href={driveUrl(g)} target="_blank" rel="noopener" title="Abrir no Drive" aria-label="Abrir no Drive">
                <SquareArrowOutUpRight size={18} strokeWidth={2.2} />
              </a>
            </div>
            {entry && (
              <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg/70">
                <span>
                  Está em Continuar assistindo
                  {(() => {
                    const ep = resumeEp(g, entry);
                    const at = entry?.s ? fmtClock(entry.s) : '';
                    return ep ? ' · parou em ' + shortEp(ep) + (at ? ' (' + at + ')' : '') : at ? ' · parou em ' + at : '';
                  })()}
                </span>
                <span className="text-fg/30">•</span>
                <button onClick={() => useWatching.getState().forget(g)} className="font-semibold text-fg underline-offset-4 hover:underline">
                  Remover de lá
                </button>
              </p>
            )}
          </div>
        </div>
      </section>

      {/* abas */}
      <div role="tablist" aria-label="Seções" className="gutter sticky top-0 z-10 flex items-center gap-6 border-b border-line bg-ink">
        <button onClick={close} aria-label="Voltar" title="Voltar (Esc)" className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-white/10 hover:text-fg">
          <ArrowLeft size={18} strokeWidth={2.4} />
        </button>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={'relative py-4 text-[15px] font-semibold transition ' + (tab === id ? 'text-fg' : 'text-muted hover:text-fg')}
          >
            {label}
            {tab === id && <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t bg-fg" />}
          </button>
        ))}
      </div>

      <div className="gutter animate-fade py-8 pb-24" key={tab}>
        {tab === 'eps' && g.kind === 'series' && <Episodes game={g} />}

        {tab === 'more' &&
          (more.length ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
              {more.map((x) => (
                <GameCard key={x.key} game={x} />
              ))}
            </div>
          ) : (
            <p className="text-muted">Ainda não tem outros títulos em {c.name}.</p>
          ))}

        {tab === 'info' && (
          <div className="grid max-w-5xl gap-8 md:grid-cols-[1fr_300px]">
            <div>
              <h3 className="plate mb-3 text-xl">{g.title}</h3>
              <Synopsis game={g} />
              {g.size > 100 * 1024 * 1024 && (
                <p className="mt-6 rounded-lg bg-gold/10 px-4 py-3 text-[13px] leading-relaxed text-gold ring-1 ring-gold/25">
                  Pra baixar arquivo grande, o Google avisa que não consegue verificar vírus. Clique em “Fazer o download assim mesmo”.
                </p>
              )}
            </div>
            <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-2.5 text-sm [&_dd]:text-fg/90 [&_dt]:text-muted">
              <dt>Categoria</dt>
              <dd>{g.consoleName}</dd>
              {g.year && (
                <>
                  <dt>Ano</dt>
                  <dd>{g.year}</dd>
                </>
              )}
              {g.kind === 'series' && (
                <>
                  <dt>Episódios</dt>
                  <dd>{epSummary(g)}</dd>
                </>
              )}
              {g.size > 0 && (
                <>
                  <dt>Tamanho</dt>
                  <dd className="font-mono">{fmtSize(g.size)}</dd>
                </>
              )}
              {g.ext && (
                <>
                  <dt>Formato</dt>
                  <dd className="uppercase">{g.ext}</dd>
                </>
              )}
              <dt>Adicionado</dt>
              <dd>{fmtDate(g.updated)}</dd>
              <dt>Arquivo</dt>
              <dd className="font-mono text-xs break-all">{g.kind === 'series' ? g.file + '/' : g.eps[0]?.file || g.file}</dd>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
