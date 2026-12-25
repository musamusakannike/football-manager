import { hashString } from "../core/prng";
import { computeLeagueTable } from "../league/standings";
import { getDatabaseIndexes } from "../game/indexes";
import type { GameState } from "../game/types";
import { playerName } from "./availability";

export type BreakingNewsKind =
  | "appointment"
  | "big_win"
  | "transfer"
  | "sacking"
  | "trophy"
  | "derby";

export interface BreakingNewsCardData {
  id: string;
  kind: BreakingNewsKind;
  banner: string;
  headline: string;
  subhead: string;
  clubName: string;
  clubPrimary: string;
  clubSecondary: string;
  portraitKind: "manager" | "player" | "trophy";
  portraitSeedId: string;
  date: string;
}

export type NewspaperTheme = "broadsheet" | "tabloid" | "continental" | "wire";

export interface NewspaperStory {
  kicker: string;
  headline: string;
  summary: string;
  artKind?: "manager" | "trophy" | "transfer" | "stadium";
  portraitSeedId?: string;
}

export interface TransferStripItem {
  label: string;
  feeText: string;
  tag: "DONE" | "RUMOUR" | "LOAN";
}

export interface NewspaperEdition {
  id: string;
  paperName: string;
  tagline: string;
  priceLabel: string;
  issueNumber: number;
  date: string;
  theme: NewspaperTheme;
  lead: NewspaperStory;
  sidebars: NewspaperStory[];
  transferStrip: TransferStripItem[];
  quote: { text: string; speaker: string };
}

function fmtMoneyShort(eur: number): string {
  if (eur <= 0) return "FREE";
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  return `€${Math.round(eur / 1_000)}K`;
}

/**
 * Derives high-impact Breaking News full-screen takeover events from real career state
 * (club appointment on day 1, big wins, marquee signings, trophies, manager sackings).
 */
