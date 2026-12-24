"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";
import { useGameStore } from "@/store/gameStore";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";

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
            <h1 className="text-sm font-extrabold uppercase tracking-wider sm:text-base">
              Manager Guide & Glossary
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {career && (
              <button
                type="button"
                onClick={replayTutorial}
                className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold uppercase text-[var(--accent-contrast)]"
              >
                Replay First Week
              </button>
            )}
            <button
              type="button"
              onClick={resetScreenTips}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold"
            >
              Reset Tips
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <Panel>
          <SectionBar eyebrow="Manual" title="How to Manage in Touchline" />
          <div className="grid gap-3 p-4 text-xs leading-relaxed text-[var(--muted)] sm:grid-cols-2">
            <div className="border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <p className="font-mono text-[11px] font-bold uppercase text-[var(--accent)]">
                1. Matchday Broadcast & Touchline
              </p>
              <p className="mt-1">
                Review the pre-match scouting report and give a team talk before kick-off. Watch 2D
                highlights at 1x/2x/4x speed, replay goals, adjust pressing, line, tempo, width, and
                passing from the touchline (effects ramp in over 4 minutes), and use 5 subs across 3
                in-play windows (half-time is free).
              </p>
            </div>
            <div className="border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <p className="font-mono text-[11px] font-bold uppercase text-[var(--accent)]">
                2. Interactive Tactics Board & Training
              </p>
              <p className="mt-1">
                Drag and drop players directly onto pitch slots or tap any two players to swap. Set
                individual player instructions and Monday training plans to develop players under 28.
              </p>
            </div>
            <div className="border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <p className="font-mono text-[11px] font-bold uppercase text-[var(--accent)]">
                3. Transfers, Loans & Contracts
              </p>
              <p className="mt-1">
                Transfer windows open in July–August and January (free agents can sign anytime).
                Scout targets to narrow OVR/POT ranges and manage contracts from player profiles.
              </p>
            </div>
            <div className="border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
              <p className="font-mono text-[11px] font-bold uppercase text-[var(--accent)]">
                4. Persistence, Cups & Database Editor
              </p>
              <p className="mt-1">
                Careers and live matches in progress auto-save to IndexedDB so a browser refresh
                never loses a match. Export JSON backups or customize clubs/players in the Database
                Editor.
              </p>
            </div>
          </div>
        </Panel>

        <Panel>
          <SectionBar
            eyebrow="Reference"
            title="Plain-Language Glossary"
            subtitle="Tap any dotted term with ? anywhere in the game for an instant tooltip."
            right={
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter terms..."
                className="min-h-[44px] w-48 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs"
              />
            }
          />
          <dl className="grid gap-3 p-4 sm:grid-cols-2">
            {entries.map((entry) => (
              <div key={entry.term} className="border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                <dt className="font-mono text-xs font-extrabold text-[var(--accent)]">{entry.term}</dt>
                <dd className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{entry.explanation}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </main>
    </div>
  );
}
