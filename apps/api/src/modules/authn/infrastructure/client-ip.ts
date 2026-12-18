import { z } from 'zod';
import type { Logger } from '../../../shared/logger.js';

/**
 * The header Better Auth reads the client IP from (`advanced.ipAddress.ipAddressHeaders`). The
 * guard from `createClientIpGuard` always rewrites it (`withResolvedClientIp`), so Better Auth
 * only ever sees a single valid IP resolved from `x-real-ip` (or nothing).
 */
export const CLIENT_IP_HEADER = 'x-alias-client-ip';
/** Set by Vercel's edge on every request; a caller cannot spoof it. */
export const REAL_IP_HEADER = 'x-real-ip';

/** Removed from every auth request before Better Auth sees it. */
const STRIPPED_HEADERS = [
  CLIENT_IP_HEADER,
  REAL_IP_HEADER,
  'x-forwarded-for',
  'x-vercel-forwarded-for',
  'x-alias-proxy-secret',
] as const;

/** At most one warning per process per interval, so a caller cannot flood the log. */
export const CLIENT_IP_WARN_INTERVAL_MS = 60_000;

/** `real-ip`: from Vercel's `x-real-ip`; `none`: no usable IP. */
export type ClientIpSource = 'real-ip' | 'none';

export interface ClientIpResolution {
  ip: string | null;
  source: ClientIpSource;
}

// The same check Better Auth's `isValidIP` makes (`@better-auth/core/dist/utils/ip.mjs`), so every
// IP we hand over is one it accepts. Rejects lists, ports and IPv6 zone ids (`fe80::1%eth0`).
const ipSchema = z.union([z.ipv4(), z.ipv6()]);

/** One valid IPv4 or IPv6 address (surrounding whitespace trimmed), else null. */
export function parseSingleIp(value: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return ipSchema.safeParse(trimmed).success ? trimmed : null;
}

/**
 * Resolves the visitor's IP for Better Auth rate-limit buckets in a single-process Next.js app:
 * reads only `x-real-ip` (set by Vercel's edge) and ignores `x-alias-client-ip` and
 * `x-forwarded-for`, which a caller can forge.
 */
export function resolveClientIp(headers: Headers): ClientIpResolution {
  const ip = parseSingleIp(headers.get(REAL_IP_HEADER));
  return { ip, source: ip ? 'real-ip' : 'none' };
}

/** A copy of `request` whose only IP header is `x-alias-client-ip: <ip>`, or none at all. */
export function withResolvedClientIp(request: Request, ip: string | null): Request {
  const headers = new Headers(request.headers);
  for (const name of STRIPPED_HEADERS) headers.delete(name);
  if (ip) headers.set(CLIENT_IP_HEADER, ip);

  // Build from explicit fields instead of `new Request(request, ...)`: Vercel passes a request-like
  // object that Node's Request constructor does not recognise as a Request instance.
  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD' && request.body != null;
  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
  };
  return new Request(request.url, init);
}

export interface ClientIpGuardOptions {
  logger: Logger;
  nodeEnv?: 'development' | 'test' | 'production';
  /** Milliseconds since the epoch; injectable for the warning throttle's tests. */
  now?: () => number;
}

/**
 * Builds the step that runs before Better Auth on every `/api/auth/*` request: resolve the
 * client IP from `x-real-ip`, log it at `debug` (an IP is personal data: never at `info` or
 * above), warn in production when `x-real-ip` is missing or unusable (throttled, never logging an
 * IP), and return the rewritten request.
 */
export function createClientIpGuard(options: ClientIpGuardOptions) {
  const now = options.now ?? Date.now;
  let lastWarnedAt: number | undefined;

  function warnThrottled(fields: Record<string, unknown>, message: string): void {
    const at = now();
    if (lastWarnedAt !== undefined && at - lastWarnedAt < CLIENT_IP_WARN_INTERVAL_MS) return;
    lastWarnedAt = at;
    options.logger.warn(fields, message);
  }

  return function prepareAuthRequest(request: Request, requestId: string | null): Request {
    const resolution = resolveClientIp(request.headers);
    options.logger.debug(
      { requestId, source: resolution.source, clientIp: resolution.ip },
      'Auth request client IP resolved',
    );
    if (options.nodeEnv === 'production' && resolution.ip === null) {
      warnThrottled(
        { requestId },
        `Auth request without a usable ${REAL_IP_HEADER}; rate limits cannot key on the client`,
      );
    }
    return withResolvedClientIp(request, resolution.ip);
  };
}
