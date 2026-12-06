import { useEffect, useMemo, useState } from 'react';
import { corsOk, coverUrls } from '../lib/covers';
import { hash } from '../lib/format';
import { useLibrary } from '../store/library';
import type { Game } from '../types';
import { PtFlag } from './ui';

/* Largura pedida ao redimensionador = largura do card na tela x densidade da tela.
   Imagem no tamanho exato baixa mais rápido e o navegador não gasta tempo reduzindo. */
const DPR = Math.min(2, Math.ceil(window.devicePixelRatio || 1));
export const CARD_IMG_W = 190 * DPR;
export const THUMB_IMG_W = 96 * DPR;

interface Props {
  game: Game;
  /** largura da imagem pedida ao redimensionador */
  w?: number;
  /** mostra a extensão do arquivo no canto */
  badge?: boolean;
  className?: string;
}

/** Pôster. Sem pôster: degradê na cor da categoria com o título escrito, como um cartaz só de letra. */
export function Poster({ game: g, w = CARD_IMG_W, badge, className = '' }: Props) {
  // só redesenha quando a capa DESTE título muda (não a cada capa que chega no site)
  const key = useLibrary(() => coverUrls(g, w).join('|'));
  const urls = useMemo(() => (key ? key.split('|') : []), [key]);
  const [tryIdx, setTryIdx] = useState(0);
  const first = urls[0];
  useEffect(() => setTryIdx(0), [first]);

  const h = hash(g.title);
  const shade = `hsl(${h % 360} 60% ${30 + (h % 25)}%)`;
  const src = urls[tryIdx];

  return (
    <div className={'relative aspect-[2/3] overflow-hidden rounded-md bg-ink-3 ' + className}>
      <div
        className="absolute inset-0 flex flex-col justify-between p-3 text-left"
        style={{ background: `linear-gradient(170deg, color-mix(in srgb, ${g.color} 55%, ${shade}) 0%, color-mix(in srgb, ${g.color} 18%, #000) 100%)` }}
      >
        <small className="text-[9px] font-bold tracking-[.2em] text-white/60 uppercase">{g.consoleName}</small>
        <span className="display line-clamp-5 text-[clamp(17px,1.6vw,22px)] text-white">{g.title}</span>
        {g.year ? <small className="font-mono text-[11px] text-white/60">{g.year}</small> : <small />}
      </div>
      {src && (
        // crossOrigin: sem ele o service worker não consegue guardar a capa (resposta "opaca")
        <img key={src} src={src} alt="" crossOrigin={corsOk(src) ? 'anonymous' : undefined} loading="lazy" decoding="async" onError={() => setTryIdx((i) => i + 1)} className="absolute inset-0 size-full object-cover" />
      )}
      {badge && g.ext && <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white uppercase">{g.ext}</span>}
      {g.pt && <PtFlag className="absolute top-1.5 right-1.5" />}
    </div>
  );
}

/** Capa minúscula e borrada, pra servir de fundo. */
export function useBlurBg(g: Game | undefined): string | undefined {
  return useLibrary(() => (g ? coverUrls(g, 0, true)[0] : undefined));
}
