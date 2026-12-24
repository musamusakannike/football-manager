"use client";

import { useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { ClubCrest, ClubKit } from "./assets/ProceduralAssets";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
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
    <div className="space-y-4">
      {/* Club Identity */}
      <Panel accentColor={userClub?.colors.primary}>
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3.5">
            {userClub && (
              <ClubCrest
                clubId={userClub.id}
                shortName={userClub.shortName}
                primary={userClub.colors.primary}
                secondary={userClub.colors.secondary}
                reputation={userClub.reputation}
                size={52}
              />
            )}
            <div>
              <h2 className="text-lg font-black">{userClub?.name}</h2>
              <p className="font-mono text-[11px] text-[var(--muted)]">
                {userLeague?.name} · {userClub?.stadium.name} ({userClub?.stadium.capacity.toLocaleString()}) · REP{" "}
                {userClub?.reputation}
              </p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                Manager: <strong className="text-[var(--foreground)]">{career.managerName}</strong>
              </p>
            </div>
          </div>

          {userClub && (
            <div className="flex items-center gap-2">
              <ClubKit clubId={userClub.id} primary={userClub.colors.primary} secondary={userClub.colors.secondary} variant="home" size={44} />
              <ClubKit clubId={userClub.id} primary={userClub.colors.primary} secondary={userClub.colors.secondary} variant="away" size={44} />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowDbEditor(true)}
              className="min-h-[44px] border border-[var(--accent)]/60 bg-[var(--accent)]/10 px-3.5 text-xs font-bold text-[var(--accent)]"
            >
              Database Editor
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold"
            >
              {theme === "dark" ? "Light Theme" : "Dark Theme"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="min-h-[44px] border border-rose-500/50 px-3.5 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
            >
              Exit to Menu
            </button>
          </div>
        </div>
      </Panel>

      {/* Saves & Backups */}
      <Panel>
        <SectionBar
          eyebrow="Save Management"
          title="Saves & Portable Backups (v2 Schema)"
          subtitle="Careers and in-progress matches auto-save in IndexedDB. Old v1 saves migrate automatically."
        />
        <div className="space-y-4 p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder={`${userClub?.name ?? "Career"} — ${career.currentDate}`}
              className="min-h-[44px] flex-1 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
            />
            <button
              type="button"
              onClick={handleSaveNew}
              className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold uppercase text-[var(--accent-contrast)]"
            >
              Save Now
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold"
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
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold"
            >
              Import JSON
            </button>
          </div>

          {importError && (
            <p className="border-l-2 border-rose-500 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {importError}
            </p>
          )}

          {saveSlots.length > 0 && (
            <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
              {saveSlots.map((slot) => (
                <li
                  key={slot.slotId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {slot.saveName}
                      {slot.slotId === activeSlotId && (
                        <span className="ml-2 bg-[var(--accent)]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent)]">
                          ACTIVE
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--muted)]">
                      {slot.clubName} · {slot.currentDate} · v{slot.saveSchemaVersion}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => loadCareer(slot.slotId)}
                      className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(slot.slotId)}
                      className="min-h-[44px] border border-rose-500/50 px-3 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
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

      <ConfirmDialog
        open={confirmExit}
        title="Return to Main Menu?"
        message="Make sure your latest changes are saved before leaving this career."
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
        message="This permanently removes this save from browser IndexedDB storage."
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
