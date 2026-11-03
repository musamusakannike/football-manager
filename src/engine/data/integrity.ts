import type { ValidationIssue } from "./validate";
import type { MergeState } from "./merge";

export function checkIntegrity(state: MergeState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const nationIds = new Set<string>(state.nations.keys());
  const leagueIds = new Set<string>(state.leagues.keys());
  const clubIds = new Set<string>(state.clubs.keys());

  // 1. Check leagues reference existing nations
  for (const [leagueId, league] of state.leagues.entries()) {
    if (!nationIds.has(league.nationId)) {
      issues.push({
        severity: "error",
        code: "INVALID_NATION_REFERENCE",
        path: `leagues[${leagueId}].nationId`,
        message: `League "${leagueId}" references non-existent nation "${league.nationId}".`,
      });
    }
  }

  // 2. Check clubs reference existing leagues and nations
  const leagueClubCounts = new Map<string, number>();
  for (const leagueId of leagueIds) {
    leagueClubCounts.set(leagueId, 0);
  }

  for (const [clubId, club] of state.clubs.entries()) {
    if (!nationIds.has(club.nationId)) {
      issues.push({
        severity: "error",
        code: "INVALID_NATION_REFERENCE",
        path: `clubs[${clubId}].nationId`,
        message: `Club "${clubId}" references non-existent nation "${club.nationId}".`,
      });
    }

    if (!leagueIds.has(club.leagueId)) {
      issues.push({
        severity: "error",
        code: "INVALID_LEAGUE_REFERENCE",
        path: `clubs[${clubId}].leagueId`,
        message: `Club "${clubId}" references non-existent league "${club.leagueId}".`,
      });
    } else {
      leagueClubCounts.set(club.leagueId, (leagueClubCounts.get(club.leagueId) ?? 0) + 1);
    }
  }

  // 3. League with zero clubs is a warning
  for (const [leagueId, count] of leagueClubCounts.entries()) {
    if (count === 0) {
      issues.push({
        severity: "warning",
        code: "EMPTY_LEAGUE",
        path: `leagues[${leagueId}]`,
        message: `League "${leagueId}" contains 0 clubs.`,
      });
    }
  }

  // 4. Check players reference existing nations and clubs
  for (const [playerId, player] of state.players.entries()) {
    if (!nationIds.has(player.nationId)) {
      issues.push({
        severity: "error",
        code: "INVALID_NATION_REFERENCE",
        path: `players[${playerId}].nationId`,
        message: `Player "${playerId}" references non-existent nation "${player.nationId}".`,
      });
    }

    if (player.clubId !== null && !clubIds.has(player.clubId)) {
      issues.push({
        severity: "error",
        code: "INVALID_CLUB_REFERENCE",
        path: `players[${playerId}].clubId`,
        message: `Player "${playerId}" references non-existent club "${player.clubId}".`,
      });
    }
  }

  return issues;
}

