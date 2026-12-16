import { createHash, randomBytes } from 'node:crypto';
import type { PlatformInviteStatus } from '@alias/contracts';
import type { PlatformInviteRecord } from '../../authz/index.js';

const INVITE_TOKEN_BYTES = 32;

/** Generates a cryptographically random URL-safe invite token. */
export function generateInviteToken(): string {
  return randomBytes(INVITE_TOKEN_BYTES).toString('base64url');
}

/** Computes the SHA-256 hex digest stored in `platform_invites.token_hash`. */
export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token.trim()).digest('hex');
}

/** Derives the display status of an invite record at `now`. */
export function resolveInviteStatus(
  invite: Pick<PlatformInviteRecord, 'usedAt' | 'revokedAt' | 'expiresAt'>,
  now: Date = new Date(),
): PlatformInviteStatus {
  if (invite.revokedAt !== null) {
    return 'revoked';
  }
  if (invite.usedAt !== null) {
    return 'used';
  }
  if (invite.expiresAt.getTime() <= now.getTime()) {
    return 'expired';
  }
  return 'pending';
}
