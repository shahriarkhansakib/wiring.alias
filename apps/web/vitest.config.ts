import { defineConfig } from 'vitest/config';

// Unit tests for the web app that run in Node (no browser): today the design-token contrast test.
// They live in test/, outside src/, because they read files from disk and src/ may not use `fs`.
export default defineConfig({
  test: {
    name: 'web',
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
