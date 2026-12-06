import { Check, LifeBuoy, Lock, LogIn, RefreshCw, Shield, SquareArrowOutUpRight, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Episode } from '../types';

/* "O vídeo não tocou?": o conserto em passos, com um botão em cada um.
   O player é o do Google Drive, dentro de um quadro; o site não enxerga o que ele mostra lá dentro
   (nem o pedido de login), então a ajuda é aberta por quem está assistindo.
   O Google só toca o vídeo pra quem está com a conta aberta NESTE navegador e, além disso, o navegador
   precisa deixar o quadro enxergar essa conta: o Firefox e o Safari escondem por padrão. */

export type Browser = 'firefox' | 'edge' | 'safari' | 'chrome' | 'other';

export function browser(): Browser {
  const ua = navigator.userAgent;
  // no iPhone e no iPad todo navegador é o Safari por dentro
  if (/iPhone|iPad|iPod/.test(ua)) return 'safari';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Edg(e|A)?\//.test(ua)) return 'edge';
  if (/Chrome\/|Chromium\//.test(ua)) return 'chrome';
  if (/Safari\//.test(ua)) return 'safari';
  return 'other';
}
/** navegadores que escondem a conta Google do player sem ninguém pedir: neles o aviso aparece sozinho na primeira vez */
export const hidesLogin = (b: Browser) => b === 'firefox' || b === 'safari';

const driveUrl = (id: string) => 'https://drive.google.com/file/d/' + id + '/view';

const btn = 'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold whitespace-nowrap transition active:scale-[.97]';
const btnMain = btn + ' bg-fg text-ink hover:bg-white';
const btnQuiet = btn + ' bg-white/10 text-fg ring-1 ring-white/15 ring-inset hover:bg-white/20';

/** Um passo: o número na etiqueta dourada (a mesma do Top 10), o que fazer e, embaixo, o botão ou o desenho. */
function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <li className="flex gap-4 rounded-xl bg-white/[.05] p-4 ring-1 ring-white/10 ring-inset sm:p-5">
      <span className={'seal size-9 shrink-0 text-xl ' + (done ? 'bg-emerald-400!' : '')}>{done ? <Check size={20} strokeWidth={3} /> : n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="plate text-lg">{title}</h3>
        <div className="mt-1.5 space-y-3 text-[15px] leading-relaxed text-fg/75 [&_b]:font-semibold [&_b]:text-fg">{children}</div>
      </div>
    </li>
  );
}

/** Desenho da barra de endereço: mostra onde clicar (o ícone piscando) e a chave que tem que ficar desligada. */
function BarPicture({ icon: Icon, toggle }: { icon: LucideIcon; toggle: string }) {
  return (
    <div aria-hidden className="max-w-sm rounded-lg bg-black/45 p-3 ring-1 ring-white/10">
      <div className="flex h-9 items-center gap-2 rounded-full bg-white/10 pr-3 pl-1.5">
        <span className="relative grid size-6 shrink-0 place-items-center rounded-full bg-gold text-[#1a1408]">
          <span className="absolute inset-0 animate-ping rounded-full ring-2 ring-gold" />
          <Icon size={14} strokeWidth={2.6} />
        </span>
        <span className="truncate font-mono text-xs text-fg/60">{location.host}</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 rounded-md bg-white/[.07] px-3 py-2.5 text-xs font-semibold text-fg">
        <span>{toggle}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-fg/60">
          <span className="relative h-4 w-7 rounded-full bg-white/25">
            <span className="absolute top-0.5 left-0.5 size-3 rounded-full bg-white" />
          </span>
          desligada
        </span>
      </div>
    </div>
  );
}

interface Props {
  ep: Episode;
  onClose: () => void;
  /** recarrega o player e fecha a ajuda */
  onRetry: () => void;
}

export function PlayerHelp({ ep, onClose, onRetry }: Props) {
  const b = browser();
  // a janelinha do Google: 'open' enquanto está aberta, 'done' depois de fechada, 'blocked' se o navegador barrou
  const [google, setGoogle] = useState<'idle' | 'open' | 'done' | 'blocked'>('idle');
  const closeBtn = useRef<HTMLButtonElement>(null);
  const watch = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = '';
      clearInterval(watch.current);
    };
  }, []);

  /* Abre o Google numa janelinha (se já estiver logado, cai direto no vídeo no Drive).
     Tem que ser janela aberta por aqui, e não um link solto: assim o Firefox entende que o Google
     foi aberto por este site e pode liberar a conta pro player. */
  const openGoogle = () => {
    const url = 'https://accounts.google.com/ServiceLogin?continue=' + encodeURIComponent(driveUrl(ep.id));
    const win = window.open(url, 'ppv-google', 'popup,width=560,height=720');
    if (!win) return setGoogle('blocked');
    setGoogle('open');
    clearInterval(watch.current);
    watch.current = setInterval(() => {
      if (!win.closed) return;
      clearInterval(watch.current);
      setGoogle('done');
    }, 500);
  };

  const googleStep = (n: number) => (
    <Step n={n} title="Entre na sua conta Google" done={google === 'done'}>
      <p>
        Clique no botão: abre uma <b>janelinha do Google</b>. Se ela pedir, entre com a sua conta. Quando aparecer o vídeo no Drive, <b>feche a janelinha</b> e volte pra cá.
      </p>
      <button className={google === 'done' ? btnQuiet : btnMain} onClick={openGoogle}>
        <LogIn size={17} strokeWidth={2.5} />
        {google === 'open' ? 'Janelinha aberta…' : google === 'done' ? 'Abrir de novo' : 'Abrir o Google'}
      </button>
      {google === 'blocked' && (
        <p className="text-sm">
          O navegador barrou a janelinha.{' '}
          <a className="font-semibold text-fg underline underline-offset-4" href={driveUrl(ep.id)} target="_blank" rel="noopener" onClick={() => setGoogle('done')}>
            Abra o Drive numa aba nova
          </a>
          , entre na conta e volte pra cá.
        </p>
      )}
    </Step>
  );

  const retryStep = (n: number, text: string) => (
    <Step n={n} title="Tente de novo">
      <p>{text}</p>
      <button className={btnMain} onClick={onRetry}>
        <RefreshCw size={16} strokeWidth={2.6} />
        Recarregar o vídeo
      </button>
    </Step>
  );

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ajuda-titulo" className="fixed inset-0 z-[70] animate-fade overflow-y-auto bg-ink/92 text-fg backdrop-blur-md">
      <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
        <div className="flex items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-full bg-white/[.07] ring-1 ring-white/15">
            <LifeBuoy size={24} strokeWidth={1.9} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="sticker">Conserto rápido</div>
            <h2 id="ajuda-titulo" className="display mt-2.5 text-[clamp(30px,5vw,44px)]">
              O vídeo não tocou?
            </h2>
          </div>
          <button ref={closeBtn} onClick={onClose} aria-label="Fechar a ajuda" title="Fechar (Esc)" className="grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-white/10">
            <X size={22} strokeWidth={2.4} />
          </button>
        </div>

        <p className="mt-5 text-[15px] leading-relaxed text-fg/75 [&_b]:font-semibold [&_b]:text-fg">
          Se apareceu <b>“Faça login na sua Conta do Google”</b> ou <b>“Não foi possível carregar o vídeo”</b>, o vídeo está bom: é o Google que só libera o player pra quem está com a conta
          aberta <b>neste navegador</b>. Resolve assim:
        </p>

        {b === 'safari' ? (
          <ol className="mt-6 space-y-3">
            <Step n={1} title="Abra o vídeo no Drive">
              <p>
                No <b>iPhone, iPad e Safari</b> o Google não deixa o player funcionar dentro de outro site. Toque no botão: o vídeo abre no Drive, pronto pra tocar.
              </p>
              <a className={btnMain} href={driveUrl(ep.id)} target="_blank" rel="noopener">
                <SquareArrowOutUpRight size={16} strokeWidth={2.5} />
                Abrir no Drive
              </a>
            </Step>
            <Step n={2} title="Prefere assistir aqui?">
              <p>
                Abra os <b>Ajustes</b> do aparelho, entre em <b>Safari</b> e desligue <b>“Impedir Rastreamento entre Sites”</b>. Depois volte e recarregue.
              </p>
              <button className={btnQuiet} onClick={onRetry}>
                <RefreshCw size={16} strokeWidth={2.6} />
                Recarregar o vídeo
              </button>
            </Step>
          </ol>
        ) : b === 'firefox' ? (
          <ol className="mt-6 space-y-3">
            {googleStep(1)}
            <Step n={2} title="Desligue o escudo deste site">
              <p>
                Olhe <b>lá em cima, na barra do endereço</b>, do lado esquerdo. Clique no <b>escudo</b> e desligue a chave <b>“Proteção aprimorada contra rastreamento”</b>. Vale só pra este
                site. A página recarrega sozinha e o vídeo toca.
              </p>
              <BarPicture icon={Shield} toggle="Proteção aprimorada contra rastreamento" />
            </Step>
            {retryStep(3, 'Se a página não recarregou sozinha, clique aqui.')}
          </ol>
        ) : (
          <ol className="mt-6 space-y-3">
            {googleStep(1)}
            {retryStep(2, 'Já entrou na conta? Recarregue o vídeo.')}
            <Step n={3} title="Ainda pede login?">
              {b === 'edge' ? (
                <>
                  <p>
                    Clique no <b>cadeado</b> ao lado do endereço, lá em cima, e desligue a <b>“Prevenção de rastreamento”</b> pra este site. Depois recarregue o vídeo.
                  </p>
                  <BarPicture icon={Lock} toggle="Prevenção de rastreamento para este site" />
                </>
              ) : (
                <p>
                  Você está numa <b>janela anônima</b>? Nela o navegador esconde a sua conta do player. Abra o site numa janela normal.
                </p>
              )}
            </Step>
          </ol>
        )}

        <p className="mt-6 text-sm text-muted">
          Nada disso resolveu?{' '}
          <a className="font-semibold text-fg underline decoration-white/30 underline-offset-4 hover:decoration-white" href={driveUrl(ep.id)} target="_blank" rel="noopener">
            Abrir no Drive
          </a>{' '}
          sempre funciona.
        </p>
      </div>
    </div>
  );
}
