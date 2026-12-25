import type { Player } from "../data/schemas/player";
import {
  calculatePlayerOverall,
  FORMATIONS,
  getPositionGroup,
  lerpTacticalProfile,
  type ClubTactics,
  type FormationId,
} from "../core/tactics";
import type {
  ActiveShoutState,
  AssistantSuggestion,
  LiveMatchSession,
  LiveTeamState,
  MatchSide,
  PlayerMatchActions,
  PreMatchReport,
  PreMatchThreat,
  PressQuestion,
  TacticalChangePatch,
  TeamTalkTone,
  TouchlineShout,
} from "./types";

export const TACTICAL_RAMP_MINUTES = 4;
export const SHOUT_COOLDOWN_MINUTES = 12;

export const SHOUT_DEFINITIONS: Record<
  TouchlineShout,
  {
    label: string;
    description: string;
    moraleBoost: number;
    composureBoost: number;
    foulRiskBoost: number;
    attackBoost: number;
    durationMinutes: number;
  }
> = {
  encourage: {
    label: "Encourage",
    description: "Lifts confidence. No downside.",
    moraleBoost: 5,
    composureBoost: 2,
    foulRiskBoost: 0,
    attackBoost: 0.02,
    durationMinutes: 8,
  },
  demand_more: {
    label: "Demand more",
    description: "More attacking. A few more fouls and mistakes.",
    moraleBoost: 3,
    composureBoost: -1,
    foulRiskBoost: 0.06,
    attackBoost: 0.05,
    durationMinutes: 8,
  },
  calm_down: {
    label: "Calm down",
    description: "Fewer fouls and mistakes. A little less attacking.",
    moraleBoost: 1,
    composureBoost: 6,
    foulRiskBoost: -0.14,
    attackBoost: -0.02,
    durationMinutes: 10,
  },
  focus: {
    label: "Focus",
    description: "Sharpens defensive concentration to protect a narrow margin.",
    moraleBoost: 2,
    composureBoost: 5,
    foulRiskBoost: -0.05,
    attackBoost: 0.0,
    durationMinutes: 9,
  },
  praise: {
    label: "Praise",
    description: "Rewards strong play with a morale lift; best used when leading.",
    moraleBoost: 6,
    composureBoost: 2,
    foulRiskBoost: -0.04,
    attackBoost: 0.02,
    durationMinutes: 8,
  },
  fire_up: {
    label: "Fire up",
    description: "Maximum intensity and duel aggression, but raises yellow card risk.",
    moraleBoost: 7,
    composureBoost: -3,
    foulRiskBoost: 0.16,
    attackBoost: 0.06,
    durationMinutes: 7,
  },
};

export const TEAM_TALK_DEFINITIONS: Record<
  TeamTalkTone,
  {
    label: string;
    description: string;
    moraleDelta: number;
    momentumDelta: number;
  }
> = {
  calm: {
    label: "Stay calm",
    description: "A small lift, and steady heads.",
    moraleDelta: 3,
    momentumDelta: 3,
  },
  motivate: {
    label: "Fire them up",
    description: "Best for morale. A quick start too.",
    moraleDelta: 6,
    momentumDelta: 6,
  },
  demand: {
    label: "Demand more",
    description: "Best for a flying start. Less morale.",
    moraleDelta: 4,
    momentumDelta: 8,
  },
  no_pressure: {
    label: "Take the pressure off",
    description: "A good lift in morale and relaxed players.",
    moraleDelta: 5,
    momentumDelta: 4,
  },
  praise: {
    label: "Praise them",
    description: "A good lift in morale. Keeps a good half going.",
    moraleDelta: 5,
    momentumDelta: 4,
  },
};

export function createEmptyPlayerActions(): PlayerMatchActions {
  return {
    passesAttempted: 0,
    passesCompleted: 0,
    keyPasses: 0,
    shots: 0,
    shotsOnTarget: 0,
    tacklesWon: 0,
    interceptions: 0,
    saves: 0,
    clearances: 0,
    dribblesWon: 0,
    aerialsWon: 0,
    foulsCommitted: 0,
    errors: 0,
    xg: 0,
    ownGoals: 0,
  };
}

