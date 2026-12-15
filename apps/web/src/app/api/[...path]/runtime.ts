import { type AppContainer, createApiApp, createContainer, resolveEnv } from '@alias/api';

export interface ApiRuntime {
  container: AppContainer;
  app: ReturnType<typeof createApiApp>['app'];
}

const RUNTIME_SYMBOL = Symbol.for('alias.api.runtime');

type GlobalWithRuntime = typeof globalThis & {
  [RUNTIME_SYMBOL]?: ApiRuntime;
};

function createDefaultRuntime(): ApiRuntime {
  const env = resolveEnv();
  const container = createContainer(env);
  const { app } = createApiApp(container);
  return { container, app };
}

/**
 * Returns the process-wide API runtime, creating the container and Hono app lazily on first
 * request so `next build` never touches env or Postgres at import time and Next.js HMR reuses the
 * same pool.
 */
export function getApiRuntime(factory: () => ApiRuntime = createDefaultRuntime): ApiRuntime {
  const store = globalThis as GlobalWithRuntime;
  if (!store[RUNTIME_SYMBOL]) {
    store[RUNTIME_SYMBOL] = factory();
  }
  return store[RUNTIME_SYMBOL];
}

export async function resetApiRuntimeForTests(): Promise<void> {
  const store = globalThis as GlobalWithRuntime;
  const existing = store[RUNTIME_SYMBOL];
  delete store[RUNTIME_SYMBOL];
  if (existing) {
    await existing.container.close();
  }
}
