import type { DatabaseFile } from "../data/schemas/database";
import { CORE_ATTRIBUTES, type CoreAttributeKey, type Position } from "../data/registry";
import type { Player } from "../data/schemas/player";
import { getAgeOnDate, getDayOfWeek } from "../core/calendar";
import { createRng } from "../core/prng";
import { calculatePlayerOverall } from "../core/tactics";
import { getClubWeeklyWageTotal } from "../transfers/transfers";
import { createInitialPlayerState } from "../career/availability";
import { derivePlayerTraits, selectDressingRoomLeaders } from "../career/traits";
import { getCachedPlayerTraits, getDatabaseIndexes } from "../game/indexes";
import type { GameState, NewsItem } from "../game/types";
import type {
  ClubOperationsState,
  FacilityKey,
  FinanceTransaction,
  SponsorDeal,
  StaffMember,
  StaffRole,
  TrainingFocus,
  TrainingIntensity,
  YouthProspect,
} from "./types";

const SPONSOR_BRANDS = [
  "Apex Mobility",
  "NorthStar Energy",
  "Veloce Telecom",
  "Solstice Airlines",
  "Meridian Bank",
  "TerraGrid Tech",
  "Kestrel Sports",
  "Helios Cloud",
  "Cinder Coffee",
  "Harbor Logistics",
] as const;

const STAFF_FIRST_NAMES = [
  "Marco",
  "Elena",
  "Gavin",
  "Sonia",
  "Henrik",
  "Nadia",
  "Tomas",
  "Claire",
  "Rafael",
  "Lukas",
  "Amina",
  "Callum",
] as const;

const STAFF_LAST_NAMES = [
  "Ferri",
  "Bramwell",
  "Vargas",
  "Lindholm",
  "Kowalski",
  "Moreau",
  "Sato",
  "Okafor",
  "Richter",
  "Almeida",
  "Bauer",
  "Sinclair",
] as const;

const YOUTH_FIRST_NAMES = [
  "Leo",
  "Noah",
  "Hugo",
  "Owen",
  "Mateo",
  "Jude",
  "Sam",
  "Theo",
  "Kai",
  "Enzo",
  "Toby",
  "Luca",
] as const;

const YOUTH_LAST_NAMES = [
  "Ashford",
  "Castillo",
  "Moretti",
  "Weber",
  "Mercer",
  "Ribeiro",
  "Keller",
  "Lacroix",
  "Dawson",
  "Novak",
  "Vidal",
  "Nolan",
] as const;

const YOUTH_POSITIONS: readonly Position[] = [
  "GK",
  "CB",
  "LB",
  "RB",
  "DM",
  "CM",
  "AM",
  "LW",
  "RW",
  "ST",
];

const TRAINING_FOCUS_ATTRIBUTES: Record<TrainingFocus, readonly CoreAttributeKey[]> = {
  balanced: ["passing", "stamina", "positioning", "composure"],
  attacking: ["finishing", "shooting", "dribbling", "vision"],
  defending: ["tackling", "marking", "heading", "positioning"],
  fitness: ["pace", "acceleration", "stamina", "strength"],
  tactical: ["vision", "decisions", "composure", "passing"],
};

const STAFF_SPECIALTIES: Record<StaffRole, string> = {
  assistant: "Match preparation & morale support",
  coach: "Boosts weekly player attribute growth",
  scout: "Improves transfer & market insight",
  physio: "Speeds up fitness & injury recovery",
  youth_coach: "Raises academy prospect potential",
};