export function buildActiveShout(shout: TouchlineShout, currentMinute: number): ActiveShoutState {
  const def = SHOUT_DEFINITIONS[shout];
  return {
    shout,
    expiresMinute: currentMinute + def.durationMinutes,
    moraleBoost: def.moraleBoost,
    composureBoost: def.composureBoost,
    foulRiskBoost: def.foulRiskBoost,
    attackBoost: def.attackBoost,
  };
}

export function updateTacticalRamp(team: LiveTeamState, currentMinute: number): void {
  if (team.activeShout && currentMinute > team.activeShout.expiresMinute) {
    team.activeShout = null;
  }
  if (!team.activeTransition) return;
  const elapsed = Math.max(0, currentMinute - team.activeTransition.startMinute);
  const alpha = Math.min(1, elapsed / Math.max(1, team.activeTransition.rampMinutes));
  team.effectiveProfile = lerpTacticalProfile(
    team.activeTransition.fromProfile,
    team.activeTransition.toProfile,
    alpha,
  );
}

/**
 * Action-based player rating (3.5 to 10.0) driven by actual match contributions.
 */
export function computePlayerMatchRating(params: {
  actions: PlayerMatchActions;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  goalsFor: number;
  goalsAgainst: number;
  minutesPlayed: number;
  isGk: boolean;
  isDef: boolean;
}): number {
  const { actions, goals, assists, yellowCards, redCards, goalsFor, goalsAgainst, minutesPlayed, isGk, isDef } =
    params;

  let rating = 6.2;

  // Outcome & defensive solidity baseline
  if (goalsFor > goalsAgainst) rating += 0.28;
  else if (goalsFor < goalsAgainst) rating -= 0.25;
  if (goalsAgainst === 0 && minutesPlayed >= 30) {
    rating += isGk ? 0.55 : isDef ? 0.42 : 0.15;
  } else if (goalsAgainst >= 3 && (isGk || isDef)) {
    rating -= Math.min(0.85, (goalsAgainst - 2) * 0.28);
  }

  // Direct attacking contributions
  rating += goals * 1.05;
  rating += assists * 0.65;
  rating += Math.min(1.2, actions.keyPasses * 0.28);
  rating += Math.min(0.55, actions.shotsOnTarget * 0.14);
  rating += Math.min(0.4, actions.dribblesWon * 0.12);

  // Passing contribution
  if (actions.passesAttempted >= 4) {
    const pct = actions.passesCompleted / actions.passesAttempted;
    if (pct >= 0.85) rating += 0.28;
    else if (pct >= 0.75) rating += 0.12;
    else if (pct < 0.6) rating -= 0.22;
  }

  // Defensive & goalkeeping actions
  rating += Math.min(1.1, actions.tacklesWon * 0.22);
  rating += Math.min(0.9, actions.interceptions * 0.2);
  rating += Math.min(0.6, actions.clearances * 0.12);
  rating += Math.min(0.45, actions.aerialsWon * 0.11);
  if (isGk) {
    rating += Math.min(2.1, actions.saves * 0.36);
  }

  // Errors, own goals, fouls & cards
  rating -= actions.errors * 0.55;
  rating -= actions.ownGoals * 0.9;
  rating -= Math.min(0.5, actions.foulsCommitted * 0.08);
  rating -= yellowCards * 0.25;
  rating -= redCards * 1.45;

  return Math.max(3.5, Math.min(10.0, Number(rating.toFixed(1))));
}

/**
 * Assistant Manager: evaluates past tactical changes (8-10 mins later)
 * and offers actionable suggestions when patterns emerge.
 */
