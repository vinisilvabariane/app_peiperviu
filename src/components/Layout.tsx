import { Clapperboard, Heart, Home, Layers, LayoutGrid, Menu, Search, Sparkles, Tv, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FRANCHISES } from '../data/franchises';
import { useLibrary } from '../store/library';
import { useUi } from '../store/ui';
import { GameModal } from './GameModal';
import { InstallCard } from './InstallCard';
import { Logo } from './Logo';
import { SideMenu } from './SideMenu';
import { UserMenu } from './UserMenu';

/** As vitrines do início: o seletor em pílula logo abaixo da barra troca entre elas. */
const SECTIONS = [
  { to: '/', label: 'Para você' },
  { to: '/filmes', label: 'Filmes' },
  { to: '/series', label: 'Séries' },
  { to: '/animes', label: 'Animes' },
];
const sectionIndex = (pathname: string) => SECTIONS.findIndex((x) => x.to === pathname);

/** tab = nome mais curto pra barra de baixo do celular, onde cada item tem pouco espaço;
    noTop = fora da barra de cima do computador (lá a busca já é um campo) */
const NAV: { to: string; label: string; tab?: string; noTop?: boolean; icon: LucideIcon; also?: string }[] = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/minha-lista', label: 'Minha lista', tab: 'Lista', icon: Heart },
  { to: '/consoles', label: 'Categorias', icon: LayoutGrid, also: '/console/' },
  { to: '/franquias', label: 'Sagas', icon: Layers, also: '/franquia/' },
  { to: '/busca', label: 'Buscar', icon: Search, noTop: true },
];
/** ordem na barra de baixo do celular: a lista fica na ponta, perto do polegar */
const TABS = ['/', '/consoles', '/franquias', '/busca', '/minha-lista'].map((to) => NAV.find((n) => n.to === to)!);

/** barra lateral (opção): só ícones, com as vitrines junto, já que nela não tem o seletor em pílula */
const RAIL: { to: string; label: string; icon: LucideIcon; also?: string }[] = [
  { to: '/busca', label: 'Buscar', icon: Search },
  { to: '/', label: 'Início', icon: Home },
  { to: '/filmes', label: 'Filmes', icon: Clapperboard },
  { to: '/series', label: 'Séries', icon: Tv },
  { to: '/animes', label: 'Animes', icon: Sparkles },
  { to: '/minha-lista', label: 'Minha lista', icon: Heart },
  { to: '/consoles', label: 'Categorias', icon: LayoutGrid, also: '/console/' },
  { to: '/franquias', label: 'Sagas', icon: Layers, also: '/franquia/' },
];

function useNavActive() {
  const { pathname } = useLocation();
  return (n: (typeof NAV)[number]) =>
    // "Início" vale pras quatro vitrines (Para você, Filmes, Séries, Animes)
    n.to === '/' ? sectionIndex(pathname) >= 0 : pathname === n.to || pathname.startsWith(n.to + '/') || (!!n.also && pathname.startsWith(n.also));
}

/** Onde a busca vale agora: dentro de um console, de uma franquia, ou no acervo todo. */
function useSearchScope() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const byId = useLibrary((s) => s.byId);

  let c = '';
  let f = '';
  const inConsole = pathname.match(/^\/console\/([^/]+)/);
  const inFranchise = pathname.match(/^\/franquia\/([^/]+)/);
  if (pathname === '/busca') {
    c = params.get('c') || '';
    f = params.get('f') || '';
  } else if (inConsole) c = decodeURIComponent(inConsole[1]);
  else if (inFranchise) f = decodeURIComponent(inFranchise[1]);

  const franchise = f ? FRANCHISES.find((x) => x.id === f) : undefined;
  const one = c && !c.includes(',') ? byId[c] : undefined;
  return {
    c,
    f: franchise ? f : '',
    label: franchise ? franchise.name : one ? one.name : '',
    color: franchise ? franchise.color : one?.info.color,
  };
}

