import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtNum, norm } from '../lib/format';
import { CATEGORIES } from '../data/consoles';
import type { GameConsole } from '../types';
import { cvar } from './ui';

/* Seletor de console: no lugar da faixa com 30 e tantos chips em fila, um botão com a
   "etiqueta" do console atual e um painel com os consoles agrupados por fabricante,
   em ordem de lançamento. No celular o painel vira uma gaveta que sobe da base da tela. */

/** fabricante -> siglas em ordem de lançamento (as siglas vêm de data/consoles.ts) */
const MAKERS: [string, string[]][] = [['Categorias', CATEGORIES.map((c) => c.short)]];
const ORDER: Record<string, [number, number]> = {};
MAKERS.forEach(([, shorts], g) => shorts.forEach((s, i) => (ORDER[s] = [g, i])));

interface Group {
  maker: string;
  items: GameConsole[];
}
function groupConsoles(list: GameConsole[]): Group[] {
  const groups: Group[] = MAKERS.map(([maker]) => ({ maker, items: [] }));
  const others: GameConsole[] = [];
  list.forEach((c) => (ORDER[c.info.short] ? groups[ORDER[c.info.short][0]].items.push(c) : others.push(c)));
  groups.forEach((g) => g.items.sort((a, b) => ORDER[a.info.short][1] - ORDER[b.info.short][1] || Number(a.ptbr) - Number(b.ptbr)));
  if (others.length) groups.push({ maker: 'Outros', items: others });
  return groups.filter((g) => g.items.length);
}
/** a ordem do painel, achatada: é a que as setas ‹ › seguem */
export const consoleOrder = (list: GameConsole[]) => groupConsoles(list).flatMap((g) => g.items);

/* Nome pra mostrar: sem "(PT-BR)" (vira etiqueta) e, se a pasta estiver toda em maiúsculas,
   "GAME BOY ADVANCE" vira "Game Boy Advance", mantendo siglas (PS1, DS, SNES, MAME). */