export function getLatestBreakingNews(state: GameState): BreakingNewsCardData | null {
  const { clubsById, playersById } = getDatabaseIndexes(state.database);
  const userClub = clubsById.get(state.userClubId);
  const primary = userClub?.colors.primary ?? "#0B2447";
  const secondary = userClub?.colors.secondary ?? "#FACC15";
  const clubName = userClub?.name ?? state.userClubId;

  // 1. Sacked event takes highest priority
  if (state.sacked) {
    return {
      id: `bn_sacked_${state.season}_${state.currentDate}`,
      kind: "sacking",
      banner: "BREAKING NEWS · CLUB STATEMENT",
      headline: `${clubName.toUpperCase()} PART WAYS WITH ${state.managerName.toUpperCase()}`,
      subhead: "The board has relieved the manager of first-team duties with immediate effect.",
      clubName,
      clubPrimary: primary,
      clubSecondary: secondary,
      portraitKind: "manager",
      portraitSeedId: `mgr_${state.managerName}`,
      date: state.currentDate,
    };
  }

  // 2. Trophy celebration
  if (state.pulse.celebration) {
    const cel = state.pulse.celebration;
    return {
      id: `bn_trophy_${cel.title}_${state.currentDate}`,
      kind: "trophy",
      banner: "BREAKING NEWS · CHAMPIONS!",
      headline: `${clubName.toUpperCase()}: ${cel.title.toUpperCase()}`,
      subhead: cel.detail,
      clubName,
      clubPrimary: primary,
      clubSecondary: secondary,
      portraitKind: "trophy",
      portraitSeedId: cel.title,
      date: state.currentDate,
    };
  }

  // 3. Recent marquee transfer involving the user's club on today's date
  const todayDeal = state.transfers.completedTransfers.find(
    (t) =>
      t.date === state.currentDate &&
      (t.toClubId === state.userClubId || t.fromClubId === state.userClubId) &&
      (t.feeEur >= 4_000_000 || t.toClubId === state.userClubId),
  );
  if (todayDeal) {
    const incoming = todayDeal.toClubId === state.userClubId;
    return {
      id: `bn_deal_${todayDeal.id}`,
      kind: "transfer",
      banner: incoming ? "BREAKING NEWS · OFFICIAL SIGNING" : "BREAKING NEWS · TRANSFER EXIT",
      headline: incoming
        ? `${todayDeal.playerName.toUpperCase()} SIGNS FOR ${clubName.toUpperCase()}!`
        : `${todayDeal.playerName.toUpperCase()} COMPLETES ${fmtMoneyShort(todayDeal.feeEur)} MOVE`,
      subhead: incoming
        ? `${fmtMoneyShort(todayDeal.feeEur)} deal sealed from ${todayDeal.fromClubName}. Fans gather outside the stadium.`
        : `Departs ${clubName} for ${todayDeal.toClubName} in a headline deal.`,
      clubName,
      clubPrimary: primary,
      clubSecondary: secondary,
      portraitKind: "player",
      portraitSeedId: todayDeal.playerId,
      date: todayDeal.date,
    };
  }

  // 4. Big user match win (margin >= 3) on current date
  const todayUserFix = state.fixtures.find(
    (f) =>
      f.date === state.currentDate &&
      f.status === "completed" &&
      (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId),
  );
  if (todayUserFix) {
    const res = state.resultsByFixtureId[todayUserFix.id];
    if (res) {
      const isHome = todayUserFix.homeClubId === state.userClubId;
      const myGoals = isHome ? res.homeGoals : res.awayGoals;
      const oppGoals = isHome ? res.awayGoals : res.homeGoals;
      const oppName = clubsById.get(isHome ? todayUserFix.awayClubId : todayUserFix.homeClubId)?.name ?? "rivals";
      if (myGoals - oppGoals >= 3) {
        const potm = res.potmPlayerId ? playersById.get(res.potmPlayerId) : undefined;
        return {
          id: `bn_win_${todayUserFix.id}`,
          kind: "big_win",
          banner: "BREAKING NEWS · MATCHDAY STATEMENT",
          headline: `${clubName.toUpperCase()} DEMOLISH ${oppName.toUpperCase()} ${res.homeGoals}–${res.awayGoals}!`,
          subhead: potm
            ? `${playerName(potm)} runs the show as ${state.managerName}'s tactical masterclass stuns the league.`
            : `${state.managerName}'s side send an unmistakable title message with a dominant display.`,
          clubName,
          clubPrimary: primary,
          clubSecondary: secondary,
          portraitKind: "manager",
          portraitSeedId: `mgr_${state.managerName}`,
          date: state.currentDate,
        };
      }
    }
  }

  // 5. Day-one managerial appointment
  const welcome = state.news.find((n) => n.kind === "welcome");
  if (welcome && state.currentDate === welcome.date && Object.keys(state.resultsByFixtureId).length === 0) {
    return {
      id: `bn_appoint_${state.userClubId}_${state.season}`,
      kind: "appointment",
      banner: "BREAKING NEWS · NEW MANAGER",
      headline: `${state.managerName.toUpperCase()} TAKES CHARGE AT ${clubName.toUpperCase()}!`,
      subhead: `The board has unveiled its new head coach ahead of the ${state.season}/${state.season + 1} campaign. Target: ${state.competitions.board.expectationLabel}.`,
      clubName,
      clubPrimary: primary,
      clubSecondary: secondary,
      portraitKind: "manager",
      portraitSeedId: `mgr_${state.managerName}`,
      date: state.currentDate,
    };
  }

  return null;
}

/**
 * Generates 4 completely original fictional newspapers with distinct layouts, headlines,
 * transfer strips, and rumours driven directly by live career results, transfers, and sackings.
 */