/** Campo de busca: digitar leva pra /busca (já restrita ao console ou franquia aberta); apagar volta pra onde você estava. */
function SearchBox() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const scope = useSearchScope();
  const onSearch = location.pathname === '/busca';
  const [q, setQ] = useState(onSearch ? params.get('q') || '' : '');
  const before = useRef('/');
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // saiu da busca por outro caminho (menu, Esc): limpa o campo
  useEffect(() => {
    if (!onSearch) setQ('');
  }, [onSearch]);

  // "/" foca a busca
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test(document.activeElement?.tagName || '');
      if (e.key === '/' && !typing) {
        e.preventDefault();
        // com a barra lateral este campo não aparece: a busca tem página própria
        if (!input.current?.offsetParent) return navigate('/busca');
        input.current?.focus();
        input.current?.select();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navigate]);

  const change = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const text = value.trim();
      if (text) {
        const next = new URLSearchParams({ q: text });
        if (scope.c) next.set('c', scope.c);
        if (scope.f) next.set('f', scope.f);
        if (!onSearch) before.current = location.pathname + location.search;
        navigate('/busca?' + next, { replace: onSearch });
      } else if (onSearch) {
        navigate(before.current, { replace: true });
      }
    }, 160);
  };

  return (
    <label className="group relative flex h-10 w-64 min-w-0 items-center transition-[width] duration-300 focus-within:w-80 max-md:hidden xl:w-52 xl:focus-within:w-64 2xl:w-60 2xl:focus-within:w-72 motion-reduce:transition-none">
      <Search size={17} strokeWidth={2.5} className="pointer-events-none absolute left-3.5 text-fg/60 transition group-focus-within:text-fg" />
      <input
        ref={input}
        type="search"
        value={q}
        onChange={(e) => change(e.target.value)}
        placeholder={scope.label ? 'Buscar em ' + scope.label : 'Buscar no acervo'}
        aria-label={scope.label ? 'Buscar em ' + scope.label : 'Buscar filme ou série'}
        autoComplete="off"
        className="size-full rounded-full bg-white/10 pr-9 pl-9.5 text-sm outline-none ring-1 ring-white/10 ring-inset transition placeholder:text-fg/50 focus:bg-ink-2 focus:ring-white/30 [&::-webkit-search-cancel-button]:hidden"
      />
      {scope.label ? (
        // bolinha da cor do console/franquia: avisa que a busca está restrita
        <span aria-hidden title={'Buscando só em ' + scope.label} className="pointer-events-none absolute right-3 size-2.5 rounded-full" style={{ background: scope.color }} />
      ) : (
        <kbd className="pointer-events-none absolute right-2.5 hidden rounded border border-line px-1.5 font-mono text-[11px] text-muted group-focus-within:hidden md:block">/</kbd>
      )}
    </label>
  );
}

/** páginas que começam com imagem de ponta a ponta: a barra do topo fica transparente por cima */
const bleeds = (pathname: string) => sectionIndex(pathname) >= 0 || pathname.startsWith('/console/');

function TopBar() {
  const setMenu = useUi((s) => s.setMenu);
  const { pathname } = useLocation();
  const isActive = useNavActive();
  const clear = bleeds(pathname);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={
        // três colunas: os dois cantos com a mesma largura, pra navegação ficar no centro exato (em cima do seletor)
        'gutter fixed inset-x-0 top-0 z-30 grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-4 transition-colors duration-300 rail:hidden ' +
        // o fio embaixo separa a barra do seletor de vitrines
        (clear && !scrolled ? 'shadow-[0_1px_0_rgb(255_255_255/0.1)]' : 'bg-ink shadow-[0_1px_0_var(--color-line)]')
      }
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={() => setMenu(true)}
          aria-label="Abrir o menu"
          title="Menu"
          className="-ml-2 grid size-10 shrink-0 place-items-center rounded-full text-fg transition hover:bg-white/10 xl:hidden"
        >
          <Menu size={24} strokeWidth={2.2} />
        </button>
        <Link to="/" aria-label="Peiperviu, início" className="shrink-0">
          <Logo />
        </Link>
      </div>

      {/* computador: as seções na própria barra, ícone e nome; a atual fica acesa */}
      <nav aria-label="Principal" className="hidden items-center gap-1 xl:flex 2xl:gap-2">
        {NAV.filter((n) => !n.noTop).map((n) => {
          const on = isActive(n);
          return (
            <Link
              key={n.to}
              to={n.to}
              aria-current={on ? 'page' : undefined}
              className={'flex h-10 items-center gap-2 rounded-full px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors ' + (on ? 'text-fg' : 'text-fg/55 hover:text-fg')}
            >
              <n.icon size={19} strokeWidth={on ? 2.5 : 2} />
              {n.label}
            </Link>
          );
        })}
      </nav>

      <div className="col-start-3 flex min-w-0 items-center justify-end gap-3">
        <SearchBox />
        <UserMenu />
      </div>
    </header>
  );
}

