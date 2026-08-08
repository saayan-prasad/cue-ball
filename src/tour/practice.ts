import type { PracticeStore } from '../example';

// The practice league's store, so the tutorial can start it afresh and check
// what the person has done in it.
let practice: PracticeStore | undefined;

export function setPractice(store: PracticeStore): void {
  practice = store;
}

export function practiceStore(): PracticeStore | undefined {
  return practice;
}
