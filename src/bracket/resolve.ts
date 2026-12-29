import type { PlayerId } from '../players';
import type { Bracket, Match, MatchId, Result, Source } from './types';

/**
 * waiting: someone in it isn't known yet; ready: can be played; done: has a
 * result; forfeit: someone in it has withdrawn, so the other goes through;
 * skipped: the grand final reset when it isn't needed.
 */
export type MatchState = 'waiting' | 'ready' | 'done' | 'forfeit' | 'skipped';

export interface MatchView {
  match: Match;
  /** undefined: not known yet. */
  players: [PlayerId | undefined, PlayerId | undefined];
  state: MatchState;
  winner?: PlayerId;
  loser?: PlayerId;
  result?: Result;
}

export type Views = Map<MatchId, MatchView>;

export function isDecided(view: MatchView): boolean {
  return view.state === 'done' || view.state === 'forfeit';
}

/**
 * Works out every match from the draw and the results so far: who is in it,
 * whether it can be played, and who went through. Nothing about the bracket is
 * stored except the draw and the results, so this is the single source of truth.
 */
export function resolve(bracket: Bracket): Views {
  const byId = new Map(bracket.matches.map((m) => [m.id, m]));
  const results = new Map(bracket.results.map((r) => [r.match, r]));
  const withdrawn = new Set(bracket.withdrawn ?? []);
  const views: Views = new Map();
  const visiting = new Set<MatchId>();

  const view = (id: MatchId): MatchView => {
    const cached = views.get(id);
    if (cached) return cached;
    const match = byId.get(id);
    if (!match) throw new Error(`No match ${id}`);
    if (visiting.has(id)) throw new Error(`Match ${id} depends on itself`);
    visiting.add(id);
    const result = decide(match, players(match), results.get(id), withdrawn);
    visiting.delete(id);
    views.set(id, result);
    return result;
  };

  const occupant = (source: Source): PlayerId | undefined => {
    if ('seat' in source) return source.seat;
    if ('winnerOf' in source) return view(source.winnerOf).winner;
    return view(source.loserOf).loser;
  };

  const players = (match: Match): MatchView['players'] | 'skipped' => {
    if (match.reset) {
      const first = view((match.slots[0] as { winnerOf: MatchId }).winnerOf);
      if (!isDecided(first)) return [undefined, undefined];
      // The winners-bracket champion won the first final: no reset needed.
      if (first.winner === first.players[0]) return 'skipped';
      return [first.players[0], first.players[1]];
    }
    return [occupant(match.slots[0]), occupant(match.slots[1])];
  };

  for (const match of bracket.matches) view(match.id);
  return views;
}

function decide(
  match: Match,
  players: MatchView['players'] | 'skipped',
  result: Result | undefined,
  withdrawn: ReadonlySet<PlayerId>,
): MatchView {
  if (players === 'skipped') return { match, players: [undefined, undefined], state: 'skipped' };
  const [a, b] = players;
  if (a === undefined || b === undefined) return { match, players, state: 'waiting' };
  if (result && sameMatchup(result, a, b)) {
    return { match, players, state: 'done', winner: result.winner, loser: result.loser, result };
  }
  if (withdrawn.has(a) || withdrawn.has(b)) {
    // If both have gone, the first goes through, to forfeit their next game too.
    const loser = withdrawn.has(b) ? b : a;
    return { match, players, state: 'forfeit', winner: loser === a ? b : a, loser };
  }
  return { match, players, state: 'ready' };
}

function sameMatchup(result: Result, a: PlayerId, b: PlayerId): boolean {
  return (result.winner === a && result.loser === b) || (result.winner === b && result.loser === a);
}

/** The tournament winner, once the final (and the reset, if needed) is decided. */
export function champion(views: Views): PlayerId | undefined {
  const reset = [...views.values()].find((v) => v.match.reset);
  if (!reset) return undefined;
  if (reset.state === 'skipped') {
    return views.get((reset.match.slots[0] as { winnerOf: MatchId }).winnerOf)?.winner;
  }
  return isDecided(reset) ? reset.winner : undefined;
}

