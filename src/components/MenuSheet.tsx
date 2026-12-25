"use client";

import type { ReactNode } from "react";
import { useGameStore } from "@/store/gameStore";
import { ChevronIcon, DatabaseIcon, HelpIcon, MoonIcon, SaveIcon, SoundOffIcon, SoundOnIcon, SunIcon } from "./ui/Icons";
import { Sheet } from "./ui/Sheet";

/** Everything that is about the game rather than the club. */
export function MenuSheet({ onClose }: { onClose: () => void }) {
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const setShowHelp = useGameStore((s) => s.setShowHelp);
  const setShowSaves = useGameStore((s) => s.setShowSaves);
  const setShowDbEditor = useGameStore((s) => s.setShowDbEditor);
  const inMatch = useGameStore((s) => Boolean(s.career?.liveMatch));
  const hasCareer = useGameStore((s) => s.career !== null);

  const then = (run: () => void) => () => {
    onClose();
    run();
  };
  const row = (icon: ReactNode, label: string, state: string | null, onClick: () => void) => (
    <li key={label}>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-[54px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold transition-colors hover:bg-[var(--surface-2)]"
      >
        <span className="text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#2563EB]">{icon}</span>
        <span className="flex-1">{label}</span>
        {state ? (
          <span className="display rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-xs tracking-wider text-[var(--foreground)]">
            {state}
          </span>
        ) : (
          <ChevronIcon size={16} className="text-[var(--muted)]" />
        )}
      </button>
    </li>
  );

  return (
    <Sheet title="Menu" onClose={onClose} width="sm:max-w-sm">
      <ul className="-mx-2 space-y-1">
        {row(<HelpIcon size={20} />, "How to play", null, then(() => setShowHelp(true)))}
        {hasCareer && row(<SaveIcon size={20} />, "Saves and exit", null, then(() => setShowSaves(true)))}
        {row(soundEnabled ? <SoundOnIcon size={20} /> : <SoundOffIcon size={20} />, "Match sound", soundEnabled ? "ON" : "OFF", toggleSound)}
        {row(theme === "dark" ? <MoonIcon size={20} /> : <SunIcon size={20} />, "Appearance", theme === "dark" ? "DARK NAVY" : "DAYLIGHT", toggleTheme)}
        {!inMatch && row(<DatabaseIcon size={20} />, "Edit clubs and players", null, then(() => setShowDbEditor(true)))}
      </ul>
    </Sheet>
  );
}