function generateProspect(
  id: string,
  nationId: string,
  season: number,
  academyLevel: number,
  youthCoachRating: number,
  seed: string,
): YouthProspect {
  const rng = createRng(seed);
  const position = rng.pick(YOUTH_POSITIONS);
  const age = rng.int(16, 18);
  const birthYear = season - age;
  const birthMonth = String(rng.int(1, 12)).padStart(2, "0");
  const birthDay = String(rng.int(1, 28)).padStart(2, "0");

  const baseOvr = Math.min(
    74,
    Math.max(48, 50 + academyLevel * 3 + Math.round((youthCoachRating - 60) * 0.15) + rng.int(-4, 6)),
  );
  const potential = Math.min(
    95,
    Math.max(baseOvr + 6, baseOvr + rng.int(10, 24) + academyLevel * 2),
  );

  const attributes = {} as Record<CoreAttributeKey, number>;
  for (const key of CORE_ATTRIBUTES) {
    let val = baseOvr + rng.int(-8, 8);
    if (position === "GK") {
      val = key === "goalkeeping" ? baseOvr + rng.int(2, 10) : Math.max(15, baseOvr - 20 + rng.int(-6, 6));
    } else if (key === "goalkeeping") {
      val = rng.int(10, 20);
    }
    attributes[key] = Math.max(10, Math.min(95, val));
  }

  return {
    id,
    firstName: rng.pick(YOUTH_FIRST_NAMES),
    lastName: rng.pick(YOUTH_LAST_NAMES),
    dateOfBirth: `${birthYear}-${birthMonth}-${birthDay}`,
    nationId,
    position,
    preferredFoot: rng.chance(0.24) ? "left" : rng.chance(0.92) ? "right" : "both",
    heightCm: position === "GK" ? rng.int(184, 196) : rng.int(168, 191),
    estimatedOvr: baseOvr,
    potential,
    attributes,
  };
}

function generateStaffMember(
  id: string,
  role: StaffRole,
  clubRep: number,
  seed: string,
): StaffMember {
  const rng = createRng(seed);
  const rating = Math.max(48, Math.min(92, Math.round(clubRep * 0.75 + rng.int(2, 22))));
  const weeklyWageEur = Math.round((1_500 + Math.pow(rating / 20, 2.6) * 450) / 250) * 250;

  return {
    id,
    name: `${rng.pick(STAFF_FIRST_NAMES)} ${rng.pick(STAFF_LAST_NAMES)}`,
    role,
    rating,
    weeklyWageEur,
    specialty: STAFF_SPECIALTIES[role],
  };
}

function generateSponsorDeal(
  id: string,
  clubRep: number,
  season: number,
  seed: string,
): SponsorDeal {
  const rng = createRng(seed);
  const tier: SponsorDeal["tier"] =
    clubRep >= 80 ? "global" : clubRep >= 65 ? "national" : "local";
  const baseAnnual =
    tier === "global"
      ? rng.int(8_000_000, 18_000_000)
      : tier === "national"
        ? rng.int(3_000_000, 8_000_000)
        : rng.int(1_000_000, 3_500_000);

  const annualValueEur = Math.round(baseAnnual / 100_000) * 100_000;
  return {
    id,
    name: rng.pick(SPONSOR_BRANDS),
    annualValueEur,
    weeklyValueEur: Math.round(annualValueEur / 52),
    expiresSeason: season + rng.int(2, 4),
    tier,
  };
}

