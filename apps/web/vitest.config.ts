import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for the web app. They run in Node (no browser) unless a file asks for a DOM with
// `// @vitest-environment happy-dom`.
// - test/: the design-token contrast test, the hard-coded-values check, components rendered to
//   HTML with react-dom/server, and checks that read files (src/ may not use `fs`).
// - src/: tests next to the functions they test.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    name: 'web',
    include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
