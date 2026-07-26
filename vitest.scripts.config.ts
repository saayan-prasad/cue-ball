import { defineConfig } from 'vitest/config';

// One-off scripts that use the app's own code, such as `npm run make:example`.
export default defineConfig({
  test: {
    include: ['scripts/**/*.test.ts'],
  },
});