export function createInitialClubOperations(
  db: DatabaseFile,
  userClubId: string,
  season: number,
  seed: number,
): ClubOperationsState {
  const club = db.clubs.find((c) => c.id === userClubId);
  const rep = club?.reputation ?? 65;
  const nationId = club?.nationId ?? db.nations[0]?.id ?? "n_ENG";

  const baseLevel = rep >= 82 ? 3 : rep >= 68 ? 2 : 1;
  const cashBalanceEur = Math.round((3_500_000 * Math.pow(rep / 55, 2.5)) / 50_000) * 50_000;

  const initialSponsor = generateSponsorDeal(`sp_init_${season}`, rep, season, `sp:${seed}:0`);
  const availableSponsorOffers = [1, 2, 3].map((i) =>
    generateSponsorDeal(`sp_offer_${season}_${i}`, rep, season, `sp:${seed}:${i}`),
  );

  const staff: StaffMember[] = [
    generateStaffMember("st_init_coach", "coach", rep, `st:${seed}:coach`),
    generateStaffMember("st_init_physio", "physio", rep, `st:${seed}:physio`),
    generateStaffMember("st_init_youth", "youth_coach", rep, `st:${seed}:youth`),
  ];

  const allRoles: StaffRole[] = ["assistant", "coach", "scout", "physio", "youth_coach"];
  const staffMarket: StaffMember[] = Array.from({ length: 8 }, (_, idx) =>
    generateStaffMember(
      `st_mkt_${idx + 1}`,
      allRoles[idx % allRoles.length],
      Math.min(92, rep + 6),
      `st-mkt:${seed}:${idx}`,
    ),
  );

  const youthCoachRating = staff.find((s) => s.role === "youth_coach")?.rating ?? 65;
  const youthProspects = Array.from({ length: 5 }, (_, idx) =>
    generateProspect(
      `yp_${season}_${idx + 1}`,
      nationId,
      season,
      baseLevel,
      youthCoachRating,
      `yp:${seed}:${season}:${idx}`,
    ),
  );

  return {
    cashBalanceEur: Math.max(1_500_000, cashBalanceEur),
    sponsors: [initialSponsor],
    availableSponsorOffers,
    facilities: {
      training: baseLevel,
      academy: baseLevel,
      stadium: baseLevel,
    },
    staff,
    staffMarket,
    trainingFocus: "balanced",
    trainingIntensity: "medium",
    youthProspects,
    ledger: [],
  };
}

export function getFacilityUpgradeCost(facility: FacilityKey, currentLevel: number): number {
  const base = facility === "stadium" ? 4_500_000 : facility === "training" ? 2_500_000 : 2_000_000;
  return base * currentLevel;
}

export type ClubActionResult =
  | { ok: true; state: GameState; message: string }
  | { ok: false; state: GameState; message: string };

export function upgradeFacility(state: GameState, facility: FacilityKey): ClubActionResult {
  const currentLevel = state.clubOps.facilities[facility];
  if (currentLevel >= 5) {
    return { ok: false, state, message: "This facility is already at maximum level (5)." };
  }

  const cost = getFacilityUpgradeCost(facility, currentLevel);
  if (state.clubOps.cashBalanceEur < cost) {
    return {
      ok: false,
      state,
      message: `Insufficient club cash — upgrade requires €${(cost / 1_000_000).toFixed(1)}M.`,
    };
  }

  const nextLevel = currentLevel + 1;
  const tx: FinanceTransaction = {
    id: `tx_${state.currentDate}_fac_${facility}_${nextLevel}`,
    date: state.currentDate,
    type: "expense",
    category: "facility",
    amountEur: cost,
    description: `Upgraded ${facility} facility to Level ${nextLevel}`,
  };

  const updatedClubs =
    facility === "stadium"
      ? state.database.clubs.map((c) =>
          c.id === state.userClubId
            ? { ...c, stadium: { ...c.stadium, capacity: c.stadium.capacity + 3500 } }
            : c,
        )
      : state.database.clubs;

  const newsItem: NewsItem = {
    id: `news_${tx.id}`,
    date: state.currentDate,
    category: "finance",
    headline: `${facility[0].toUpperCase() + facility.slice(1)} upgraded to Level ${nextLevel}`,
    body: `The club invested €${(cost / 1_000_000).toFixed(1)}M to upgrade ${facility} facilities to Level ${nextLevel}.${facility === "stadium" ? " Stadium capacity expanded by 3,500 seats." : ""}`,
    read: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      database: { ...state.database, clubs: updatedClubs },
      clubOps: {
        ...state.clubOps,
        cashBalanceEur: state.clubOps.cashBalanceEur - cost,
        facilities: { ...state.clubOps.facilities, [facility]: nextLevel },
        ledger: [tx, ...state.clubOps.ledger].slice(0, 80),
      },
      news: [newsItem, ...state.news].slice(0, 100),
    },
    message: `Upgraded ${facility} to Level ${nextLevel}!`,
  };
}