/** Records that `winner` won a match that is ready to be played. */
export function recordResult(bracket: Bracket, matchId: MatchId, winner: PlayerId, now = Date.now()): Bracket {
  const view = resolve(bracket).get(matchId);
  if (!view) throw new Error(`No match ${matchId}`);
  if (view.state !== 'ready') throw new Error('That match is not ready to be played.');
  const [a, b] = view.players as [PlayerId, PlayerId];
  if (winner !== a && winner !== b) throw new Error('That player is not in this match.');
  const loser = winner === a ? b : a;
  return {
    ...bracket,
    results: [...bracket.results.filter((r) => r.match !== matchId), { match: matchId, winner, loser, at: now }],
  };
}

/**
 * Why a result tapped on this phone can't be recorded any more, because
 * another phone got there first, in words; undefined if it can be. `name`
 * gives a player's name.
 */
export function recordClash(bracket: Bracket, matchId: MatchId, winner: PlayerId, name: (id: PlayerId | undefined) => string): string | undefined {
  const view = resolve(bracket).get(matchId);
  if (!view || view.state === 'ready') return undefined;
  if (view.state === 'done' && view.winner === winner) return `${name(winner)}’s win was already recorded on another phone.`;
  if (view.state === 'done') return `This game was already recorded on another phone: ${name(view.winner)} won. If that’s wrong, undo it first.`;
  if (view.state === 'waiting') return 'This game can’t be played yet: a result before it was undone on another phone.';
  return undefined;
}

/** Why a result can't be undone because another phone already undid it, in words; undefined if not. */
export function undoClash(bracket: Bracket, matchId: MatchId): string | undefined {
  return bracket.results.some((r) => r.match === matchId) ? undefined : 'This result was already undone on another phone.';
}

/**
 * True if every recorded result still belongs to its match: the same two
 * players are in it. Changes to the bracket are only allowed if this holds.
 */
export function isConsistent(bracket: Bracket): boolean {
  let views: Views;
  try {
    views = resolve(bracket);
  } catch {
    return false;
  }
  return bracket.results.every((r) => views.get(r.match)?.state === 'done');
}

function withoutResult(bracket: Bracket, matchId: MatchId): Bracket {
  return { ...bracket, results: bracket.results.filter((r) => r.match !== matchId) };
}

/**
 * A result can be undone only if no later recorded result depends on it: undo
 * those first. (Otherwise someone could end up in a game they never reached.)
 */
export function canUndo(bracket: Bracket, matchId: MatchId): boolean {
  return bracket.results.some((r) => r.match === matchId) && isConsistent(withoutResult(bracket, matchId));
}

export function undoResult(bracket: Bracket, matchId: MatchId): Bracket {
  if (!canUndo(bracket, matchId)) throw new Error('Undo the later games that depend on this one first.');
  return withoutResult(bracket, matchId);
}

/** Players still in: not knocked out and not withdrawn. Nobody once it's over. */
export function stillIn(bracket: Bracket, everyone: readonly PlayerId[]): PlayerId[] {
  const views = resolve(bracket);
  if (champion(views)) return [];
  const out = new Set(bracket.withdrawn ?? []);
  for (const v of views.values()) {
    if (isDecided(v) && v.match.side !== 'W' && v.loser) {
      // Losing in the losers bracket is the second loss. In the grand final
      // only the losers-bracket champion can be knocked out before the end.
      if (v.match.side === 'L' || v.loser === v.players[1]) out.add(v.loser);
    }
  }
  return everyone.filter((p) => !out.has(p));
}

export function withdraw(bracket: Bracket, player: PlayerId): Bracket {
  if (bracket.withdrawn?.includes(player)) return bracket;
  return { ...bracket, withdrawn: [...(bracket.withdrawn ?? []), player] };
}

/** Takes back a withdrawal, unless games played since depend on it. */
export function canReturn(bracket: Bracket, player: PlayerId): boolean {
  return (bracket.withdrawn ?? []).includes(player) && isConsistent(returned(bracket, player));
}

export function returnPlayer(bracket: Bracket, player: PlayerId): Bracket {
  if (!canReturn(bracket, player)) throw new Error('Games played since they left depend on it.');
  return returned(bracket, player);
}

function returned(bracket: Bracket, player: PlayerId): Bracket {
  return { ...bracket, withdrawn: (bracket.withdrawn ?? []).filter((p) => p !== player) };
}
