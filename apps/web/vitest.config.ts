import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for the web app. They run in Node (no browser) unless a file asks for a DOM with
// `// @vitest-environment happy-dom` (the useDemoQuery hook test).
// - test/: the design-token contrast test, the hard-coded-values check, components rendered to
//   HTML with react-dom/server, and checks that read files (src/ may not use `fs`).
// - src/lib/data/: the data-access layer's tests, next to the functions they test.
// test/setup.ts turns the simulated delays off for every test.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    name: 'web',
    include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
  },
});
