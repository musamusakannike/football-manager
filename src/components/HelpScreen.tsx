"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";
import { useGameStore } from "@/store/gameStore";
import { More, Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { ChevronIcon } from "./ui/Icons";

const HOW_TO_PLAY: ReadonlyArray<readonly [string, string]> = [
  ["Press Continue", "It is on every screen. It moves the calendar on and stops when something needs you: a message, a problem, or a match."],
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
    <div className="mx-auto min-h-screen max-w-2xl px-4 pb-16 pt-4 sm:px-6">
      <button
        type="button"
        onClick={() => setShowHelp(false)}
        className="-ml-2 flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--foreground)]"
      >
        <ChevronIcon size={16} className="rotate-180" />
        Back to the game
      </button>
      <h1 className="display mt-3 text-3xl sm:text-4xl">How to play</h1>

      <ol className="mt-6 space-y-5">
        {HOW_TO_PLAY.map(([title, body], i) => (
          <li key={title} className="flex gap-4">
            <span className="display w-7 shrink-0 text-2xl leading-none text-[var(--muted)]">{i + 1}</span>
            <div>
              <h2 className="text-base font-bold leading-snug">{title}</h2>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--muted)]">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-7 flex flex-wrap gap-2">
        {career && !career.liveMatch && (
          <Button kind="primary" onClick={replayTutorial}>
            Play the first-week guide again
          </Button>
        )}
        <Button onClick={resetScreenTips} className="!bg-[var(--surface)]">
          Show screen tips again
        </Button>
      </div>

      <h2 className="mt-12 text-xl font-bold">Football words</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Tap any dotted word in the game for the same explanation.</p>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search for a word"
        aria-label="Search for a word"
        className="mt-4 min-h-[48px] w-full bg-[var(--surface)] px-4 text-base"
      />
      <Panel className="mt-3 divide-y divide-[var(--border)] px-4 sm:px-5">
        {entries.length === 0 && <p className="py-5 text-sm text-[var(--muted)]">No word matches “{query}”.</p>}
        {entries.map((entry) => (
          <More key={entry.term} label={entry.term}>
            <p className="pb-4 text-sm leading-relaxed text-[var(--muted)]">{entry.explanation}</p>
          </More>
        ))}
      </Panel>
    </div>
  );
}
