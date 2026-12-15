#!/usr/bin/env node
/**
 * pnpm dev:doctor: checks that the local development environment is ready and prints one ✓/✗ line
 * per check, with a hint for each failure. Exits with code 1 if any check fails.
 *
 * Checks: Node satisfies `engines.node`, pnpm matches `packageManager`, dependencies are
 * installed, the Husky git hooks are installed, Docker is running, the Postgres port (5433 by
 * default, or POSTGRES_PORT) is free or held by this project, and the web port (3000) is free.
 *
 * Each check takes its inputs as arguments, so the tests (scripts/doctor.test.mjs) can run it
 * without depending on this machine. `runChecks()` gathers the real inputs.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_PORT = 3000;
const DEFAULT_POSTGRES_PORT = 5433;
const COMPOSE_PROJECT = 'alias';
const DOCKER_PS_FORMAT = '{{.Names}}\t{{.Ports}}\t{{.Label "com.docker.compose.project"}}';

const pass = (label) => ({ ok: true, label });
const fail = (label, hint) => ({ ok: false, label, hint });

/** `"v22.14.0"` or `"22.14.0"` → `[22, 14, 0]`, or `null` if it is not a plain version. */
function parseVersion(text) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(text ?? '').trim());
  return match ? match.slice(1).map(Number) : null;
}

/** Negative if a < b, 0 if equal, positive if a > b. */
function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/** Checks `nodeVersion` (e.g. `process.version`) against an `engines.node` range `>=X.Y.Z`. */
export function checkNodeVersion(nodeVersion, enginesRange) {
  const minimum = /^>=\s*(\d+\.\d+\.\d+)$/.exec(String(enginesRange ?? '').trim())?.[1];
  if (!minimum) {
    return fail(
      `Node: cannot read engines.node ${JSON.stringify(enginesRange ?? null)}`,
      'engines.node in package.json must look like ">=22.14.0"; dev:doctor reads only that form.',
    );
  }
  const actual = parseVersion(nodeVersion);
  if (!actual) {
    return fail(`Node: cannot read the version ${JSON.stringify(nodeVersion)}`, 'Run node -v.');
  }
  return compareVersions(actual, parseVersion(minimum)) >= 0
    ? pass(`Node ${actual.join('.')} (needs ${minimum} or newer)`)
    : fail(
        `Node ${actual.join('.')} is too old (needs ${minimum} or newer)`,
        `Install Node.js ${minimum} or newer (the current LTS is fine), then open a new terminal.`,
      );
}

/** Checks the running pnpm version against `packageManager` (`pnpm@12.6.0`, maybe `+sha…`). */
export function checkPnpmVersion(pnpmVersion, packageManager) {
  const expected = /^pnpm@(\d+\.\d+\.\d+)(?:\+.*)?$/.exec(String(packageManager ?? ''))?.[1];
  if (!expected) {
    return fail(
      `pnpm: cannot read packageManager ${JSON.stringify(packageManager ?? null)}`,
      'packageManager in package.json must look like "pnpm@12.6.0".',
    );
  }
  const hint = `Run: corepack enable   (or: npm install -g pnpm@${expected}), then open a new terminal.`;
  if (!pnpmVersion) return fail('pnpm: not found', hint);
  return pnpmVersion === expected
    ? pass(`pnpm ${pnpmVersion}`)
    : fail(`pnpm ${pnpmVersion} does not match packageManager (pnpm@${expected})`, hint);
}

/** The pnpm version from `npm_config_user_agent` ("pnpm/12.6.0 npm/? node/v22…"), if any. */
export function pnpmVersionFromUserAgent(userAgent) {
  return /(?:^|\s)pnpm\/(\d+\.\d+\.\d+)(?:\s|$)/.exec(String(userAgent ?? ''))?.[1] ?? null;
}

export function checkDependencies(root) {
  // pnpm writes node_modules/.modules.yaml at the end of every successful install.
  return fs.existsSync(path.join(root, 'node_modules', '.modules.yaml'))
    ? pass('Dependencies installed')
    : fail('Dependencies are not installed', 'Run: pnpm install');
}

/** `hooksPath` is the output of `git config core.hooksPath` (Husky sets it to `.husky/_`). */
export function checkHuskyHooks(hooksPath) {
  const value = String(hooksPath ?? '')
    .trim()
    .replace(/\\/g, '/');
  return value === '.husky/_'
    ? pass('Git hooks installed (Husky)')
    : fail(
        value ? `Git hooks point to ${value}, not .husky/_` : 'Git hooks are not installed',
        'Run: pnpm install   (its prepare script installs the Husky hooks)',
      );
}

