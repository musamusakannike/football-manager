"use client";

import { useMemo, useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { ConfirmDialog } from "./ConfirmDialog";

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
  const effectiveClubId =
    clubsInLeague.some((c) => c.id === selectedClubId)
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
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-sm">
              TM
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">Touchline Manager</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                10 Leagues · {baseDatabase?.clubs.size ?? 0} Clubs ·{" "}
                {baseDatabase?.players.size.toLocaleString() ?? 0} Players
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDbEditor(true)}
              className="rounded-lg border border-emerald-500/40 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
            >
              Database Editor
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Help
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? "Light Theme" : "Dark Theme"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-12">
        {/* New Career Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-7">
          <h2 className="text-lg font-bold">Start a New Career</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pick your name, league, and club to take charge for the 2026/27 season.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="manager-name"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
              >
                Manager Name
              </label>
              <input
                id="manager-name"
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                placeholder="Enter your name"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="league-select"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
              >
                Competition ({leagues.length} leagues)
              </label>
              <select
                id="league-select"
                value={effectiveLeagueId}
                onChange={(e) => {
                  setSelectedLeagueId(e.target.value);
                  setSelectedClubId("");
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} (Rep {l.reputation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Choose Your Club ({clubsInLeague.length})
              </span>
              <div className="mt-2 grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {clubsInLeague.map((club) => {
                  const active = club.id === effectiveClubId;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => setSelectedClubId(club.id)}
                      className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                        active
                          ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500 dark:bg-emerald-950/40"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold shadow-xs"
                        style={{
                          backgroundColor: club.colors.primary,
                          color: club.colors.secondary,
                        }}
                      >
                        {club.shortName}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {club.name}
                        </span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          Rep {club.reputation} · {club.stadium.name}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedClub && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 px-4 py-3 dark:bg-slate-800/70">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Selected Club</p>
                  <p className="text-sm font-bold">{selectedClub.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedClub.stadium.name} ({selectedClub.stadium.capacity.toLocaleString()} seats)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startNewCareer(managerName, selectedClub.id)}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.99]"
                >
                  Start Career
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Saved Careers & Import */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Saved Careers</h2>
            <div>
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
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Import Save
              </button>
            </div>
          </div>

          {importError && (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {importError}
            </p>
          )}

          {saveSlots.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                No saved careers yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Start a new career on the left or import an exported save file.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {saveSlots.map((slot) => (
                <li
                  key={slot.slotId}
                  className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{slot.saveName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {slot.clubName} · {slot.currentDate} · Season {slot.season}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadCareer(slot.slotId)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(slot.slotId)}
                        className="rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Saved Career?"
        message="This permanently removes the save from your browser's IndexedDB storage. Export it first if you want a backup."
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
