"use client";

import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { TrophyGraphic } from "./assets/ProceduralAssets";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { Crest } from "./ui/Crest";

/** One cup, one round at a time. Opens on your cup and the round being played. */
export function CupsScreen() {
  const career = useGameStore((s) => s.career);
  const [cupId, setCupId] = useState("");
  const [pickedRound, setPickedRound] = useState<number | null>(null);
  if (!career) return null;

  const { cups } = career.competitions;
  const isMine = (t: { homeClubId: string; awayClubId: string }) =>
    t.homeClubId === career.userClubId || t.awayClubId === career.userClubId;
  const cup = cups.find((c) => c.id === cupId) ?? cups.find((c) => c.ties.some(isMine)) ?? cups[0];
  if (!cup) return <p className="text-sm text-[var(--muted)]">No cups this season.</p>;

  const clubsById = new Map(career.database.clubs.map((c) => [c.id, c]));
  const rounds = [...new Set(cup.ties.map((t) => t.round))].sort((a, b) => a - b);
  const round = pickedRound !== null && rounds.includes(pickedRound) ? pickedRound : (rounds.at(-1) ?? 1);
  const ties = cup.ties.filter((t) => t.round === round).sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const champion = cup.championClubId ? clubsById.get(cup.championClubId) : undefined;
  const select = "min-h-[44px] max-w-full bg-[var(--surface)] px-3 text-sm font-semibold";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Cup"
          value={cup.id}
          onChange={(e) => {
            setCupId(e.target.value);
            setPickedRound(null);
          }}
          className={select}
        >
          {cups.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {rounds.length > 1 && (
          <select aria-label="Round" value={round} onChange={(e) => setPickedRound(Number(e.target.value))} className={select}>
            {rounds.map((r) => (
              <option key={r} value={r}>
                {cup.ties.find((t) => t.round === r)?.roundName ?? `Round ${r}`}
              </option>
            ))}
          </select>
        )}
      </div>

      <Panel className="overflow-hidden">
        <SectionBar
          title={ties[0]?.roundName ?? "Draw to come"}
          subtitle={champion ? `Won by ${champion.name}` : ties[0] && formatDate(ties[0].date)}
          right={<TrophyGraphic kind={cup.kind} size={40} />}
        />
        <ul className="divide-y divide-[var(--border)]">
          {ties.map((tie) => {
            const home = clubsById.get(tie.homeClubId);
            const away = clubsById.get(tie.awayClubId);
            const res = career.resultsByFixtureId[tie.fixtureId];
            const name = (id: string) => (tie.winnerClubId && tie.winnerClubId !== id ? "text-[var(--muted)]" : "font-semibold");
            return (
              <li key={tie.id} className={`px-3 py-2.5 text-sm sm:px-5 ${isMine(tie) ? "bg-[var(--surface-hover)]" : ""}`}>
                <div className="grid min-h-[36px] grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <span className={`flex min-w-0 items-center justify-end gap-2 text-right leading-tight ${name(tie.homeClubId)}`}>
                    {home?.name}
                    {home && <Crest club={home} size={26} />}
                  </span>
                  <span className="min-w-10 text-center font-bold tabular-nums">
                    {res ? `${res.homeGoals}–${res.awayGoals}` : <span className="font-normal text-[var(--muted)]">v</span>}
                  </span>
                  <span className={`flex min-w-0 items-center gap-2 leading-tight ${name(tie.awayClubId)}`}>
                    {away && <Crest club={away} size={26} />}
                    {away?.name}
                  </span>
                </div>
                {(tie.decidedByPenalties || tie.afterExtraTime) && (
                  <p className="text-center text-xs text-[var(--muted)]">
                    {tie.decidedByPenalties
                      ? `${clubsById.get(tie.winnerClubId ?? "")?.name ?? "Winner"} through${
                          tie.penaltyScore ? ` ${Math.max(...tie.penaltyScore)}–${Math.min(...tie.penaltyScore)}` : ""
                        } on penalties`
                      : "After extra time"}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
