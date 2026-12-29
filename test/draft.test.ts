import { expect, it } from 'vitest';
import { forgetDraft, loadDraft, saveDraft } from '../src/draft';

const memory = () => {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
};

it('keeps New tournament as it was left, for each league, until it is forgotten', () => {
  const storage = memory();
  expect(loadDraft('pub', storage)).toBeUndefined();
  saveDraft('pub', { chosen: ['a', 'b'], kind: 'killer', lives: '4', name: 'Cup final' }, storage);
  saveDraft('other', { chosen: ['c'], kind: 'bracket', lives: '3' }, storage);
  expect(loadDraft('pub', storage)).toEqual({ chosen: ['a', 'b'], kind: 'killer', lives: '4', name: 'Cup final' });
  expect(loadDraft('other', storage)).toEqual({ chosen: ['c'], kind: 'bracket', lives: '3', name: undefined });
  forgetDraft('pub', storage);
  expect(loadDraft('pub', storage)).toBeUndefined();
  expect(loadDraft('other', storage)?.chosen).toEqual(['c']);
});

it('ignores anything broken', () => {
  const storage = memory();
  for (const junk of ['{', '42', '{"chosen":"a"}', 'null']) {
    storage.setItem('cue-ball:new-tournament:pub', junk);
    expect(loadDraft('pub', storage)).toBeUndefined();
  }
  storage.setItem('cue-ball:new-tournament:pub', '{"chosen":["a",3],"kind":"chess","lives":5}');
  expect(loadDraft('pub', storage)).toEqual({ chosen: ['a'], kind: 'bracket', lives: '', name: undefined });
  const broken = { getItem: () => { throw new Error('no storage'); }, setItem: () => { throw new Error('full'); }, removeItem: () => {} };
  expect(loadDraft('pub', broken)).toBeUndefined();
  expect(() => saveDraft('pub', { chosen: [], kind: 'bracket', lives: '3' }, broken)).not.toThrow();
});
