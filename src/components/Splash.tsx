import { useState } from 'react';

const KEY = 'ppv-abertura';

/** Abertura de 1,3 s ao entrar (uma vez por aba): o ingresso aparece e o canhoto se solta pelo picote.
    Com "reduzir movimento" ligado no aparelho, não aparece. */
export function Splash() {
  const [show] = useState(() => {
    try {
      if (sessionStorage.getItem(KEY) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      sessionStorage.setItem(KEY, '1');
    } catch {
      return false;
    }
    return true;
  });
  if (!show) return null;

  // o mesmo desenho do logo, partido em dois no picote (x = 27,5)
  const body = 'M27.5 9H5.5A2.5 2.5 0 0 0 3 11.5v4.9a3.6 3.6 0 0 1 0 7.2v4.9A2.5 2.5 0 0 0 5.5 31h22z';
  const stub = 'M27.5 9h7a2.5 2.5 0 0 1 2.5 2.5v4.9a3.6 3.6 0 0 0 0 7.2v4.9a2.5 2.5 0 0 1-2.5 2.5h-7z';
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-ink [animation:splash-out_1.3s_ease_both]">
      <svg viewBox="0 0 40 40" className="size-28 overflow-visible [animation:splash-in_.4s_cubic-bezier(.2,.8,.2,1)_both] sm:size-36">
        <path d={body} fill="#e8323c" />
        <path d="M11 14v12l10.5-6z" fill="#fff" />
        <g style={{ transformOrigin: '27.5px 31px', animation: 'tear 1s .35s cubic-bezier(.5,0,.75,0) both' }}>
          <path d={stub} fill="#e8323c" />
          <path d="M27.5 11v18" stroke="#090b14" strokeWidth="1.2" strokeDasharray="2.2 2.2" />
        </g>
      </svg>
    </div>
  );
}
