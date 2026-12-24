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
import { StadiumBackdrop } from "../assets/ProceduralAssets";
import { Panel, SectionBar } from "../ui/BroadcastPrimitives";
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
  const report = useMemo(
    () => generatePreMatchReport(session, playersById, userSide),
    [session, playersById, userSide],
  );
  const env = session.environment;
  const strict = env.refereeStrictness;

  return (
    <div className="space-y-4">
      <Panel accentColor={session[userSide].colors?.primary}>
        <StadiumBackdrop
          stadiumName={env.stadiumName}
          capacity={env.capacity}
          primary={session.home.colors?.primary ?? "#00E5A0"}
          weather={env.weather}
        />
        <div className="p-4 sm:p-6">
          <MatchTeams session={session} userSide={userSide}>
            <p className="text-2xl font-black text-[var(--muted)]">v</p>
          </MatchTeams>

          {session.occasion && (
            <p className="mx-auto mt-4 max-w-xl text-center text-[13px] leading-relaxed">
              <strong className="text-[var(--warning)]">{session.occasion.label}.</strong>{" "}
              <span className="text-[var(--muted)]">{session.occasion.detail}</span>
            </p>
          )}

          <div className="mt-5 flex flex-col items-center gap-1">
            <Button kind="primary" onClick={onKickOff} className="min-h-[52px] w-full text-base sm:w-64">
              Kick off
            </Button>
            <Button kind="quiet" onClick={onSkip} className="text-[var(--muted)]">
              Skip to the result
            </Button>
          </div>
        </div>
        <dl className="grid gap-px border-t border-[var(--border)] bg-[var(--border)] text-xs sm:grid-cols-3">
          {[
            [env.stadiumName, `${env.attendance.toLocaleString()} fans in a ground for ${env.capacity.toLocaleString()}`],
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
            <div key={term} className="bg-[var(--surface)] px-4 py-3">
              <dt className="font-bold">{term}</dt>
              <dd className="mt-0.5 leading-snug text-[var(--muted)]">{detail}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <Panel>
            <SectionBar title="Team talk" subtitle="Optional. One message before they go out." />
            {session.preMatchTalkDone ? (
              <p className="p-4 text-[13px] text-[var(--muted)]">Message delivered. They are in the tunnel.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 p-4 min-[380px]:grid-cols-2">
                {(["calm", "motivate", "demand", "no_pressure"] as TeamTalkTone[]).map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => sendLiveTeamTalk(tone, "pre_match")}
                    className="min-h-[48px] border border-[var(--border-strong)] bg-[var(--surface-2)] p-3 text-left hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <span className="block text-[13px] font-bold">{TEAM_TALK_DEFINITIONS[tone].label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">
                      {TEAM_TALK_DEFINITIONS[tone].description}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Panel>

          <Panel>
            <SectionBar title="What to expect" />
            <div className="space-y-3 p-4 text-[13px] leading-relaxed">
              <p>{report.tacticalSummary}</p>
              <div className="border-l-2 border-[var(--accent)] pl-3">
                <p className="font-bold">Your assistant suggests</p>
                <p className="mt-0.5 text-[var(--muted)]">{report.assistantRecommendation}</p>
                {report.recommendedPatch && (
                  <Button
                    disabled={applied}
                    onClick={() => {
                      applyLiveTactics(report.recommendedPatch!);
                      setApplied(true);
                    }}
                    className="mt-2"
                  >
                    {applied ? "Done, tactics changed" : "Use this advice"}
                  </Button>
                )}
              </div>
              <div>
                <p className="font-bold">Watch these players</p>
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {report.keyThreats.map((t) => (
                    <li key={t.playerId} className="flex items-baseline justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="font-semibold">{t.name}</span>{" "}
                        <span className="text-xs text-[var(--muted)]">
                          {t.position}. {t.keyTrait}
                        </span>
                      </span>
                      <span className="font-extrabold tabular-nums">{t.ovr}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-2 lg:col-span-7">
          <Pitch2D session={session} playersById={playersById} mode="lineup" />
          <p className="text-xs text-[var(--muted)]">
            {session.home.clubName} play {session.home.tactics.formation}, {session.away.clubName} play{" "}
            {session.away.tactics.formation}.
          </p>
        </div>
      </div>
    </div>
  );
}
