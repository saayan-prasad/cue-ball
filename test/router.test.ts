import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/router';

describe('parseRoute', () => {
  it('reads the page from the hash', () => {
    expect(parseRoute('')).toEqual({ name: 'home', params: {} });
    expect(parseRoute('#/')).toEqual({ name: 'home', params: {} });
    expect(parseRoute('#/players')).toEqual({ name: 'players', params: {} });
    expect(parseRoute('#/new')).toEqual({ name: 'newTournament', params: {} });
    expect(parseRoute('#/t/abc')).toEqual({ name: 'tournament', params: { id: 'abc' } });
    expect(parseRoute('#/t/abc/display')).toEqual({ name: 'display', params: { id: 'abc' } });
    expect(parseRoute('#/nope')).toEqual({ name: 'notFound', params: {} });
  });

  it('finds the sign-in page', () => {
    expect(parseRoute('#/account')).toEqual({ name: 'account', params: {} });
  });
});
