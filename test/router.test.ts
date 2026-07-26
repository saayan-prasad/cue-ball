import { describe, expect, it } from 'vitest';
import { cleanCode, isCode } from '../src/backend';
import { leagueHref } from '../src/paths';
import { isLeagueRoute, parseRoute } from '../src/router';

describe('parseRoute', () => {
  it('reads a league’s pages from the hash', () => {
    const league = 'noiret_pool';
    expect(parseRoute('#/g/noiret_pool')).toEqual({ name: 'home', params: { league } });
    expect(parseRoute('#/g/noiret_pool/players')).toEqual({ name: 'players', params: { league } });
    expect(parseRoute('#/g/noiret_pool/new')).toEqual({ name: 'newTournament', params: { league } });
    expect(parseRoute('#/g/noiret_pool/account')).toEqual({ name: 'leagueAccount', params: { league } });
    expect(parseRoute('#/g/noiret_pool/t/abc')).toEqual({ name: 'tournament', params: { league, id: 'abc' } });
    expect(parseRoute('#/g/noiret_pool/t/abc/display')).toEqual({ name: 'display', params: { league, id: 'abc' } });
  });

  it('reads the pages outside any league', () => {
    expect(parseRoute('')).toEqual({ name: 'landing', params: {} });
    expect(parseRoute('#/')).toEqual({ name: 'landing', params: {} });
    expect(parseRoute('#/choose')).toEqual({ name: 'choose', params: {} });
    expect(parseRoute('#/account')).toEqual({ name: 'account', params: {} });
    expect(parseRoute('#/new-league')).toEqual({ name: 'newLeague', params: {} });
    expect(parseRoute('#/reports')).toEqual({ name: 'reports', params: {} });
    expect(parseRoute('#/new-league/noiret_pool')).toEqual({ name: 'newLeague', params: { code: 'noiret_pool' } });
    expect(parseRoute('#/nope')).toEqual({ name: 'notFound', params: {} });
  });

  it('tells league pages from the rest', () => {
    expect(isLeagueRoute('tournament')).toBe(true);
    expect(isLeagueRoute('landing')).toBe(false);
  });

  it('goes back and forth with leagueHref', () => {
    expect(parseRoute(leagueHref('noiret_pool', 't/abc'))).toEqual({ name: 'tournament', params: { league: 'noiret_pool', id: 'abc' } });
  });
});

describe('league codes', () => {
  it('forgive capitals and spaces', () => {
    expect(cleanCode('  Noiret Pool ')).toBe('noiret_pool');
    expect(cleanCode('noiret-pool')).toBe('noiret_pool');
  });

  it('are 3 to 30 lowercase letters, digits or underscores', () => {
    expect(isCode('noiret_pool')).toBe(true);
    expect(isCode('ab')).toBe(false);
    expect(isCode('a'.repeat(31))).toBe(false);
    expect(isCode('noiret/pool')).toBe(false);
    expect(isCode('Noiret')).toBe(false);
  });
});
