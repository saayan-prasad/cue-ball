import { describe, expect, it } from 'vitest';
import { cleanCode, isCode } from '../src/backend';
import { pubHref } from '../src/paths';
import { isPubRoute, parseRoute } from '../src/router';

describe('parseRoute', () => {
  it('reads a pub’s pages from the hash', () => {
    const pub = 'noiret_pool';
    expect(parseRoute('#/g/noiret_pool')).toEqual({ name: 'home', params: { pub } });
    expect(parseRoute('#/g/noiret_pool/players')).toEqual({ name: 'players', params: { pub } });
    expect(parseRoute('#/g/noiret_pool/new')).toEqual({ name: 'newTournament', params: { pub } });
    expect(parseRoute('#/g/noiret_pool/account')).toEqual({ name: 'pubAccount', params: { pub } });
    expect(parseRoute('#/g/noiret_pool/t/abc')).toEqual({ name: 'tournament', params: { pub, id: 'abc' } });
    expect(parseRoute('#/g/noiret_pool/t/abc/display')).toEqual({ name: 'display', params: { pub, id: 'abc' } });
  });

  it('reads the pages outside any pub', () => {
    expect(parseRoute('')).toEqual({ name: 'landing', params: {} });
    expect(parseRoute('#/')).toEqual({ name: 'landing', params: {} });
    expect(parseRoute('#/choose')).toEqual({ name: 'choose', params: {} });
    expect(parseRoute('#/account')).toEqual({ name: 'account', params: {} });
    expect(parseRoute('#/new-pub')).toEqual({ name: 'newPub', params: {} });
    expect(parseRoute('#/reports')).toEqual({ name: 'reports', params: {} });
    expect(parseRoute('#/new-pub/noiret_pool')).toEqual({ name: 'newPub', params: { code: 'noiret_pool' } });
    expect(parseRoute('#/nope')).toEqual({ name: 'notFound', params: {} });
  });

  it('tells pub pages from the rest', () => {
    expect(isPubRoute('tournament')).toBe(true);
    expect(isPubRoute('landing')).toBe(false);
  });

  it('goes back and forth with pubHref', () => {
    expect(parseRoute(pubHref('noiret_pool', 't/abc'))).toEqual({ name: 'tournament', params: { pub: 'noiret_pool', id: 'abc' } });
  });
});

describe('pub codes', () => {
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
