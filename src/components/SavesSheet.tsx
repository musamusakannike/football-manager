"use client";

import { useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import { ConfirmDialog } from "./ConfirmDialog";
import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";

/** Saving, backups, and the way out. */
export function SavesSheet() {
  const career = useGameStore((s) => s.career);
  const activeSlotId = useGameStore((s) => s.activeSlotId);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const saveCareer = useGameStore((s) => s.saveCareer);
  const loadCareer = useGameStore((s) => s.loadCareer);
  const deleteCareer = useGameStore((s) => s.deleteCareer);
  const exportActiveCareerJson = useGameStore((s) => s.exportActiveCareerJson);
  const importCareerJson = useGameStore((s) => s.importCareerJson);
  const exitToMenu = useGameStore((s) => s.exitToMenu);
  const setShowSaves = useGameStore((s) => s.setShowSaves);

  const [saveName, setSaveName] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!career) return null;

  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);

  // A copy, so there is something to go back to. The career itself is saved as you play.
  const handleSaveCopy = async () => {
    const slotId = `career_${Date.now()}`;
    const label = saveName.trim() || `${userClub?.name ?? "Career"}, ${formatDate(career.currentDate, true)}`;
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
    <Sheet title="Saves and exit" onClose={() => setShowSaves(false)} width="sm:max-w-lg">
      <p className="-mt-2 text-sm leading-relaxed text-[var(--muted)]">
        Your career saves itself in this browser, even in the middle of a match.
      </p>
      <Button kind="primary" onClick={exitToMenu} className="mt-4 min-h-[52px] w-full">
        Leave to the main menu
      </Button>

      <h3 className="mt-7 text-sm font-bold">Backup file</h3>
      <p className="mt-0.5 text-xs text-[var(--muted)]">To keep a copy, or move to another device.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button onClick={handleExport}>Download</Button>
        <Button onClick={() => fileInputRef.current?.click()}>Load a file</Button>
        <input ref={fileInputRef} type="file" accept=".json,.txt" onChange={handleImport} className="hidden" aria-label="Backup file" />
      </div>
      {importError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{importError}</p>}

      <h3 className="mt-7 text-sm font-bold">Your careers</h3>
      <ul className="mt-1 divide-y divide-[var(--border)]">
        {saveSlots.map((slot) => {
          const playing = slot.slotId === activeSlotId;
          return (
            <li key={slot.slotId} className="flex items-center justify-between gap-2 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{slot.saveName}</span>
                <span className="block text-xs text-[var(--muted)]">
                  {formatDate(slot.currentDate, true)}
                  {playing && ", playing now"}
                </span>
              </span>
              {!playing && (
                <span className="flex shrink-0 gap-1.5">
                  <Button
                    onClick={() => {
                      setShowSaves(false);
                      loadCareer(slot.slotId);
                    }}
                  >
                    Open
                  </Button>
                  <Button kind="danger" onClick={() => setDeleteTarget(slot.slotId)}>
                    Delete
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          handleSaveCopy();
        }}
      >
        <input
          type="text"
          value={saveName}
          onChange={(e) => setSaveName(e.target.value)}
          placeholder="Name for a copy"
          aria-label="Name for a copy"
          className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-sm font-semibold"
        />
        <Button type="submit">Save a copy</Button>
      </form>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this career?"
        message="It is removed from this browser for good."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteTarget) deleteCareer(deleteTarget);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </Sheet>
  );
}