export function generateNewspapers(state: GameState): NewspaperEdition[] {
  const { clubsById, leaguesById, playersById, clubsByLeagueId } = getDatabaseIndexes(state.database);
  const userClub = clubsById.get(state.userClubId);
  const userLeague = leaguesById.get(state.userLeagueId);
  const clubName = userClub?.name ?? "Your Club";
  const leagueName = userLeague?.name ?? "Top Division";

  const leagueClubs = clubsByLeagueId.get(state.userLeagueId) ?? [];
  const leagueFixtures = state.fixtures.filter((f) => f.competitionId === state.userLeagueId);
  const table = computeLeagueTable(leagueClubs, leagueFixtures, state.resultsByFixtureId);
  const leader = table[0];
  const userRow = table.find((r) => r.clubId === state.userClubId);

  // Recent completed fixtures in user's league
  const recentCompleted = leagueFixtures
    .filter((f) => f.status === "completed" && state.resultsByFixtureId[f.id])
    .slice(-12);

  // Find biggest recent win & latest user result
  let biggestWin: { home: string; away: string; hg: number; ag: number; margin: number } | null = null;
  let lastUserMatch: { home: string; away: string; hg: number; ag: number; userWon: boolean; userLost: boolean } | null = null;

  for (const fix of recentCompleted) {
    const res = state.resultsByFixtureId[fix.id];
    if (!res) continue;
    const home = clubsById.get(fix.homeClubId)?.name ?? fix.homeClubId;
    const away = clubsById.get(fix.awayClubId)?.name ?? fix.awayClubId;
    const margin = Math.abs(res.homeGoals - res.awayGoals);
    if (!biggestWin || margin > biggestWin.margin) {
      biggestWin = { home, away, hg: res.homeGoals, ag: res.awayGoals, margin };
    }
    if (fix.homeClubId === state.userClubId || fix.awayClubId === state.userClubId) {
      const isHome = fix.homeClubId === state.userClubId;
      const myG = isHome ? res.homeGoals : res.awayGoals;
      const opG = isHome ? res.awayGoals : res.homeGoals;
      lastUserMatch = { home, away, hg: res.homeGoals, ag: res.awayGoals, userWon: myG > opG, userLost: myG < opG };
    }
  }

  // Recent transfers & manager sackings from real game state
  const recentTransfers = state.transfers.completedTransfers.slice(0, 6);
  const recentSacking = state.news.find((n) => n.kind === "manager_carousel");
  const topNews = state.news.filter((n) => n.priority !== "wire").slice(0, 4);

  // Build authentic transfer strip from completed deals + deterministic rumours
  const transferStrip: TransferStripItem[] = [];
  for (const tr of recentTransfers.slice(0, 4)) {
    transferStrip.push({
      label: `${tr.playerName}: ${tr.fromClubName} → ${tr.toClubName}`,
      feeText: fmtMoneyShort(tr.feeEur),
      tag: tr.type === "loan" ? "LOAN" : "DONE",
    });
  }
  // Fill remaining strip slots with grounded rumours from real players/clubs in the DB
  const seedNum = hashString(`rumours:${state.seed}:${state.currentDate}`);
  const shortlistOrStars = state.transfers.shortlistPlayerIds
    .map((id) => playersById.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const rumourCandidates =
    shortlistOrStars.length >= 2
      ? shortlistOrStars
      : state.database.players.filter((p) => (p.marketValueEur ?? 0) >= 8_000_000 && p.clubId !== state.userClubId).slice(0, 24);

  for (let i = 0; transferStrip.length < 5 && i < 4 && rumourCandidates.length > 0 && leagueClubs.length > 1; i++) {
    const p = rumourCandidates[(seedNum + i * 7) % rumourCandidates.length];
    const buyer = leagueClubs[(seedNum + i * 3) % leagueClubs.length];
    if (p && buyer && p.clubId !== buyer.id) {
      transferStrip.push({
        label: `${playerName(p)} linked with ${buyer.name}`,
        feeText: fmtMoneyShort(Math.round((p.marketValueEur ?? 4_000_000) * 1.15)),
        tag: "RUMOUR",
      });
    }
  }

  const issueBase = 1040 + (hashString(state.currentDate) % 900);
  const latestDeal = recentTransfers[0];

  // Paper 1: THE TOUCHLINE CHRONICLE (Authoritative Broadsheet)
  const chronicleLead: NewspaperStory = lastUserMatch
    ? {
        kicker: `${leagueName.toUpperCase()} ANALYSIS`,
        headline: lastUserMatch.userWon
          ? `${state.managerName.toUpperCase()}'S TACTICAL BLUEPRINT SHINES IN ${lastUserMatch.home.toUpperCase()} ${lastUserMatch.hg}–${lastUserMatch.ag} ${lastUserMatch.away.toUpperCase()}`
          : lastUserMatch.userLost
            ? `PRESSURE MOUNTS ON ${clubName.toUpperCase()} AFTER ${lastUserMatch.hg}–${lastUserMatch.ag} SETBACK`
            : `HONOURS EVEN AS ${clubName.toUpperCase()} BATTLE TO ${lastUserMatch.hg}–${lastUserMatch.ag} DRAW`,
        summary: userRow && userRow.played > 0
          ? `${clubName} sit ${userRow.position}${userRow.position === 1 ? "st" : userRow.position === 2 ? "nd" : userRow.position === 3 ? "rd" : "th"} on ${userRow.points} ${userRow.points === 1 ? "point" : "points"} as ${leader?.clubName ?? "the leaders"} pace the division.`
          : `All eyes turn to ${clubName}'s tactical setup as the ${state.season}/${state.season + 1} campaign gathers momentum.`,
        artKind: "manager",
        portraitSeedId: `mgr_${state.managerName}`,
      }
    : {
        kicker: `SEASON ${state.season}/${state.season + 1} SPECIAL`,
        headline: `NEW ERA AT ${clubName.toUpperCase()}: CAN ${state.managerName.toUpperCase()} DELIVER?`,
        summary: `With expectations set to "${state.competitions.board.expectationLabel.toLowerCase()}", tactical discipline and smart recruitment will define the campaign.`,
        artKind: "manager",
        portraitSeedId: `mgr_${state.managerName}`,
      };

  // Paper 2: GOALPOST DAILY (Bold Red-Top Tabloid)
  const tabloidLead: NewspaperStory = biggestWin && biggestWin.margin >= 2
    ? {
        kicker: "MATCHDAY SHOCKWAVE!",
        headline: `${biggestWin.hg > biggestWin.ag ? biggestWin.home.toUpperCase() : biggestWin.away.toUpperCase()} SMASH ${biggestWin.hg}–${biggestWin.ag}!`,
        summary: `Supporters roared as ${biggestWin.home} and ${biggestWin.away} served up the headline scoreline of the round in ${leagueName}.`,
        artKind: "stadium",
      }
    : recentSacking
      ? {
          kicker: "DUGOUT DRAMA!",
          headline: recentSacking.headline.toUpperCase(),
          summary: recentSacking.body,
          artKind: "manager",
          portraitSeedId: recentSacking.id,
        }
      : {
          kicker: "TITLE RACE WATCH!",
          headline: `${(leader?.clubName ?? clubName).toUpperCase()} LAY DOWN EARLY MARKER!`,
          summary: `Rival bosses are already feeling the heat as ${leagueName} title favourites sharpen their claws.`,
          artKind: "trophy",
        };

  // Paper 3: CONTINENTAL FOOTBALL GAZETTE (Classic European Pink/Cream Sports Daily)
  const gazetteLead: NewspaperStory = latestDeal
    ? {
        kicker: "MERCATO EXCLUSIVE",
        headline: `${latestDeal.playerName.toUpperCase()} TO ${latestDeal.toClubName.toUpperCase()} FOR ${fmtMoneyShort(latestDeal.feeEur)}`,
        summary: `The ${latestDeal.type === "loan" ? "loan switch" : "permanent signing"} from ${latestDeal.fromClubName} reshapes the balance of power across the league.`,
        artKind: "transfer",
      }
    : {
        kicker: "EUROPEAN FOCUS",
        headline: `CONTINENTAL HEAVYWEIGHTS EYE ${leagueName.toUpperCase()} TALENT`,
        summary: `Scouts packed the stands this week as clubs prepare war chests for the transfer window.`,
        artKind: "transfer",
      };

  // Paper 4: THE BACKPAGE WIRE (High-Contrast Transfer & Rumour Sheet)
  const wireLead: NewspaperStory = {
    kicker: "TRANSFER DESK · LIVE WIRE",
    headline:
      recentTransfers.length > 0
        ? `${recentTransfers.length} DEALS DONE AS CLUBS RACE FOR FIREPOWER`
        : `WHISPERS GROW AROUND ${clubName.toUpperCase()}'S NEXT TARGET`,
    summary:
      transferStrip[0]
        ? `Top mover on the wire: ${transferStrip[0].label} (${transferStrip[0].feeText}). Agents report brisk talks across all divisions.`
        : `Directors of football across the continent are working the phones ahead of the deadline.`,
    artKind: "transfer",
  };

  const sharedSidebars: NewspaperStory[] = [
    ...(recentSacking
      ? [{ kicker: "MANAGER WATCH", headline: recentSacking.headline, summary: recentSacking.body }]
      : []),
    ...topNews.slice(0, 2).map((n) => ({
      kicker: n.category.toUpperCase(),
      headline: n.headline,
      summary: n.body,
    })),
    {
      kicker: "TABLE CHECK",
      headline: leader && leader.played > 0
        ? `${leader.clubName} top on ${leader.points} pts`
        : `${leagueName} clubs level at kick-off`,
      summary: userRow && userRow.played > 0
        ? `${clubName} are ${userRow.position}${userRow.position === 1 ? "st" : userRow.position === 2 ? "nd" : userRow.position === 3 ? "rd" : "th"} with ${userRow.goalsFor} scored and ${userRow.goalsAgainst} conceded.`
        : `${leagueClubs.length} clubs prepare for a gruelling ${state.season}/${state.season + 1} marathon.`,
    },
  ].slice(0, 3);

  return [
    {
      id: "chronicle",
      paperName: "THE TOUCHLINE CHRONICLE",
      tagline: "Football's Authority Since 1894",
      priceLabel: "€2.50",
      issueNumber: issueBase,
      date: state.currentDate,
      theme: "broadsheet",
      lead: chronicleLead,
      sidebars: sharedSidebars,
      transferStrip,
      quote: {
        text: `"We focus on our structure, our intensity, and giving these supporters a team they are proud to watch."`,
        speaker: `${state.managerName}, ${clubName} Manager`,
      },
    },
    {
      id: "goalpost",
      paperName: "GOALPOST DAILY",
      tagline: "FIRST FOR BACKPAGE DRAMA",
      priceLabel: "€1.20",
      issueNumber: issueBase + 412,
      date: state.currentDate,
      theme: "tabloid",
      lead: tabloidLead,
      sidebars: sharedSidebars.slice().reverse(),
      transferStrip,
      quote: {
        text: `"Make no mistake — this dressing room believes it can beat anyone in ${leagueName} on its day."`,
        speaker: `Club Insider, ${clubName}`,
      },
    },
    {
      id: "gazette",
      paperName: "CONTINENTAL FOOTBALL GAZETTE",
      tagline: "La Voix du Mercato & Tactics",
      priceLabel: "€2.00",
      issueNumber: issueBase + 88,
      date: state.currentDate,
      theme: "continental",
      lead: gazetteLead,
      sidebars: sharedSidebars,
      transferStrip,
      quote: {
        text: `"Modern football is won in the half-spaces and the final third — the smartest coaches adapt fastest."`,
        speaker: "Chief Tactical Correspondent",
      },
    },
    {
      id: "wire",
      paperName: "THE BACKPAGE WIRE",
      tagline: "24/7 DEALS · SCOUTING · RUMOURS",
      priceLabel: "FINAL EDITION",
      issueNumber: issueBase + 719,
      date: state.currentDate,
      theme: "wire",
      lead: wireLead,
      sidebars: sharedSidebars,
      transferStrip,
      quote: {
        text: `"Expect late movement before the window slams shut — several clubs still have budget to burn."`,
        speaker: "Transfer Desk Senior Reporter",
      },
    },
  ];
}
