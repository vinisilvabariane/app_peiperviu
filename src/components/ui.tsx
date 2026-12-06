import type { CSSProperties, ReactNode } from 'react';
import { useUi } from '../store/ui';
import type { SortKey } from '../types';

/* Peças pequenas reaproveitadas pelas páginas. */

const btnBase =
  'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md px-5 text-[15px] font-semibold whitespace-nowrap transition duration-150 active:scale-[.97] disabled:opacity-40 disabled:pointer-events-none';
/** botão "Assistir": o claro, em forma de ingresso (a ação principal de toda tela) */
export const btnGo = btnBase + ' ticket rounded-sm bg-fg px-6 text-ink hover:bg-white';
/** botão "Baixar": vidro escuro, fica bem em cima de imagem */
export const btnPlay = btnBase + ' bg-white/15 text-fg hover:bg-white/25';
/** botão secundário */
export const btnSoft = btnBase + ' bg-white/[.07] text-fg ring-1 ring-white/10 ring-inset hover:bg-white/15';

/** variável CSS --c num style (o TypeScript não conhece variáveis soltas) */
export const cvar = (color: string, extra?: CSSProperties) => ({ '--c': color, ...extra }) as CSSProperties;

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={'sticker ' + className}>{children}</div>;
}

/** Cabeçalho de página: uma linha curta, o título e (opcional) a etiqueta amarela com a contagem. */
export function PageHero({ eyebrow, title, tag, children }: { eyebrow?: string; title: string; tag?: ReactNode; children?: ReactNode }) {
  return (
    <section className="gutter max-w-4xl animate-rise pt-8 pb-2 sm:pt-12">
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h1 className="display mt-3 mb-3 text-[clamp(40px,6vw,76px)]">
        {title}
        {tag && <span className="ml-4 align-middle font-mono text-[clamp(12px,1.2vw,14px)] font-medium tracking-normal text-muted">{tag}</span>}
      </h1>
      {children && <p className="max-w-[60ch] text-base leading-relaxed text-muted [&_b]:font-semibold [&_b]:text-fg">{children}</p>}
    </section>
  );
}

export function SectionHead({ title, note, children }: { title?: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-2">
      {title && <h3 className="plate text-xl sm:text-2xl">{title}</h3>}
      {note != null && <span className="font-mono text-xs text-muted">{note}</span>}
      {children && <div className="ml-auto">{children}</div>}
    </div>
  );
}

/** Grupo de botões "um ligado por vez" (ordenação). */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full bg-ink-2 p-1 ring-1 ring-line">
      {options.map(([v, text]) => (
        <button
          key={v}
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={'rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ' + (value === v ? 'bg-fg text-ink' : 'text-muted hover:text-fg')}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

const SORTS: [SortKey, string][] = [
  ['az', 'A–Z'],
  ['recent', 'Recentes'],
  ['size', 'Tamanho'],
];
export function SortTabs() {
  const sort = useUi((s) => s.sort);
  const setSort = useUi((s) => s.setSort);
  return <Segmented label="Ordenar" value={sort} onChange={setSort} options={SORTS} />;
}

export function EmptyBox({ children }: { children: ReactNode }) {
  return <div className="rounded-lg bg-ink-2 px-6 py-14 text-center text-muted ring-1 ring-line [&_b]:text-fg">{children}</div>;
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="rounded-sm px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-fg/80 ring-1 ring-white/25 ring-inset">{children}</span>;
}

export function PtFlag({ className = '' }: { className?: string }) {
  return <span className={'rounded-sm bg-black/70 px-1.5 py-1 text-[9px] leading-none font-bold tracking-[.12em] text-white ' + className}>PT-BR</span>;
}
