"use client";

import { useMemo, useState } from "react";
import {
  TEAM_TALK_DEFINITIONS,
  generatePreMatchReport,
  type LiveMatchSession,
  type MatchSide,
  type Player,
  type TeamTalkTone,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ChoiceCard } from "../Guide";
import { Panel, SegmentedTabs } from "../ui/BroadcastPrimitives";
import { Button } from "../ui/Buttons";
import { MatchTeams } from "./MatchTeams";
import { Pitch2D } from "./Pitch2D";

const WEATHER_NOTE = {
  clear: "Clear and dry. No excuses.",
  overcast: "Overcast and still. Good football weather.",
  rain: "Wet pitch: passes skid, tackles slide, and more mistakes happen.",
  windy: "Windy: long passes and crosses are harder to judge.",
  snow: "Snow: heavy legs, slow ball, more mistakes.",
} as const;

export function PreMatchView({
  session,
  userSide,
  playersById,
  onKickOff,
  onSkip,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
  onKickOff: () => void;
  onSkip: () => void;
}) {
  const applyLiveTactics = useGameStore((s) => s.applyLiveTactics);
  const sendLiveTeamTalk = useGameStore((s) => s.sendLiveTeamTalk);
  const [applied, setApplied] = useState(false);
  const [tab, setTab] = useState<"talk" | "report" | "teams" | "ground">("talk");
  const report = useMemo(
    () => generatePreMatchReport(session, playersById, userSide),
    [session, playersById, userSide],
  );
  const env = session.environment;
  const strict = env.refereeStrictness;
  const userTeam = userSide === "home" ? session.home : session.away;
  const oppInst = userTeam.tactics.oppositionInstructions ?? {};

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="rounded-3xl border-2 border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-xl sm:p-8">
        <MatchTeams session={session} userSide={userSide}>
          <p className="display rounded-lg bg-[#2563EB] px-2.5 py-1 text-lg text-white">VS</p>
        </MatchTeams>
        {session.occasion && (
          <p className="mx-auto mt-5 max-w-md rounded-xl border border-[#FACC15]/40 bg-[#FACC15]/10 px-4 py-2 text-center text-sm leading-relaxed">
            <strong className="text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]">{session.occasion.label}.</strong>{" "}
            <span className="text-[var(--muted)]">{session.occasion.detail}</span>
          </p>
        )}
        <div className="mx-auto mt-6 max-w-sm text-center">
          <Button kind="primary" onClick={onKickOff} className="min-h-[56px] w-full text-lg">
            KICK OFF
          </Button>
          <Button kind="quiet" onClick={onSkip} className="mt-1.5 font-semibold text-[var(--muted)]">
            Skip to the result
          </Button>
        </div>
      </section>

      <Panel className="px-4 pb-5 pt-1 sm:px-5">
        <SegmentedTabs
          ariaLabel="Before the match"
          value={tab}
          onChange={setTab}
          items={[
            { id: "talk", label: "Team talk" },
            { id: "report", label: "Opponent" },
            { id: "teams", label: "Line-ups" },
            { id: "ground", label: "Conditions" },
          ]}
        />
        <div className="pt-4">
          {tab === "talk" &&
            (session.preMatchTalkDone ? (
              <p className="text-sm">Message delivered. They are in the tunnel.</p>
            ) : (
              <>
                <p className="mb-3 text-sm text-[var(--muted)]">One message before they go out, if you want to.</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(["calm", "motivate", "demand", "no_pressure"] as TeamTalkTone[]).map((tone) => (
                    <ChoiceCard
                      key={tone}
                      label={TEAM_TALK_DEFINITIONS[tone].label}
                      effect={TEAM_TALK_DEFINITIONS[tone].description}
                      onClick={() => sendLiveTeamTalk(tone, "pre_match")}
                    />
                  ))}
                </div>
              </>
            ))}

          {tab === "report" && (
            <div className="space-y-5 text-sm leading-relaxed">
              {report.opponentManagerName && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <p className="text-xs uppercase tracking-wide text-[var(--muted)]">Opposing Manager</p>
                  <p className="mt-0.5 font-bold">
                    {report.opponentManagerName}
                    {report.opponentArchetypeLabel ? (
                      <span className="ml-2 rounded bg-[var(--surface)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
                        {report.opponentArchetypeLabel}
                      </span>
                    ) : null}
                  </p>
                </div>
              )}
              <p className="max-w-prose">{report.tacticalSummary}</p>
              <div>
                <h2 className="font-bold">Your assistant suggests</h2>
                <p className="mt-0.5 max-w-prose text-[var(--muted)]">{report.assistantRecommendation}</p>
                {report.recommendedPatch && (
                  <Button
                    disabled={applied}
                    onClick={() => {
                      applyLiveTactics(report.recommendedPatch!);
                      setApplied(true);
                    }}
                    className="mt-3"
                  >
                    {applied ? "Done, tactics changed" : "Use this advice"}
                  </Button>
                )}
              </div>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Opposition Instructions</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold">
                    Tackle Intensity
                    <select
                      value={oppInst.tackleIntensity ?? "normal"}
                      onChange={(e) =>
                        applyLiveTactics({
                          oppositionInstructions: {
                            ...oppInst,
                            tackleIntensity: e.target.value as "normal" | "hard" | "cautious",
                          },
                        })
                      }
                      className="mt-1 min-h-[40px] w-full rounded bg-[var(--surface)] px-2.5 text-sm text-[var(--foreground)]"
                    >
                      <option value="cautious">Stay on Feet (fewer cards)</option>
                      <option value="normal">Normal Tackling</option>
                      <option value="hard">Get Stuck In (+disruption, +cards)</option>
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Tight-Mark Threat
                    <select
                      value={oppInst.markPlayerId ?? ""}
                      onChange={(e) =>
                        applyLiveTactics({
                          oppositionInstructions: {
                            ...oppInst,
                            markPlayerId: e.target.value || undefined,
                          },
                        })
                      }
                      className="mt-1 min-h-[40px] w-full rounded bg-[var(--surface)] px-2.5 text-sm text-[var(--foreground)]"
                    >
                      <option value="">None (zonal)</option>
                      {report.keyThreats.map((t) => (
                        <option key={t.playerId} value={t.playerId}>
                          {t.name} ({t.position}, {t.ovr})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div>
                <h2 className="font-bold">Watch these players</h2>
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {report.keyThreats.map((t) => (
                    <li key={t.playerId} className="flex items-baseline justify-between gap-3 py-2">
                      <span>
                        <span className="font-semibold">{t.name}</span>{" "}
                        <span className="text-xs text-[var(--muted)]">{t.keyTrait}</span>
                      </span>
                      <span className="font-bold tabular-nums">{t.ovr}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {tab === "teams" && (
            <>
              <Pitch2D session={session} playersById={playersById} mode="lineup" />
              <p className="mt-2 text-sm text-[var(--muted)]">
                {session.home.clubName} play {session.home.tactics.formation}, {session.away.clubName} play{" "}
                {session.away.tactics.formation}.
              </p>
            </>
          )}

          {tab === "ground" && (
            <dl className="space-y-3 text-sm">
              {[
                [env.stadiumName, `${env.attendance.toLocaleString("en")} fans in a ground for ${env.capacity.toLocaleString("en")}`],
                [`${env.temperatureC}°C`, WEATHER_NOTE[env.weather]],
                [
                  `Referee ${env.refereeName}`,
                  strict >= 1.12
                    ? "Strict. Expect cards for hard tackles."
                    : strict <= 0.9
                      ? "Lenient. Lets the game flow."
                      : "Fair, with an average number of cards.",
                ],
              ].map(([term, detail]) => (
                <div key={term}>
                  <dt className="font-semibold">{term}</dt>
                  <dd className="text-[var(--muted)]">{detail}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Panel>
    </div>
  );
}
