import { ChevronLeft, ChevronRight, Download, Info, MonitorPlay, SquareArrowOutUpRight, Subtitles, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Episodes } from '../components/Episodes';
import { FavButton } from '../components/FavButton';
import { GameModal } from '../components/GameModal';
import { VideoPlayer, type PlayerMode } from '../components/VideoPlayer';
import { fmtSize } from '../lib/format';
import { fileDownloadUrl, watchPath } from '../lib/games';
import { HAS_STREAM } from '../lib/stream';
import { useTint } from '../lib/useTint';
import { useLibrary, useStillLoading } from '../store/library';
import { useUi } from '../store/ui';
import { useWatching } from '../store/watching';
import type { Episode, Game } from '../types';

/** o vídeo que abre quando não vem episódio na URL: o primeiro da série ou o maior arquivo do filme */
const defaultEp = (g: Game): Episode | undefined => (g.kind === 'series' ? g.eps[0] : g.eps.reduce<Episode | undefined>((m, e) => (!m || e.size > m.size ? e : m), undefined));

/* Tela de assistir, em tela cheia, fora do Layout. Toca no player do site (arquivo original) e,
   se o navegador não entender o arquivo, cai no player do próprio Drive.
   Séries ganham a lista de episódios ao lado e os botões de anterior/próximo. */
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

  // qual player: volta pro do site a cada episódio novo; why = por que caiu no do Drive
  const [pick, setPick] = useState<{ id: string; mode: PlayerMode; why: string }>();
  const mode: PlayerMode = pick?.id === ep?.id ? pick!.mode : HAS_STREAM ? 'site' : 'drive';
  const why = pick?.id === ep?.id ? pick!.why : '';
  const epId2 = ep?.id || '';
  const onFail = useCallback((w: string) => setPick({ id: epId2, mode: 'drive', why: w }), [epId2]);
  const goNext = useCallback(() => g && next && navigate(watchPath(g, next), { replace: true }), [g, next, navigate]);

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

  // Esc volta (se o modal não estiver aberto); setas ← → trocam de episódio
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (useUi.getState().modalKey) return useUi.getState().closeGame();
        return navigate(-1);
      }
      if (g && e.key === 'ArrowRight' && e.shiftKey && next) navigate(watchPath(g, next), { replace: true });
      if (g && e.key === 'ArrowLeft' && e.shiftKey && prev) navigate(watchPath(g, prev), { replace: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [g, next, prev, navigate]);

  const close = () => (window.history.length > 1 ? navigate(-1) : navigate('/'));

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
          <div className="aspect-video w-full lg:absolute lg:inset-0 lg:aspect-auto">
            <VideoPlayer game={g} ep={ep} mode={mode} next={next} onNext={goNext} onFail={onFail} />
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
          {HAS_STREAM && (
            <button
              className={nav}
              onClick={() => setPick({ id: ep.id, mode: mode === 'site' ? 'drive' : 'site', why: '' })}
              title={mode === 'site' ? 'Toca quase tudo, mas em qualidade menor' : 'Arquivo original, legendas e continuar do minuto'}
            >
              <MonitorPlay size={17} strokeWidth={2.4} />
              {mode === 'site' ? 'Usar o player do Drive' : 'Usar o player do site'}
            </button>
          )}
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
          <p className="w-full text-[12px] text-white/50">
            {why
              ? 'Tocando no player do Drive: ' + why
              : mode === 'site'
                ? 'Sem imagem ou sem som? Use o player do Drive, que toca quase todo formato. Atalhos: espaço pausa, ← → 10 s, F tela cheia, M mudo.'
                : 'Não carregou? Vídeos muito acessados batem no limite do Google por um tempo. Use “Abrir no Drive” ou baixe o arquivo.'}
          </p>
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