export function evaluateAssistantManager(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
): AssistantSuggestion | null {
  const side = session.userSide;
  if (!side) return null;

  const team = session[side];
  const opp = side === "home" ? session.away : session.home;
  const goalsFor = side === "home" ? session.homeGoals : session.awayGoals;
  const goalsAgainst = side === "home" ? session.awayGoals : session.homeGoals;
  const minute = session.minute;

  // 1. Report back on a recent tactical change 9+ minutes after it was made
  if (
    team.activeTransition &&
    !team.activeTransition.evaluated &&
    minute - team.activeTransition.startMinute >= 9
  ) {
    team.activeTransition.evaluated = true;
    const xgForDelta = Number((team.stats.xg - team.activeTransition.baselineXgFor).toFixed(2));
    const xgAgDelta = Number((opp.stats.xg - team.activeTransition.baselineXgAgainst).toFixed(2));
    const totalTicksDelta =
      team.stats.possessionTicks +
      opp.stats.possessionTicks -
      team.activeTransition.baselinePossTicksTotal;
    const possForDelta = team.stats.possessionTicks - team.activeTransition.baselinePossTicksFor;
    const recentPossPct =
      totalTicksDelta > 0 ? Math.round((possForDelta / totalTicksDelta) * 100) : team.stats.possessionPct;

    const netXg = xgForDelta - xgAgDelta;
    const worked = netXg >= 0.12 || (goalsFor > goalsAgainst && xgAgDelta <= 0.18);

    return {
      id: `asst_verdict_${minute}_${session.assistantNotes.length}`,
      minute,
      kind: "verdict",
      headline: worked ? "Tactical switch paying off" : "Tactical tweak under pressure",
      detail: worked
        ? `${team.activeTransition.summary} — since min ${team.activeTransition.startMinute}, we've posted ${xgForDelta.toFixed(2)} xG vs ${xgAgDelta.toFixed(2)} conceded (${recentPossPct}% possession).`
        : `${team.activeTransition.summary} — since min ${team.activeTransition.startMinute}, they've edged chances (${xgForDelta.toFixed(2)} vs ${xgAgDelta.toFixed(2)} xG). Consider adjusting shape or tempo.`,
    };
  }

  // Avoid spamming advice: at least 11 minutes between advice notes
  const lastAdvice = [...session.assistantNotes].reverse().find((n) => n.kind === "advice");
  if (lastAdvice && minute - lastAdvice.minute < 11) return null;

  // 2. Injured player still on pitch (fallback alert)
  const activeInjured = team.onPitchIds.find((id) => team.injuredIds.includes(id));
  if (activeInjured) {
    const p = playersById.get(activeInjured);
    const name = p ? `${p.firstName[0]}. ${p.lastName}` : "An injured player";
    return {
      id: `asst_inj_${minute}`,
      minute,
      kind: "advice",
      headline: "Injury substitution needed",
      detail: `${name} is unable to continue. Bring on a substitute immediately so we aren't playing short-handed.`,
    };
  }

  // 3. Booked defender/DM with high pressing
  if (minute >= 35 && (team.tactics.pressing === "gegenpress" || team.tactics.pressing === "high")) {
    const bookedCount = team.onPitchIds.filter(
      (id) => (team.yellowCardsByPlayerId[id] ?? 0) === 1 && !team.sentOffIds.includes(id),
    ).length;
    if (bookedCount >= 2) {
      return {
        id: `asst_cards_${minute}`,
        minute,
        kind: "advice",
        headline: "Second-yellow risk rising",
        detail: `${bookedCount} starters are on yellow cards while we're pressing aggressively. Dropping to a Mid-Block reduces red card risk.`,
        recommendedPatch: { pressing: "balanced" },
      };
    }
  }

  // 4. Exhausted legs after 62'
  if (minute >= 62 && team.substitutionsUsed < team.maxSubstitutions) {
    const tiredIds = team.onPitchIds.filter(
      (id) => !team.sentOffIds.includes(id) && (team.fitnessByPlayerId[id] ?? 100) < 62,
    );
    if (tiredIds.length >= 2) {
      return {
        id: `asst_tired_${minute}`,
        minute,
        kind: "advice",
        headline: "Fresh legs needed",
        detail: `${tiredIds.length} starters have dropped below 62% fitness. Use a substitution window or lower pressing intensity to avoid late errors.`,
        recommendedPatch: team.tactics.pressing !== "low" ? { pressing: "balanced", tempo: "normal" } : undefined,
      };
    }
  }

  // 5. Getting overrun in midfield / possession
  if (minute >= 22 && team.stats.possessionPct <= 38 && goalsFor <= goalsAgainst && team.tactics.passingStyle !== "direct") {
    return {
      id: `asst_poss_${minute}`,
      minute,
      kind: "advice",
      headline: "Struggling in build-up",
      detail: `We only have ${team.stats.possessionPct}% possession. Switching to Direct passing can bypass their press and hit space behind.`,
      recommendedPatch: { passingStyle: "direct", tempo: "fast" },
    };
  }

  // 6. Chasing a goal after 68'
  if (minute >= 68 && goalsFor < goalsAgainst && team.tactics.mentality !== "attacking" && team.tactics.mentality !== "very_attacking") {
    return {
      id: `asst_chase_${minute}`,
      minute,
      kind: "advice",
      headline: "Time to push forward",
      detail: `Trailing ${goalsFor}–${goalsAgainst} with ${Math.max(1, 90 - minute)} minutes left. Raising mentality and pressing can pin them back.`,
      recommendedPatch: { mentality: "attacking", pressing: "high" },
    };
  }

  // 7. Protecting a slim lead after 76'
  if (minute >= 76 && goalsFor === goalsAgainst + 1 && (team.tactics.mentality === "attacking" || team.tactics.mentality === "very_attacking" || team.tactics.defensiveLine === "high")) {
    return {
      id: `asst_hold_${minute}`,
      minute,
      kind: "advice",
      headline: "Protect the lead",
      detail: `We're ahead by one goal late on. Dropping to a Cautious mentality and deeper line will close the space behind.`,
      recommendedPatch: { mentality: "defensive", defensiveLine: "deep", tempo: "slow" },
    };
  }

  return null;
}

