import type { Player, PlayerId } from '../players';

export type Unsubscribe = () => void;

/**
 * Everything the app saves goes through this interface. The browser-storage
 * version is in local.ts; an online backend only has to implement the same
 * methods. Every method is asynchronous because a backend's will be.
 */
export interface Store {
  /** All players, hidden ones included. */
  players(): Promise<Player[]>;
  savePlayer(player: Player): Promise<void>;
  deletePlayer(id: PlayerId): Promise<void>;
  /** Calls back now and whenever the players change (here or elsewhere). */
  watchPlayers(callback: (players: Player[]) => void): Unsubscribe;
}
