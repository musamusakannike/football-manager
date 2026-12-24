"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";
import { useGameStore } from "@/store/gameStore";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";

const HOW_TO_PLAY: ReadonlyArray<readonly [string, string]> = [
  ["Press the green button", "On the Hub it moves the calendar on and stops when something needs you: a message, a problem, or a match."],
  ["Pick a team that can play", "Injured and banned players show in red with the reason. Rest tired ones, or they get slower and pick up injuries."],
  ["Choose how much risk to take", "Mentality is the one setting to learn first. Every option shows what you gain and what it costs."],
  ["Coach during the match", "Shout, swap a tired player, or change the plan. Changes take a few minutes to show on the pitch."],
  ["Read your inbox", "Players, the board, and other clubs want things from you. Each answer shows its price before you choose."],
  ["Buy, sell, and build", "Sign players while the window is open, train them every Monday, and spend spare money on the ground."],
];

export function HelpScreen() {
  const setShowHelp = useGameStore((s) => s.setShowHelp);
  const replayTutorial = useGameStore((s) => s.replayTutorial);
  const resetScreenTips = useGameStore((s) => s.resetScreenTips);
  const career = useGameStore((s) => s.career);

  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const entries = Object.values(GLOSSARY).filter(
    (e) =>
      !q ||
      e.term.toLowerCase().includes(q) ||
      e.short.toLowerCase().includes(q) ||
      e.explanation.toLowerCase().includes(q),
  );

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="h-1 w-full bg-[var(--accent)]" />
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
            >
              ← Back
            </button>
            <h1 className="text-sm font-extrabold tracking-tight sm:text-base">
              How to play
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {career && (
              <button
                type="button"
                onClick={replayTutorial}
                className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)]"
              >
                Replay the first week
              </button>
            )}
            <button
              type="button"
              onClick={resetScreenTips}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold"
            >
              Show tips again
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <Panel>
          <SectionBar title="How to play" />
          <ol className="grid gap-px bg-[var(--border)] sm:grid-cols-2">
            {HOW_TO_PLAY.map(([title, body], i) => (
              <li key={title} className="bg-[var(--surface)] p-4">
                <p className="text-sm font-extrabold">
                  <span className="mr-2 tabular-nums text-[var(--accent)]">{i + 1}</span>
                  {title}
                </p>
                <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-[var(--muted)]">{body}</p>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel>
          <SectionBar
            title="Football words explained"
            subtitle="Any underlined word with a ? in the game opens the same explanation."
            right={
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="min-h-[44px] w-48 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs"
              />
            }
          />
          <dl className="grid gap-3 p-4 sm:grid-cols-2">
            {entries.map((entry) => (
              <div key={entry.term} className="border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                <dt className="text-xs font-extrabold text-[var(--accent)]">{entry.term}</dt>
                <dd className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{entry.explanation}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </main>
    </div>
  );
}
