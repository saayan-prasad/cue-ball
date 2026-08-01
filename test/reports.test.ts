import { describe, expect, it } from 'vitest';
import { cleanReport, LocalReports, reportProblem, type Report } from '../src/reports';
import { memoryStorage } from '../src/store/local';

const where = { league: 'noiret-pool', page: '#/g/noiret-pool' };

describe('reportProblem', () => {
  it('needs some text, within limits', () => {
    expect(reportProblem({ ...where, text: '  ', contact: '' })).toMatch(/what went wrong/);
    expect(reportProblem({ ...where, text: 'x'.repeat(2001), contact: '' })).toMatch(/2000/);
    expect(reportProblem({ ...where, text: 'Bracket froze', contact: 'x'.repeat(201) })).toMatch(/contact/);
    expect(reportProblem({ ...where, text: 'Bracket froze', contact: '' })).toBeNull();
  });

  it('trims what is sent to what the server accepts', () => {
    const clean = cleanReport({ text: ' hi ', contact: ' Ann ', league: 'p'.repeat(40), page: '#'.repeat(300) });
    expect(clean).toEqual({ text: 'hi', contact: 'Ann', league: 'p'.repeat(30), page: '#'.repeat(200) });
  });
});

describe('LocalReports', () => {
  it('keeps reports newest first, and lets the owner mark and remove them', async () => {
    let now = 1;
    const reports = new LocalReports(memoryStorage(), () => now++);
    let seen: Report[] = [];
    reports.watch((list) => (seen = list));
    await reports.send({ ...where, text: 'First', contact: '' });
    await reports.send({ ...where, text: 'Second', contact: 'Ann' });
    expect(seen.map((r) => r.text)).toEqual(['Second', 'First']);
    await reports.setDone(seen[1].id, true);
    expect(seen[1].done).toBe(true);
    await reports.remove(seen[0].id);
    expect(seen.map((r) => r.text)).toEqual(['First']);
  });
});
