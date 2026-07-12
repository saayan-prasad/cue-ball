import { defineConfig } from 'vitest/config';

// Tests that need Firebase's emulator running: `npm run test:emulator` starts it.
export default defineConfig({
  test: {
    include: ['test-emulator/**/*.test.ts'],
    testTimeout: 20000,
    fileParallelism: false,
  },
});
