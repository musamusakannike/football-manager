"use client";

import { useMemo, useRef, useState } from "react";
import {
  POSITIONS,
  createPlayerInDb,
  deletePlayerInDb,
  exportDatabase,
  exportPatchFile,
  loadDatabasesSafe,
  updateClubInDb,
  updateLeagueInDb,
  updatePlayerInDb,
  validateEditedDatabase,
  type DatabaseFile,
  type Position,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ConfirmDialog } from "./ConfirmDialog";

type EditorEntityTab = "leagues" | "clubs" | "players";

export function DatabaseEditorScreen() {
  const baseDatabase = useGameStore((s) => s.baseDatabase);
  const setShowDbEditor = useGameStore((s) => s.setShowDbEditor);
  const applyCustomDatabase = useGameStore((s) => s.applyCustomDatabase);
  const resetBaseDatabase = useGameStore((s) => s.resetBaseDatabase);
  const setToast = useGameStore((s) => s.setToast);

  const initialDb = useMemo(
    () => (baseDatabase ? exportDatabase(baseDatabase) : null),
    [baseDatabase],
  );

  const [workingDb, setWorkingDb] = useState<DatabaseFile | null>(initialDb);
  const [entityTab, setEntityTab] = useState<EditorEntityTab>("clubs");
  const [search, setSearch] = useState("");
  const [selectedLeagueId, setSelectedLeagueId] = useState("");
  const [selectedClubId, setSelectedClubId] = useState("");
  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeletePlayerId, setConfirmDeletePlayerId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validation = useMemo(
    () => (workingDb ? validateEditedDatabase(workingDb) : null),
    [workingDb],
  );

  if (!workingDb || !initialDb) return null;

  const q = search.trim().toLowerCase();
  const filteredLeagues = workingDb.leagues.filter(
    (l) => !q || l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q),
  );
  const filteredClubs = workingDb.clubs
    .filter(
      (c) =>
        (!selectedLeagueId || c.leagueId === selectedLeagueId) &&
        (!q || c.name.toLowerCase().includes(q) || c.shortName.toLowerCase().includes(q)),
    )
    .slice(0, 60);

  const clubsById = new Map(workingDb.clubs.map((c) => [c.id, c]));
  const filteredPlayers = workingDb.players
    .filter((p) => {
      if (selectedClubId && p.clubId !== selectedClubId) return false;
      if (!q) return true;
      const full = `${p.firstName} ${p.lastName} ${p.positions.primary} ${p.id}`.toLowerCase();
      return full.includes(q);
    })
    .slice(0, 60);

  const activeLeague = workingDb.leagues.find((l) => l.id === selectedLeagueId) ?? filteredLeagues[0];
  const activeClub = workingDb.clubs.find((c) => c.id === selectedClubId) ?? filteredClubs[0];
  const activePlayer = workingDb.players.find((p) => p.id === selectedPlayerId) ?? filteredPlayers[0];

  const downloadJson = (payload: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    e.target.value = "";

    // Load layered over workingDb so both replace-mode and patch-mode files work seamlessly (ADR 2 & 4)
    const baseSource = {
      label: "Current Editor DB",
      readText: async () => [{ name: "current.json", text: JSON.stringify(workingDb) }],
    };
    const importSource = {
      label: file.name,
      readText: async () => [{ name: file.name, text }],
    };

    const res = await loadDatabasesSafe([baseSource, importSource]);
    if (!res.ok) {
      const firstErr = res.report.issues.find((i) => i.severity === "error");
      setImportError(
        firstErr ? `${firstErr.path}: ${firstErr.message}` : "Failed to import database or patch file.",
      );
      return;
    }

    setWorkingDb(exportDatabase(res.database));
    setToast(`Imported "${file.name}" successfully.`);
  };

  const handleCreatePlayer = () => {
    const fallbackClubId = activeClub?.id ?? workingDb.clubs[0]?.id ?? null;
    const fallbackNationId = workingDb.nations[0]?.id ?? "n_ENG";
    const existingIds = new Set(workingDb.players.map((p) => p.id));
    let nextNum = workingDb.players.length + 1;
    while (existingIds.has(`p_custom_${nextNum}`)) nextNum++;
    const newId = `p_custom_${nextNum}`;
    const updated = createPlayerInDb(workingDb, {
      id: newId,
      firstName: "New",
      lastName: "Player",
      dateOfBirth: "2004-05-15",
      nationId: fallbackNationId,
      clubId: fallbackClubId,
      positions: { primary: "CM", secondary: [] },
      preferredFoot: "right",
      heightCm: 180,
      marketValueEur: 1_500_000,
      contract: { expiresYear: 2029, weeklyWageEur: 8_000 },
      attributes: {
        pace: 68,
        acceleration: 68,
        stamina: 70,
        strength: 65,
        passing: 70,
        vision: 68,
        dribbling: 68,
        shooting: 64,
        finishing: 62,
        tackling: 64,
        marking: 62,
        positioning: 66,
        heading: 62,
        composure: 66,
        decisions: 66,
        goalkeeping: 15,
      },
      potential: 80,
    });
    setWorkingDb(updated);
    setSelectedPlayerId(newId);
    setToast("Created new player — edit their details on the right.");
  };

  const handleApply = async () => {
    const res = await applyCustomDatabase(workingDb);
    if (!res.ok) {
      setImportError(res.error ?? "Validation failed.");
    } else {
      setShowDbEditor(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowDbEditor(false)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              ← Back
            </button>
            <div>
              <h1 className="text-sm font-bold">Database Editor</h1>
              <p className="text-[11px] text-slate-500">
                {workingDb.leagues.length} leagues · {workingDb.clubs.length} clubs ·{" "}
                {workingDb.players.length.toLocaleString()} players
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                validation?.ok
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
              }`}
            >
              {validation?.ok ? "Schema Valid" : `${validation?.errors.length ?? 0} Error(s)`}
            </span>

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
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Import DB / Patch
            </button>
            <button
              type="button"
              disabled={!validation?.ok}
              onClick={() => downloadJson(workingDb, "touchline-database.json")}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Export Full
            </button>
            <button
              type="button"
              disabled={!validation?.ok}
              onClick={() =>
                downloadJson(
                  exportPatchFile(initialDb, workingDb, { name: "Touchline Community Patch" }),
                  "touchline-patch.json",
                )
              }
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Export Patch
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={!validation?.ok}
              onClick={handleApply}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
            >
              Apply for New Careers
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5">
        {importError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            {importError}
          </div>
        )}

        {validation && !validation.ok && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            <p className="font-bold">Fix validation issues before applying or exporting:</p>
            <ul className="mt-1 list-disc pl-4">
              {validation.errors.slice(0, 6).map((err, i) => (
                <li key={i}>
                  <code>{err.path}</code>: {err.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Entity Switcher & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex gap-1.5">
            {(["leagues", "clubs", "players"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setEntityTab(tab);
                  setSearch("");
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  entityTab === tab
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${entityTab}...`}
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            {entityTab === "players" && (
              <button
                type="button"
                onClick={handleCreatePlayer}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                + New Player
              </button>
            )}
          </div>
        </div>

        {/* Leagues Editor */}
        {entityTab === "leagues" && (
          <div className="grid gap-4 md:grid-cols-12">
            <ul className="max-h-[460px] space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 md:col-span-5">
              {filteredLeagues.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedLeagueId(l.id)}
                    className={`w-full rounded-xl px-3 py-2 text-left text-xs ${
                      activeLeague?.id === l.id
                        ? "bg-emerald-600 text-white font-bold"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <p>{l.name}</p>
                    <p className="text-[10px] opacity-75">
                      {l.id} · Tier {l.tier} · Rep {l.reputation}
                    </p>
                  </button>
                </li>
              ))}
            </ul>

            {activeLeague && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900/70 md:col-span-7">
                <h2 className="text-sm font-bold">Edit League ({activeLeague.id})</h2>
                <div>
                  <label className="block font-semibold text-slate-500">League Name</label>
                  <input
                    type="text"
                    value={activeLeague.name}
                    onChange={(e) =>
                      setWorkingDb(updateLeagueInDb(workingDb, activeLeague.id, { name: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-500">Tier</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={activeLeague.tier}
                      onChange={(e) =>
                        setWorkingDb(
                          updateLeagueInDb(workingDb, activeLeague.id, {
                            tier: Math.max(1, Number(e.target.value) || 1),
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Reputation (1–100)</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={activeLeague.reputation}
                      onChange={(e) =>
                        setWorkingDb(
                          updateLeagueInDb(workingDb, activeLeague.id, {
                            reputation: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Clubs Editor */}
        {entityTab === "clubs" && (
          <div className="grid gap-4 md:grid-cols-12">
            <ul className="max-h-[480px] space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 md:col-span-5">
              {filteredClubs.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedClubId(c.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs ${
                      activeClub?.id === c.id
                        ? "bg-emerald-600 text-white font-bold"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold"
                      style={{ backgroundColor: c.colors.primary, color: c.colors.secondary }}
                    >
                      {c.shortName}
                    </span>
                    <span className="truncate">
                      {c.name} <span className="opacity-70">({c.reputation})</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {activeClub && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900/70 md:col-span-7">
                <h2 className="text-sm font-bold">Edit Club ({activeClub.id})</h2>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block font-semibold text-slate-500">Club Name</label>
                    <input
                      type="text"
                      value={activeClub.name}
                      onChange={(e) =>
                        setWorkingDb(updateClubInDb(workingDb, activeClub.id, { name: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Short Name</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={activeClub.shortName}
                      onChange={(e) =>
                        setWorkingDb(
                          updateClubInDb(workingDb, activeClub.id, {
                            shortName: e.target.value.toUpperCase(),
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-500">Stadium Name</label>
                    <input
                      type="text"
                      value={activeClub.stadium.name}
                      onChange={(e) =>
                        setWorkingDb(
                          updateClubInDb(workingDb, activeClub.id, {
                            stadium: { ...activeClub.stadium, name: e.target.value },
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Capacity</label>
                    <input
                      type="number"
                      min={500}
                      step={500}
                      value={activeClub.stadium.capacity}
                      onChange={(e) =>
                        setWorkingDb(
                          updateClubInDb(workingDb, activeClub.id, {
                            stadium: {
                              ...activeClub.stadium,
                              capacity: Math.max(500, Number(e.target.value) || 500),
                            },
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-500">Reputation</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={activeClub.reputation}
                      onChange={(e) =>
                        setWorkingDb(
                          updateClubInDb(workingDb, activeClub.id, {
                            reputation: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Primary Color</label>
                    <input
                      type="color"
                      value={activeClub.colors.primary}
                      onChange={(e) =>
                        setWorkingDb(
                          updateClubInDb(workingDb, activeClub.id, {
                            colors: { ...activeClub.colors, primary: e.target.value },
                          }),
                        )
                      }
                      className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Secondary Color</label>
                    <input
                      type="color"
                      value={activeClub.colors.secondary}
                      onChange={(e) =>
                        setWorkingDb(
                          updateClubInDb(workingDb, activeClub.id, {
                            colors: { ...activeClub.colors, secondary: e.target.value },
                          }),
                        )
                      }
                      className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Players Editor */}
        {entityTab === "players" && (
          <div className="grid gap-4 md:grid-cols-12">
            <ul className="max-h-[480px] space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70 md:col-span-5">
              {filteredPlayers.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedPlayerId(p.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                      activePlayer?.id === p.id
                        ? "bg-emerald-600 text-white font-bold"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="truncate">
                      {p.firstName} {p.lastName}
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] opacity-80">
                      {p.positions.primary} · {p.clubId ? clubsById.get(p.clubId)?.shortName : "FA"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {activePlayer && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-slate-900/70 md:col-span-7">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Edit Player ({activePlayer.id})</h2>
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePlayerId(activePlayer.id)}
                    className="rounded-lg border border-rose-300 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
                  >
                    Delete Player
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-500">First Name</label>
                    <input
                      type="text"
                      value={activePlayer.firstName}
                      onChange={(e) =>
                        setWorkingDb(
                          updatePlayerInDb(workingDb, activePlayer.id, { firstName: e.target.value }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Last Name</label>
                    <input
                      type="text"
                      value={activePlayer.lastName}
                      onChange={(e) =>
                        setWorkingDb(
                          updatePlayerInDb(workingDb, activePlayer.id, { lastName: e.target.value }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-500">Position</label>
                    <select
                      value={activePlayer.positions.primary}
                      onChange={(e) =>
                        setWorkingDb(
                          updatePlayerInDb(workingDb, activePlayer.id, {
                            positions: {
                              ...activePlayer.positions,
                              primary: e.target.value as Position,
                            },
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Potential</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={activePlayer.potential ?? 70}
                      onChange={(e) =>
                        setWorkingDb(
                          updatePlayerInDb(workingDb, activePlayer.id, {
                            potential: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500">Market Value (€)</label>
                    <input
                      type="number"
                      min={0}
                      step={100000}
                      value={activePlayer.marketValueEur ?? 0}
                      onChange={(e) =>
                        setWorkingDb(
                          updatePlayerInDb(workingDb, activePlayer.id, {
                            marketValueEur: Math.max(0, Number(e.target.value) || 0),
                          }),
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-500">Club</label>
                  <select
                    value={activePlayer.clubId ?? ""}
                    onChange={(e) =>
                      setWorkingDb(
                        updatePlayerInDb(workingDb, activePlayer.id, {
                          clubId: e.target.value || null,
                        }),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">Free Agent</option>
                    {workingDb.clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.shortName})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={confirmReset}
        title="Reset to Shipped Default Database?"
        message="This discards unsaved editor changes and restores the default 10-league parody database."
        confirmLabel="Reset Database"
        destructive
        onConfirm={async () => {
          setConfirmReset(false);
          await resetBaseDatabase();
          const latest = useGameStore.getState().baseDatabase;
          if (latest) setWorkingDb(exportDatabase(latest));
        }}
        onCancel={() => setConfirmReset(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeletePlayerId)}
        title="Delete Player from Database?"
        message="This permanently removes this player record from the working database."
        confirmLabel="Delete Player"
        destructive
        onConfirm={() => {
          if (confirmDeletePlayerId) {
            setWorkingDb(deletePlayerInDb(workingDb, confirmDeletePlayerId));
            setSelectedPlayerId("");
          }
          setConfirmDeletePlayerId(null);
        }}
        onCancel={() => setConfirmDeletePlayerId(null)}
      />
    </div>
  );
}
