// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listDemoPersonas, signIn } from './session';
import { FARZANA, freshStore, TANVIR } from './test-support';
import { type DemoQueryResult, useDemoQuery } from './use-demo-query';

// Tell React this is a test environment, so `act` flushes effects and updates.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Renders what the hook returns as text: "loading", "error: …" or "data: …". */
function Probe({ query }: { query: () => Promise<string> }) {
  const result: DemoQueryResult<string> = useDemoQuery(query, []);
  if (result.status === 'loading') return <p>loading</p>;
  if (result.status === 'error') {
    return (
      <button type="button" onClick={result.retry}>
        error: {String((result.error as Error).message)}
      </button>
    );
  }
  return <p>data: {result.data}</p>;
}

/** Like `Probe`, but the query depends on a prop, as `getBrief(runId)` depends on `runId`. */
function KeyedProbe({ id, query }: { id: string; query: (id: string) => Promise<string> }) {
  const result = useDemoQuery(() => query(id), [id]);
  return <p>{result.status === 'success' ? `data: ${result.data}` : result.status}</p>;
}

/** A promise the test resolves by hand, to control the order results arrive in. */
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let container: HTMLElement;
let root: Root | null = null;

beforeEach(() => {
  freshStore();
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mount(query: () => Promise<string>) {
  await act(async () => {
    root = createRoot(container);
    root.render(<Probe query={query} />);
  });
}

const firstPersonaName = async () => (await listDemoPersonas())[0]?.name ?? 'none';

describe('useDemoQuery', () => {
  describe('happy paths', () => {
    it('renders "loading" on the server, never demo data', () => {
      const html = renderToString(<Probe query={firstPersonaName} />);
      expect(html).toContain('loading');
      expect(html).not.toContain('Farzana');
    });

    it('shows the data once mounted in the browser', async () => {
      await mount(firstPersonaName);
      expect(container.textContent).toBe('data: Farzana Akter');
    });

    it('re-runs the query after any change to the demo', async () => {
      const { getSession } = await import('./session');
      await mount(async () => (await getSession()).persona?.name ?? 'nobody');
      expect(container.textContent).toBe('data: nobody');
      await act(() => signIn({ email: TANVIR }));
      expect(container.textContent).toBe('data: Tanvir Hasan');
    });

    it('hydrates the server HTML without a mismatch, then shows the data', async () => {
      container.innerHTML = renderToString(<Probe query={firstPersonaName} />);
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const recoverable = vi.fn();
      await act(async () => {
        root = hydrateRoot(container, <Probe query={firstPersonaName} />, {
          onRecoverableError: recoverable,
        });
      });
      expect(recoverable).not.toHaveBeenCalled();
      expect(consoleError).not.toHaveBeenCalled();
      expect(container.textContent).toBe('data: Farzana Akter');
    });
  });

  describe('edge cases', () => {
    it('ignores a stale result: two changes in a row, the first query resolves last (A3)', async () => {
      const calls = [deferred<string>(), deferred<string>(), deferred<string>()];
      let call = 0;
      const query = () => (calls[call++] ?? deferred<string>()).promise;

      await mount(query);
      await act(async () => calls[0]?.resolve('first load'));
      expect(container.textContent).toBe('data: first load');

      await act(() => signIn({ email: FARZANA })); // change 1 → query 2 (still pending)
      await act(() => signIn({ email: TANVIR })); // change 2 → query 3 (still pending)
      expect(call).toBe(3);

      await act(async () => calls[2]?.resolve('latest'));
      expect(container.textContent).toBe('data: latest');
      await act(async () => calls[1]?.resolve('stale'));
      expect(container.textContent).toBe('data: latest');
    });

    it('keeps showing the earlier data while a re-query is pending (no flash of loading)', async () => {
      const second = deferred<string>();
      let call = 0;
      await mount(() => (call++ === 0 ? Promise.resolve('before') : second.promise));
      await act(() => signIn({ email: FARZANA }));
      expect(container.textContent).toBe('data: before');
      await act(async () => second.resolve('after'));
      expect(container.textContent).toBe('data: after');
    });

    it('when the deps change it shows loading, never data for the old deps', async () => {
      const forB = deferred<string>();
      const query = (id: string) => (id === 'a' ? Promise.resolve('run a') : forB.promise);
      await act(async () => {
        root = createRoot(container);
        root.render(<KeyedProbe id="a" query={query} />);
      });
      expect(container.textContent).toBe('data: run a');

      await act(async () => root?.render(<KeyedProbe id="b" query={query} />));
      expect(container.textContent).toBe('loading');
      await act(async () => forB.resolve('run b'));
      expect(container.textContent).toBe('data: run b');
    });

    it('a result that arrives after unmounting is ignored', async () => {
      const late = deferred<string>();
      await mount(() => late.promise);
      act(() => root?.unmount());
      root = null;
      await act(async () => late.resolve('too late'));
      expect(container.textContent).toBe('');
    });
  });

  describe('error cases', () => {
    it('a failing query shows the error, and retry runs it again', async () => {
      let attempts = 0;
      await mount(async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('forbidden');
        return 'second try';
      });
      expect(container.textContent).toBe('error: forbidden');
      await act(async () => container.querySelector('button')?.click());
      expect(container.textContent).toBe('data: second try');
    });
  });
});
