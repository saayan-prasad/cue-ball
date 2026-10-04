import type { ExampleStore } from '../example';

// The example league's store, so a tutorial can start it afresh and check
// what the person has done in it.
let example: ExampleStore | undefined;

export function setExampleStore(store: ExampleStore): void {
  example = store;
}

export function exampleStore(): ExampleStore | undefined {
  return example;
}
