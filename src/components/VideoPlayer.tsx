import { RotateCcw, SkipForward, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { previewUrl } from '../lib/games';
import { loadSub, streamUrl, subLabel, subLang, whyFailed } from '../lib/stream';
import { fmtClock, useWatching } from '../store/watching';
import type { Episode, Game } from '../types';

/* O vídeo em si. Dois jeitos de tocar:
   - "site": o <video> do navegador com o arquivo original do Drive (qualidade cheia, legendas da pasta,
     continua do minuto exato). Só toca o que o navegador entende.
   - "drive": o player do próprio Drive num iframe. Toca quase tudo, mas em qualidade menor.
   Se o arquivo não tocar no player do site, quem chama troca pro do Drive (onFail). */

export type PlayerMode = 'site' | 'drive';

const SAVE_LOCAL = 5; // segundos entre gravar no navegador
const SAVE_SHEET = 60; // e na planilha
const DONE_AT = 0.95; // a partir daqui conta como assistido

interface Props {
  game: Game;
  ep: Episode;
  mode: PlayerMode;
  next?: Episode;
  onNext: () => void;
  /** o player do site não conseguiu: motivo pra mostrar */
  onFail: (why: string) => void;
}

export function VideoPlayer({ game: g, ep, mode, next, onNext, onFail }: Props) {
  if (mode === 'drive') {
    return (
      <iframe
        key={ep.id}
        src={previewUrl(ep.id)}
        title={g.kind === 'series' ? g.title + ' · ' + ep.label : g.title}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        className="size-full border-0"
      />
    );
  }
  return <SitePlayer key={ep.id} game={g} ep={ep} next={next} onNext={onNext} onFail={onFail} />;
}

function SitePlayer({ game: g, ep, next, onNext, onFail }: Omit<Props, 'mode'>) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [subs, setSubs] = useState<{ src: string; label: string; lang: string }[]>([]);
  const [resumed, setResumed] = useState(0);
  const [warn, setWarn] = useState('');
  const [countdown, setCountdown] = useState<number | null>(null);
  const saved = useRef({ local: 0, sheet: 0, done: false, ready: false });

  // legendas da pasta (srt/ass/vtt), convertidas pra WebVTT
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    const list = ep.subs.filter((s) => /\.(srt|ass|ssa|vtt)$/i.test(s.file));
    Promise.all(
      list.map((s, i) =>
        loadSub(s.id, s.file)
          .then((src) => (urls.push(src), { src, label: subLabel(s.file, i, list.length), lang: subLang(s.file) || 'pt' }))
          .catch(() => null),
      ),
    ).then((r) => alive && setSubs(r.filter((x): x is NonNullable<typeof x> => !!x)));
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [ep]);

  // primeira legenda já ligada (dá pra desligar no botão CC do player)
  useEffect(() => {
    const t = video.current?.textTracks;
    if (t && t.length) for (let i = 0; i < t.length; i++) t[i].mode = i === 0 ? 'showing' : 'disabled';
  }, [subs]);

  // demorou demais pra começar: oferece o player do Drive
  useEffect(() => {
    const id = setTimeout(() => !saved.current.ready && setWarn('O vídeo está demorando pra carregar.'), 20_000);
    return () => clearTimeout(id);
  }, []);

  // grava onde parou ao sair (trocar de episódio, fechar o player)
  useEffect(() => {
    const v = video.current;
    const flush = () => {
      if (v && saved.current.ready && !saved.current.done && v.currentTime > 5) useWatching.getState().progress(g, ep, v.currentTime, v.duration, true);
    };
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [g, ep]);

  // contagem pro próximo episódio
  useEffect(() => {
    if (countdown == null) return;
    if (countdown <= 0) return onNext();
    const id = setTimeout(() => setCountdown((c) => (c == null ? c : c - 1)), 1000);
    return () => clearTimeout(id);
  }, [countdown, onNext]);

  // atalhos: espaço/K pausa, ←/→ ou J/L 10 s, F tela cheia, M mudo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = video.current;
      if (!v || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement) return;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'k') v.paused ? v.play() : v.pause();
      else if (k === 'arrowleft' || k === 'j') v.currentTime = Math.max(0, v.currentTime - 10);
      else if (k === 'arrowright' || k === 'l') v.currentTime = Math.min(v.duration || 0, v.currentTime + 10);
      else if (k === 'm') v.muted = !v.muted;
      else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const onMeta = () => {
    const v = video.current!;
    saved.current.ready = true;
    setWarn('');
    // tocou só o som: o navegador não entende a imagem (x265, geralmente)
    if (!v.videoWidth) return onFail('Este navegador não consegue mostrar a imagem deste arquivo (x265/HEVC).');
    const e = useWatching.getState().last[g.key];
    if (e?.ep === ep.id && e.s && e.s > 15 && e.s < v.duration - 30) {
      v.currentTime = e.s;
      setResumed(e.s);
      setTimeout(() => setResumed(0), 7000);
    }
  };

  const onTime = () => {
    const v = video.current!;
    const s = saved.current;
    if (!v.duration || s.done) return;
    if (v.duration > 60 && v.currentTime / v.duration >= DONE_AT) {
      s.done = true;
      useWatching.getState().finish(g, ep, next);
      return;
    }
    const sheet = v.currentTime - s.sheet >= SAVE_SHEET || v.currentTime < s.sheet;
    if (sheet || Math.abs(v.currentTime - s.local) >= SAVE_LOCAL) {
      s.local = v.currentTime;
      if (sheet) s.sheet = v.currentTime;
      if (v.currentTime > 5) useWatching.getState().progress(g, ep, v.currentTime, v.duration, sheet);
    }
  };

  const onPause = () => {
    const v = video.current!;
    if (v.ended || saved.current.done || v.currentTime < 5) return;
    saved.current.sheet = v.currentTime;
    useWatching.getState().progress(g, ep, v.currentTime, v.duration, true);
  };

  // sem som: o áudio é AC3/DTS, que o navegador não toca (Chrome conta os bytes de áudio decodificados)
  const onPlaying = () => {
    setTimeout(() => {
      const v = video.current as (HTMLVideoElement & { webkitAudioDecodedByteCount?: number; mozHasAudio?: boolean }) | null;
      if (!v || v.paused || v.muted) return;
      if (v.webkitAudioDecodedByteCount === 0 || v.mozHasAudio === false) setWarn('Sem som? O áudio deste arquivo (AC3/DTS) não toca no navegador.');
    }, 4000);
  };

  const onError = () => {
    if (video.current?.error?.code === MediaError.MEDIA_ERR_DECODE) return onFail('Este navegador não toca o formato deste arquivo.');
    whyFailed(ep.id).then(onFail);
  };

  return (
    <div ref={box} className="relative size-full bg-black">
      <video
        ref={video}
        src={streamUrl(ep.id)}
        controls
        autoPlay
        playsInline
        preload="metadata"
        onLoadedMetadata={onMeta}
        onTimeUpdate={onTime}
        onPause={onPause}
        onPlaying={onPlaying}
        onError={onError}
        onEnded={() => next && setCountdown(10)}
        className="size-full bg-black object-contain"
      >
        {subs.map((s, i) => (
          <track key={s.src} kind="subtitles" src={s.src} label={s.label} srcLang={s.lang} default={i === 0} />
        ))}
      </video>

      {resumed > 0 && (
        <div className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full bg-black/80 py-1.5 pr-1.5 pl-4 text-sm text-white ring-1 ring-white/20 backdrop-blur">
          Continuando de {fmtClock(resumed)}
          <button
            onClick={() => {
              if (video.current) video.current.currentTime = 0;
              setResumed(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-semibold transition hover:bg-white/25"
          >
            <RotateCcw size={14} strokeWidth={2.6} />
            Do início
          </button>
        </div>
      )}

      {warn && (
        <div role="status" className="absolute inset-x-3 top-3 mx-auto flex max-w-xl items-center gap-3 rounded-lg bg-black/85 p-3 text-sm text-white ring-1 ring-white/20 backdrop-blur">
          <TriangleAlert size={18} className="shrink-0 text-yellow-300" />
          <span className="flex-1">{warn}</span>
          <button onClick={() => onFail(warn)} className="shrink-0 rounded-md bg-white px-3 py-1.5 font-bold text-black transition hover:bg-white/85">
            Usar o player do Drive
          </button>
          <button onClick={() => setWarn('')} aria-label="Fechar aviso" className="grid size-8 shrink-0 place-items-center rounded-full transition hover:bg-white/15">
            <X size={16} />
          </button>
        </div>
      )}

      {countdown != null && next && (
        <div className="absolute right-4 bottom-20 flex items-center gap-2 rounded-lg bg-black/85 p-2 text-white ring-1 ring-white/20 backdrop-blur">
          <button onClick={onNext} className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-bold text-black transition hover:bg-white/85">
            <SkipForward size={16} fill="currentColor" />
            Próximo episódio em {countdown}
          </button>
          <button onClick={() => setCountdown(null)} className="rounded-md px-3 py-2 text-sm font-semibold transition hover:bg-white/15">
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
