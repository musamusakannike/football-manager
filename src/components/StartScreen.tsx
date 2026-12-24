"use client";

import { useMemo, useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { ClubCrest, ClubKit, StadiumBackdrop } from "./assets/ProceduralAssets";
import { ArrowRightIcon, DatabaseIcon, HelpIcon, MoonIcon, SunIcon } from "./ui/Icons";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";

/** What taking this club feels like, from its place in the league's pecking order. */
function difficulty(rank: number, total: number): string {
  const share = total > 1 ? rank / (total - 1) : 0;
  if (share <= 0.2) return "Easier start: strong squad, big budget. The board expects trophies.";
  if (share <= 0.55) return "Medium: a good squad with room to grow. The board wants a top-half finish.";
  if (share <= 0.8) return "Hard: a small budget and a season-long scrap. Patience from the board.";
  return "Very hard: one of the weakest squads. Survival would be a triumph.";
}

export function StartScreen() {
  const baseDatabase = useGameStore((s) => s.baseDatabase);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const startNewCareer = useGameStore((s) => s.startNewCareer);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const importCareerJson = useGameStore((s) => s.importCareerJson);
  const setShowDbEditor = useGameStore((s) => s.setShowDbEditor);
  const setShowHelp = useGameStore((s) => s.setShowHelp);
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);

  const leagues = useMemo(
    () => (baseDatabase ? Array.from(baseDatabase.leagues.values()) : []),
    [baseDatabase],
  );

  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(() => leagues[0]?.id ?? "");
  const effectiveLeagueId = selectedLeagueId || leagues[0]?.id || "";

  const clubsInLeague = useMemo(() => {
    if (!baseDatabase || !effectiveLeagueId) return [];
    return Array.from(baseDatabase.clubs.values())
      .filter((c) => c.leagueId === effectiveLeagueId)
      .sort((a, b) => b.reputation - a.reputation);
  }, [baseDatabase, effectiveLeagueId]);

  const [selectedClubId, setSelectedClubId] = useState<string>("");
  const effectiveClubId = clubsInLeague.some((c) => c.id === selectedClubId)
    ? selectedClubId
    : (clubsInLeague[0]?.id ?? "");

  const [managerName, setManagerName] = useState("Alex Morgan");
  const [importError, setImportError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedClub = clubsInLeague.find((c) => c.id === effectiveClubId);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const res = await importCareerJson(text);
    if (!res.ok) {
      setImportError(res.error ?? "Could not import save file.");
    }
    e.target.value = "";
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="h-1 w-full bg-[var(--accent)]" />

      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border border-[var(--accent)] bg-[var(--surface-2)] text-xs font-black text-[var(--accent)]">
              TM
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight sm:text-base">
                Touchline Football Manager
              </h1>
              <p className="text-[11px] text-[var(--muted)]">
                {leagues.length} leagues, {baseDatabase?.clubs.size ?? 0} clubs,{" "}
                {baseDatabase?.players.size.toLocaleString() ?? 0} players
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowDbEditor(true)}
              className="flex min-h-[44px] items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
            >
              <DatabaseIcon size={14} />
              <span className="hidden sm:inline">DB Editor</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              aria-label="Help and Glossary"
              className="flex min-h-[44px] items-center gap-1.5 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
            >
              <HelpIcon size={14} />
              <span className="hidden sm:inline">Help</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]"
            >
              {theme === "dark" ? <SunIcon size={15} /> : <MoonIcon size={15} />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-5 px-3 py-5 sm:px-4 lg:grid-cols-12">
        {/* New Career Control Room */}
        <Panel
          className="lg:col-span-7"
          accentColor={selectedClub?.colors.primary ?? "var(--accent)"}
        >
          <SectionBar
            title="Take charge of a club"
            subtitle="Pick a club and you are in charge within seconds. The first week is guided."
          />

          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manager-name"
                  className="block text-xs font-semibold text-[var(--muted)]"
                >
                  Your name
                </label>
                <input
                  id="manager-name"
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="Enter your name"
                  className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm font-semibold focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="league-select"
                  className="block text-xs font-semibold text-[var(--muted)]"
                >
                  League
                </label>
                <select
                  id="league-select"
                  value={effectiveLeagueId}
                  onChange={(e) => {
                    setSelectedLeagueId(e.target.value);
                    setSelectedClubId("");
                  }}
                  className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm font-semibold focus:border-[var(--accent)] focus:outline-none"
                >
                  {leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selected Club Broadcast Preview */}
            {selectedClub && (
              <div className="border border-[var(--border)] bg-[var(--surface-2)]">
                <StadiumBackdrop
                  stadiumName={selectedClub.stadium.name}
                  capacity={selectedClub.stadium.capacity}
                  primary={selectedClub.colors.primary}
                  weather="clear"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <ClubCrest
                      clubId={selectedClub.id}
                      shortName={selectedClub.shortName}
                      primary={selectedClub.colors.primary}
                      secondary={selectedClub.colors.secondary}
                      reputation={selectedClub.reputation}
                      size={48}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-base font-extrabold">{selectedClub.name}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {difficulty(clubsInLeague.indexOf(selectedClub), clubsInLeague.length)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <ClubKit
                      clubId={selectedClub.id}
                      primary={selectedClub.colors.primary}
                      secondary={selectedClub.colors.secondary}
                      variant="home"
                      size={42}
                    />
                    <ClubKit
                      clubId={selectedClub.id}
                      primary={selectedClub.colors.primary}
                      secondary={selectedClub.colors.secondary}
                      variant="away"
                      size={42}
                    />
                    <button
                      type="button"
                      onClick={() => startNewCareer(managerName, selectedClub.id)}
                      className="flex min-h-[46px] items-center gap-1.5 bg-[var(--accent)] px-5 text-xs font-extrabold text-[var(--accent-contrast)] transition hover:brightness-110"
                    >
                      <span>Start career</span>
                      <ArrowRightIcon size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Club Selector Grid */}
            <div>
              <p className="text-xs font-semibold text-[var(--muted)]">
                Choose from {clubsInLeague.length} clubs, strongest first
              </p>
              <div className="mt-1.5 grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {clubsInLeague.map((club) => {
                  const active = club.id === effectiveClubId;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => setSelectedClubId(club.id)}
                      className={`flex min-h-[52px] items-center gap-2.5 border px-2.5 py-2 text-left transition ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)]/10"
                          : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <ClubCrest
                        clubId={club.id}
                        shortName={club.shortName}
                        primary={club.colors.primary}
                        secondary={club.colors.secondary}
                        reputation={club.reputation}
                        size={32}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold">{club.name}</span>
                        <span className="block truncate text-[11px] text-[var(--muted)]">
                          {club.stadium.name}, {club.stadium.capacity.toLocaleString()} seats
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Panel>

        {/* Saved Careers */}
        <Panel className={`self-start lg:col-span-5 ${saveSlots.length > 0 ? "max-lg:order-first" : ""}`}>
          <SectionBar
            title={saveSlots.length > 0 ? "Continue a career" : "Saved careers"}
            right={
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.txt"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
                >
                  Load a backup
                </button>
              </>
            }
          />

          <div className="p-4">
            {importError && (
              <p className="mb-3 border-l-2 border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
                {importError}
              </p>
            )}

            {saveSlots.length === 0 ? (
              <div className="border border-dashed border-[var(--border)] p-6 text-center">
                <p className="text-sm font-bold">No saved careers yet</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Start one here. It saves itself as you play.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                {saveSlots.map((slot) => (
                  <li key={slot.slotId} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{slot.saveName}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {slot.clubName}, {formatDate(slot.currentDate, true)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadCareer(slot.slotId)}
                        className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)]"
                      >
                        Continue
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(slot.slotId)}
                        className="min-h-[44px] border border-[var(--danger)]/50 px-3 text-xs font-bold text-[var(--danger)] hover:bg-[var(--danger)]/10"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Saved Career?"
        message="This permanently removes the save from this browser. Export it first if you want a backup."
        confirmLabel="Delete Save"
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
