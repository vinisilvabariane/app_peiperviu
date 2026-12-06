import { X } from 'lucide-react';
import { useEffect, useRef, type CSSProperties } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { norm } from '../lib/format';
import { useBackCloses } from '../lib/useBackCloses';
import { useLibrary } from '../store/library';
import { useUi } from '../store/ui';

/** Seções fixas do topo do menu. */
const MAIN: { to: string; label: string; also?: string }[] = [
  { to: '/', label: 'Início' },
  { to: '/filmes', label: 'Filmes' },
  { to: '/series', label: 'Séries' },
  { to: '/animes', label: 'Animes' },
  { to: '/minha-lista', label: 'Minha lista' },
  { to: '/franquias', label: 'Sagas', also: '/franquia/' },
  { to: '/consoles', label: 'Categorias' },
];

/** Menu lateral: abre por cima da página escurecida, com as seções em letra grande e,
    depois do traço, as categorias (pastas) do Drive. Fecha com Esc, clicando fora ou ao escolher. */
export function SideMenu() {
  const open = useUi((s) => s.menuOpen);
  const setMenu = useUi((s) => s.setMenu);
  // as pastas "Filmes", "Séries" e "Animes" já estão em cima (cada uma tem a sua vitrine)
  const consoles = useLibrary((s) => s.shelf).filter((c) => !['filmes', 'series', 'animes'].includes(norm(c.name)));
  const { pathname } = useLocation();
  const first = useRef<HTMLAnchorElement>(null);
  // o "voltar" do navegador fecha o menu; escolher um item troca de página no lugar do passo do menu (replace)
  useBackCloses('menu', open ? '1' : null, (v) => setMenu(!!v));

  // trocou de página: fecha
  useEffect(() => setMenu(false), [pathname, setMenu]);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    first.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  const isOn = (to: string, also?: string) => pathname === to || (to !== '/' && pathname.startsWith(to + '/')) || (!!also && pathname.startsWith(also));
  // cada item entra um pouco depois do anterior
  const enter = (i: number): CSSProperties => ({ animation: `slide-in .32s ${i * 28}ms cubic-bezier(.2,.8,.2,1) both` });
  const big = 'group/item relative block py-1.5 font-display font-bold tracking-[-0.015em] transition [font-variation-settings:"wdth"_88] text-[clamp(26px,2.5vw,34px)]';
  const small = 'block py-1.5 text-[clamp(17px,1.4vw,21px)] font-medium transition';

  return (
    <div className="fixed inset-0 z-[45] animate-fade" role="dialog" aria-modal="true" aria-label="Menu">
      {/* página de trás: escurece mais à esquerda, onde fica a lista */}
      <button aria-label="Fechar o menu" tabIndex={-1} onClick={() => setMenu(false)} className="absolute inset-0 cursor-default bg-linear-to-r from-ink from-15% via-ink/85 via-40% to-ink/40 max-sm:bg-ink/95" />

      <nav aria-label="Menu" className="gutter no-scrollbar relative h-full w-fit max-w-full overflow-y-auto pt-24 pb-16">
        <button
          onClick={() => setMenu(false)}
          aria-label="Fechar o menu"
          title="Fechar (Esc)"
          className="fixed top-3.5 left-[clamp(16px,4vw,60px)] grid size-10 place-items-center rounded-full text-fg transition hover:bg-white/10"
        >
          <X size={24} strokeWidth={2.2} />
        </button>

        <ul>
          {MAIN.map((n, i) => {
            const on = isOn(n.to, n.also);
            return (
              <li key={n.to} style={enter(i)}>
                <NavLink ref={i === 0 ? first : undefined} to={n.to} replace className={big + ' ' + (on ? 'text-fg' : 'text-fg/60 hover:translate-x-1 hover:text-fg')}>
                  {on && <span className="absolute top-1/2 -left-4 h-6 w-1 -translate-y-1/2 rounded-full bg-tag" />}
                  {n.label}
                </NavLink>
              </li>
            );
          })}
        </ul>

        {consoles.length > 0 && (
          <>
            <div style={enter(MAIN.length)} className="my-7 h-px w-40 bg-fg/30" />
            <ul>
              {consoles.map((c, i) => {
                const to = '/console/' + encodeURIComponent(c.id);
                const on = pathname === to;
                return (
                  <li key={c.id} style={enter(MAIN.length + 1 + i)}>
                    <NavLink to={to} replace className={small + ' ' + (on ? 'text-fg' : 'text-fg/60 hover:translate-x-1 hover:text-fg')}>
                      {c.name}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </nav>
    </div>
  );
}
