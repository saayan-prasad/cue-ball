import type { PlayerId } from '../players';
import type { Bracket, Match, MatchId, Occupant, Result, Source } from './types';

/**
 * waiting: someone in it isn't known yet; ready: can be played; done: has a
 * result; bye: one side is nobody, so the other goes through; skipped: the
 * grand final reset when it isn't needed.
 */
export type MatchState = 'waiting' | 'ready' | 'done' | 'bye' | 'skipped';

export interface MatchView {
  match: Match;
  /** undefined: not known yet; null: a bye. */
  players: [Occupant | undefined, Occupant | undefined];
  state: MatchState;
  winner?: Occupant;
  loser?: Occupant;
  result?: Result;
}

export type Views = Map<MatchId, MatchView>;

const DECIDED: ReadonlySet<MatchState> = new Set(['done', 'bye']);

export function isDecided(view: MatchView): boolean {
  return DECIDED.has(view.state);
}

/**
 * Works out every match from the draw and the results so far: who is in it,
 * whether it can be played, and who went through. Nothing about the bracket is
 * stored except the draw and the results, so this is the single source of truth.
 */
export function resolve(bracket: Bracket): Views {
  const byId = new Map(bracket.matches.map((m) => [m.id, m]));
  const results = new Map(bracket.results.map((r) => [r.match, r]));
  const views: Views = new Map();
  const visiting = new Set<MatchId>();

  const view = (id: MatchId): MatchView => {
    const cached = views.get(id);
    if (cached) return cached;
    const match = byId.get(id);
    if (!match) throw new Error(`No match ${id}`);
    if (visiting.has(id)) throw new Error(`Match ${id} depends on itself`);
    visiting.add(id);
    const result = decide(match, players(match), results.get(id));
    visiting.delete(id);
    views.set(id, result);
    return result;
  };

  const occupant = (source: Source): Occupant | undefined => {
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

function decide(match: Match, players: MatchView['players'] | 'skipped', result?: Result): MatchView {
  if (players === 'skipped') return { match, players: [undefined, undefined], state: 'skipped' };
  const [a, b] = players;
  if (a === undefined || b === undefined) return { match, players, state: 'waiting' };
  if (a === null || b === null) {
    return { match, players, state: 'bye', winner: a ?? b, loser: null };
  }
  if (result && sameMatchup(result, a, b)) {
    return { match, players, state: 'done', winner: result.winner, loser: result.loser, result };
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
    return views.get((reset.match.slots[0] as { winnerOf: MatchId }).winnerOf)?.winner ?? undefined;
  }
  return reset.state === 'done' ? (reset.winner ?? undefined) : undefined;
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
