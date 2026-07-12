import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the built site works under any folder or repository name.
  base: './',
  build: {
    // Firebase's code is one large file (about 140 kB once compressed). It only
    // loads on the live site, and browsers keep it for next time.
    chunkSizeWarningLimit: 700,
  },
});
