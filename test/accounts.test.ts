import { describe, expect, it } from 'vitest';
import { OWNER_UID } from '../src/config';

const KEY_EMAIL = 'league1@cueball-tuesdays.web.app';
import { roleOf, signInProblem } from '../src/firebase/accounts';

describe('roleOf', () => {
  it('knows the owner by user id and the league by its email', () => {
    expect(roleOf(null)).toBe('viewer');
    expect(roleOf({ uid: OWNER_UID, email: 'someone@example.com' })).toBe('owner');
    expect(roleOf({ uid: 'x', email: KEY_EMAIL }, KEY_EMAIL)).toBe('keyholder');
    expect(roleOf({ uid: 'x', email: 'someone@example.com' }, KEY_EMAIL)).toBe('viewer');
  });

  it('makes everyone else a member of an open league, but only a viewer of a restricted one', () => {
    expect(roleOf(null, undefined, true)).toBe('member');
    expect(roleOf({ uid: 'x', email: 'someone@example.com' }, KEY_EMAIL, true)).toBe('member');
    expect(roleOf({ uid: 'x', email: KEY_EMAIL }, KEY_EMAIL, true)).toBe('keyholder');
    expect(roleOf({ uid: OWNER_UID, email: 'me@example.com' }, undefined, true)).toBe('owner');
    expect(roleOf(null, KEY_EMAIL, false)).toBe('viewer');
  });

  it('has no league role for a league without a league key', () => {
    expect(roleOf({ uid: 'x', email: KEY_EMAIL })).toBe('viewer');
    expect(roleOf({ uid: 'x', email: KEY_EMAIL }, 'league2@cueball-tuesdays.web.app')).toBe('viewer');
    expect(roleOf({ uid: OWNER_UID, email: 'me@example.com' })).toBe('owner');
  });
});

describe('signInProblem', () => {
  it('explains a wrong key or password differently', () => {
    expect(signInProblem({ code: 'auth/invalid-credential' }, 'key').message).toBe('That league key isn’t right.');
    expect(signInProblem({ code: 'auth/invalid-credential' }, 'password').message).toBe('That email or password isn’t right.');
  });

  it('explains other problems', () => {
    expect(signInProblem({ code: 'auth/too-many-requests' }, 'key').message).toMatch(/Too many tries/);
    expect(signInProblem({ code: 'auth/network-request-failed' }, 'key').message).toMatch(/No connection/);
    expect(signInProblem(new Error('boom'), 'key').message).toMatch(/Something went wrong/);
  });
});
