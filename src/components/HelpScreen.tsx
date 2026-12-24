"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";
import { useGameStore } from "@/store/gameStore";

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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              ← Back
            </button>
            <h1 className="text-base font-bold">Help & Manager Guide</h1>
          </div>

          <div className="flex flex-wrap gap-2">
            {career && (
              <button
                type="button"
                onClick={replayTutorial}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Replay Guided First Week
              </button>
            )}
            <button
              type="button"
              onClick={resetScreenTips}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Reset Screen Tips
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        {/* Quick Start Guide */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="text-base font-bold">How to Play Touchline Manager</h2>
          <div className="mt-3 grid gap-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950/60">
              <p className="font-bold text-slate-900 dark:text-white">1. Calendar & Matchdays</p>
              <p className="mt-1">
                Press <strong>Continue</strong> on Home to advance day by day. On matchdays, step
                through live commentary (+1 or +15 min), adjust your mentality, and make up to 5
                substitutions.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950/60">
              <p className="font-bold text-slate-900 dark:text-white">2. Squad, Tactics & Training</p>
              <p className="mt-1">
                Use <strong>Pick Best XI</strong> or swap players manually. Training runs every
                Monday to develop players under 28, and academy prospects can be promoted anytime.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950/60">
              <p className="font-bold text-slate-900 dark:text-white">3. Transfers & Contracts</p>
              <p className="mt-1">
                Transfer windows open in <strong>July–August</strong> and <strong>January</strong>{" "}
                (free agents can sign anytime). Scout targets, manage your shortlist, and renew key
                contracts from player profiles.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950/60">
              <p className="font-bold text-slate-900 dark:text-white">4. Finances, Cups & Mods</p>
              <p className="mt-1">
                Balance wages with sponsors and matchday income, upgrade facilities, compete in
                Domestic &amp; Continental cups, and use the <strong>Database Editor</strong> to
                import or export custom databases and patches.
              </p>
            </div>
          </div>
        </section>

        {/* Searchable Plain-Language Glossary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Plain-Language Glossary</h2>
              <p className="text-xs text-slate-500">
                Anywhere you see a dotted term with <code>?</code>, tap it for an instant explanation.
              </p>
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter terms..."
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            {entries.map((entry) => (
              <div
                key={entry.term}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <dt className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {entry.term}
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {entry.explanation}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  );
}
