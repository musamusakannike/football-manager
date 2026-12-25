/**
 * Match commentary. Lines are chosen by hashing the moment (minute, player, club) instead of
 * drawing from the match RNG, so adding or rewording a line can never change a result.
 * Every line describes what the 2D highlight for the same event shows.
 */
import type { Player } from "../data/schemas/player";
import { hashString } from "../core/prng";
import type { MatchEnvironment, MatchOccasion, PenaltyKick, ShotRecord } from "./types";

type Situation = ShotRecord["situation"];

function full(p: Player | undefined): string {
  if (!p) return "A player";
  return p.displayName ?? `${p.firstName} ${p.lastName}`;
}

function last(p: Player | undefined): string {
  if (!p) return "The player";
  return p.lastName || p.displayName || p.firstName;
}

function pick(key: string, lines: readonly string[]): string {
  return lines[hashString(key) % lines.length];
}

/** How the chance was made, matching the passes drawn on the pitch. */
function buildUp(situation: Situation, assister: Player | undefined, key: string): string {
  if (situation === "penalty" || situation === "free_kick") return "";
  const a = last(assister);
  if (!assister) {
    return situation === "corner" ? "The corner drops loose. " : "";
  }
  if (situation === "counter") {
    return pick(`b:${key}`, [
      `${a} wins it high and plays it forward first time. `,
      `Turnover! ${a} breaks the line at once. `,
      `They are caught upfield and ${a} releases the pass. `,
    ]);
  }
  if (situation === "cross") {
    return pick(`b:${key}`, [
      `${a} gets to the byline and swings it over. `,
      `Lovely delivery from ${a}. `,
      `${a} finds a yard out wide and crosses. `,
    ]);
  }
  if (situation === "corner") {
    return pick(`b:${key}`, [`${a}'s corner is met well. `, `${a} whips the corner in. `]);
  }
  return pick(`b:${key}`, [
    `${a} threads it through. `,
    `Neat work by ${a} to open them up. `,
    `${a} slides the ball between two defenders. `,
    `Patient passing, then ${a} finds the gap. `,
  ]);
}

export function kickoff(p: {
  home: string;
  away: string;
  env: MatchEnvironment;
  occasion?: MatchOccasion;
}): string {
  const weather: Record<MatchEnvironment["weather"], string> = {
    clear: "clear skies",
    overcast: "grey skies",
    rain: "steady rain, so the ball will skid",
    windy: "a swirling wind",
    snow: "snow falling, and heavy legs expected",
  };
  const lead = p.occasion ? `${p.occasion.label} at ${p.env.stadiumName}.` : `We're off at ${p.env.stadiumName}.`;
  return `${lead} ${p.home} kick off against ${p.away} in front of ${p.env.attendance.toLocaleString("en-GB")}, under ${weather[p.env.weather]}.`;
}

export function goal(p: {
  minute: number;
  addedMinute?: number;
  shooter: Player;
  assister?: Player;
  club: string;
  opponent: string;
  isHeader: boolean;
  situation: Situation;
  distance: number;
  goalsFor: number;
  goalsAgainst: number;
  scoreLine: string;
  /** Context callouts (computed without consuming RNG) */
  matchGoalNumber?: number;
  seasonGoalTotal?: number;
  isDebut?: boolean;
  isBigGamePlayer?: boolean;
}): string {
  const key = `${p.minute}:${p.shooter.id}:${p.goalsFor}`;
  const name = full(p.shooter);
  let finish: string;
  if (p.situation === "penalty") {
    finish = pick(key, [
      `${name} sends the keeper the wrong way from the spot.`,
      `${name} smashes the penalty into the corner.`,
      `${name} waits, waits, and rolls the penalty home.`,
    ]);
  } else if (p.situation === "free_kick") {
    finish = pick(key, [
      `${name} bends the free kick over the wall and in!`,
      `${name} whips the free kick inside the post!`,
    ]);
  } else if (p.isHeader) {
    finish = pick(key, [
      `${name} rises highest and heads it in.`,
      `${name} powers a header past the keeper.`,
      `${name} glances it into the far corner.`,
    ]);
  } else if (p.distance > 20) {
    finish = pick(key, [
      `${name} lets fly from distance, and it flies in!`,
      `${name} finds the top corner from outside the box!`,
    ]);
  } else if (p.distance < 10) {
    finish = pick(key, [
      `${name} can't miss from there.`,
      `${name} taps it in from close range.`,
      `${name} is in the right place to turn it home.`,
    ]);
  } else {
    finish = pick(key, [
      `${name} drills it low into the corner.`,
      `${name} stays calm and slots it past the keeper.`,
      `${name} takes a touch and buries it.`,
      `${name} hits it early and beats the keeper at the near post.`,
      `${name} curls it into the far corner.`,
    ]);
  }

  const { goalsFor: gf, goalsAgainst: ga, minute } = p;
  const late = minute >= 80;
  const stoppage = Boolean(p.addedMinute && minute >= 90);
  const meaning =
    gf === ga
      ? stoppage
        ? `Stoppage-time drama: ${p.club} rescue it at the death!`
        : late
          ? `Late drama: ${p.club} are level!`
          : `${p.club} are back level.`
      : gf === ga + 1
        ? ga === 0 && gf === 1
          ? `${p.club} lead.`
          : stoppage
            ? `STOPPAGE-TIME WINNER?! ${p.club} snatch the lead!`
            : late
              ? `${p.club} hit the front late on!`
              : `${p.club} are ahead.`
        : gf > ga
          ? gf - ga >= 3
            ? `${p.club} are running away with this.`
            : `Breathing space for ${p.club}.`
          : late
            ? `Surely too late, but ${p.club} have one back.`
            : `${p.club} have hope again.`;

  let tag = "";
  if (p.matchGoalNumber && p.matchGoalNumber >= 3) {
    tag = " That completes the hat-trick!";
  } else if (p.isDebut && p.matchGoalNumber === 1) {
    tag = " A dream debut goal!";
  } else if (p.seasonGoalTotal && (p.seasonGoalTotal === 10 || p.seasonGoalTotal === 15 || p.seasonGoalTotal === 20 || p.seasonGoalTotal === 25 || p.seasonGoalTotal === 30)) {
    tag = ` Goal number ${p.seasonGoalTotal} of the season!`;
  } else if (p.matchGoalNumber === 2) {
    tag = " A second of the match!";
  } else if (p.isBigGamePlayer) {
    tag = " Built for the biggest stage.";
  }

  return `GOAL! ${buildUp(p.situation, p.assister, key)}${finish} ${meaning}${tag} (${p.scoreLine})`;
}

