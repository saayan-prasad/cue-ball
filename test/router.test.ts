import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/router';

describe('parseRoute', () => {
  it('reads the page from the hash', () => {
    expect(parseRoute('')).toEqual({ name: 'home', params: {} });
    expect(parseRoute('#/')).toEqual({ name: 'home', params: {} });
    expect(parseRoute('#/players')).toEqual({ name: 'players', params: {} });
    expect(parseRoute('#/nope')).toEqual({ name: 'notFound', params: {} });
  });
});
