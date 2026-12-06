import { backdropUrl, isSharp } from '../lib/covers';
import { useLibrary } from '../store/library';
import type { Game } from '../types';
import { Poster, useBlurBg } from './Poster';

/** Fundo do destaque. Com imagem larga (TMDB, AniList, TVmaze): ela ocupa a direita e some no escuro à esquerda,
    onde fica o texto. Sem ela: o pôster borrado no lugar da imagem e o pôster nítido à direita. */
export function HeroBackdrop({ game: g }: { game: Game }) {
  const wide = useLibrary(() => backdropUrl(g, 1600));
  const blur = useBlurBg(g);
  // a imagem ocupa os 3/4 da direita e apaga pra esquerda; no celular vai de ponta a ponta, mais apagada
  const side = 'absolute inset-y-0 right-0 w-[76%] [mask-image:linear-gradient(90deg,transparent,#000_42%)] max-sm:w-full max-sm:[mask-image:none]';
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden bg-ink">
      <div className="absolute inset-0" style={{ background: `radial-gradient(90% 100% at 82% 35%, color-mix(in srgb, ${g.color} 34%, #000), transparent 68%)` }} />
      {wide ? (
        <div className={side}>
          <img key={wide} src={wide} alt="" className="size-full animate-ken object-cover object-[center_22%] max-sm:opacity-55" />
        </div>
      ) : (
        <>
          {blur && (
            <div className={side}>
              <img key={blur} src={blur} alt="" className={'size-full animate-fade object-cover opacity-55 ' + (isSharp(blur) ? 'scale-125 blur-2xl' : 'scale-110')} />
            </div>
          )}
          <div key={g.key} className="absolute top-[max(calc(var(--hero-top)-32px),40px)] right-[clamp(24px,9vw,150px)] bottom-9 hidden aspect-[2/3] animate-ken lg:block">
            <Poster game={g} w={560} className="h-full rounded-lg shadow-(--sh-5) ring-1 ring-white/10" />
          </div>
        </>
      )}
      {/* escurece a esquerda (onde fica o texto) e a base (onde a primeira fileira encosta) */}
      <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/55 via-30% to-transparent to-62% max-sm:via-ink/70 max-sm:to-ink/20" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-ink to-transparent" />
    </div>
  );
}