/**
 * Generates a pre-match scouting report on the opposition.
 */
export function generatePreMatchReport(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
  userSide: MatchSide,
): PreMatchReport {
  const opp = userSide === "home" ? session.away : session.home;
  const user = userSide === "home" ? session.home : session.away;

  const avgOvr = (team: LiveTeamState) => {
    const slots = FORMATIONS[team.tactics.formation].slots;
    if (team.onPitchIds.length === 0) return 65;
    const sum = team.onPitchIds.reduce((acc, pid, idx) => {
      const p = playersById.get(pid);
      return acc + (p ? calculatePlayerOverall(p, slots[idx]) : 60);
    }, 0);
    return Math.round(sum / team.onPitchIds.length);
  };

  const oppAvgOvr = avgOvr(opp);
  const userAvgOvr = avgOvr(user);

  const rankedOpp = opp.onPitchIds
    .map((pid, idx): PreMatchThreat | null => {
      const p = playersById.get(pid);
      const slot = FORMATIONS[opp.tactics.formation].slots[idx];
      if (!p) return null;
      const ovr = calculatePlayerOverall(p, slot);
      const attrs = p.attributes;
      let keyTrait = "Balanced contributor";
      if (attrs) {
        if ((attrs.pace ?? 0) >= 82 && (attrs.finishing ?? 0) >= 75) keyTrait = "Explosive pace in behind";
        else if ((attrs.finishing ?? 0) >= 82) keyTrait = "Clinical box finisher";
        else if ((attrs.vision ?? 0) >= 82 && (attrs.passing ?? 0) >= 80) keyTrait = "Playmaker & through-balls";
        else if ((attrs.heading ?? 0) >= 80 && (attrs.strength ?? 0) >= 78) keyTrait = "Aerial set-piece threat";
        else if ((attrs.dribbling ?? 0) >= 82) keyTrait = "1v1 ball carrier";
        else if ((attrs.goalkeeping ?? 0) >= 80) keyTrait = "Commanding shot-stopper";
        else if ((attrs.tackling ?? 0) >= 80) keyTrait = "Midfield/box ball-winner";
      }
      return {
        playerId: p.id,
        name: p.displayName ?? `${p.firstName} ${p.lastName}`,
        position: String(slot ?? p.positions.primary),
        ovr,
        keyTrait,
      };
    })
    .filter((x): x is PreMatchThreat => x !== null)
    .sort((a, b) => b.ovr - a.ovr);

  const keyThreats = rankedOpp.slice(0, 3);

  const oppHasHighPace = rankedOpp.some(
    (t) => getPositionGroup(t.position as never) === "FWD" && (playersById.get(t.playerId)?.attributes?.pace ?? 65) >= 82,
  );
  const oppStrengthGap = oppAvgOvr - userAvgOvr;

  let tacticalSummary = `${opp.clubName} line up in a ${opp.tactics.formation} and set up to be ${opp.tactics.mentality.replace(/_/g, " ")}. ${
    oppStrengthGap >= 3
      ? "On paper they are the stronger side."
      : oppStrengthGap <= -3
        ? "On paper you are the stronger side."
        : "On paper there is little between you."
  }`;
  let assistantRecommendation = "Stay balanced early, read their press, and adjust once you see who controls midfield.";
  let recommendedPatch: TacticalChangePatch | undefined;

  if (oppStrengthGap >= 5) {
    tacticalSummary += " They hold a clear quality advantage across the pitch.";
    assistantRecommendation =
      "Absorb pressure with a Cautious mentality and Direct passing to hit them in transition.";
    recommendedPatch = { mentality: "defensive", passingStyle: "direct", defensiveLine: "deep" };
  } else if (oppStrengthGap <= -5) {
    tacticalSummary += " We have the stronger XI and should dictate territory.";
    assistantRecommendation =
      "Take control early with an Attacking mentality, High Press, and Short passing.";
    recommendedPatch = { mentality: "attacking", pressing: "high", passingStyle: "short" };
  } else if (oppHasHighPace) {
    tacticalSummary += " Watch their rapid forwards running into channels.";
    assistantRecommendation =
      "Avoid a reckless high line — keep a Standard or Deep defensive line to protect space behind.";
    recommendedPatch = { defensiveLine: "deep" };
  } else if (opp.tactics.formation === "3-5-2" || opp.tactics.formation === "5-3-2") {
    tacticalSummary += " Their back three crowds the middle.";
    assistantRecommendation = "Play Wide to stretch their wing-backs and open crossing lanes.";
    recommendedPatch = { width: "wide" };
  }

  return {
    opponentClubId: opp.clubId,
    opponentName: opp.clubName,
    opponentFormation: opp.tactics.formation as FormationId,
    opponentMentality: opp.tactics.mentality,
    opponentAvgOvr: oppAvgOvr,
    userAvgOvr,
    keyThreats,
    tacticalSummary,
    assistantRecommendation,
    recommendedPatch,
    opponentManagerName: opp.managerName,
    opponentArchetypeLabel: opp.managerArchetype
      ? opp.managerArchetype.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : undefined,
  };
}

