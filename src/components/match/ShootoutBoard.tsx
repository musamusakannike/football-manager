import { nextShootoutSide, type LiveMatchSession, type MatchSide, type PenaltyShootout } from "@/engine";

const MARK = {
  scored: { char: "✓", cls: "bg-[var(--accent)] text-[var(--accent-contrast)]", say: "scored" },
  saved: { char: "✕", cls: "bg-[var(--danger)] text-white", say: "saved" },
  missed: { char: "✕", cls: "bg-[var(--danger)] text-white", say: "missed" },
} as const;

/** Every kick of the shootout, side by side. `hideLast` keeps the kick on screen a secret. */
export function ShootoutBoard({
  session,
  shootout,
  hideLast = false,
}: {
  session: LiveMatchSession;
  shootout: PenaltyShootout | undefined;
  hideLast?: boolean;
}) {
  const kicks = shootout ? (hideLast ? shootout.kicks.slice(0, -1) : shootout.kicks) : [];
  const done = Boolean(shootout?.winner) && !hideLast;
  const upNext = shootout && !done ? nextShootoutSide({ ...shootout, kicks }) : null;
  const slots = Math.max(5, Math.ceil(kicks.length / 2));

  const row = (side: MatchSide) => {
    const taken = kicks.filter((k) => k.side === side);
    return (
      <div className="flex min-h-[44px] items-center gap-3 px-4 py-1.5">
        <span className={`w-28 min-w-0 truncate text-[13px] sm:w-44 ${upNext === side ? "font-extrabold" : "font-medium text-[var(--muted)]"}`}>
          {session[side].clubName}
        </span>
        <span className="flex flex-1 flex-wrap gap-1">
          {Array.from({ length: slots }).map((_, i) => {
            const k = taken[i];
            const mark = k ? MARK[k.outcome] : null;
            return (
              <span
                key={i}
                role="img"
                aria-label={mark ? `Kick ${i + 1}: ${mark.say}` : `Kick ${i + 1}: to come`}
                className={`flex h-6 w-6 items-center justify-center text-xs font-black ${mark ? mark.cls : "border border-[var(--border-strong)]"}`}
              >
                {mark?.char}
              </span>
            );
          })}
        </span>
        <span className="text-xl font-black tabular-nums">{taken.filter((k) => k.outcome === "scored").length}</span>
      </div>
    );
  };

  return (
    <section aria-label="Penalty shootout" className="border border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] px-4 py-2.5">
        <h2 className="text-sm font-extrabold">Penalty shootout</h2>
        <p className="text-xs text-[var(--muted)]">
          Five kicks each. If it is still level, the next team to lead after a pair of kicks wins.
        </p>
      </div>
      {row("home")}
      {row("away")}
    </section>
  );
}
