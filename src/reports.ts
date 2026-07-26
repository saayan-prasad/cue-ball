import { newId } from './ids';
import type { KeyValueStorage } from './store/local';
import type { Unsubscribe } from './store/store';

/** What someone writes in "Report a problem", with where they were. */
export interface NewReport {
  text: string;
  /** How to reach them, if they want an answer. Optional. */
  contact: string;
  /** The league's code, or empty outside any league. */
  league: string;
  /** The page's address, to see what they were looking at. */
  page: string;
}

export interface Report extends NewReport {
  id: string;
  createdAt: number;
  /** Set by the owner once it's dealt with. */
  done: boolean;
}

/** Anyone can send a report; only the owner can read them. */
export interface Reports {
  send(report: NewReport): Promise<void>;
  watch(callback: (reports: Report[]) => void): Unsubscribe;
  setDone(id: string, done: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

// Also checked in firestore.rules.
export const MAX_REPORT_LENGTH = 2000;
export const MAX_CONTACT_LENGTH = 200;
export const MAX_PAGE_LENGTH = 200;

/** Says what's wrong with a report, or null if it can be sent. */
export function reportProblem(report: NewReport): string | null {
  if (!report.text.trim()) return 'Say what went wrong.';
  if (report.text.length > MAX_REPORT_LENGTH) return `Keep it under ${MAX_REPORT_LENGTH} characters.`;
  if (report.contact.length > MAX_CONTACT_LENGTH) return `Keep the contact details under ${MAX_CONTACT_LENGTH} characters.`;
  return null;
}

/** Trims a report to what the server accepts. */
export function cleanReport(report: NewReport): NewReport {
  return {
    text: report.text.trim(),
    contact: report.contact.trim(),
    league: report.league.slice(0, 30),
    page: report.page.slice(0, MAX_PAGE_LENGTH),
  };
}

/** Reports kept in this browser, for the browser-only version. */
export class LocalReports implements Reports {
  private watchers = new Set<(reports: Report[]) => void>();

  constructor(
    private storage: KeyValueStorage = localStorage,
    private now = () => Date.now(),
  ) {}

  async send(report: NewReport): Promise<void> {
    this.save([{ ...cleanReport(report), id: newId(), createdAt: this.now(), done: false }, ...this.all()]);
  }

  watch(callback: (reports: Report[]) => void): Unsubscribe {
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

  private all(): Report[] {
    try {
      return JSON.parse(this.storage.getItem(KEY) ?? '[]') as Report[];
    } catch {
      return [];
    }
  }

  private save(reports: Report[]): void {
    this.storage.setItem(KEY, JSON.stringify(reports));
    for (const watcher of this.watchers) watcher(reports);
  }
}

const KEY = 'cue-ball:reports';
