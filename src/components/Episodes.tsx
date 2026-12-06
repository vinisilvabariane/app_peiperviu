import { Check, Download, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fmtSize } from "../lib/format";
import { fileDownloadUrl, watchPath } from "../lib/games";
import { useUi } from "../store/ui";
import { epWatched, useWatching } from "../store/watching";
import type { Episode, Game } from "../types";
import { useBlurBg } from "./Poster";
import { isSharp } from "../lib/covers";

/** temporada de um episódio: o número (pelo nome) ou a subpasta */
export const seasonOf = (e: Episode) =>
  e.season != null ? "Temporada " + e.season : e.path[0] || "";

/** Episódios de uma série, por temporada. "current" marca o que está passando no player;
    compact = a lista estreita do lado do player (sem miniatura). */
export function Episodes({
  game: g,
  current,
  compact,
}: {
  game: Game;
  current?: string;
  compact?: boolean;
}) {
  const closeGame = useUi((s) => s.closeGame);
  const watched = useWatching((s) => s.watched);
  const setEps = useWatching((s) => s.setEpsWatched);
  const seen = (e: Episode) => epWatched(g, e, watched);
  const thumb = useBlurBg(g);
  const seasons = useMemo(() => {
    const map = new Map<string, Episode[]>();
    g.eps.forEach((e) => {
      const s = seasonOf(e);
      if (!map.has(s)) map.set(s, []);
      map.get(s)!.push(e);
    });
    return [...map.entries()];
  }, [g]);
  const startAt = Math.max(
    0,
    seasons.findIndex(([, list]) => list.some((e) => e.id === current)),
  );
  const [open, setOpen] = useState(startAt);
  const shown = seasons[Math.min(open, seasons.length - 1)];
  if (!shown) return null;

  const allSeen = shown[1].every(seen);
  const seasonBtn = (
    <button
      onClick={() => setEps(g, shown[1], !allSeen)}
      className={
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition " +
        (allSeen
          ? "bg-fg/10 text-fg"
          : "text-muted ring-1 ring-line ring-inset hover:text-fg")
      }
    >
      <Check size={15} strokeWidth={2.8} />
      {allSeen
        ? seasons.length > 1
          ? "Temporada assistida"
          : "Tudo assistido"
        : seasons.length > 1
          ? "Marcar temporada"
          : "Marcar tudo"}
    </button>
  );
  const pills = (
    <div
      className={
        "mb-4 flex items-center gap-3 " +
        (compact ? "flex-wrap" : "justify-between")
      }
    >
      {seasons.length > 1 && (
        <div
          role="tablist"
          aria-label="Temporadas"
          className="no-scrollbar flex min-w-0 gap-1.5 overflow-x-auto"
        >
          {seasons.map(([name], i) => (
            <button
              key={name || i}
              role="tab"
              aria-selected={i === open}
              onClick={() => setOpen(i)}
              className={
                "h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition " +
                (i === open
                  ? "bg-fg text-ink"
                  : "bg-white/[.07] text-fg ring-1 ring-white/10 ring-inset hover:bg-white/15")
              }
            >
              {name || "Episódios"}
            </button>
          ))}
        </div>
      )}
      {seasonBtn}
    </div>
  );

  if (compact) {
    return (
      <div>
        {pills}
        <ol className="space-y-1">
          {shown[1].map((e) => {
            const on = e.id === current;
            return (
              <li key={e.id} className="flex items-center gap-1">
                <Link
                  to={watchPath(g, e)}
                  replace
                  aria-current={on || undefined}
                  className={
                    "flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2.5 transition " +
                    (on ? "bg-white/10" : "hover:bg-white/5")
                  }
                >
                  <span
                    className={
                      "grid size-8 shrink-0 place-items-center rounded-full " +
                      (on
                        ? "bg-fg text-ink"
                        : seen(e)
                          ? "bg-white/10 text-muted"
                          : "bg-ink-3 text-fg")
                    }
                  >
                    <Play
                      size={13}
                      strokeWidth={2.6}
                      fill="currentColor"
                      className="translate-x-px"
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {e.label}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted">
                    {fmtSize(e.size)}
                  </span>
                </Link>
                <EpCheck
                  on={seen(e)}
                  label={e.label}
                  onClick={() => setEps(g, [e], !seen(e))}
                  small
                />
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  return (
    <div className="max-w-5xl">
      {pills}
      <ol className="divide-y divide-line">
        {shown[1].map((e, i) => (
          <li
            key={e.id}
            className="group/ep flex items-center gap-4 py-4 sm:gap-5"
          >
            {/* número do episódio dentro da temporada: é a ordem de assistir */}
            <span className="hidden w-8 shrink-0 text-center font-display text-2xl font-bold text-muted sm:block">
              {e.ep ?? i + 1}
            </span>
            <Link
              to={watchPath(g, e)}
              onClick={closeGame}
              aria-label={"Assistir " + e.label}
              className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-md bg-ink-3 sm:w-44"
            >
              <span
                className={
                  "absolute inset-0 bg-cover bg-center opacity-70 transition group-hover/ep:opacity-90 " +
                  (thumb && isSharp(thumb) ? "scale-125 blur-md" : "group-hover/ep:scale-105")
                }
                style={
                  thumb
                    ? { backgroundImage: `url('${thumb}')` }
                    : { background: g.color }
                }
              />
              <span className="absolute inset-0 bg-linear-to-t from-black/70 to-transparent" />
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid size-10 place-items-center rounded-full bg-black/50 text-white ring-1 ring-white/60 transition group-hover/ep:scale-110 group-hover/ep:bg-fg group-hover/ep:text-ink">
                  <Play
                    size={16}
                    strokeWidth={2.6}
                    fill="currentColor"
                    className="translate-x-px"
                  />
                </span>
              </span>
              {seen(e) && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[3px] bg-tag"
                  title="Assistido"
                />
              )}
            </Link>
            <Link
              to={watchPath(g, e)}
              onClick={closeGame}
              className="min-w-0 flex-1"
            >
              <span className="block truncate text-[15px] font-semibold group-hover/ep:underline">
                {e.label}
              </span>
              <span className="mt-1 block truncate font-mono text-[11px] text-muted">
                {e.file}
              </span>
              {seen(e) && (
                <span className="mt-1 block text-xs font-semibold text-fg/70">
                  Assistido
                </span>
              )}
            </Link>
            <span className="hidden shrink-0 font-mono text-xs text-muted sm:block">
              {fmtSize(e.size)}
            </span>
            <EpCheck
              on={seen(e)}
              label={e.label}
              onClick={() => setEps(g, [e], !seen(e))}
            />
            <a
              href={fileDownloadUrl(e.id)}
              target="_blank"
              rel="noopener"
              title="Baixar o episódio"
              aria-label={"Baixar " + e.label}
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted ring-1 ring-line transition hover:bg-white/10 hover:text-fg"
            >
              <Download size={16} strokeWidth={2.3} />
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Bolinha de assistido de um episódio. */
function EpCheck({
  on,
  label,
  onClick,
  small,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
  small?: boolean;
}) {
  const t = on
    ? "Desmarcar " + label + " como assistido"
    : "Marcar " + label + " como assistido";
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={t}
      title={on ? "Assistido (clique pra desmarcar)" : "Marcar como assistido"}
      className={
        "grid shrink-0 place-items-center rounded-full transition " +
        (small ? "size-8 " : "size-10 ") +
        (on
          ? "bg-fg text-ink hover:bg-white"
          : "text-muted ring-1 ring-line ring-inset hover:bg-white/10 hover:text-fg")
      }
    >
      <Check size={small ? 14 : 16} strokeWidth={on ? 3 : 2.4} />
    </button>
  );
}
