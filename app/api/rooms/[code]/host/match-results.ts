export type MatchGameState = Record<string, any>;

function scoreWinners(scores: Record<string, unknown> | null | undefined): string[] {
  const entries = Object.entries(scores || {}).map(([id, value]) => [id, Number(value) || 0] as const);
  if (!entries.length) return [];
  const high = Math.max(...entries.map(([, value]) => value));
  return entries.filter(([, value]) => value === high).map(([id]) => id);
}

function uniqueStrings(values: string[]): string[] {
  return values.filter((value, index) => Boolean(value) && values.indexOf(value) === index);
}

export function recordParagraphResult(
  state: MatchGameState,
  paragraphNumber: number,
  game: MatchGameState,
  _configuredTarget?: number
): MatchGameState {
  if (!game || !["paragraph_complete", "complete"].includes(String(game.status))) return state;

  const key = String(paragraphNumber);
  const counted = Array.isArray(state.countedParagraphs) ? state.countedParagraphs.map(String) : [];
  if (counted.includes(key)) return state;

  let winners: string[] = [];
  if (paragraphNumber === 1) {
    winners = game.winnerTeamId ? [String(game.winnerTeamId)] : [];
  } else if (paragraphNumber === 2) {
    const rows = Array.isArray(game.finalScores) ? game.finalScores : [];
    const high = rows.length ? Math.max(...rows.map((row: any) => Number(row.total) || 0)) : null;
    winners = high === null
      ? []
      : rows.filter((row: any) => (Number(row.total) || 0) === high).map((row: any) => String(row.teamId));
  } else if (paragraphNumber === 3) {
    const ids = (Array.isArray(game.rosters) ? game.rosters : []).map((team: any) => String(team.teamId));
    const tally: Record<string, number> = Object.fromEntries(ids.map((id: string) => [id, 0]));
    for (const entry of Array.isArray(game.history) ? game.history : []) {
      const id = String(entry?.winnerTeamId || "");
      if (id && Object.prototype.hasOwnProperty.call(tally, id)) tally[id] += 1;
    }
    winners = scoreWinners(tally);
  } else if (paragraphNumber === 4) {
    winners = game.paragraphWinner ? [String(game.paragraphWinner)] : scoreWinners(game.wins);
  } else if (paragraphNumber === 12 && Array.isArray(game.winnerTeamIds)) {
    winners = game.winnerTeamIds.map(String);
  } else {
    winners = game.winnerTeamId ? [String(game.winnerTeamId)] : scoreWinners(game.scores);
  }

  winners = uniqueStrings(winners);
  const matchWins: Record<string, number> = { ...(state.matchWins || {}) };
  for (const id of winners) matchWins[id] = Number(matchWins[id] || 0) + 1;

  const paragraphTotal = Math.max(1, Number(state.matchParagraphTotal) || 12);
  const target = Math.floor(paragraphTotal / 2) + 1;
  const reached = Object.keys(matchWins).filter(id => matchWins[id] >= target);
  const matchComplete = Boolean(state.matchComplete || reached.length);
  const matchWinnerTeamIds = state.matchComplete
    ? (Array.isArray(state.matchWinnerTeamIds) ? state.matchWinnerTeamIds : [])
    : reached;
  const matchWinnerTeamId = matchWinnerTeamIds.length === 1 ? matchWinnerTeamIds[0] : null;
  const completedParagraphs = uniqueStrings([
    ...(Array.isArray(state.completedParagraphs) ? state.completedParagraphs.map(String) : []),
    String(paragraphNumber)
  ]);
  const paragraphWinners: Record<string, string[]> = { ...(state.paragraphWinners || {}), [key]: winners };

  return {
    ...state,
    paragraphWinners,
    matchWins,
    matchParagraphTotal: paragraphTotal,
    matchWinTarget: target,
    countedParagraphs: [...counted, key],
    completedParagraphs,
    matchComplete,
    matchWinnerTeamIds,
    matchWinnerTeamId,
    matchFinishedAt: matchComplete ? (state.matchFinishedAt || new Date().toISOString()) : null
  };
}
