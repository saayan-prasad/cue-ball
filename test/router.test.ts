import { describe, expect, it } from 'vitest';
import { cleanCode, isCode } from '../src/backend';
import { leagueHref } from '../src/paths';
import { isLeagueRoute, parseRoute } from '../src/router';

describe('parseRoute', () => {
  it('reads a league’s pages from the hash', () => {
    const league = 'noiret-pool';
    expect(parseRoute('#/g/noiret-pool')).toEqual({ name: 'home', params: { league } });
    expect(parseRoute('#/g/noiret-pool/players')).toEqual({ name: 'players', params: { league } });
    expect(parseRoute('#/g/noiret-pool/new')).toEqual({ name: 'newTournament', params: { league } });
    expect(parseRoute('#/g/noiret-pool/account')).toEqual({ name: 'leagueAccount', params: { league } });
    expect(parseRoute('#/g/noiret-pool/t/abc')).toEqual({ name: 'tournament', params: { league, id: 'abc' } });
    expect(parseRoute('#/g/noiret-pool/t/abc/display')).toEqual({ name: 'display', params: { league, id: 'abc' } });
  });

  it('reads the pages outside any league', () => {
    expect(parseRoute('')).toEqual({ name: 'landing', params: {} });
    expect(parseRoute('#/')).toEqual({ name: 'landing', params: {} });
    expect(parseRoute('#/choose')).toEqual({ name: 'choose', params: {} });
    expect(parseRoute('#/backroom')).toEqual({ name: 'account', params: {} });
    expect(parseRoute('#/account').name).toBe('notFound'); // the owner's page isn't at the obvious address
    expect(parseRoute('#/new-league')).toEqual({ name: 'newLeague', params: {} });
    expect(parseRoute('#/reports')).toEqual({ name: 'reports', params: {} });
    expect(parseRoute('#/new-league/noiret-pool')).toEqual({ name: 'newLeague', params: { code: 'noiret-pool' } });
    expect(parseRoute('#/nope')).toEqual({ name: 'notFound', params: {} });
  });

  it('reads a league code with capitals as the code it is', () => {
    expect(parseRoute('#/g/EXAMPLE')).toEqual({ name: 'home', params: { league: 'example' } });
    expect(parseRoute('#/g/Noiret-Pool/t/AbC')).toEqual({ name: 'tournament', params: { league: 'noiret-pool', id: 'AbC' } });
  });

  it('shows Page not found for a mangled address, never an error', () => {
    expect(parseRoute('#/g/%E0%A4%A')).toEqual({ name: 'notFound', params: {} });
    expect(parseRoute('#/g/example/t/%ZZ')).toEqual({ name: 'notFound', params: {} });
    expect(parseRoute('#/g/example/t/%')).toEqual({ name: 'notFound', params: {} });
    expect(parseRoute('#/g/example/t/a%20b')).toEqual({ name: 'tournament', params: { league: 'example', id: 'a b' } });
  });

  it('tells league pages from the rest', () => {
    expect(isLeagueRoute('tournament')).toBe(true);
    expect(isLeagueRoute('landing')).toBe(false);
  });

  it('goes back and forth with leagueHref', () => {
    expect(parseRoute(leagueHref('noiret-pool', 't/abc'))).toEqual({ name: 'tournament', params: { league: 'noiret-pool', id: 'abc' } });
  });
});

describe('league codes', () => {
  it('forgive capitals, and spaces, dots or underscores between words', () => {
    expect(cleanCode('  Noiret Pool ')).toBe('noiret-pool');
    expect(cleanCode('noiret.pool')).toBe('noiret-pool');
    expect(cleanCode('noiret_pool')).toBe('noiret-pool');
    expect(cleanCode('-noiret--pool-')).toBe('noiret-pool');
  });

  it('are 3 to 30 lowercase letters and numbers, with dashes between words', () => {
    expect(isCode('noiret-pool')).toBe(true);
    expect(isCode('league2')).toBe(true);
    expect(isCode('ab')).toBe(false);
    expect(isCode('a'.repeat(31))).toBe(false);
    expect(isCode('noiret_pool')).toBe(false);
    expect(isCode('-noiret')).toBe(false);
    expect(isCode('noiret/pool')).toBe(false);
    expect(isCode('Noiret')).toBe(false);
  });
});
