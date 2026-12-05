// Runs before every Vitest file. Turns the simulated delays off (the switch is documented in
// src/lib/data/simulate-work.ts), so tests never wait for "generating…".
(globalThis as { __ALIAS_DEMO_NO_DELAYS__?: boolean }).__ALIAS_DEMO_NO_DELAYS__ = true;
