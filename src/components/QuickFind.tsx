"use client";

import { useMemo, useState } from "react";
import { playerName } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { SECTIONS } from "@/ui/nav";
import { SearchIcon } from "./ui/Icons";
import { Sheet } from "./ui/Sheet";

const plain = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const ROW = "flex min-h-[48px] w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-[var(--surface-2)] -outline-offset-2";

/** One box that reaches every screen and every player. */
export function QuickFind({ onClose }: { onClose: () => void }) {
  const career = useGameStore((s) => s.career);
  const go = useGameStore((s) => s.go);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const [query, setQuery] = useState("");
  const q = plain(query.trim());

  const places = SECTIONS.map((section) => ({
    ...section,
    subs: section.subs.filter((sub) => !q || plain(`${section.label} ${sub.label} ${sub.hint}`).includes(q)),
  })).filter((section) => section.subs.length > 0);

  const players = useMemo(() => {
    if (!career || q.length < 2) return [];
    const mine = (id: string | null) => (id === career.userClubId ? 0 : 1);
    return career.database.players
      .filter((p) => plain(`${p.firstName} ${p.lastName}`).includes(q))
      .sort((a, b) => mine(a.clubId) - mine(b.clubId) || (b.marketValueEur ?? 0) - (a.marketValueEur ?? 0))
      .slice(0, 8);
  }, [career, q]);

  const clubName = (id: string | null) =>
    id === null ? "No club" : (career?.database.clubs.find((c) => c.id === id)?.name ?? "");

  return (
    <Sheet title="Go to" onClose={onClose} width="sm:max-w-lg sm:mt-[10vh]">
      <label className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3">
        <SearchIcon size={18} className="text-[var(--muted)]" />
        <input
          data-autofocus
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            const first = players.length > 0 && places.length === 0 ? players[0] : null;
            if (first) setSelectedPlayerId(first.id);
            else if (places[0]) go(places[0].id, places[0].subs[0].id);
            else return;
            onClose();
          }}
          placeholder="A screen or a player's name"
          aria-label="Search screens and players"
          className="min-h-[48px] w-full bg-transparent text-base outline-none"
        />
      </label>

      <div className="mt-3 min-h-64 space-y-4">
        {players.length > 0 && (
          <section>
            <h3 className="px-3 text-xs text-[var(--muted)]">Players</h3>
            {players.map((p) => (
              <button
                key={p.id}
                type="button"
                className={ROW}
                onClick={() => {
                  setSelectedPlayerId(p.id);
                  onClose();
                }}
              >
                <span className="truncate font-semibold">{playerName(p)}</span>
                <span className="shrink-0 text-xs text-[var(--muted)]">
                  {p.positions.primary}, {clubName(p.clubId)}
                </span>
              </button>
            ))}
          </section>
        )}
        {places.map((section) => (
          <section key={section.id}>
            <h3 className="px-3 text-xs text-[var(--muted)]">{section.label}</h3>
            {section.subs.map((sub) => (
              <button
                key={sub.id}
                type="button"
                className={ROW}
                onClick={() => {
                  go(section.id, sub.id);
                  onClose();
                }}
              >
                <span className="font-semibold">{sub.label}</span>
                <span className="truncate text-right text-xs text-[var(--muted)]">{sub.hint}</span>
              </button>
            ))}
          </section>
        ))}
        {places.length === 0 && players.length === 0 && (
          <p className="px-3 text-sm text-[var(--muted)]">Nothing matches “{query}”. Try a surname, or a word like wages.</p>
        )}
      </div>
    </Sheet>
  );
}
