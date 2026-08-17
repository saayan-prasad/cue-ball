import { isCode } from './backend';
import { newId } from './ids';
import type { KeyValueStorage } from './store/local';
import type { Unsubscribe } from './store/store';

/** Someone asking the owner for a league of their own. */
export interface NewRequest {
  /** What the league is called. */
  name: string;
  /** Where it plays. */
  venue: string;
  /** The league code they'd like. */
  code: string;
  /** Who is asking. */
  who: string;
  /** How the owner can reach them. */
  contact: string;
  message: string;
}

export interface LeagueRequest extends NewRequest {
  id: string;
  createdAt: number;
  /** Set by the owner once it's dealt with. */
  done: boolean;
}

/** Anyone can send a request; only the owner can read them. */
export interface LeagueRequests {
  send(request: NewRequest): Promise<void>;
  watch(callback: (requests: LeagueRequest[]) => void): Unsubscribe;
  setDone(id: string, done: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

// Also checked in firestore.rules.
export const LIMITS = { name: 60, venue: 60, who: 60, contact: 200, message: 1000 };
/** Requests one phone can send in a day. */
export const PER_PHONE = 5;
/** Requests everyone together can send in a day, counted by the server. */
export const PER_DAY = 100;
export const DAY = 24 * 60 * 60 * 1000;
export const DAY_FULL = 'Lots of leagues were requested today. Please try again tomorrow.';

/** Says what's wrong with a request, or null if it can be sent. */
export function requestProblem(r: NewRequest): string | null {
  if (!r.name.trim()) return 'What is the league called?';
  if (!isCode(r.code)) return 'Choose a league code: 3 to 30 letters and numbers, with dashes between words.';
  if (!r.who.trim()) return 'Tell us your name.';
  if (r.contact.trim().length < 3) return 'Say how the owner can reach you, such as an email address or phone number.';
  for (const [field, max] of Object.entries(LIMITS)) {
    if (r[field as keyof typeof LIMITS].length > max) return `Keep it shorter: at most ${max} characters per box.`;
  }
  return null;
}

/** Trims every box. */
export function cleanRequest(r: NewRequest): NewRequest {
  return {
    name: r.name.trim(),
    venue: r.venue.trim(),
    code: r.code.trim(),
    who: r.who.trim(),
    contact: r.contact.trim(),
    message: r.message.trim(),
  };
}

const SENT = 'cue-ball:requests-sent';

/**
 * Keeps one phone to 5 requests a day. Clearing the browser gets round it,
 * which is why the server also counts everyone's requests.
 */
export function phoneMaySend(storage: KeyValueStorage = localStorage, now = Date.now()): boolean {
  return sentToday(storage, now).length < PER_PHONE;
}

export function noteSent(storage: KeyValueStorage = localStorage, now = Date.now()): void {
  storage.setItem(SENT, JSON.stringify([...sentToday(storage, now), now]));
}

function sentToday(storage: KeyValueStorage, now: number): number[] {
  try {
    const sent = JSON.parse(storage.getItem(SENT) ?? '[]') as number[];
    return sent.filter((at) => now - at < DAY);
  } catch {
    return [];
  }
}

/** Requests kept in this browser, for the browser-only version. */
export class LocalRequests implements LeagueRequests {
  private watchers = new Set<(requests: LeagueRequest[]) => void>();

  constructor(
    private storage: KeyValueStorage = localStorage,
    private now = () => Date.now(),
  ) {}

  async send(request: NewRequest): Promise<void> {
    this.save([{ ...cleanRequest(request), id: newId(), createdAt: this.now(), done: false }, ...this.all()]);
  }

  watch(callback: (requests: LeagueRequest[]) => void): Unsubscribe {
    this.watchers.add(callback);
    callback(this.all());
    return () => this.watchers.delete(callback);
  }

  async setDone(id: string, done: boolean): Promise<void> {
    this.save(this.all().map((r) => (r.id === id ? { ...r, done } : r)));
  }

  async remove(id: string): Promise<void> {
    this.save(this.all().filter((r) => r.id !== id));
  }

  private all(): LeagueRequest[] {
    try {
      return JSON.parse(this.storage.getItem(KEY) ?? '[]') as LeagueRequest[];
    } catch {
      return [];
    }
  }

  private save(requests: LeagueRequest[]): void {
    this.storage.setItem(KEY, JSON.stringify(requests));
    for (const watcher of this.watchers) watcher(requests);
  }
}

const KEY = 'cue-ball:league-requests';
