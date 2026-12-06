import { backdropUrl, isSharp } from '../lib/covers';
import { useLibrary } from '../store/library';
import type { Game } from '../types';
import { Poster, useBlurBg } from './Poster';

/** Fundo do destaque: a imagem larga do TMDB; sem ela, o pôster borrado ocupando tudo e o pôster nítido à direita. */
export function HeroBackdrop({ game: g }: { game: Game }) {
  const wide = useLibrary(() => backdropUrl(g));
  const blur = useBlurBg(g);
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0" style={{ background: `radial-gradient(120% 90% at 75% 30%, color-mix(in srgb, ${g.color} 40%, #000), var(--color-ink) 70%)` }} />
      {wide ? (
        <img key={wide} src={wide} alt="" className="absolute inset-0 size-full animate-ken object-cover object-[center_25%]" />
      ) : (
        <>
          {blur && <img key={blur} src={blur} alt="" className={'absolute inset-0 size-full animate-fade object-cover opacity-50 ' + (isSharp(blur) ? 'scale-125 blur-2xl' : 'scale-110')} />}
          <div key={g.key} className="absolute top-[15%] right-[clamp(16px,6vw,96px)] bottom-[24%] hidden aspect-[2/3] animate-ken lg:block">
            <Poster game={g} w={560} className="h-full rounded-lg shadow-(--sh-5)" />
          </div>
        </>
      )}
      {/* escurece a esquerda (onde fica o texto) e a base (onde a próxima fileira encosta) */}
      <div className="absolute inset-0 bg-linear-to-r from-ink via-ink/75 via-35% to-transparent to-75%" />
      <div className="absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-ink to-transparent" />
    </div>
  );
}