export function saved(p: {
  minute: number;
  shooter: Player;
  assister?: Player;
  keeper?: Player;
  club: string;
  isHeader: boolean;
  corner: boolean;
  xg: number;
  situation: Situation;
}): string {
  const key = `s:${p.minute}:${p.shooter.id}`;
  const k = full(p.keeper);
  const s = full(p.shooter);
  const effort = p.isHeader ? "header" : "shot";
  const stop =
    p.xg >= 0.24
      ? pick(key, [
          `What a save! ${k} somehow keeps out ${s}'s ${effort}.`,
          `${s} looks certain to score, but ${k} gets a hand to it!`,
          `Big stop from ${k}. ${s} can't believe it.`,
        ])
      : pick(key, [
          `${s}'s ${effort} is well held by ${k}.`,
          `${k} gets down to stop ${s}'s ${effort}.`,
          `${s} tests ${k}, who is equal to it.`,
          `Straight at ${k} from ${s}.`,
        ]);
  return `${buildUp(p.situation, p.assister, key)}${stop}${p.corner ? " Corner." : ""}`;
}

export function missed(p: {
  minute: number;
  shooter: Player;
  assister?: Player;
  club: string;
  isHeader: boolean;
  over: boolean;
  xg: number;
  situation: Situation;
}): string {
  const key = `m:${p.minute}:${p.shooter.id}`;
  const s = full(p.shooter);
  const where = p.over ? "over the bar" : "wide of the post";
  const verb = p.isHeader ? "heads" : "puts";
  const line =
    p.xg >= 0.2
      ? pick(key, [
          `Big chance wasted! ${s} ${verb} it ${where}.`,
          `${s} has to score there, but it goes ${where}.`,
          `Head in hands for ${s}: ${where} with only the keeper to beat.`,
        ])
      : pick(key, [
          `${s} ${verb} it ${where}.`,
          `${s} tries it, but it drifts ${where}.`,
          `${s} snatches at the chance and it goes ${where}.`,
        ]);
  return `${buildUp(p.situation, p.assister, key)}${line}`;
}

export function blocked(p: {
  minute: number;
  shooter: Player;
  blocker: Player;
  club: string;
  corner: boolean;
}): string {
  const key = `bl:${p.minute}:${p.shooter.id}`;
  const line = pick(key, [
    `${full(p.shooter)} shoots, and ${full(p.blocker)} throws a body in the way.`,
    `Brave block by ${full(p.blocker)} to deny ${full(p.shooter)}.`,
    `${full(p.shooter)} pulls the trigger but ${full(p.blocker)} reads it.`,
  ]);
  return `${line}${p.corner ? " Corner." : ""}`;
}

export function woodwork(p: { minute: number; shooter: Player; club: string; bar: boolean }): string {
  const part = p.bar ? "crossbar" : "post";
  return pick(`w:${p.minute}:${p.shooter.id}`, [
    `Off the ${part}! ${full(p.shooter)} is inches away for ${p.club}.`,
    `The ${part} saves them! ${full(p.shooter)} beats the keeper but not the frame.`,
    `${full(p.shooter)} rattles the ${part}. So close for ${p.club}.`,
  ]);
}

export function shootoutKick(p: {
  kick: PenaltyKick;
  taker?: Player;
  keeper?: Player;
  club: string;
  score: string;
  n: number;
}): string {
  const key = `so:${p.n}:${p.taker?.id ?? ""}`;
  const t = full(p.taker);
  const k = full(p.keeper);
  const lead = p.kick.suddenDeath ? "Sudden death. " : "";
  const line =
    p.kick.outcome === "scored"
      ? pick(key, [
          `${t} sends the keeper the wrong way.`,
          `${t} smashes it into the roof of the net.`,
          `No nerves from ${t}. Bottom corner.`,
        ])
      : p.kick.outcome === "saved"
        ? pick(key, [
            `SAVED! ${k} guesses right and stops ${t}.`,
            `${k} gets a strong hand to it! ${t} is denied.`,
          ])
        : pick(key, [`MISSED! ${t} leans back and puts it over.`, `${t} drags it wide! Agony for ${p.club}.`]);
  return `${lead}${line} (${p.score})`;
}
