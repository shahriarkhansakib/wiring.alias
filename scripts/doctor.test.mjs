// Tests for scripts/doctor.mjs. The version, dependency and hook checks get their inputs as
// arguments; the port check runs against real local sockets on random ports. Uses Vitest globals
// (see scripts/vitest.config.mjs).
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  checkDependencies,
  checkDocker,
  checkHuskyHooks,
  checkNodeVersion,
  checkPnpmVersion,
  checkPortFree,
  checkPostgresPort,
  findContainerOnPort,
  formatResult,
  parsePostgresPort,
  pnpmVersionFromUserAgent,
  publishedHostPorts,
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

    it('accepts a running Docker daemon', () => {
      expect(checkDocker('Docker version 29.0.1', '29.0.1\n')).toEqual({
        ok: true,
        label: 'Docker 29.0.1 is running',
      });
    });

    it('reports a free Postgres port', async () => {
      const port = await freePort();
      expect(await checkPostgresPort(port)).toEqual({
        ok: true,
        label: `Port ${port} (Postgres) is free`,
      });
    });

    it('accepts a Postgres port held by this Compose project', async () => {
      const dockerPs = 'alias-postgres-1\t0.0.0.0:5433->5432/tcp, [::]:5433->5432/tcp\talias\n';
      expect(await checkPostgresPort(5433, { dockerPs })).toEqual({
        ok: true,
        label: 'Port 5433 (Postgres) is held by alias-postgres-1 (this project)',
      });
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

    it('parses POSTGRES_PORT or falls back to 5433 when unset or blank', () => {
      expect(parsePostgresPort(undefined)).toEqual({ ok: true, port: 5433 });
      expect(parsePostgresPort('  ')).toEqual({ ok: true, port: 5433 });
      expect(parsePostgresPort('5434')).toEqual({ ok: true, port: 5434 });
    });

    it('parses published host ports and port ranges from docker ps output', () => {
      expect([...publishedHostPorts('0.0.0.0:5433->5432/tcp, [::]:5433->5432/tcp')]).toEqual([
        5433,
      ]);
      expect([...publishedHostPorts('0.0.0.0:5432-5434->5432-5434/tcp')]).toEqual([
        5432, 5433, 5434,
      ]);
      expect(findContainerOnPort('other-pg\t0.0.0.0:5432->5432/tcp\tother', 5433)).toBeNull();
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

    it('fails when Docker is missing or the daemon is stopped', () => {
      expect(checkDocker(null, null)).toEqual({
        ok: false,
        label: 'Docker: not found',
        hint: 'Install Docker Desktop (or Docker Engine) and make sure `docker` is on your PATH.',
      });
      expect(checkDocker('Docker version 29.0.1', '')).toEqual({
        ok: false,
        label: 'Docker daemon is not running',
        hint: 'Start Docker Desktop (or the docker service), then run pnpm dev:doctor again.',
      });
    });

    it('fails an invalid POSTGRES_PORT', () => {
      const parsed = parsePostgresPort('not-a-port');
      expect(parsed.ok).toBe(false);
      expect(parsed.result.label).toBe('POSTGRES_PORT is invalid ("not-a-port")');
    });

    it('fails when another Docker container holds the Postgres port', async () => {
      const dockerPs = 'other-pg\t0.0.0.0:5433->5432/tcp\tother-project\n';
      const result = await checkPostgresPort(5433, { dockerPs });
      expect(result.ok).toBe(false);
      expect(result.label).toBe('Port 5433 (Postgres) is in use by container other-pg');
      expect(result.hint).toContain('docker stop other-pg');
    });

    it('fails when a non-Docker process listens on the Postgres port', async () => {
      const port = await tcpServer();
      const linux = await checkPostgresPort(port, { platform: 'linux' });
      expect(linux.ok).toBe(false);
      expect(linux.label).toBe(`Port ${port} (Postgres) is in use`);
      expect(linux.hint).toContain(`lsof -nP -iTCP:${port} -sTCP:LISTEN`);

      const win = await checkPostgresPort(port, { platform: 'win32' });
      expect(win.hint).toContain(`netstat -ano | findstr :${port}`);
    });
  });
});
