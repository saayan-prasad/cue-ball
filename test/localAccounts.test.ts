import { describe, expect, it } from 'vitest';
import { LocalAccounts, type Role } from '../src/account';
import { memoryStorage } from '../src/store/local';

describe('LocalAccounts', () => {
  it('is the owner, unless looking as someone else', () => {
    const storage = memoryStorage();
    const accounts = new LocalAccounts(storage);
    const seen: Role[] = [];
    accounts.watch((a) => seen.push(a.role));
    expect(accounts.current().role).toBe('owner');
    accounts.lookAs('viewer');
    expect(new LocalAccounts(storage).current().role).toBe('viewer'); // remembered
    accounts.lookAs('owner');
    expect(seen).toEqual(['owner', 'viewer', 'owner']);
  });
});