/** True if something accepts connections on localhost:port (IPv4 or IPv6). */
function isListening(port, timeoutMs) {
  const tryHost = (host) =>
    new Promise((resolve) => {
      const socket = net.connect({ host, port });
      const finish = (value) => {
        clearTimeout(timer);
        socket.destroy();
        resolve(value);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      socket.once('connect', () => finish(true));
      socket.once('error', () => finish(false));
    });
  return Promise.all([tryHost('127.0.0.1'), tryHost('::1')]).then((r) => r.some(Boolean));
}

export async function checkPortFree(
  port,
  name,
  { timeoutMs = 1000, platform = process.platform } = {},
) {
  if (!(await isListening(port, timeoutMs))) return pass(`Port ${port} (${name}) is free`);
  const find =
    platform === 'win32'
      ? `netstat -ano | findstr :${port}`
      : `lsof -nP -iTCP:${port} -sTCP:LISTEN`;
  return fail(
    `Port ${port} (${name}) is in use`,
    `Is pnpm dev already running? Otherwise find the process with: ${find}`,
  );
}

/** Checks that Docker is installed and the daemon is reachable. */
export function checkDocker(dockerVersion, dockerInfo) {
  if (!dockerVersion) {
    return fail(
      'Docker: not found',
      'Install Docker Desktop (or Docker Engine) and make sure `docker` is on your PATH.',
    );
  }
  const serverVersion = String(dockerInfo ?? '').trim();
  if (!serverVersion) {
    return fail(
      'Docker daemon is not running',
      'Start Docker Desktop (or the docker service), then run pnpm dev:doctor again.',
    );
  }
  return pass(`Docker ${serverVersion} is running`);
}

/** Parses `POSTGRES_PORT` (or falls back to 5433 when unset/blank). */
export function parsePostgresPort(raw, fallback = DEFAULT_POSTGRES_PORT) {
  const trimmed = raw === undefined ? '' : String(raw).trim();
  if (!trimmed) return { ok: true, port: fallback };
  const port = Number(trimmed);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return {
      ok: false,
      result: fail(
        `POSTGRES_PORT is invalid (${JSON.stringify(raw)})`,
        'Set POSTGRES_PORT to an integer from 1 to 65535 (default 5433).',
      ),
    };
  }
  return { ok: true, port };
}

/** Host ports in a `docker ps` Ports column: "0.0.0.0:5433->5432/tcp, [::]:5433->5432/tcp". */
export function publishedHostPorts(ports) {
  const result = new Set();
  for (const match of String(ports ?? '').matchAll(/:(\d+)(?:-(\d+))?->/g)) {
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    for (let port = first; port <= last; port += 1) result.add(port);
  }
  return result;
}

/** Finds the container in `docker ps --format ...` output publishing `port`, if any. */
export function findContainerOnPort(dockerPs, port) {
  if (!dockerPs) return null;
  for (const line of String(dockerPs).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name = '', ports = '', project = ''] = line.split('\t');
    if (publishedHostPorts(ports).has(port)) {
      return { name: name.trim(), project: project.trim() };
    }
  }
  return null;
}

export async function checkPostgresPort(
  port,
  {
    timeoutMs = 1000,
    platform = process.platform,
    composeProject = COMPOSE_PROJECT,
    dockerPs = null,
  } = {},
) {
  const holder = findContainerOnPort(dockerPs, port);
  if (holder) {
    if (holder.project === composeProject) {
      return pass(`Port ${port} (Postgres) is held by ${holder.name} (this project)`);
    }
    return fail(
      `Port ${port} (Postgres) is in use by container ${holder.name}`,
      `Stop it with \`docker stop ${holder.name}\`, or set POSTGRES_PORT in .env (and match DATABASE_URL).`,
    );
  }
  if (!(await isListening(port, timeoutMs))) return pass(`Port ${port} (Postgres) is free`);
  const find =
    platform === 'win32'
      ? `netstat -ano | findstr :${port}`
      : `lsof -nP -iTCP:${port} -sTCP:LISTEN`;
  return fail(
    `Port ${port} (Postgres) is in use`,
    `Find the process with: ${find} (or set POSTGRES_PORT in .env and match DATABASE_URL).`,
  );
}

/** Runs a command and returns its trimmed output, or null if it fails. */
function tryRun(command, args, cwd) {
  try {
    return execFileSync(command, args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      // On Windows, pnpm is a .cmd file, which only a shell can start; docker/git are .exe files
      // and passing shell: true would strip quotes inside docker's --format template.
      shell: process.platform === 'win32' && command === 'pnpm',
    }).trim();
  } catch {
    return null;
  }
}

export async function runChecks({ root = ROOT, processEnv = process.env } = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const pnpmVersion =
    pnpmVersionFromUserAgent(processEnv.npm_config_user_agent) ??
    tryRun('pnpm', ['--version'], root);
  const dockerVersion = tryRun('docker', ['--version'], root);
  const dockerInfo = dockerVersion
    ? tryRun('docker', ['info', '--format', '{{.ServerVersion}}'], root)
    : null;
  const dockerPs = dockerInfo ? tryRun('docker', ['ps', '--format', DOCKER_PS_FORMAT], root) : null;
  const parsedPgPort = parsePostgresPort(processEnv.POSTGRES_PORT);
  const postgresPortCheck = parsedPgPort.ok
    ? await checkPostgresPort(parsedPgPort.port, { dockerPs })
    : parsedPgPort.result;

  return [
    checkNodeVersion(process.version, pkg.engines?.node),
    checkPnpmVersion(pnpmVersion, pkg.packageManager),
    checkDependencies(root),
    checkHuskyHooks(tryRun('git', ['config', 'core.hooksPath'], root)),
    checkDocker(dockerVersion, dockerInfo),
    postgresPortCheck,
    await checkPortFree(WEB_PORT, 'web'),
  ];
}

export function formatResult(result, color = false) {
  const paint = (code, text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text);
  return result.ok
    ? `${paint(32, '✓')} ${result.label}`
    : `${paint(31, '✗')} ${result.label}\n    → ${result.hint}`;
}

async function main() {
  // hasColors() is false when stdout is not a terminal and honours NO_COLOR / FORCE_COLOR.
  const color = Boolean(process.stdout.hasColors?.());
  const results = await runChecks();
  for (const result of results) console.log(formatResult(result, color));
  const failed = results.filter((r) => !r.ok).length;
  console.log(
    failed === 0
      ? '\nAll checks passed.'
      : `\n${failed} of ${results.length} checks failed. Fix them and run pnpm dev:doctor again.`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main();
}
