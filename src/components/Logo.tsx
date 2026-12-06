/** Ingresso com o play, na cor da página atual, e o nome em letra de cartaz. `mark` = só o ingresso. */
export function Logo({ mark }: { mark?: boolean }) {
  return (
    <span className="group inline-flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" aria-hidden className="size-9 transition duration-300 group-hover:-rotate-6">
        <path
          d="M5.5 9h29A2.5 2.5 0 0 1 37 11.5v4.9a3.6 3.6 0 0 0 0 7.2v4.9a2.5 2.5 0 0 1-2.5 2.5h-29A2.5 2.5 0 0 1 3 28.5v-4.9a3.6 3.6 0 0 0 0-7.2v-4.9A2.5 2.5 0 0 1 5.5 9z"
          fill="var(--tint)"
          stroke="var(--color-edge)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M27.5 11v18" stroke="#fff" strokeWidth="1.6" strokeDasharray="2.2 2.2" />
        <path d="M11 14v12l10.5-6z" fill="#fff" />
      </svg>
      {!mark && (
        <span className="display hidden text-[28px] sm:block">
          PEIPER<span className="text-tint-hi">VIU</span>
        </span>
      )}
    </span>
  );
}
