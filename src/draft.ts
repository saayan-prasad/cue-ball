import type { PlayerId } from './players';

/**
 * What's been chosen so far on New tournament, kept while the person looks at
 * another page (who's here, the rules, a player's name) and comes back. Kept
 * for each league, in this browser tab only, and forgotten once a tournament
 * starts.
 */
export interface Draft {
  chosen: PlayerId[];
  kind: 'bracket' | 'killer';
  lives: string;
  /** Only a name someone typed: a default one is made afresh for the day. */
  name?: string;
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const key = (code: string) => `cue-ball:new-tournament:${code}`;

export function loadDraft(code: string, storage: Storage = sessionStorage): Draft | undefined {
  try {
    const saved = JSON.parse(storage.getItem(key(code)) ?? 'null') as Partial<Draft> | null;
    if (!saved || !Array.isArray(saved.chosen)) return undefined;
    return {
      chosen: saved.chosen.filter((id): id is PlayerId => typeof id === 'string'),
      kind: saved.kind === 'killer' ? 'killer' : 'bracket',
      lives: typeof saved.lives === 'string' ? saved.lives : '',
      name: typeof saved.name === 'string' ? saved.name : undefined,
    };
  } catch {
    return undefined;
  }
}

export function saveDraft(code: string, draft: Draft, storage: Storage = sessionStorage): void {
  try {
    storage.setItem(key(code), JSON.stringify(draft));
  } catch {
    // Not kept, but the page still works.
  }
}

export function forgetDraft(code: string, storage: Storage = sessionStorage): void {
  try {
    storage.removeItem(key(code));
  } catch {
    // nothing kept
  }
}
