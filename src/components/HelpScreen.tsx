"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";
import { useGameStore } from "@/store/gameStore";
import { More, Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { ChevronIcon } from "./ui/Icons";

const HOW_TO_PLAY: ReadonlyArray<readonly [string, string]> = [
  [
    "Press Continue",
    "The yellow button is always ready. It moves the calendar forward and pauses when something needs you: a decision, transfer offer, or matchday.",
  ],
  [
    "Visual Tactics & Live Pitch Arrows",
    "In Squad → Team & tactics, step through 5 phases (Building Play, Creating Attacks, Area to Exploit, Final Third, Shooting). Watch the pitch arrows shift live and check every option's + upside and − downside.",
  ],
  [
    "Formation Creator & Tactical Effectiveness",
    "Choose a preset or open Formation Creator to drag or nudge all 11 players into a custom shape. Check the Effectiveness tab for your 0–100 tactical score, 5 axis ratings, strengths, and risks.",
  ],
  [
    "Line-up Reveal & Live Match Coaching",
    "Before every match, the broadcast Line-up Reveal showcases your 11 portraits, substitutes, form, and league position (auto-continues in 6 seconds or tap to skip). During play, make subs, tweak tactics, and send touchline shouts.",
  ],
  [
    "Breaking News & Fictional Newspapers",
    "Big appointments, emphatic wins, marquee signings, and trophies trigger full-screen Breaking News alerts. Visit Hub → Press to read 4 distinct newspapers with transfer strips and export/share any front page as a PNG.",
  ],
  [
    "Squad, Transfers & Club Building",
    "Rotate tired players, scout and negotiate transfers while the window is open, run Monday training, promote youth prospects, and upgrade your stadium, academy, and staff.",
  ],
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
        className="-ml-2 flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-sm font-bold text-[var(--muted)] hover:text-[var(--foreground)]"
      >
        <ChevronIcon size={16} className="rotate-180" />
        Back to the game
      </button>
      <h1 className="display mt-3 text-4xl sm:text-5xl">HOW TO PLAY</h1>

      <ol className="mt-6 space-y-3">
        {HOW_TO_PLAY.map(([title, body], i) => (
          <li key={title} className="flex gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
            <span className="display flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FACC15] text-xl leading-none text-[#091326]">
              {i + 1}
            </span>
            <div>
              <h2 className="display text-lg leading-snug">{title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-7 flex flex-wrap gap-2.5">
        {career && !career.liveMatch && (
          <Button kind="primary" onClick={replayTutorial}>
            Play the first-week guide again
          </Button>
        )}
        <Button kind="secondary" onClick={resetScreenTips}>
          Show screen tips again
        </Button>
      </div>

      <h2 className="display mt-12 text-2xl">FOOTBALL WORDS</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Tap any dotted word in the game for the same explanation.</p>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search for a word"
        aria-label="Search for a word"
        className="mt-4 min-h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-base font-medium"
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
