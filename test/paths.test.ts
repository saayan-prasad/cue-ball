import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetLeague, lastLeague, leagueLink, recentLeagues, rememberLeague } from '../src/paths';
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

describe('a link pasted where a code goes', () => {
  it('leads to the page it was for, with or without the start of the address', () => {
    expect(leagueLink('https://cueball-tuesdays.web.app/#/g/example/t/x')).toBe('#/g/example/t/x');
    expect(leagueLink(' cueball-tuesdays.web.app/#/g/example ')).toBe('#/g/example');
    expect(leagueLink('#/g/example/players')).toBe('#/g/example/players');
    expect(leagueLink('tuesday-league')).toBeUndefined();
    expect(leagueLink('https://cueball-tuesdays.web.app/')).toBeUndefined();
    // With words after it, or wrapped as some mail and chat apps do.
    expect(leagueLink('https://cueball-tuesdays.web.app/#/g/example/t/example-10 see you there!')).toBe('#/g/example/t/example-10');
    expect(leagueLink('<https://cueball-tuesdays.web.app/#/g/example>')).toBe('#/g/example');
    expect(leagueLink('"cueball-tuesdays.web.app/#/g/example/players"')).toBe('#/g/example/players');
    expect(leagueLink('Tonight: (https://cueball-tuesdays.web.app/#/g/example).')).toBe('#/g/example');
    expect(leagueLink('https://cueball-tuesdays.web.app/#/g/example\nsee you')).toBe('#/g/example');
  });
});
