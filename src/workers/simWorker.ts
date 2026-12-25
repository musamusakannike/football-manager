import { simulateSingleFixtureFromState, type ClubTactics, type GameState, type MatchResult } from "../engine";

export interface SimWorkerRequest {
  requestId: number;
  state: GameState;
  fixtureIds: string[];
}

export interface SimWorkerResponse {
  requestId: number;
  completedResults: Record<string, MatchResult>;
  updatedTactics: Record<string, ClubTactics>;
}

self.onmessage = (event: MessageEvent<SimWorkerRequest>) => {
  const { requestId, state, fixtureIds } = event.data;
  const idSet = new Set(fixtureIds);
  const completedResults: Record<string, MatchResult> = {};
  const updatedTactics: Record<string, ClubTactics> = {};
  const workingTactics = { ...state.tacticsByClubId };

  for (const fix of state.fixtures) {
    if (!idSet.has(fix.id)) continue;
    const out = simulateSingleFixtureFromState(state, fix, {
      tacticsByClubId: workingTactics,
    });
    if (out) {
      completedResults[fix.id] = out.result;
      workingTactics[fix.homeClubId] = out.homeTactics;
      workingTactics[fix.awayClubId] = out.awayTactics;
      updatedTactics[fix.homeClubId] = out.homeTactics;
      updatedTactics[fix.awayClubId] = out.awayTactics;
    }
  }

  const response: SimWorkerResponse = {
    requestId,
    completedResults,
    updatedTactics,
  };
  self.postMessage(response);
};
