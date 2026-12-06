import { ChevronLeft, ChevronRight, Download, Info, LifeBuoy, SquareArrowOutUpRight, Subtitles, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Episodes } from '../components/Episodes';
import { FavButton } from '../components/FavButton';
import { GameModal } from '../components/GameModal';
import { browser, hidesLogin, PlayerHelp } from '../components/PlayerHelp';
import { VideoPlayer } from '../components/VideoPlayer';
import { fmtSize, storage } from '../lib/format';
import { fileDownloadUrl, watchPath } from '../lib/games';
import { useTint } from '../lib/useTint';
import { useLibrary, useStillLoading } from '../store/library';
import { useUi } from '../store/ui';
import { useWatching } from '../store/watching';
import type { Episode, Game } from '../types';

/** já viu a ajuda "O vídeo não tocou?" (o balão que aponta pro botão só aparece até aí) */
const HELP_SEEN = 'ppv-ajuda-player';

/** o vídeo que abre quando não vem episódio na URL: o primeiro da série ou o maior arquivo do filme */
const defaultEp = (g: Game): Episode | undefined => (g.kind === 'series' ? g.eps[0] : g.eps.reduce<Episode | undefined>((m, e) => (!m || e.size > m.size ? e : m), undefined));

/* Tela de assistir, em tela cheia, fora do Layout. Toca no player do próprio Drive; enquanto o
   Drive ainda converte o vídeo, o VideoPlayer mostra a tela de "preparando".
   Séries ganham a lista de episódios ao lado e os botões de anterior/próximo. */
export function WatchPage() {
  const { key = '', ep: epId } = useParams();
  const navigate = useNavigate();
  const g = useLibrary((s) => s.byKey[key]);
  const loading = useStillLoading();
  const openGame = useUi((s) => s.openGame);
  useTint(g ? g.color : '#000');
  // ajuda "O vídeo não tocou?": aberta ou não, e quantas vezes o player já foi recarregado por ela
  const [help, setHelp] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Firefox e Safari escondem a conta Google do player: neles um balão aponta pro botão até a pessoa abrir a ajuda
  const [hint, setHint] = useState(() => hidesLogin(browser()) && !storage.get<boolean>(HELP_SEEN, false));
  const openHelp = () => {
    setHelp(true);
    setHint(false);
    storage.set(HELP_SEEN, true);
  };

  const ep = useMemo(() => (g ? (epId && g.eps.find((e) => e.id === epId)) || defaultEp(g) : undefined), [g, epId]);
  const idx = g && ep ? g.eps.indexOf(ep) : -1;
  const series = g?.kind === 'series';
  const prev = series && idx > 0 ? g!.eps[idx - 1] : undefined;
  const next = series && idx >= 0 && idx < g!.eps.length - 1 ? g!.eps[idx + 1] : undefined;

  // os próximos episódios: o player já confere se o Drive terminou de converter cada um
  const upcoming = useMemo(() => (series && g && idx >= 0 ? g.eps.slice(idx + 1, idx + 4) : []), [series, g, idx]);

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
     (link direto, favorito), vai pro início. O histórico do navegador conta as páginas de antes do site e as do
     player do Drive, então não dá pra confiar só nele: o `idx` é a conta do próprio site. */
  const close = () => {
    const here = window.history.state?.key;
    if (!((window.history.state?.idx ?? 0) > 0)) return navigate('/', { replace: true });
    navigate(-1);
    // o player do Drive às vezes guarda passos no histórico: se o "voltar" não tirou daqui, sai pelo início
    setTimeout(() => {
      if (window.history.state?.key === here && window.location.hash.startsWith('#/assistir/')) navigate('/', { replace: true });
    }, 400);
  };

  // Esc volta (se o modal não estiver aberto); setas ← → trocam de episódio
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (help) return setHelp(false);
        if (useUi.getState().modalKey) return useUi.getState().closeGame();
        return close();
      }
      if (g && e.key === 'ArrowRight' && e.shiftKey && next) navigate(watchPath(g, next), { replace: true });
      if (g && e.key === 'ArrowLeft' && e.shiftKey && prev) navigate(watchPath(g, prev), { replace: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, next, prev, navigate, help]);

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
            <VideoPlayer game={g} ep={ep} upcoming={upcoming} attempt={attempt} />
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
          <span className="relative">
            <button className={nav + ' text-gold! ring-1 ring-gold/45 ring-inset hover:bg-gold/10!'} onClick={openHelp}>
              <LifeBuoy size={17} strokeWidth={2.3} />
              Vídeo não tocou?
            </button>
            {hint && (
              <button
                onClick={openHelp}
                className="absolute bottom-full left-0 z-10 mb-2.5 w-max max-w-[78vw] animate-rise rounded-lg bg-gold px-3.5 py-2 text-left text-[13px] leading-snug font-bold text-[#1a1408] shadow-(--sh-3) after:absolute after:top-full after:left-6 after:border-x-[7px] after:border-t-[7px] after:border-x-transparent after:border-t-gold"
              >
                Apareceu pedido de login no vídeo?
                <span className="block font-semibold opacity-80">Clique aqui: mostro como resolver.</span>
              </button>
            )}
          </span>
          <div className="ml-auto">
            <FavButton game={g} variant="button" />
          </div>
          <p className="w-full text-[12px] text-white/50">
            O player é o do Drive: ele toca só o áudio principal do arquivo e não mostra as legendas embutidas.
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
      {help && (
        <PlayerHelp
          ep={ep}
          onClose={() => setHelp(false)}
          onRetry={() => {
            setAttempt((n) => n + 1);
            setHelp(false);
          }}
        />
      )}
    </div>
  );
}