/** Seletor de vitrines (Para você, Filmes, Séries, Animes): uma pílula no centro, logo abaixo da barra.
    A parte clara desliza até a opção escolhida. Rola junto com a página. */
function SectionSwitch() {
  const { pathname } = useLocation();
  const idx = sectionIndex(pathname);
  if (idx < 0) return null;
  return (
    <nav aria-label="Vitrines" className="gutter absolute inset-x-0 top-[78px] z-20 flex justify-center rail:hidden">
      <div className="relative grid w-full max-w-[27rem] grid-cols-4 rounded-full bg-ink/55 p-1 shadow-(--sh-2) ring-1 ring-white/12 backdrop-blur-md">
        <span
          aria-hidden
          style={{ transform: `translateX(${idx * 100}%)` }}
          className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-full bg-fg transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
        />
        {SECTIONS.map((x, i) => (
          <Link
            key={x.to}
            to={x.to}
            aria-current={i === idx ? 'page' : undefined}
            className={'plate relative grid h-10 place-items-center rounded-full text-[15px] whitespace-nowrap transition-colors duration-300 max-sm:h-9 max-sm:text-sm ' + (i === idx ? 'text-ink' : 'text-fg/75 hover:text-fg')}
          >
            {x.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Barra lateral (opção "Menu na lateral" do menu da conta, só no computador): ícones numa coluna à esquerda,
    o atual com um traço vermelho embaixo; o nome aparece ao passar o mouse. Substitui a barra de cima e o seletor. */
function SideRail() {
  const { pathname } = useLocation();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col items-center justify-between bg-ink py-5 rail:flex">
      <Link to="/" aria-label="Peiperviu, início">
        <Logo mark />
      </Link>
      <nav aria-label="Principal" className="flex flex-col items-center gap-1.5">
        {RAIL.map((n) => {
          const on = pathname === n.to || (n.to !== '/' && pathname.startsWith(n.to + '/')) || (!!n.also && pathname.startsWith(n.also));
          return (
            <Link
              key={n.to}
              to={n.to}
              aria-label={n.label}
              aria-current={on ? 'page' : undefined}
              className={'group/it relative grid size-12 place-items-center rounded-xl transition-colors hover:bg-white/[.07] ' + (on ? 'text-fg' : 'text-fg/55 hover:text-fg')}
            >
              <n.icon size={24} strokeWidth={on ? 2.4 : 1.9} />
              {on && <span aria-hidden className="absolute bottom-0.5 h-[3px] w-6 rounded-full bg-tag" />}
              <span
                aria-hidden
                className="pointer-events-none absolute left-full z-10 ml-2 rounded-md bg-fg px-2.5 py-1 text-[13px] font-bold whitespace-nowrap text-ink opacity-0 shadow-(--sh-2) transition-opacity group-hover/it:opacity-100 group-focus-visible/it:opacity-100"
              >
                {n.label}
              </span>
            </Link>
          );
        })}
      </nav>
      <UserMenu side />
    </aside>
  );
}

/** Navegação de baixo, no celular e tablet. Filmes, Séries e Animes ficam no seletor do topo do Início. */
function TabBar() {
  const isActive = useNavActive();
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-ink pb-[env(safe-area-inset-bottom)] xl:hidden">
      {TABS.map((n) => {
        const on = isActive(n);
        return (
          <NavLink key={n.to} to={n.to} className={'flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 py-2.5 text-[10px] font-semibold tracking-tight transition ' + (on ? 'text-fg' : 'text-muted')}>
            <n.icon size={20} strokeWidth={on ? 2.4 : 1.9} />
            <span className="max-w-full truncate">{n.tab || n.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

function Toast() {
  const msg = useUi((s) => s.toastMsg);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!msg) return;
    setShown(true);
    const t = setTimeout(() => setShown(false), 2400);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg || !shown) return null;
  return (
    <div key={msg.id} role="status" className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 animate-rise rounded-full bg-fg px-5 py-2.5 text-sm font-bold text-ink shadow-2xl xl:bottom-8">
      {msg.text}
    </div>
  );
}

/** Esc fecha o modal ou sobe um nível. */
function useEscape() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const ui = useUi.getState();
      if (ui.menuOpen) return ui.setMenu(false);
      if (ui.modalKey) return ui.closeGame();
      if (pathname.startsWith('/franquia/')) return navigate('/franquias');
      if (pathname.startsWith('/console/')) {
        const parts = pathname.split('/').filter(Boolean); // ['console', id, ...pastas]
        return navigate(parts.length > 2 ? '/' + parts.slice(0, -1).join('/') : '/consoles');
      }
      if (pathname !== '/') navigate('/');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navigate, pathname]);
}

function ErrorBox({ message }: { message: string | null }) {
  const load = useLibrary((s) => s.load);
  return (
    <div className="gutter py-16">
      <div className="mx-auto max-w-xl rounded-2xl bg-red-500/10 p-6 ring-1 ring-red-500/30">
        <strong className="text-lg">Não consegui ler a pasta do Drive.</strong>
        <p className="mt-2 text-sm leading-relaxed text-fg/80">
          Confira se o Apps Script está publicado e se o <code className="font-mono">ROOT_FOLDER_ID</code> no <code className="font-mono">Code.gs</code> está certo.
        </p>
        {message && <p className="mt-2 font-mono text-xs text-muted">{message}</p>}
        <button onClick={() => load()} className="mt-4 rounded-lg bg-fg px-4 py-2 text-sm font-bold text-ink hover:opacity-85">
          Tentar de novo
        </button>
      </div>
    </div>
  );
}

export function Layout() {
  const status = useLibrary((s) => s.status);
  const error = useLibrary((s) => s.error);
  const { pathname } = useLocation();
  const clear = bleeds(pathname);
  const navSide = useUi((s) => s.navSide);
  useEscape();

  // trocou de página: volta pro topo (o modal fecha sozinho: ele acompanha o histórico, ver useBackCloses)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div data-nav={navSide ? 'side' : 'top'} className="relative min-h-screen">
      {/* brilho na cor do título em foco: rola junto com a página (fundo fixo travava a rolagem) */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[90vh] bg-[radial-gradient(90%_60%_at_50%_-10%,color-mix(in_srgb,var(--tint)_22%,transparent),transparent_70%)]" />
      <TopBar />
      <SideRail />
      <main className={'relative pb-28 xl:pb-16 rail:pl-[88px] ' + (clear && status !== 'error' ? '' : 'pt-16 rail:pt-8')}>{status === 'error' ? <ErrorBox message={error} /> : <Outlet />}</main>
      {/* sombra no topo das páginas com imagem de ponta a ponta: dá leitura pra barra e pro seletor */}
      {clear && status !== 'error' && (
        <div aria-hidden className={'pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-black/80 via-black/40 to-transparent rail:hidden ' + (sectionIndex(pathname) >= 0 ? 'h-44' : 'h-24')} />
      )}
      {status !== 'error' && <SectionSwitch />}
      <TabBar />
      <SideMenu />
      <GameModal />
      <InstallCard />
      <Toast />
    </div>
  );
}
