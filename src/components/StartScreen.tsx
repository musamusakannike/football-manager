"use client";

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Club } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { clubColors } from "@/ui/color";
import { formatDate } from "@/ui/readings";
import { StadiumBackdropImage } from "./assets/ModularArt";
import { ClubKit } from "./assets/ProceduralAssets";
import { ConfirmDialog } from "./ConfirmDialog";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Crest } from "./ui/Crest";
import { ArrowRightIcon, ChevronIcon, MenuIcon } from "./ui/Icons";

type Step = "welcome" | "league" | "club" | "sign";

/** What taking this club feels like, from its place in the league's pecking order. */
function difficulty(rank: number, total: number): { level: string; detail: string } {
  const share = total > 1 ? rank / (total - 1) : 0;
  if (share <= 0.2) return { level: "Easier", detail: "A strong squad and a big budget. The board expects trophies." };
  if (share <= 0.55) return { level: "Medium", detail: "A good squad with room to grow. The board wants a top-half finish." };
  if (share <= 0.8) return { level: "Hard", detail: "A small budget and a season-long scrap. The board will be patient." };
  return { level: "Very hard", detail: "One of the weakest squads. Staying up would be a triumph." };
}

const ROW = "flex min-h-[64px] w-full items-center gap-3 !rounded-none px-4 py-3 text-left -outline-offset-2 hover:bg-[var(--surface-2)] sm:px-5";