/**
 * Generates 3 post-match press conference questions whose answers affect morale & board confidence.
 */
export function generatePostMatchPress(
  session: LiveMatchSession,
  playersById: ReadonlyMap<string, Player>,
  potmPlayerId?: string,
): PressQuestion[] {
  const side = session.userSide ?? "home";
  const userTeam = session[side];
  const oppTeam = side === "home" ? session.away : session.home;
  const gf = side === "home" ? session.homeGoals : session.awayGoals;
  const ga = side === "home" ? session.awayGoals : session.homeGoals;

  const shootoutWinner = session.shootout?.winner;
  const outcome = shootoutWinner
    ? shootoutWinner === side
      ? "win"
      : "loss"
    : gf > ga
      ? "win"
      : gf < ga
        ? "loss"
        : "draw";
  const occasion = session.occasion;
  const potmPlayer = potmPlayerId ? playersById.get(potmPlayerId) : undefined;
  const potmName = potmPlayer
    ? potmPlayer.displayName ?? `${potmPlayer.firstName} ${potmPlayer.lastName}`
    : "your standout performer";

  const hasRed = userTeam.sentOffIds.length > 0 || oppTeam.sentOffIds.length > 0;
  const hasInjury = userTeam.injuredIds.length > 0;
  const varReview = session.events.find((e) => e.type === "var_review");

  const q1: PressQuestion = {
    id: "press_result",
    topic: "Match Verdict",
    question:
      outcome === "win"
        ? shootoutWinner
          ? `Through on penalties against ${oppTeam.clubName}. How were your nerves?`
          : occasion?.kind === "derby"
            ? `You beat your local rivals ${gf}–${ga}. What does a derby win mean to this club?`
            : `${gf}–${ga} against ${oppTeam.clubName}. What pleased you most?`
        : outcome === "draw"
          ? `It finished ${gf}–${ga} against ${oppTeam.clubName}. Do you see that as a point gained or two dropped?`
          : shootoutWinner
            ? `Out on penalties against ${oppTeam.clubName}. How do you lift the players after that?`
            : occasion?.kind === "derby"
              ? `Losing a derby ${gf}–${ga} hurts. What do you say to the supporters tonight?`
              : `A ${gf}–${ga} defeat to ${oppTeam.clubName}. How do you explain it to the supporters?`,
    options:
      outcome === "win"
        ? [
            { tone: "praise", label: "Credit the players' courage and work rate — fully deserved.", moraleDelta: 4, boardDelta: 1 },
            { tone: "composed", label: "Good three points, but we stay grounded and focus on the next match.", moraleDelta: 2, boardDelta: 2 },
            { tone: "demanding", label: "Happy to win, though we should have been even more clinical.", moraleDelta: -1, boardDelta: 2 },
          ]
        : outcome === "draw"
          ? [
              { tone: "praise", label: "We competed well and showed real resilience out there.", moraleDelta: 3, boardDelta: 0 },
              { tone: "composed", label: "Fair reflection over 90 minutes — plenty to build on.", moraleDelta: 1, boardDelta: 1 },
              { tone: "demanding", label: "We created enough to win and must be sharper in both boxes.", moraleDelta: -1, boardDelta: 1 },
            ]
          : [
              { tone: "praise", label: "I take responsibility — the squad gave everything and will bounce back.", moraleDelta: 3, boardDelta: -1 },
              { tone: "composed", label: "Margins went against us today. We'll review the tape and fix it.", moraleDelta: 1, boardDelta: 1 },
              { tone: "demanding", label: "Standards slipped today and that won't be accepted at this club.", moraleDelta: -3, boardDelta: 2 },
            ],
  };

  const q2: PressQuestion = {
    id: "press_standout",
    topic: "Key Performance",
    question: outcome === "loss"
        ? `${potmName} was your best player today despite the result. Is that some comfort?`
        : `${potmName} caught the eye today. How important is that form to your season?`,
    options: [
      { tone: "praise", label: "Outstanding display — a true leader setting the tempo for everyone.", moraleDelta: 3, boardDelta: 1 },
      { tone: "composed", label: "Strong individual shift, made possible by the whole team's structure.", moraleDelta: 2, boardDelta: 1 },
      { tone: "demanding", label: "That's the baseline we expect every single week.", moraleDelta: 0, boardDelta: 1 },
    ],
  };

  const q3: PressQuestion = varReview
    ? {
        id: "press_incident",
        topic: "VAR & Officiating",
        question: `The video review in the ${varReview.minute}${varReview.minute % 10 === 1 && varReview.minute !== 11 ? "st" : varReview.minute % 10 === 2 && varReview.minute !== 12 ? "nd" : varReview.minute % 10 === 3 && varReview.minute !== 13 ? "rd" : "th"} minute was a talking point. What did you make of the call?`,
        options: [
          { tone: "composed", label: "The officials have a tough job — we respect the call and move on.", moraleDelta: 1, boardDelta: 2 },
          { tone: "praise", label: "Our players handled the delay with real maturity.", moraleDelta: 2, boardDelta: 1 },
          { tone: "demanding", label: "It disrupted the flow of the match and we need more consistency.", moraleDelta: 1, boardDelta: -1 },
        ],
      }
    : hasRed
      ? {
          id: "press_incident",
          topic: "Discipline",
          question: "The red card changed the complexion of the contest. Did emotions spill over?",
          options: [
            { tone: "composed", label: "We'll address discipline internally and learn from it.", moraleDelta: 1, boardDelta: 2 },
            { tone: "praise", label: "I'm proud of how the group adapted tactically under pressure.", moraleDelta: 3, boardDelta: 0 },
            { tone: "demanding", label: "Reckless challenges cost points — we must stay smarter.", moraleDelta: -2, boardDelta: 2 },
          ],
        }
      : hasInjury
        ? {
            id: "press_incident",
            topic: "Squad Depth",
            question: "Losing a player to injury is never ideal. How will the squad cope?",
            options: [
              { tone: "praise", label: "We trust our depth — it's a chance for someone else to step up.", moraleDelta: 3, boardDelta: 1 },
              { tone: "composed", label: "Our physios will assess the knock and manage recovery carefully.", moraleDelta: 1, boardDelta: 1 },
              { tone: "demanding", label: "The schedule is relentless, so everyone has to stay match-ready.", moraleDelta: 0, boardDelta: 1 },
            ],
          }
        : {
            id: "press_tactics",
            topic: "Tactical Approach",
            question: `You finished with ${userTeam.stats.possessionPct}% possession and ${userTeam.stats.shots} shots. Happy with the tactical plan?`,
            options: [
              { tone: "praise", label: "The players executed our pressing and shape brilliantly.", moraleDelta: 2, boardDelta: 1 },
              { tone: "composed", label: "Some promising patterns, and a few tweaks to work on in training.", moraleDelta: 1, boardDelta: 1 },
              { tone: "demanding", label: "We have another gear to reach as the season unfolds.", moraleDelta: 0, boardDelta: 1 },
            ],
          };

  return [q1, q2, q3];
}

