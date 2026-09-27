import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetLeague, lastLeague, recentLeagues, rememberLeague } from '../src/paths';
import { memoryStorage } from '../src/store/local';

describe('the leagues a phone remembers', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });

  it('lists them newest first, once each, at most eight', () => {
    for (const code of ['a-1', 'b-2', 'a-1']) rememberLeague(code);
    expect(recentLeagues()).toEqual(['a-1', 'b-2']);
    for (let i = 0; i < 10; i++) rememberLeague(`league-${i}`);
    expect(recentLeagues()).toHaveLength(8);
    expect(recentLeagues()[0]).toBe('league-9');
  });

  it('starts from the last league on phones from before the list', () => {
    localStorage.setItem('cue-ball:last-league', 'old-one');
    expect(recentLeagues()).toEqual(['old-one']);
  });

  it('forgets one, and stops opening it by itself', () => {
    rememberLeague('a-1');
    rememberLeague('b-2');
    forgetLeague('b-2');
    expect(recentLeagues()).toEqual(['a-1']);
    expect(lastLeague()).toBeNull();
  });
});
