import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Logo } from '../components/Logo';
import { USE_MOCK } from '../lib/api';
import { useSocial } from '../store/social';

/* Tela de entrar: sem conta o site não mostra nada (e o Apps Script não lista nada).
   Fica como a sala antes da sessão: luz do projetor, letreiros correndo no fundo e o formulário num ingresso. */

/** Palavras dos letreiros do fundo, uma faixa por linha. */
const BANDS = [
  ['Filmes', 'Séries', 'Sagas', 'Dublados', 'Maratona'],
  ['Pipoca', 'Estreia', 'Temporada', 'Clássicos', 'Sessão'],
  ['Episódio', 'Minha lista', 'Continuar', 'Lançamentos', 'Nacionais'],
];

const input =
  'peer h-14 w-full rounded-md bg-ink px-4 pt-5 text-base text-fg ring-1 ring-line outline-none transition ring-inset placeholder:text-transparent focus:ring-2 focus:ring-fg/80';
const floatLabel =
  'pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[15px] text-muted transition-all peer-focus:top-4 peer-focus:text-[11px] peer-focus:font-semibold peer-[:not(:placeholder-shown)]:top-4 peer-[:not(:placeholder-shown)]:text-[11px] peer-[:not(:placeholder-shown)]:font-semibold';

function Marquees() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 flex -rotate-6 flex-col justify-center gap-[3vh] overflow-clip opacity-[.55] select-none">
      {BANDS.map((words, i) => {
        const line = words.map((w) => w + ' • ').join('');
        return (
          <div
            key={i}
            className="flex w-max animate-marquee font-display text-[clamp(64px,11vw,170px)] leading-none font-extrabold whitespace-nowrap text-transparent uppercase [-webkit-text-stroke:1.5px_var(--color-line)] [font-variation-settings:'wdth'_80] motion-reduce:animate-none"
            style={{ animationDuration: 90 + i * 25 + 's', animationDirection: i % 2 ? 'reverse' : 'normal' }}
          >
            <span>{line}</span>
            <span>{line}</span>
          </div>
        );
      })}
    </div>
  );
}

export function LoginScreen() {
  const login = useSocial((s) => s.login);
  const [nick, setNick] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [novo, setNovo] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const m = await login(nick, pin);
    setBusy(false);
    setErr(m);
  };

  const ready = nick.trim().length >= 2 && pin.length >= 4;

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-clip bg-ink">
      {/* fundo: letreiros, luz do projetor vindo de cima e escurecido nas bordas */}
      <Marquees />
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_20%,var(--color-ink)_78%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[conic-gradient(from_180deg_at_50%_-8%,transparent_158deg,color-mix(in_srgb,var(--tint)_22%,transparent)_172deg,color-mix(in_srgb,#fff_9%,transparent)_180deg,color-mix(in_srgb,var(--tint)_22%,transparent)_188deg,transparent_202deg)] mix-blend-screen" />

      <header className="gutter relative flex h-20 items-center">
        <Logo />
      </header>

      <main className="gutter relative flex flex-1 items-center justify-center pb-16">
        <div className="grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1fr_420px]">
          <div className="animate-rise max-lg:text-center">
            <span className="sticker">Sessão fechada</span>
            <h1 className="display mt-5 text-[clamp(48px,8vw,104px)]">
              Hoje tem
              <br />
              <span className="text-tint-hi">sessão.</span>
            </h1>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-fg/70 max-lg:mx-auto">
              Filmes e séries da galera, num lugar só. Entre com seu apelido pra continuar de onde parou.
            </p>
          </div>

          {/* o ingresso: formulário em cima, canhoto picotado embaixo */}
          <form onSubmit={submit} className="w-full animate-rise [animation-delay:80ms] max-lg:mx-auto max-lg:max-w-[420px]">
            <div className="rounded-t-xl bg-ink-2 p-7 ring-1 ring-line ring-inset sm:p-8">
              <h2 className="plate text-2xl">{novo ? 'Criar conta' : 'Entrar'}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                {novo ? 'Escolha um apelido e uma senha de 4 a 8 números. É ela que você usa nos outros aparelhos.' : 'Use o apelido e a senha de números que você criou.'}
              </p>

              <div className="mt-6 space-y-3">
                <label className="relative block">
                  <input className={input} placeholder="Apelido" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={20} autoComplete="username" autoFocus required />
                  <span className={floatLabel}>Apelido</span>
                </label>
                <label className="relative block">
                  <input
                    className={input + ' font-mono tracking-[.4em]'}
                    placeholder="Senha"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    type="password"
                    inputMode="numeric"
                    autoComplete={novo ? 'new-password' : 'current-password'}
                    minLength={4}
                    required
                  />
                  <span className={floatLabel}>Senha (4 a 8 números)</span>
                </label>
              </div>

              {err && (
                <p role="alert" className="mt-4 rounded-md bg-tag/10 px-3 py-2 text-sm font-semibold text-tag ring-1 ring-tag/30">
                  {err}
                </p>
              )}

              <button
                disabled={busy || !ready}
                className="group mt-6 inline-flex h-13 w-full items-center justify-center gap-2 rounded-md bg-tag text-base font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-ink-3 disabled:text-muted"
              >
                {busy ? 'Um instante…' : novo ? 'Criar conta' : 'Entrar'}
                {!busy && <ArrowRight size={18} strokeWidth={2.6} className="transition group-enabled:group-hover:translate-x-0.5" />}
              </button>
            </div>

            {/* picote */}
            <div aria-hidden className="ticket relative h-4 bg-ink-2">
              <div className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line" />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-b-xl bg-ink-2 px-7 py-4 ring-1 ring-line ring-inset sm:px-8">
              <span className="font-mono text-[11px] tracking-[.18em] text-muted uppercase">{USE_MOCK ? 'Exemplo · senha 1234' : 'Só pra galera'}</span>
              <button
                type="button"
                onClick={() => {
                  setNovo((v) => !v);
                  setErr('');
                }}
                className="text-sm font-semibold text-fg underline-offset-4 hover:underline"
              >
                {novo ? 'Já tenho conta' : 'Criar conta'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