export function describeTacticalPatch(patch: TacticalChangePatch): string {
  const parts: string[] = [];
  if (patch.formation) parts.push(`shape to ${patch.formation}`);
  if (patch.mentality) parts.push(`mentality to ${patch.mentality.replace(/_/g, " ")}`);
  if (patch.pressing) parts.push(`pressing to ${patch.pressing}`);
  if (patch.tempo) parts.push(`tempo to ${patch.tempo}`);
  if (patch.width) parts.push(`width to ${patch.width}`);
  if (patch.defensiveLine) parts.push(`line to ${patch.defensiveLine}`);
  if (patch.passingStyle) parts.push(`passing to ${patch.passingStyle}`);
  if (patch.playerInstruction) {
    parts.push(`player instruction (${patch.playerInstruction.instruction.replace(/_/g, " ")})`);
  }
  if (patch.playerRole) {
    parts.push(`player role (${patch.playerRole.role.replace(/_/g, " ")})`);
  }
  if (patch.cornerRoutine) {
    parts.push(`corners to ${patch.cornerRoutine.replace(/_/g, " ")}`);
  }
  if (patch.oppositionInstructions) {
    parts.push("opposition instructions");
  }
  return parts.length > 0 ? `Adjusted ${parts.join(", ")}` : "Updated tactics";
}

