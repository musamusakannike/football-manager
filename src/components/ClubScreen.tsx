"use client";

import { useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { ConfirmDialog } from "./ConfirmDialog";

export function ClubScreen() {
  const career = useGameStore((s) => s.career);
  const activeSlotId = useGameStore((s) => s.activeSlotId);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const saveCareer = useGameStore((s) => s.saveCareer);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const exportActiveCareerJson = useGameStore((s) => s.exportActiveCareerJson);
  const importCareerJson = useGameStore((s) => s.importCareerJson);
  const exitToMenu = useGameStore((s) => s.exitToMenu);
  const setShowDbEditor = useGameStore((s) => s.setShowDbEditor);
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);

  const [saveName, setSaveName] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!career) return null;

  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);
  const userLeague = career.database.leagues.find((l) => l.id === career.userLeagueId);

  const handleSaveNew = async () => {
    const slotId = activeSlotId ?? `career_${Date.now()}`;
    const label = saveName.trim() || `${userClub?.name ?? "Career"} — ${career.currentDate}`;
    await saveCareer(slotId, label);
    setSaveName("");
  };

  const handleExport = () => {
    const json = exportActiveCareerJson();
    if (!json) return;
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `touchline-${userClub?.shortName.toLowerCase() ?? "career"}-${career.currentDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const res = await importCareerJson(text);
    if (!res.ok) setImportError(res.error ?? "Import failed.");
    e.target.value = "";
  };

  return (
    <div className="space-y-5">
      {/* Club Info Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {userClub && (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-xl text-sm font-bold shadow-sm"
                style={{
                  backgroundColor: userClub.colors.primary,
                  color: userClub.colors.secondary,
                }}
              >
                {userClub.shortName}
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold">{userClub?.name}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {userLeague?.name} · {userClub?.stadium.name} (
                {userClub?.stadium.capacity.toLocaleString()} seats) · Rep {userClub?.reputation}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Manager: <span className="font-medium text-slate-700 dark:text-slate-200">{career.managerName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowDbEditor(true)}
              className="rounded-xl border border-emerald-500/40 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              Database Editor
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Switch to {theme === "dark" ? "Light" : "Dark"} Theme
            </button>
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="rounded-xl border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              Exit to Main Menu
            </button>
          </div>
        </div>
      </section>

      {/* Save / Export / Import */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-base font-bold">Saves & Backups (IndexedDB)</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Your career auto-saves locally in IndexedDB. Save a named snapshot or export a portable JSON backup anytime.
        </p>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder={`${userClub?.name ?? "Career"} — ${career.currentDate}`}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={handleSaveNew}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Save Now
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Export JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.txt"
            onChange={handleImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Import JSON
          </button>
        </div>

        {importError && (
          <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {importError}
          </p>
        )}

        {saveSlots.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {saveSlots.map((slot) => (
              <li
                key={slot.slotId}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {slot.saveName}
                    {slot.slotId === activeSlotId && (
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        Active
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {slot.clubName} · {slot.currentDate} · v{slot.saveSchemaVersion}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => loadCareer(slot.slotId)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(slot.slotId)}
                    className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmExit}
        title="Return to Main Menu?"
        message="Make sure you have saved your progress before leaving this career."
        confirmLabel="Exit to Menu"
        onConfirm={() => {
          setConfirmExit(false);
          exitToMenu();
        }}
        onCancel={() => setConfirmExit(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Save Slot?"
        message="This permanently deletes this save from browser storage."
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
