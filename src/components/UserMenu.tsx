import { LogOut, PanelLeft, PanelTop, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLibrary } from '../store/library';
import { useSocial } from '../store/social';
import { useUi } from '../store/ui';
import { Avatar } from './Avatar';

/* Avatar no canto da barra de cima (ou no pé da barra lateral: `side`): recarregar a lista, trocar o menu de lugar e sair. */
export function UserMenu({ side }: { side?: boolean }) {
  const me = useSocial((s) => s.me);
  const logout = useSocial((s) => s.logout);
  const refreshing = useLibrary((s) => s.refreshing);
  const load = useLibrary((s) => s.load);
  const navSide = useUi((s) => s.navSide);
  const setNavSide = useUi((s) => s.setNavSide);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (!me) return null;
  const item = 'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-ink-2';
  const close = () => setOpen(false);

  return (
    <div
      ref={box}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <button onClick={() => setOpen((v) => !v)} aria-label={'Conta de ' + me.nick} aria-expanded={open} aria-haspopup="true" className="grid size-10 place-items-center rounded-full transition hover:scale-105">
        <Avatar nick={me.nick} size={36} />
        {refreshing && <RefreshCw size={12} strokeWidth={3} className="absolute -right-0.5 -bottom-0.5 animate-spin rounded-full bg-ink p-0.5 text-fg" />}
      </button>
      {open && (
        <div role="menu" className={(side ? 'bottom-0 left-14' : 'top-12 right-0') + ' absolute z-50 w-64 animate-rise rounded-lg bg-ink-2 p-2 ring-1 ring-line shadow-(--sh-3)'}>
          <div className="flex items-center gap-3 px-3 pt-1 pb-3">
            <Avatar nick={me.nick} size={40} />
            <div className="min-w-0">
              <div className="truncate font-bold">{me.nick}</div>
              <div className="text-xs text-muted">conectado</div>
            </div>
          </div>
          <button
            role="menuitem"
            disabled={refreshing}
            onClick={() => {
              close();
              load(true);
            }}
            className={item + ' disabled:opacity-50'}
          >
            <RefreshCw size={17} strokeWidth={2.2} className={refreshing ? 'animate-spin' : ''} />
            Recarregar a lista do Drive
          </button>
          {/* só no computador: no celular a navegação é a barra de baixo */}
          <button
            role="menuitem"
            onClick={() => {
              close();
              setNavSide(!navSide);
            }}
            className={item + ' max-xl:hidden'}
          >
            {navSide ? <PanelTop size={17} strokeWidth={2.2} /> : <PanelLeft size={17} strokeWidth={2.2} />}
            {navSide ? 'Menu em cima' : 'Menu na lateral'}
          </button>
          <div className="my-1 border-t border-line" />
          <button role="menuitem" onClick={logout} className={item + ' text-tag'}>
            <LogOut size={17} strokeWidth={2.2} />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
