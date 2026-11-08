import type { Player, PlayerId } from '../players';
import type { Tournament } from '../tournament';

export type Unsubscribe = () => void;

/** The group of players: who they are stays the same even if they move leagues. */
export interface Group {
  /** Where the league plays, such as a bar's name. Empty if not set. */
  venue: string;
  /** Set while the league is deleted (see deletedLeagues.ts). */
  deletedAt?: number;
}

/**
 * Everything the app saves goes through this interface. The browser-storage
 * version is in local.ts; an online backend only has to implement the same
 * methods. Every method is asynchronous because a backend's will be.
 */
export interface Store {
  /**
   * True if other devices see the same data. Browser storage is this
   * device only, so a shared link only works here.
   */
  readonly online: boolean;

  watchGroup(callback: (group: Group) => void): Unsubscribe;
  saveGroup(group: Group): Promise<void>;

  /** All players, hidden ones included. */
  players(): Promise<Player[]>;
  savePlayer(player: Player): Promise<void>;
  /**
   * Changes a player based on their latest saved state, like
   * updateTournament, so a phone that's behind can't bring back an old name.
   */
  updatePlayer(id: PlayerId, change: (player: Player) => Player): Promise<Player>;
  deletePlayer(id: PlayerId): Promise<void>;
  /** Calls back now and whenever the players change (here or elsewhere). */
  watchPlayers(callback: (players: Player[]) => void): Unsubscribe;

  tournaments(): Promise<Tournament[]>;
  tournament(id: string): Promise<Tournament | undefined>;
  saveTournament(tournament: Tournament): Promise<void>;
  /**
   * Changes a tournament based on its latest saved state. A backend should run
   * this as a transaction, so two phones recording results at once can't
   * overwrite each other. Throws (and saves nothing) if `change` throws.
   */
  updateTournament(id: string, change: (tournament: Tournament) => Tournament): Promise<Tournament>;
  deleteTournament(id: string): Promise<void>;
  watchTournaments(callback: (tournaments: Tournament[]) => void): Unsubscribe;
  /** Calls back with undefined if the tournament doesn't exist (or is deleted). */
  watchTournament(id: string, callback: (tournament: Tournament | undefined) => void): Unsubscribe;
}
