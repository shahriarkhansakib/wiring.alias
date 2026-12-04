// Tests for scripts/doctor.mjs. The version, dependency and hook checks get their inputs as
// arguments; the port check runs against real local sockets on random ports. Uses Vitest globals
// (see scripts/vitest.config.mjs).
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  checkDependencies,
  checkHuskyHooks,
  checkNodeVersion,
  checkPnpmVersion,
  checkPortFree,
  formatResult,
  pnpmVersionFromUserAgent,
} from './doctor.mjs';

const servers = [];
let tmp;

/** Starts a TCP server on a random localhost port and returns the port. */
async function tcpServer() {
  const server = net.createServer((socket) => {
    socket.resume();
    socket.on('error', () => {});
  });
  servers.push(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

/** A port that nothing listens on (bound once, then released). */
async function freePort() {
  const port = await tcpServer();
  await new Promise((resolve) => servers.pop().close(resolve));
  return port;
}

/** A temporary folder, optionally with node_modules/.modules.yaml in it. */
function tempRoot({ installed }) {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-'));
  if (installed) {
    fs.mkdirSync(path.join(tmp, 'node_modules'));
    fs.writeFileSync(path.join(tmp, 'node_modules', '.modules.yaml'), 'layoutVersion: 5\n');
  }
  return tmp;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(() => r()))));
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = undefined;
});

describe('doctor', () => {
  describe('happy paths', () => {
    it('accepts a Node version newer than engines.node', () => {
      expect(checkNodeVersion('v22.23.3', '>=22.14.0')).toEqual({
        ok: true,
        label: 'Node 22.23.3 (needs 22.14.0 or newer)',
      });
    });

    it('accepts the pnpm version in packageManager', () => {
      expect(checkPnpmVersion('12.6.0', 'pnpm@12.6.0')).toEqual({ ok: true, label: 'pnpm 12.6.0' });
    });

    it('finds installed dependencies', () => {
      expect(checkDependencies(tempRoot({ installed: true }))).toEqual({
        ok: true,
        label: 'Dependencies installed',
      });
    });

    it('finds the Husky hooks', () => {
      expect(checkHuskyHooks('.husky/_\n')).toEqual({
        ok: true,
        label: 'Git hooks installed (Husky)',
      });
    });

    it('reports a free port', async () => {
      const port = await freePort();
      expect(await checkPortFree(port, 'web')).toEqual({
        ok: true,
        label: `Port ${port} (web) is free`,
      });
    });

    it('prints ✓ lines, and ✗ lines with an indented hint', () => {
      expect(formatResult({ ok: true, label: 'fine' })).toBe('✓ fine');
      expect(formatResult({ ok: false, label: 'broken', hint: 'fix it' })).toBe(
        '✗ broken\n    → fix it',
      );
    });
  });

  describe('edge cases', () => {
    it('accepts exactly the minimum Node version, with or without a v prefix', () => {
      expect(checkNodeVersion('v22.14.0', '>=22.14.0').ok).toBe(true);
      expect(checkNodeVersion('22.14.0', '>= 22.14.0').ok).toBe(true);
    });

    it('compares Node versions as numbers, not text', () => {
      expect(checkNodeVersion('v100.0.0', '>=22.14.0').ok).toBe(true);
      expect(checkNodeVersion('v22.9.0', '>=22.14.0').ok).toBe(false);
    });

    it('accepts a packageManager with a +sha suffix', () => {
      expect(checkPnpmVersion('12.6.0', 'pnpm@12.6.0+sha512.abc').ok).toBe(true);
    });

    it('reads the pnpm version from the npm user agent', () => {
      expect(pnpmVersionFromUserAgent('pnpm/12.6.0 npm/? node/v22.23.3 win32 x64')).toBe('12.6.0');
      expect(pnpmVersionFromUserAgent('npm/10.9.0 node/v22.23.3 linux x64')).toBeNull();
      expect(pnpmVersionFromUserAgent(undefined)).toBeNull();
    });

    it('accepts a hooks path written with Windows backslashes', () => {
      expect(checkHuskyHooks('.husky\\_').ok).toBe(true);
    });
  });

  describe('error cases', () => {
    it('fails a Node version older than engines.node, with an install hint', () => {
      expect(checkNodeVersion('v20.11.1', '>=22.14.0')).toEqual({
        ok: false,
        label: 'Node 20.11.1 is too old (needs 22.14.0 or newer)',
        hint: 'Install Node.js 22.14.0 or newer (the current LTS is fine), then open a new terminal.',
      });
    });

    it('fails an engines.node range it cannot read instead of passing it', () => {
      const result = checkNodeVersion('v22.23.3', '^22 || ^24');
      expect(result.ok).toBe(false);
      expect(result.label).toBe('Node: cannot read engines.node "^22 || ^24"');
    });

    it('fails the wrong pnpm version and a missing pnpm', () => {
      const wrong = checkPnpmVersion('11.0.0', 'pnpm@12.6.0');
      expect(wrong.ok).toBe(false);
      expect(wrong.label).toBe('pnpm 11.0.0 does not match packageManager (pnpm@12.6.0)');
      expect(wrong.hint).toContain('corepack enable');
      expect(checkPnpmVersion(null, 'pnpm@12.6.0').label).toBe('pnpm: not found');
    });

    it('fails a packageManager that is not pnpm', () => {
      expect(checkPnpmVersion('12.6.0', 'yarn@4.0.0').ok).toBe(false);
    });

    it('reports missing dependencies', () => {
      expect(checkDependencies(tempRoot({ installed: false }))).toEqual({
        ok: false,
        label: 'Dependencies are not installed',
        hint: 'Run: pnpm install',
      });
    });

    it('reports missing or foreign git hooks', () => {
      expect(checkHuskyHooks(null).label).toBe('Git hooks are not installed');
      expect(checkHuskyHooks('').label).toBe('Git hooks are not installed');
      expect(checkHuskyHooks('.githooks').label).toBe('Git hooks point to .githooks, not .husky/_');
    });

    it('fails a port that something already listens on, with a hint to find the process', async () => {
      const port = await tcpServer();
      expect(await checkPortFree(port, 'web', { platform: 'linux' })).toEqual({
        ok: false,
        label: `Port ${port} (web) is in use`,
        hint: `Is pnpm dev already running? Otherwise find the process with: lsof -nP -iTCP:${port} -sTCP:LISTEN`,
      });
      expect((await checkPortFree(port, 'web', { platform: 'win32' })).hint).toContain(
        `netstat -ano | findstr :${port}`,
      );
    });
  });
});
