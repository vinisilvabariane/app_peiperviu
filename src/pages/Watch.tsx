import { ChevronLeft, ChevronRight, Download, Info, LoaderCircle, SquareArrowOutUpRight, Subtitles, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Episodes } from '../components/Episodes';
import { FavButton } from '../components/FavButton';
import { GameModal } from '../components/GameModal';
import { fmtSize } from '../lib/format';
import { fileDownloadUrl, watchPath } from '../lib/games';
import { useTint } from '../lib/useTint';
import { useLibrary, useStillLoading } from '../store/library';
import { useUi } from '../store/ui';
import { useWatching } from '../store/watching';
import type { Episode, Game } from '../types';

/* O player é pesado (traz o leitor de vídeo junto): só é baixado quando alguém abre um vídeo. */
const VideoPlayer = lazy(() => import('../components/VideoPlayer'));

/** o vídeo que abre quando não vem episódio na URL: o primeiro da série ou o maior arquivo do filme */
const defaultEp = (g: Game): Episode | undefined => (g.kind === 'series' ? g.eps[0] : g.eps.reduce<Episode | undefined>((m, e) => (!m || e.size > m.size ? e : m), undefined));

/* Tela de assistir, em tela cheia, fora do Layout. O vídeo toca no player do site (VideoPlayer).
   Séries ganham a lista de episódios ao lado e os botões de anterior/próximo; acabou um, abre o próximo. */
