import { describe, expect, it } from 'vitest';
import { DAY, LocalRequests, noteSent, PER_PHONE, phoneMaySend, requestProblem, type LeagueRequest } from '../src/requests';
import { memoryStorage } from '../src/store/local';

const good = { name: 'Tuesday League', venue: 'The Corner Bar', code: 'tuesday-league', who: 'Sam', contact: 'sam@example.com', message: '' };

describe('requestProblem', () => {
  it('needs a name, a proper code, who is asking and how to reach them', () => {
    expect(requestProblem(good)).toBeNull();
    expect(requestProblem({ ...good, name: ' ' })).toMatch(/called/);
    expect(requestProblem({ ...good, code: 'Tuesday League' })).toMatch(/code/);
    expect(requestProblem({ ...good, who: '' })).toMatch(/your name/);
    expect(requestProblem({ ...good, contact: 'x' })).toMatch(/reach you/);
    expect(requestProblem({ ...good, message: 'x'.repeat(1001) })).toMatch(/shorter/);
  });
});

describe('the limit per phone', () => {
  it('allows 5 requests a day', () => {
    const storage = memoryStorage();
    const now = 10 * DAY;
    for (let i = 0; i < PER_PHONE; i++) {
      expect(phoneMaySend(storage, now)).toBe(true);
      noteSent(storage, now);
    }
    expect(phoneMaySend(storage, now)).toBe(false);
    expect(phoneMaySend(storage, now + DAY)).toBe(true);
  });
});

describe('LocalRequests', () => {
  it('keeps requests newest first, and lets the owner mark and remove them', async () => {
    let now = 1;
    const requests = new LocalRequests(memoryStorage(), () => now++);
    let seen: LeagueRequest[] = [];
    requests.watch((list) => (seen = list));
    await requests.send({ ...good, name: ' First ' });
    await requests.send({ ...good, name: 'Second' });
    expect(seen.map((r) => r.name)).toEqual(['Second', 'First']);
    await requests.setDone(seen[1].id, true);
    expect(seen[1].done).toBe(true);
    await requests.remove(seen[0].id);
    expect(seen).toHaveLength(1);
  });
});