export function applyPatchToTactics(
  current: ClubTactics,
  patch: TacticalChangePatch,
): ClubTactics {
  const nextInstructions = { ...(current.playerInstructions ?? {}) };
  if (patch.playerInstruction) {
    nextInstructions[patch.playerInstruction.playerId] = patch.playerInstruction.instruction;
  }
  const nextRoles = { ...(current.playerRoles ?? {}) };
  if (patch.playerRole) {
    nextRoles[patch.playerRole.playerId] = patch.playerRole.role;
  }
  return {
    ...current,
    formation: patch.formation ?? current.formation,
    mentality: patch.mentality ?? current.mentality,
    pressing: patch.pressing ?? current.pressing,
    tempo: patch.tempo ?? current.tempo,
    width: patch.width ?? current.width,
    defensiveLine: patch.defensiveLine ?? current.defensiveLine,
    passingStyle: patch.passingStyle ?? current.passingStyle,
    playerInstructions: nextInstructions,
    playerRoles: nextRoles,
    captainId: patch.captainId ?? current.captainId,
    setPieceTakers: patch.setPieceTakers
      ? { ...(current.setPieceTakers ?? {}), ...patch.setPieceTakers }
      : current.setPieceTakers,
    cornerRoutine: patch.cornerRoutine ?? current.cornerRoutine,
    oppositionInstructions: patch.oppositionInstructions
      ? { ...(current.oppositionInstructions ?? {}), ...patch.oppositionInstructions }
      : current.oppositionInstructions,
    buildUpPlay: patch.buildUpPlay ?? current.buildUpPlay,
    attackCreation: patch.attackCreation ?? current.attackCreation,
    attackArea: patch.attackArea ?? current.attackArea,
    finalThird: patch.finalThird ?? current.finalThird,
    shootingPolicy: patch.shootingPolicy ?? current.shootingPolicy,
    customFormation:
      patch.customFormation !== undefined
        ? patch.customFormation
        : patch.formation && patch.formation !== current.formation
          ? null
          : current.customFormation,
  };
}
