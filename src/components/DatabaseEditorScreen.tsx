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
import { ClubCrest, ClubKit } from "./assets/ProceduralAssets";
import { Panel, SegmentedTabs } from "./ui/BroadcastPrimitives";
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
    if (!res.ok) setImportError(res.error ?? "Validation failed.");
    else setShowDbEditor(false);
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="h-1 w-full bg-[var(--accent)]" />
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowDbEditor(false)}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
            >
              ← Back
            </button>
            <div>
              <h1 className="text-sm font-extrabold uppercase tracking-wider">Database Editor</h1>
              <p className="font-mono text-[10px] text-[var(--muted)]">
                {workingDb.leagues.length}L · {workingDb.clubs.length}C ·{" "}
                {workingDb.players.length.toLocaleString()}P
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                validation?.ok ? "bg-[var(--accent)]/20 text-[var(--accent)]" : "bg-rose-500/20 text-rose-400"
              }`}
            >
              {validation?.ok ? "VALID" : `${validation?.errors.length ?? 0} ERR`}
            </span>

            <input ref={fileInputRef} type="file" accept=".json,.txt" onChange={handleImportFile} className="hidden" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-bold"
            >
              Import
            </button>
            <button
              type="button"
              disabled={!validation?.ok}
              onClick={() => downloadJson(workingDb, "touchline-database.json")}
              className="min-h-[40px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-bold disabled:opacity-40"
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
              className="min-h-[40px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-bold disabled:opacity-40"
            >
              Export Patch
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] border border-rose-500/50 px-2.5 text-xs font-bold text-rose-400"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={!validation?.ok}
              onClick={handleApply}
              className="min-h-[40px] bg-[var(--accent)] px-3.5 text-xs font-extrabold uppercase text-[var(--accent-contrast)] disabled:opacity-40"
            >
              Apply
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4">
        {importError && (
          <div className="border-l-2 border-rose-500 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
            {importError}
          </div>
        )}

        {validation && !validation.ok && (
          <div className="border-l-2 border-rose-500 bg-rose-500/10 p-3.5 text-xs text-rose-400">
            <p className="font-bold">Validation issues detected:</p>
            <ul className="mt-1 list-disc pl-4">
              {validation.errors.slice(0, 6).map((err, i) => (
                <li key={i}>
                  <code>{err.path}</code>: {err.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedTabs
            ariaLabel="Database entity tabs"
            value={entityTab}
            onChange={(t) => {
              setEntityTab(t);
              setSearch("");
            }}
            items={[
              { id: "leagues", label: "Leagues" },
              { id: "clubs", label: "Clubs" },
              { id: "players", label: "Players" },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${entityTab}...`}
              className="min-h-[44px] w-48 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs"
            />
            {entityTab === "players" && (
              <button
                type="button"
                onClick={handleCreatePlayer}
                className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold uppercase text-[var(--accent-contrast)]"
              >
                + New Player
              </button>
            )}
          </div>
        </div>

        {/* Leagues */}
        {entityTab === "leagues" && (
          <div className="grid gap-4 md:grid-cols-12">
            <Panel className="max-h-[480px] overflow-y-auto md:col-span-5">
              <ul className="divide-y divide-[var(--border)]">
                {filteredLeagues.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedLeagueId(l.id)}
                      className={`min-h-[48px] w-full px-3.5 py-2 text-left text-xs ${
                        activeLeague?.id === l.id
                          ? "bg-[var(--accent)]/15 font-bold text-[var(--accent)]"
                          : "hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      <p>{l.name}</p>
                      <p className="font-mono text-[10px] text-[var(--muted)]">
                        {l.id} · Tier {l.tier} · Rep {l.reputation}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>

            {activeLeague && (
              <Panel className="space-y-3 p-4 text-xs md:col-span-7">
                <h2 className="font-mono text-xs font-extrabold uppercase text-[var(--accent)]">
                  Edit League ({activeLeague.id})
                </h2>
                <div>
                  <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">League Name</label>
                  <input
                    type="text"
                    value={activeLeague.name}
                    onChange={(e) =>
                      setWorkingDb(updateLeagueInDb(workingDb, activeLeague.id, { name: e.target.value }))
                    }
                    className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Tier</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Reputation</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm"
                    />
                  </div>
                </div>
              </Panel>
            )}
          </div>
        )}

        {/* Clubs */}
        {entityTab === "clubs" && (
          <div className="grid gap-4 md:grid-cols-12">
            <Panel className="max-h-[480px] overflow-y-auto md:col-span-5">
              <ul className="divide-y divide-[var(--border)]">
                {filteredClubs.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedClubId(c.id)}
                      className={`flex min-h-[48px] w-full items-center gap-2.5 px-3 py-2 text-left text-xs ${
                        activeClub?.id === c.id
                          ? "bg-[var(--accent)]/15 font-bold text-[var(--accent)]"
                          : "hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      <ClubCrest
                        clubId={c.id}
                        shortName={c.shortName}
                        primary={c.colors.primary}
                        secondary={c.colors.secondary}
                        reputation={c.reputation}
                        size={26}
                      />
                      <span className="truncate">
                        {c.name} <span className="font-mono text-[var(--muted)]">({c.reputation})</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>

            {activeClub && (
              <Panel className="space-y-3 p-4 text-xs md:col-span-7">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
                  <div className="flex items-center gap-3">
                    <ClubCrest
                      clubId={activeClub.id}
                      shortName={activeClub.shortName}
                      primary={activeClub.colors.primary}
                      secondary={activeClub.colors.secondary}
                      reputation={activeClub.reputation}
                      size={44}
                    />
                    <div>
                      <h2 className="font-mono text-xs font-extrabold uppercase text-[var(--accent)]">
                        Edit Club ({activeClub.id})
                      </h2>
                      <p className="text-[11px] text-[var(--muted)]">Crest and kits update live as you edit colors.</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <ClubKit clubId={activeClub.id} primary={activeClub.colors.primary} secondary={activeClub.colors.secondary} variant="home" size={38} />
                    <ClubKit clubId={activeClub.id} primary={activeClub.colors.primary} secondary={activeClub.colors.secondary} variant="away" size={38} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Club Name</label>
                    <input
                      type="text"
                      value={activeClub.name}
                      onChange={(e) =>
                        setWorkingDb(updateClubInDb(workingDb, activeClub.id, { name: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Short</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Stadium Name</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Capacity</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Reputation</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Primary</label>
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
                      className="mt-1 h-11 w-full cursor-pointer border border-[var(--border)] bg-[var(--surface-2)]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Secondary</label>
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
                      className="mt-1 h-11 w-full cursor-pointer border border-[var(--border)] bg-[var(--surface-2)]"
                    />
                  </div>
                </div>
              </Panel>
            )}
          </div>
        )}

        {/* Players */}
        {entityTab === "players" && (
          <div className="grid gap-4 md:grid-cols-12">
            <Panel className="max-h-[480px] overflow-y-auto md:col-span-5">
              <ul className="divide-y divide-[var(--border)]">
                {filteredPlayers.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerId(p.id)}
                      className={`flex min-h-[46px] w-full items-center justify-between px-3 py-2 text-left text-xs ${
                        activePlayer?.id === p.id
                          ? "bg-[var(--accent)]/15 font-bold text-[var(--accent)]"
                          : "hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      <span className="truncate">{p.firstName} {p.lastName}</span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-[var(--muted)]">
                        {p.positions.primary} · {p.clubId ? clubsById.get(p.clubId)?.shortName : "FA"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>

            {activePlayer && (
              <Panel className="space-y-3 p-4 text-xs md:col-span-7">
                <div className="flex items-center justify-between">
                  <h2 className="font-mono text-xs font-extrabold uppercase text-[var(--accent)]">
                    Edit Player ({activePlayer.id})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePlayerId(activePlayer.id)}
                    className="min-h-[38px] border border-rose-500/50 px-3 text-xs font-bold text-rose-400"
                  >
                    Delete Player
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">First Name</label>
                    <input
                      type="text"
                      value={activePlayer.firstName}
                      onChange={(e) =>
                        setWorkingDb(updatePlayerInDb(workingDb, activePlayer.id, { firstName: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Last Name</label>
                    <input
                      type="text"
                      value={activePlayer.lastName}
                      onChange={(e) =>
                        setWorkingDb(updatePlayerInDb(workingDb, activePlayer.id, { lastName: e.target.value }))
                      }
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Position</label>
                    <select
                      value={activePlayer.positions.primary}
                      onChange={(e) =>
                        setWorkingDb(
                          updatePlayerInDb(workingDb, activePlayer.id, {
                            positions: { ...activePlayer.positions, primary: e.target.value as Position },
                          }),
                        )
                      }
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-sm"
                    >
                      {POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>{pos}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Potential</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Value (€)</label>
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
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase text-[var(--muted)]">Club</label>
                  <select
                    value={activePlayer.clubId ?? ""}
                    onChange={(e) =>
                      setWorkingDb(
                        updatePlayerInDb(workingDb, activePlayer.id, { clubId: e.target.value || null }),
                      )
                    }
                    className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                  >
                    <option value="">Free Agent</option>
                    {workingDb.clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.shortName})
                      </option>
                    ))}
                  </select>
                </div>
              </Panel>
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