export function WatchPage() {
  const { key = '', ep: epId } = useParams();
  const navigate = useNavigate();
  const g = useLibrary((s) => s.byKey[key]);
  const loading = useStillLoading();
  const openGame = useUi((s) => s.openGame);
  useTint(g ? g.color : '#000');

  const ep = useMemo(() => (g ? (epId && g.eps.find((e) => e.id === epId)) || defaultEp(g) : undefined), [g, epId]);
  const idx = g && ep ? g.eps.indexOf(ep) : -1;
  const series = g?.kind === 'series';
  const prev = series && idx > 0 ? g!.eps[idx - 1] : undefined;
  const next = series && idx >= 0 && idx < g!.eps.length - 1 ? g!.eps[idx + 1] : undefined;

  // guarda pro "Continuar assistindo"
  useEffect(() => {
    if (g && ep) useWatching.getState().open(g, ep);
  }, [g, ep]);

  useEffect(() => {
    if (!g) return;
    document.title = (series && ep ? ep.label + ' · ' : '') + g.title + ' · Peiperviu';
    return () => {
      document.title = 'Peiperviu';
    };
  }, [g, ep, series]);

  /* Fechar volta pra página de onde você veio, sem nunca sair do site: se o vídeo foi a primeira página aberta
     (link direto, favorito), vai pro início. O histórico do navegador conta também as páginas de antes do site,
     então não dá pra confiar só nele: o `idx` é a conta do próprio site. */
  const close = () => {
    const here = window.history.state?.key;
    if (!((window.history.state?.idx ?? 0) > 0)) return navigate('/', { replace: true });
    navigate(-1);
    // se o "voltar" não tirou daqui, sai pelo início
    setTimeout(() => {
      if (window.history.state?.key === here && window.location.hash.startsWith('#/assistir/')) navigate('/', { replace: true });
    }, 400);
  };

  // Esc volta (se o modal não estiver aberto); setas ← → trocam de episódio
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (useUi.getState().modalKey) return useUi.getState().closeGame();
        return close();
      }
      if (g && e.key === 'ArrowRight' && e.shiftKey && next) navigate(watchPath(g, next), { replace: true });
      if (g && e.key === 'ArrowLeft' && e.shiftKey && prev) navigate(watchPath(g, prev), { replace: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, next, prev, navigate]);

  if (!g || !ep) {
    return (
      <div className="grid min-h-dvh place-items-center bg-black p-6 text-center text-white">
        <div>
          <p className="text-lg font-bold">{loading ? 'Carregando…' : 'Não achei esse título.'}</p>
          {!loading && (
            <Link to="/" className="mt-4 inline-block underline">
              Voltar pro início
            </Link>
          )}
        </div>
      </div>
    );
  }

  const nav = 'inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-bold text-white transition hover:bg-white/10 disabled:pointer-events-none disabled:opacity-30';

  return (
    <div className="flex min-h-dvh flex-col bg-black text-white lg:h-dvh lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* barra de cima */}
        <header className="flex items-center gap-2 border-b border-white/10 px-2 py-2 sm:px-4">
          <button onClick={close} aria-label="Fechar o player" title="Fechar (Esc)" className="grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-white/10">
            <X size={22} strokeWidth={2.4} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-lg leading-tight font-bold">{g.title}</div>
            <div className="truncate text-xs text-white/60">{series ? ep.label : [g.consoleName, g.year].filter(Boolean).join(' · ')}</div>
          </div>
          {series && (
            <div className="hidden items-center sm:flex">
              <button className={nav} disabled={!prev} onClick={() => prev && navigate(watchPath(g, prev), { replace: true })} title="Episódio anterior (Shift + ←)">
                <ChevronLeft size={18} strokeWidth={2.6} />
                Anterior
              </button>
              <button className={nav} disabled={!next} onClick={() => next && navigate(watchPath(g, next), { replace: true })} title="Próximo episódio (Shift + →)">
                Próximo
                <ChevronRight size={18} strokeWidth={2.6} />
              </button>
            </div>
          )}
        </header>

        {/* player */}
        <div className="relative flex flex-1 items-center justify-center bg-black">
          <div className="w-full lg:absolute lg:inset-0">
            <Suspense
              fallback={
                <div role="status" className="grid aspect-video w-full place-items-center bg-black lg:aspect-auto lg:h-full">
                  <span className="flex items-center gap-3 text-sm font-semibold text-fg/80">
                    <LoaderCircle size={20} className="animate-spin" />
                    Abrindo a sessão…
                  </span>
                </div>
              }
            >
              <VideoPlayer game={g} ep={ep} next={next} onEnded={() => next && navigate(watchPath(g, next), { replace: true })} />
            </Suspense>
          </div>
        </div>

        {/* barra de baixo: ações e legendas */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-3 py-3 sm:px-4">
          {series && (
            <>
              <button className={nav + ' sm:hidden'} disabled={!prev} onClick={() => prev && navigate(watchPath(g, prev), { replace: true })}>
                <ChevronLeft size={18} strokeWidth={2.6} />
                Anterior
              </button>
              <button className={nav + ' sm:hidden'} disabled={!next} onClick={() => next && navigate(watchPath(g, next), { replace: true })}>
                Próximo
                <ChevronRight size={18} strokeWidth={2.6} />
              </button>
            </>
          )}
          <a className={nav} href={fileDownloadUrl(ep.id)} target="_blank" rel="noopener">
            <Download size={17} strokeWidth={2.5} />
            Baixar{ep.size ? ' · ' + fmtSize(ep.size) : ''}
          </a>
          {ep.subs.map((s) => (
            <a key={s.id} className={nav} href={fileDownloadUrl(s.id)} target="_blank" rel="noopener" title={s.file}>
              <Subtitles size={17} strokeWidth={2.3} />
              Legenda{ep.subs.length > 1 ? ' ' + (s.file.match(/\.([a-z]{2,3}(?:-[a-z]{2})?)\.(srt|ass|ssa|vtt|sub)$/i)?.[1] || '') : ''}
            </a>
          ))}
          <a className={nav} href={'https://drive.google.com/file/d/' + ep.id + '/view'} target="_blank" rel="noopener">
            <SquareArrowOutUpRight size={16} strokeWidth={2.4} />
            Abrir no Drive
          </a>
          <button className={nav} onClick={() => openGame(g.key)}>
            <Info size={17} strokeWidth={2.4} />
            Detalhes
          </button>
          <div className="ml-auto">
            <FavButton game={g} variant="button" />
          </div>
          <p className="w-full text-[12px] text-white/50">Dublado ou original, e as legendas do arquivo: troque pelos botões de áudio e legenda dentro do player.</p>
        </div>
      </div>

      {/* episódios ao lado (embaixo no celular) */}
      {series && (
        <aside className="w-full shrink-0 overflow-y-auto border-white/10 bg-ink p-3 text-fg lg:w-96 lg:border-l">
          <h2 className="mb-3 px-1 font-display text-lg font-bold">Episódios</h2>
          <Episodes game={g} current={ep.id} compact />
        </aside>
      )}

      <GameModal />
    </div>
  );
}
