"use client";

import { useMemo, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { LeaguePicker } from "./LeagueScreen";
import { Choice, Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Crest } from "./ui/Crest";

type Show = "mine" | "next" | "results";
const PAGE = 10;

export function FixturesScreen() {
  const career = useGameStore((s) => s.career);
  const [show, setShow] = useState<Show>("mine");
  const [picked, setPicked] = useState("");
  const [count, setCount] = useState(PAGE);
  const leagueId = picked || career?.userLeagueId || "";

  const list = useMemo(() => {
    if (!career) return [];
    const mine = career.userClubId;
    const wanted = career.fixtures
      .filter((f) =>
        show === "mine"
          ? f.status === "scheduled" && (f.homeClubId === mine || f.awayClubId === mine)
          : f.competitionId === leagueId && (show === "next" ? f.status === "scheduled" : Boolean(career.resultsByFixtureId[f.id])),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    return show === "results" ? wanted.reverse() : wanted;
  }, [career, show, leagueId]);

  if (!career) return null;
  const clubsById = new Map(career.database.clubs.map((c) => [c.id, c]));
  const cupName = (id: string) => career.competitions.cups.find((c) => c.id === id)?.name;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Choice
          label="Which matches"
          value={show}
          onChange={(v) => {
            setShow(v);
            setCount(PAGE);
          }}
          className="w-full !bg-[var(--surface)] sm:w-96"
          options={[
            { id: "mine", label: "Your matches" },
            { id: "next", label: "Whole league" },
            { id: "results", label: "Results" },
          ]}
        />
        {show !== "mine" && <LeaguePicker value={leagueId} onChange={setPicked} />}
      </div>
      <Panel className="overflow-hidden">
        {list.length === 0 ? (
          <p className="p-5 text-sm text-[var(--muted)]">
            {show === "results" ? "Results appear here after the first round." : "No matches left to play."}
          </p>
        ) : (
          <ul>
            {list.slice(0, count).map((f, i) => {
              const home = clubsById.get(f.homeClubId);
              const away = clubsById.get(f.awayClubId);
              const res = career.resultsByFixtureId[f.id];
              const mine = show !== "mine" && [f.homeClubId, f.awayClubId].includes(career.userClubId);
              return (
                <li key={f.id}>
                  {f.date !== list[i - 1]?.date && (
                    <p className="bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold sm:px-5">
                      {formatDate(f.date)}
                      {cupName(f.competitionId) && <span className="font-normal text-[var(--muted)]">, {cupName(f.competitionId)}</span>}
                    </p>
                  )}
                  <div className={`grid min-h-[52px] grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-[var(--border)] px-3 py-2 text-sm sm:px-5 ${mine ? "font-bold" : ""}`}>
                    <span className="flex min-w-0 items-center justify-end gap-2 text-right leading-tight">
                      {home?.name}
                      {home && <Crest club={home} size={26} />}
                    </span>
                    <span className="min-w-10 text-center font-bold tabular-nums">
                      {res ? `${res.homeGoals}–${res.awayGoals}` : <span className="font-normal text-[var(--muted)]">v</span>}
                    </span>
                    <span className="flex min-w-0 items-center gap-2 leading-tight">
                      {away && <Crest club={away} size={26} />}
                      {away?.name}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {list.length > count && <Button onClick={() => setCount((n) => n + 20)}>Show more matches</Button>}
    </div>
  );
}