export function signSponsorDeal(state: GameState, offerId: string): ClubActionResult {
  if (state.clubOps.sponsors.length >= 3) {
    return { ok: false, state, message: "Maximum 3 active sponsor deals allowed." };
  }
  const offer = state.clubOps.availableSponsorOffers.find((s) => s.id === offerId);
  if (!offer) {
    return { ok: false, state, message: "Sponsor offer not found." };
  }

  const newsItem: NewsItem = {
    id: `news_sp_${offer.id}`,
    date: state.currentDate,
    category: "finance",
    headline: `New sponsor signed: ${offer.name}`,
    body: `${offer.name} has signed a sponsorship deal worth €${(offer.annualValueEur / 1_000_000).toFixed(1)}M per year through ${offer.expiresSeason}.`,
    read: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      clubOps: {
        ...state.clubOps,
        sponsors: [...state.clubOps.sponsors, offer],
        availableSponsorOffers: state.clubOps.availableSponsorOffers.filter((s) => s.id !== offerId),
      },
      news: [newsItem, ...state.news].slice(0, 100),
    },
    message: `Signed sponsorship with ${offer.name}!`,
  };
}

export function hireStaff(state: GameState, staffId: string): ClubActionResult {
  const candidate = state.clubOps.staffMarket.find((s) => s.id === staffId);
  if (!candidate) {
    return { ok: false, state, message: "Staff candidate is no longer available." };
  }

  // Replace existing staff member in the same role (1 specialist per role)
  const remainingStaff = state.clubOps.staff.filter((s) => s.role !== candidate.role);
  const nextMarket = state.clubOps.staffMarket.filter((s) => s.id !== staffId);

  return {
    ok: true,
    state: {
      ...state,
      clubOps: {
        ...state.clubOps,
        staff: [...remainingStaff, candidate],
        staffMarket: nextMarket,
      },
    },
    message: `Hired ${candidate.name} (${candidate.role.replace("_", " ")}, Rating ${candidate.rating}).`,
  };
}

export function fireStaff(state: GameState, staffId: string): ClubActionResult {
  const target = state.clubOps.staff.find((s) => s.id === staffId);
  if (!target) {
    return { ok: false, state, message: "Staff member not found." };
  }

  return {
    ok: true,
    state: {
      ...state,
      clubOps: {
        ...state.clubOps,
        staff: state.clubOps.staff.filter((s) => s.id !== staffId),
      },
    },
    message: `Released ${target.name} from the backroom staff.`,
  };
}

export function setTrainingPlan(
  state: GameState,
  focus: TrainingFocus,
  intensity: TrainingIntensity,
): GameState {
  return {
    ...state,
    clubOps: {
      ...state.clubOps,
      trainingFocus: focus,
      trainingIntensity: intensity,
    },
  };
}

export function promoteYouthProspect(state: GameState, prospectId: string): ClubActionResult {
  const prospect = state.clubOps.youthProspects.find((p) => p.id === prospectId);
  if (!prospect) {
    return { ok: false, state, message: "Youth prospect not found." };
  }

  const newPlayer: Player = {
    id: `p_youth_${prospect.id}`,
    firstName: prospect.firstName,
    lastName: prospect.lastName,
    dateOfBirth: prospect.dateOfBirth,
    nationId: prospect.nationId,
    clubId: state.userClubId,
    positions: {
      primary: prospect.position,
      secondary: [],
    },
    preferredFoot: prospect.preferredFoot,
    heightCm: prospect.heightCm,
    marketValueEur: Math.max(250_000, prospect.estimatedOvr * 25_000),
    contract: {
      expiresYear: state.season + 3,
      weeklyWageEur: 2_000,
    },
    attributes: prospect.attributes,
    potential: prospect.potential,
  };

  const newsItem: NewsItem = {
    id: `news_youth_${prospect.id}`,
    date: state.currentDate,
    category: "youth",
    headline: `Academy graduate promoted: ${prospect.firstName} ${prospect.lastName}`,
    body: `${prospect.firstName} ${prospect.lastName} (${prospect.position}) has signed a first-team contract from the youth academy.`,
    read: false,
  };

  return {
    ok: true,
    state: {
      ...state,
      database: {
        ...state.database,
        players: [...state.database.players, newPlayer],
      },
      playerStateById: {
        ...state.playerStateById,
        [newPlayer.id]: createInitialPlayerState({ morale: 82, sharpness: 75 }),
      },
      clubOps: {
        ...state.clubOps,
        youthProspects: state.clubOps.youthProspects.filter((p) => p.id !== prospectId),
      },
      news: [newsItem, ...state.news].slice(0, 100),
    },
    message: `Promoted ${prospect.firstName} ${prospect.lastName} to the senior squad!`,
  };
}

