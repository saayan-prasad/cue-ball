import { keptIds, type Player } from './players';
import { everyone, type Tournament } from './tournament';

/**
 * Joins `player` into `into`, found to be the same person: from then on
 * `player`'s games, in old tournaments and in ratings, count as `into`'s, under
 * `into`'s name, and `player` is left out of the lists. Nothing in the
 * tournaments is changed, so it can be undone (see separatePlayer). Anyone
 * joined into `player` before comes along. Refused when the two played in the
 * same tournament or game of Killer, as then they can't be one person.
 * Returns `player` as it should be saved.
 */
export function joinPlayers(players: readonly Player[], tournaments: readonly Tournament[], player: Player, into: Player): Player {
  const kept = keptIds(players);
  const target = players.find((p) => p.id === kept(into.id)) ?? into;
  if (player.joinedTo) throw new Error(`${player.name} is already joined into another player.`);
  if (target.id === player.id) throw new Error(`${player.name} and ${into.name} are already one player.`);
  const both = (t: Tournament) => {
    const ids = everyone(t).map(kept);
    return ids.includes(player.id) && ids.includes(target.id);
  };
  const shared = tournaments.find(both);
  if (shared) throw new Error(`${player.name} and ${target.name} both played in ${shared.name}, so they can’t be the same person.`);
  return { ...player, joinedTo: target.id };
}

/** Undoes joinPlayers: `player` is a player of their own again, with their own games. */
export function separatePlayer(player: Player): Player {
  const { joinedTo: _, ...rest } = player;
  return rest;
}

/** The players joined straight into this one, by name. */
export function joinedInto(players: readonly Player[], player: Player): Player[] {
  return players.filter((p) => p.joinedTo === player.id);
}