/** One question at a time: which league, which club, what is your name. */
export function StartScreen({ onMenu }: { onMenu: () => void }) {
  const db = useGameStore((s) => s.baseDatabase);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const startNewCareer = useGameStore((s) => s.startNewCareer);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const importCareerJson = useGameStore((s) => s.importCareerJson);

  const [step, setStep] = useState<Step>("welcome");
  const [leagueId, setLeagueId] = useState("");
  const [club, setClub] = useState<Club | null>(null);
  const [managerName, setManagerName] = useState("");
  const [fogOfWar, setFogOfWar] = useState(false);
  const [includeSecondTiers, setIncludeSecondTiers] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const leagues = useMemo(() => [...(db?.leagues.values() ?? [])], [db]);
  const clubsOf = useMemo(() => {
    const all = [...(db?.clubs.values() ?? [])].sort((a, b) => b.reputation - a.reputation);
    return (id: string) => all.filter((c) => c.leagueId === id);
  }, [db]);
  const faces = useMemo(() => leagues.flatMap((l) => clubsOf(l.id).slice(0, 2)).slice(0, 20), [leagues, clubsOf]);

  const league = leagues.find((l) => l.id === leagueId);
  const clubs = clubsOf(leagueId);

  const open = (next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const res = await importCareerJson(await file.text());
    if (!res.ok) setImportError(res.error ?? "That file could not be read as a saved career.");
    e.target.value = "";
  };

  const question = (n: number, title: string, back: Step, body: ReactNode) => (
    <div className="animate-broadcast-in mx-auto max-w-2xl" key={title}>
      <button type="button" onClick={() => open(back)} className="-ml-2 flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-sm font-bold text-[#94A8C7] hover:text-white">
        <ChevronIcon size={16} className="rotate-180" />
        Back
      </button>
      <p className="mt-3 text-xs font-extrabold uppercase tracking-widest text-[#FACC15]">Step {n} of 3</p>
      <h1 className="display mb-5 mt-1 text-4xl text-white sm:text-5xl">{title}</h1>
      {body}
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#071021]">
      <StadiumBackdropImage variant="night" priority />

      <header className="relative z-10 mx-auto flex h-16 max-w-5xl items-center justify-between px-4 text-white sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="display rounded-lg bg-[#FACC15] px-2.5 py-1 text-base text-[#091326] shadow">
            TFM
          </span>
          <p className="display text-2xl tracking-wider text-white">TOUCHLINE</p>
        </div>
        <button
          type="button"
          onClick={onMenu}
          aria-label="Menu"
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F1D36]/80 text-white hover:bg-[#162849] hover:text-[#FACC15]"
        >
          <MenuIcon size={22} />
        </button>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-16 pt-4 sm:px-6 sm:pt-10">
        {step === "welcome" && (
          <div className="animate-broadcast-in grid items-center gap-10 lg:min-h-[calc(100vh-12rem)] lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#345388] bg-[#0F1D36]/90 px-3.5 py-1 text-xs font-extrabold uppercase tracking-widest text-[#FACC15]">
                SEASON 2026/27 · TOUCHLINE EDITION
              </span>
              <h1 className="display mt-4 text-5xl leading-[0.96] text-white sm:text-7xl">
                YOUR CLUB. <span className="text-[#FACC15]">YOUR DECISIONS.</span>
              </h1>
              <p className="mt-4 max-w-md text-base leading-relaxed text-[#CBD5E1]">
                Build your visual tactics, dominate the back pages, and lead your club to silverware across every competition.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                {saveSlots[0] && (
                  <Button kind="primary" onClick={() => loadCareer(saveSlots[0].slotId)} className="min-h-[54px] w-full px-7 text-lg sm:w-auto">
                    Continue with {saveSlots[0].clubName}
                    <ArrowRightIcon size={18} />
                  </Button>
                )}
                <Button
                  kind={saveSlots[0] ? "secondary" : "primary"}
                  onClick={() => open("league")}
                  className="min-h-[54px] w-full px-7 text-lg sm:w-auto"
                >
                  New career
                  {!saveSlots[0] && <ArrowRightIcon size={18} />}
                </Button>
              </div>
              <input ref={fileInputRef} type="file" accept=".json,.txt" onChange={handleImportFile} className="hidden" aria-label="Backup file" />
              <Button kind="quiet" onClick={() => fileInputRef.current?.click()} className="mt-3 !px-0 font-semibold text-[#94A8C7] hover:text-[#FACC15]">
                Load a backup file
              </Button>
              {importError && <p role="alert" className="mt-2 text-sm font-semibold text-[#F87171]">{importError}</p>}
            </div>

            {saveSlots.length > 0 ? (
              <Panel className="overflow-hidden border-[#345388] bg-[var(--surface)]/95 backdrop-blur-md">
                <h2 className="display px-4 pb-2 pt-4 text-xl sm:px-5">YOUR CAREERS</h2>
                <ul className="max-h-[420px] divide-y divide-[var(--border)] overflow-y-auto">
                  {saveSlots.map((slot) => (
                    <li key={slot.slotId} className="flex items-center gap-1 pr-2">
                      <button type="button" onClick={() => loadCareer(slot.slotId)} className={ROW}>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold">{slot.saveName}</span>
                          <span className="block text-xs text-[var(--muted)]">{formatDate(slot.currentDate, true)}</span>
                        </span>
                      </button>
                      <Button kind="ghost" onClick={() => setDeleteTarget(slot.slotId)} className="min-h-[38px] px-3 text-xs text-[var(--danger)]" aria-label={`Delete ${slot.saveName}`}>
                        Delete
                      </Button>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : (
              <div aria-hidden="true" className="hidden rounded-3xl border border-[#21375E] bg-[#0B162C]/75 p-7 backdrop-blur-sm lg:grid lg:grid-cols-5 lg:place-items-center lg:gap-6">
                {faces.map((c) => (
                  <Crest key={c.id} club={c} size={62} />
                ))}
              </div>
            )}
          </div>
        )}

        {step === "league" &&
          question(
            1,
            "Where do you want to manage?",
            "welcome",
            <Panel className="overflow-hidden">
              <ul className="divide-y divide-[var(--border)]">
                {leagues.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setLeagueId(l.id);
                        open("club");
                      }}
                      className={ROW}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold">{l.name}</span>
                        <span className="block text-xs text-[var(--muted)]">{db?.nations.get(l.nationId)?.name}</span>
                      </span>
                      <span className="hidden gap-1.5 sm:flex">
                        {clubsOf(l.id).slice(0, 4).map((c) => (
                          <Crest key={c.id} club={c} size={28} />
                        ))}
                      </span>
                      <ChevronIcon size={18} className="text-[var(--muted)]" />
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>,
          )}

        {step === "club" &&
          question(
            2,
            "Which club will you take?",
            "league",
            <>
              <p className="-mt-3 mb-4 text-sm text-[var(--muted)]">{league?.name}, strongest clubs first.</p>
              <Panel className="overflow-hidden">
                <ul className="divide-y divide-[var(--border)]">
                  {clubs.map((c, i) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setClub(c);
                          open("sign");
                        }}
                        className={ROW}
                      >
                        <Crest club={c} size={40} />
                        <span className="min-w-0 flex-1 text-base font-semibold leading-tight">{c.name}</span>
                        <span className="text-sm text-[var(--muted)]">{difficulty(i, clubs.length).level}</span>
                        <ChevronIcon size={18} className="text-[var(--muted)]" />
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>
            </>,
          )}

        {step === "sign" &&
          club &&
          question(
            3,
            "Sign the contract",
            "club",
            <form
              style={{ "--club": clubColors(club.colors).bg, "--club-ink": clubColors(club.colors).ink } as CSSProperties}
              onSubmit={(e) => {
                e.preventDefault();
                startNewCareer(managerName.trim() || "The Gaffer", club.id, {
                  fogOfWar,
                  includeSecondTiers,
                });
              }}
              className="overflow-hidden rounded-2xl bg-[var(--surface)]"
            >
              <div className="flex items-center justify-between gap-4 bg-[var(--club)] p-5 text-[var(--club-ink)] sm:p-7">
                <div className="min-w-0">
                  <h2 className="display text-2xl sm:text-4xl">{club.name}</h2>
                  <p className="mt-2 text-sm">
                    {club.stadium.name}, {club.stadium.capacity.toLocaleString("en")} seats
                  </p>
                </div>
                <Crest club={club} size={88} />
              </div>
              <div className="p-5 sm:p-7">
                <div className="flex items-center justify-between gap-4">
                  <p className="max-w-prose text-sm leading-relaxed">
                    <strong>{difficulty(clubs.indexOf(club), clubs.length).level}.</strong>{" "}
                    <span className="text-[var(--muted)]">{difficulty(clubs.indexOf(club), clubs.length).detail}</span>
                  </p>
                  <span className="flex shrink-0">
                    <ClubKit clubId={club.id} primary={club.colors.primary} secondary={club.colors.secondary} variant="home" size={52} />
                    <ClubKit clubId={club.id} primary={club.colors.primary} secondary={club.colors.secondary} variant="away" size={52} />
                  </span>
                </div>
                <label htmlFor="manager-name" className="mt-6 block text-sm font-semibold">
                  Your name
                </label>
                <input
                  id="manager-name"
                  autoFocus
                  autoComplete="name"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="The Gaffer"
                  className="mt-1.5 min-h-[52px] w-full bg-[var(--surface-2)] px-4 text-base"
                />

                <div className="mt-4 space-y-2 rounded-lg bg-[var(--surface-2)] p-3 text-sm">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={fogOfWar}
                      onChange={(e) => setFogOfWar(e.target.checked)}
                      className="h-4 w-4 accent-[var(--foreground)]"
                    />
                    <span>
                      <strong>Fog-of-War Scouting</strong>{" "}
                      <span className="text-xs text-[var(--muted)]">(hide opponent attributes until scouted)</span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={includeSecondTiers}
                      onChange={(e) => setIncludeSecondTiers(e.target.checked)}
                      className="h-4 w-4 accent-[var(--foreground)]"
                    />
                    <span>
                      <strong>Include 2nd-Tier Divisions</strong>{" "}
                      <span className="text-xs text-[var(--muted)]">(promotion/relegation pyramid &amp; playoffs)</span>
                    </span>
                  </label>
                </div>

                <Button kind="primary" type="submit" className="mt-4 min-h-[54px] w-full text-base">
                  Start at {club.name}
                </Button>
                <p className="mt-3 text-sm text-[var(--muted)]">Your first week is guided, and the game saves itself.</p>
              </div>
            </form>,
          )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this career?"
        message="It is removed from this browser for good. To keep a copy, open it and download a backup first."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteTarget) deleteCareer(deleteTarget);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