export function recordHomeMatchdayIncome(state: GameState, opponentName: string): GameState {
  const club = state.database.clubs.find((c) => c.id === state.userClubId);
  if (!club) return state;

  const rng = createRng(`gate:${state.seed}:${state.currentDate}`);
  const attendancePct = Math.min(0.99, 0.72 + state.clubOps.facilities.stadium * 0.04 + rng.next() * 0.08);
  const attendance = Math.round(club.stadium.capacity * attendancePct);
  const ticketPrice = 24 + state.clubOps.facilities.stadium * 5;
  const revenue = Math.round((attendance * ticketPrice) / 1_000) * 1_000;

  const tx: FinanceTransaction = {
    id: `tx_${state.currentDate}_gate`,
    date: state.currentDate,
    type: "income",
    category: "matchday",
    amountEur: revenue,
    description: `Matchday gate receipts vs ${opponentName} (${attendance.toLocaleString()} fans)`,
  };

  return {
    ...state,
    clubOps: {
      ...state.clubOps,
      cashBalanceEur: state.clubOps.cashBalanceEur + revenue,
      ledger: [tx, ...state.clubOps.ledger].slice(0, 80),
    },
  };
}

export function setMentoringPair(
  state: GameState,
  mentorId: string,
  menteeId: string,
): ClubActionResult {
  if (mentorId === menteeId) {
    return { ok: false, state, message: "A player cannot mentor themselves." };
  }
  const squad = state.database.players.filter((p) => p.clubId === state.userClubId);
  const mentor = squad.find((p) => p.id === mentorId);
  const mentee = squad.find((p) => p.id === menteeId);
  if (!mentor || !mentee) {
    return { ok: false, state, message: "Both players must be in your squad." };
  }
  const current = state.dressingRoom ?? {
    cohesion: 72,
    leaderIds: selectDressingRoomLeaders(squad),
    mentoringPairs: [],
  };
  const filtered = current.mentoringPairs.filter(
    (pair) => pair.menteeId !== menteeId && pair.mentorId !== mentorId,
  );
  if (filtered.length >= 3) {
    return { ok: false, state, message: "Maximum of 3 active mentoring pairs at a time." };
  }
  return {
    ok: true,
    state: {
      ...state,
      dressingRoom: {
        ...current,
        mentoringPairs: [...filtered, { mentorId, menteeId }],
      },
    },
    message: `${mentor.firstName} ${mentor.lastName} is now mentoring ${mentee.firstName} ${mentee.lastName}.`,
  };
}

export function removeMentoringPair(state: GameState, menteeId: string): GameState {
  if (!state.dressingRoom) return state;
  return {
    ...state,
    dressingRoom: {
      ...state.dressingRoom,
      mentoringPairs: state.dressingRoom.mentoringPairs.filter((p) => p.menteeId !== menteeId),
    },
  };
}

/**
 * Runs weekly finances (Mondays), weekly training growth, tactical familiarity,
 * veteran-to-youth mentoring, and physio recovery bonus.
 */
