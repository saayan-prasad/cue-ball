import { describe, expect, it } from 'vitest';
import { OWNER_UID } from '../src/config';

const PUB_EMAIL = 'pub1@cueball-tuesdays.web.app';
import { roleOf, signInProblem } from '../src/firebase/accounts';

describe('roleOf', () => {
  it('knows the owner by user id and the pub by its email', () => {
    expect(roleOf(null)).toBe('viewer');
    expect(roleOf({ uid: OWNER_UID, email: 'someone@example.com' })).toBe('owner');
    expect(roleOf({ uid: 'x', email: PUB_EMAIL }, PUB_EMAIL)).toBe('pub');
    expect(roleOf({ uid: 'x', email: 'someone@example.com' }, PUB_EMAIL)).toBe('viewer');
  });

  it('has no pub role for a pub without a pub key', () => {
    expect(roleOf({ uid: 'x', email: PUB_EMAIL })).toBe('viewer');
    expect(roleOf({ uid: 'x', email: PUB_EMAIL }, 'pub2@cueball-tuesdays.web.app')).toBe('viewer');
    expect(roleOf({ uid: OWNER_UID, email: 'me@example.com' })).toBe('owner');
  });
});

describe('signInProblem', () => {
  it('explains a wrong key or password differently', () => {
    expect(signInProblem({ code: 'auth/invalid-credential' }, 'key').message).toBe('That pub key isn’t right.');
    expect(signInProblem({ code: 'auth/invalid-credential' }, 'password').message).toBe('That email or password isn’t right.');
  });

  it('explains other problems', () => {
    expect(signInProblem({ code: 'auth/too-many-requests' }, 'key').message).toMatch(/Too many tries/);
    expect(signInProblem({ code: 'auth/network-request-failed' }, 'key').message).toMatch(/No connection/);
    expect(signInProblem(new Error('boom'), 'key').message).toMatch(/Something went wrong/);
  });
});