const ACRONYM = /^(NES|SNES|DS|GB|GBA|GBC|PS|PSP|SMS|MAME|[A-Z]*\d[A-Z0-9]*)$/;
const nameOf = (c: GameConsole) => {
  const n = c.name.replace(/\([^)]*\)/g, '').replace(/\bpt[\s_-]?br\b/gi, '').replace(/\s+/g, ' ').trim();
  if (n !== n.toUpperCase()) return n;
  return n.replace(/[A-Z0-9]+/g, (w) => (ACRONYM.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
};

/** Etiqueta de console: bloco na cor dele com a sigla, como o rótulo de um cartucho. */
function Label({ c, size = 'md' }: { c: GameConsole; size?: 'md' | 'sm' }) {
  return (
    <span
      style={cvar(c.info.color)}
      className={
        'grid shrink-0 place-items-center rounded-md bg-(--c) font-display font-extrabold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,.25)] [font-variation-settings:"wdth"_80] ' +
        (size === 'md' ? 'h-9 min-w-12 px-2 text-[15px]' : 'h-8 min-w-11 px-1.5 text-[13px]')
      }
    >
      {c.info.short}
    </span>
  );
}

interface Props {
  consoles: GameConsole[];
  /** ids marcados */
  selected: string[];
  /** escolheu (ou, com multi, ligou/desligou) um console */
  onPick: (id: string) => void;
  /** vários de uma vez (busca) */
  multi?: boolean;
  /** opção "todos": texto e o que fazer */
  all?: { label: string; onPick: () => void };
  /** número ao lado de cada console; sem isso vale a quantidade de jogos */
  counts?: Record<string, number>;
  /** esconde consoles com contagem zero (busca) */
  hideEmpty?: boolean;
  /** setas pro console anterior/próximo */
  stepper?: boolean;
  label: string;
}

export function ConsolePicker({ consoles, selected, onPick, multi, all, counts, hideEmpty, stepper, label }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const count = (c: GameConsole) => (counts ? counts[c.id] || 0 : c.games ? c.games.length : null);
  const visible = useMemo(
    () => consoles.filter((c) => !hideEmpty || selected.includes(c.id) || (counts?.[c.id] || 0) > 0),
    [consoles, hideEmpty, selected, counts],
  );
  const groups = useMemo(() => {
    const k = norm(q);
    // acha pelo nome da pasta, pela sigla ou pelo fabricante ("sony" traz todos os PlayStation)
    const maker = (c: GameConsole) => (ORDER[c.info.short] ? MAKERS[ORDER[c.info.short][0]][0] : 'Outros');
    const list = k ? visible.filter((c) => norm(c.name + ' ' + c.info.short + ' ' + maker(c)).includes(k)) : visible;
    return groupConsoles(list);
  }, [visible, q]);
  const flat = groups.flatMap((g) => g.items);

  // fecha clicando fora ou com Esc; ao abrir, o cursor vai pra busca
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), setOpen(false));
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc, true);
    if (window.matchMedia('(min-width: 640px)').matches) input.current?.focus();
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  const pick = (id: string) => {
    onPick(id);
    if (!multi) setOpen(false);
  };

  // o que aparece no botão
  const one = selected.length === 1 ? consoles.find((c) => c.id === selected[0]) : undefined;
  const order = consoleOrder(visible);
  const at = one ? order.indexOf(one) : -1;
  const prev = at > 0 ? order[at - 1] : undefined;
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : undefined;

  return (
    // fechado, rola por baixo da barra do topo (z-30); aberto, fica acima das barras
    <div ref={box} className={'gutter relative flex items-center gap-2 py-3 ' + (open ? 'z-50' : 'z-10')}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label}
        className={
          'group flex h-12 min-w-0 items-center gap-3 rounded-xl bg-ink-2 pr-3 pl-1.5 text-left ring-1 transition hover:bg-ink-3 ' +
          (open ? 'ring-tint' : 'ring-line')
        }
      >
        {one ? (
          <>
            <Label c={one} />
            <span className="min-w-0">
              <span className="block truncate text-sm leading-tight font-bold text-fg">
                {nameOf(one)}
                {one.ptbr && <span className="ml-1.5 align-middle text-[10px] font-bold text-emerald-700">PT-BR</span>}
              </span>
              <span className="block font-mono text-[11px] text-muted">{count(one) != null ? fmtNum(count(one)!) + ' títulos' : 'carregando…'}</span>
            </span>
          </>
        ) : (
          <span className="flex min-w-0 items-center gap-2 pl-2 text-sm font-bold text-fg">
            {selected.length ? (
              <>
                <span className="flex -space-x-2">
                  {selected.slice(0, 3).map((id) => {
                    const c = consoles.find((x) => x.id === id);
                    return c ? <span key={id} style={cvar(c.info.color)} className="size-5 rounded-full bg-(--c) ring-2 ring-ink-2" /> : null;
                  })}
                </span>
                <span className="truncate">{plural(selected.length)}</span>
              </>
            ) : (
              <span className="truncate">{all?.label || 'Escolher console'}</span>
            )}
          </span>
        )}
        <ChevronDown size={18} strokeWidth={2.6} className={'ml-1 shrink-0 text-muted transition group-hover:text-fg ' + (open ? 'rotate-180' : '')} />
      </button>

      {stepper && (prev || next) && (
        <div className="flex items-center gap-1">
          <StepButton c={prev} dir="prev" onClick={() => prev && onPick(prev.id)} />
          <StepButton c={next} dir="next" onClick={() => next && onPick(next.id)} />
        </div>
      )}

      {open && (
        <>
          {/* fundo escuro só no celular, onde o painel é uma gaveta */}
          <div aria-hidden className="animate-fade fixed inset-0 z-40 bg-black/60 sm:hidden" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label={label}
            className="animate-rise fixed inset-x-0 bottom-0 z-50 flex max-h-[78vh] flex-col rounded-t-2xl bg-ink-2 shadow-[0_-20px_60px_-20px_rgba(0,0,0,.9)] ring-1 ring-line sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:left-[clamp(16px,4vw,64px)] sm:mt-1 sm:max-h-[min(70vh,640px)] sm:w-[min(760px,calc(100vw-2*clamp(16px,4vw,64px)))] sm:rounded-2xl sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)]"
          >
            <div className="flex items-center gap-2 border-b border-line p-3">
              <label className="flex h-10 flex-1 items-center gap-2 rounded-lg bg-ink px-3 ring-1 ring-line focus-within:ring-tint">
                <Search size={16} strokeWidth={2.4} className="shrink-0 text-muted" />
                <input
                  ref={input}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && flat[0] && pick(flat[0].id)}
                  placeholder="Achar console: snes, sony, switch…"
                  className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-muted"
                />
              </label>
              {multi && selected.length > 0 && all && (
                <button onClick={all.onPick} className="h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-muted transition hover:bg-ink-3 hover:text-fg">
                  Limpar
                </button>
              )}
              <button onClick={() => setOpen(false)} aria-label="Fechar" className="grid size-10 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-ink-3 hover:text-fg">
                <X size={18} strokeWidth={2.6} />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain p-3 pb-6">
              {all && !multi && !q && (
                <button
                  onClick={() => (all.onPick(), setOpen(false))}
                  className={'mb-3 flex h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-bold ring-1 transition ' + (selected.length ? 'ring-line hover:bg-ink-3' : 'bg-ink-3 ring-fg/40')}
                >
                  {all.label}
                  {!selected.length && <Check size={16} strokeWidth={3} className="ml-auto" />}
                </button>
              )}
              {groups.map((g) => (
                <section key={g.maker} className="mb-4 last:mb-0">
                  <h3 className="mb-2 flex items-baseline gap-2 px-1 font-display text-[15px] font-extrabold text-fg/80">
                    {g.maker}
                    <span className="h-px flex-1 translate-y-[-3px] bg-line" />
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {g.items.map((c) => {
                      const on = selected.includes(c.id);
                      const n = count(c);
                      return (
                        <button
                          key={c.id}
                          onClick={() => pick(c.id)}
                          aria-pressed={on}
                          style={cvar(c.info.color)}
                          className={
                            'flex h-12 min-w-0 items-center gap-2.5 rounded-lg pr-2.5 pl-1.5 text-left ring-1 transition ' +
                            (on ? 'bg-[color-mix(in_srgb,var(--c)_22%,transparent)] ring-(--c)' : 'ring-transparent hover:bg-ink-3 hover:ring-line')
                          }
                        >
                          <Label c={c} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] leading-tight font-semibold text-fg">{nameOf(c)}</span>
                            <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted">
                              {n != null ? fmtNum(n) : '…'}
                              {c.ptbr && <span className="font-sans text-[10px] font-bold text-emerald-700">PT-BR</span>}
                            </span>
                          </span>
                          {on && <Check size={16} strokeWidth={3} className="shrink-0 text-fg" />}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
              {!flat.length && <p className="px-1 py-6 text-center text-sm text-muted">Nenhuma categoria com “{q}”.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const plural = (n: number) => (n === 1 ? '1 console' : n + ' consoles');

function StepButton({ c, dir, onClick }: { c?: GameConsole; dir: 'prev' | 'next'; onClick: () => void }) {
  const Icon = dir === 'prev' ? ChevronLeft : ChevronRight;
  return (
    <button
      onClick={onClick}
      disabled={!c}
      title={c ? (dir === 'prev' ? 'Anterior: ' : 'Próximo: ') + c.name.trim() : undefined}
      aria-label={c ? (dir === 'prev' ? 'Console anterior: ' : 'Próximo console: ') + c.name.trim() : undefined}
      className="flex h-12 items-center gap-1 rounded-xl bg-ink-2 px-2 text-muted ring-1 ring-line transition hover:bg-ink-3 hover:text-fg disabled:opacity-30"
    >
      {dir === 'next' && c && <span className="hidden font-display text-[13px] font-extrabold sm:inline">{c.info.short}</span>}
      <Icon size={18} strokeWidth={2.6} />
      {dir === 'prev' && c && <span className="hidden font-display text-[13px] font-extrabold sm:inline">{c.info.short}</span>}
    </button>
  );
}