export function runDailyClubOperations(state: GameState): GameState {
  const ops = state.clubOps;
  const physioRating = ops.staff.find((s) => s.role === "physio")?.rating ?? 60;
  const extraPhysioRecovery = physioRating >= 80 ? 3 : physioRating >= 68 ? 2 : 1;

  // An assistant keeps players who are out of the team closer to match pace.
  const assistantRating = ops.staff.find((s) => s.role === "assistant")?.rating ?? 0;
  const extraSharpness =
    getDayOfWeek(state.currentDate) !== 1 || assistantRating === 0 ? 0 : assistantRating >= 80 ? 5 : 3;

  // Apply small physio fitness bonus to user squad (iron_man recovers even faster)
  const indexes = getDatabaseIndexes(state.database);
  const userSquad = indexes.playersByClubId.get(state.userClubId) ?? [];
  let nextPlayerStates: Record<string, typeof state.playerStateById[string]> = state.playerStateById;
  let copiedStates = false;
  const ensureMutableStates = () => {
    if (!copiedStates) {
      nextPlayerStates = { ...state.playerStateById };
      copiedStates = true;
    }
    return nextPlayerStates;
  };

  for (const p of userSquad) {
    const ps = nextPlayerStates[p.id];
    if (ps) {
      const ironBonus = getCachedPlayerTraits(p).includes("iron_man") ? 2 : 0;
      const nextFitness = Math.min(100, ps.fitness + extraPhysioRecovery + ironBonus);
      const nextSharpness =
        extraSharpness > 0 && ps.daysSincePlayed > 7 && ps.injuryDays === 0
          ? Math.max(ps.sharpness, Math.min(80, ps.sharpness + extraSharpness))
          : ps.sharpness;
      if (nextFitness !== ps.fitness || nextSharpness !== ps.sharpness) {
        ensureMutableStates()[p.id] = {
          ...ps,
          fitness: nextFitness,
          sharpness: nextSharpness,
        };
      }
    }
  }

  // Only run weekly finances & training tick on Mondays (day === 1)
  if (getDayOfWeek(state.currentDate) !== 1) {
    return copiedStates ? { ...state, playerStateById: nextPlayerStates } : state;
  }

  // 1. Weekly Finances
  const sponsorIncome = ops.sponsors.reduce((sum, s) => sum + s.weeklyValueEur, 0);
  const playerWages = getClubWeeklyWageTotal(state, state.userClubId);
  const staffWages = ops.staff.reduce((sum, s) => sum + s.weeklyWageEur, 0);
  const newTx: FinanceTransaction[] = [];

  if (sponsorIncome > 0) {
    newTx.push({
      id: `tx_${state.currentDate}_sponsors`,
      date: state.currentDate,
      type: "income",
      category: "sponsor",
      amountEur: sponsorIncome,
      description: `Weekly sponsorship payments (${ops.sponsors.length} active deal${ops.sponsors.length === 1 ? "" : "s"})`,
    });
  }
  newTx.push({
    id: `tx_${state.currentDate}_wages`,
    date: state.currentDate,
    type: "expense",
    category: "wages",
    amountEur: playerWages,
    description: `Weekly player wages (${userSquad.length} players)`,
  });
  if (staffWages > 0) {
    newTx.push({
      id: `tx_${state.currentDate}_staff`,
      date: state.currentDate,
      type: "expense",
      category: "staff",
      amountEur: staffWages,
      description: `Weekly backroom staff wages (${ops.staff.length} staff)`,
    });
  }

  const nextCash = ops.cashBalanceEur + sponsorIncome - playerWages - staffWages;

  // 2. Weekly Training Development + Veteran Mentoring + Tactical Familiarity
  const coachRating = ops.staff.find((s) => s.role === "coach")?.rating ?? 60;
  const focusAttrs = TRAINING_FOCUS_ATTRIBUTES[ops.trainingFocus];
  const intensityProb =
    ops.trainingIntensity === "high" ? 0.24 : ops.trainingIntensity === "medium" ? 0.16 : 0.09;
  const facilityBonus = ops.facilities.training * 0.025 + (coachRating - 60) * 0.002;
  const fitnessCost =
    ops.trainingIntensity === "high" ? 6 : ops.trainingIntensity === "medium" ? 3 : 0;

  const mentorByMentee = new Map(
    (state.dressingRoom?.mentoringPairs ?? []).map((pair) => [pair.menteeId, pair.mentorId]),
  );
  const squadById = new Map(userSquad.map((p) => [p.id, p]));
  const rng = createRng(`train:${state.seed}:${state.currentDate}`);

  const updatedPlayers = state.database.players.map((p) => {
    if (p.clubId !== state.userClubId || !p.attributes) return p;

    if (fitnessCost > 0 && nextPlayerStates[p.id]) {
      const curPs = nextPlayerStates[p.id];
      const nextFit = Math.max(40, curPs.fitness - fitnessCost);
      if (nextFit !== curPs.fitness) {
        ensureMutableStates()[p.id] = {
          ...curPs,
          fitness: nextFit,
        };
      }
    }

    const age = getAgeOnDate(p.dateOfBirth, state.currentDate);
    const ovr = calculatePlayerOverall(p);
    const pot = p.potential ?? ovr;
    let nextAttrs = p.attributes;
    let changed = false;

    if (age <= 28 && ovr < pot) {
      const ageFactor = age <= 21 ? 1.35 : age <= 24 ? 1.0 : 0.65;
      const proBonus = derivePlayerTraits(p).includes("model_professional") ? 1.25 : 1.0;
      if (rng.chance((intensityProb + facilityBonus) * ageFactor * proBonus)) {
        const targetAttr = rng.pick(focusAttrs);
        const curVal = nextAttrs[targetAttr] ?? 50;
        if (curVal < 98) {
          nextAttrs = { ...nextAttrs, [targetAttr]: Math.min(99, curVal + 1) };
          changed = true;
        }
      }
    }

    // Mentoring bonus for U22 mentees paired with an experienced mentor
    const mentorId = mentorByMentee.get(p.id);
    const mentor = mentorId ? squadById.get(mentorId) : undefined;
    if (mentor && age <= 22 && ovr < pot) {
      const mentorTraits = derivePlayerTraits(mentor);
      const mentorChance = mentorTraits.includes("model_professional") || mentorTraits.includes("leader") ? 0.24 : 0.14;
      if (rng.chance(mentorChance)) {
        const mentalKey = rng.pick(["composure", "decisions", "positioning"] as const);
        const curVal = nextAttrs[mentalKey] ?? 50;
        if (curVal < 95) {
          nextAttrs = { ...nextAttrs, [mentalKey]: Math.min(99, curVal + 1) };
          changed = true;
        }
      }
    }

    return changed ? { ...p, attributes: nextAttrs } : p;
  });

  // Grow active formation familiarity on Mondays
  const userTactics = state.tacticsByClubId[state.userClubId];
  let nextTacticsByClubId = state.tacticsByClubId;
  if (userTactics) {
    const curFam = userTactics.familiarityByFormation?.[userTactics.formation] ?? 72;
    const famGain = ops.trainingFocus === "tactical" ? 3 : 1;
    nextTacticsByClubId = {
      ...state.tacticsByClubId,
      [state.userClubId]: {
        ...userTactics,
        familiarityByFormation: {
          ...(userTactics.familiarityByFormation ?? {}),
          [userTactics.formation]: Math.min(100, curFam + famGain),
        },
      },
    };
  }

  return {
    ...state,
    database: {
      ...state.database,
      players: updatedPlayers,
    },
    tacticsByClubId: nextTacticsByClubId,
    playerStateById: nextPlayerStates,
    clubOps: {
      ...ops,
      cashBalanceEur: nextCash,
      ledger: [...newTx, ...ops.ledger].slice(0, 80),
    },
  };
}
