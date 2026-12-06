import { hash } from '../lib/format';

/** Bolinha com a inicial do apelido, numa cor fixa por pessoa. */
export function Avatar({ nick, size = 36, className = '' }: { nick: string; size?: number; className?: string }) {
  const hue = hash(nick.toLowerCase()) % 360;
  return (
    <span
      aria-hidden
      className={'grid shrink-0 place-items-center rounded-full font-bold text-white uppercase ring-2 ring-edge ' + className}
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${hue} 70% 52%), hsl(${(hue + 40) % 360} 70% 38%))` }}
    >
      {nick.charAt(0)}
    </span>
  );
}
