import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for the web app that run in Node (no browser): the design-token contrast test, the
// hard-coded-values check, and components rendered to HTML with react-dom/server (no DOM needed).
// They live in test/, outside src/, because some read files from disk and src/ may not use `fs`.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    name: 'web',
    include: ['test/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
