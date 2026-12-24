import type { CreativeMediaContentType } from '@alias/contracts';

export type CreativeMediaExtension = 'jpg' | 'png' | 'webp';

export interface DetectedImageFormat {
  contentType: CreativeMediaContentType;
  extension: CreativeMediaExtension;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

/**
 * Detects JPEG, PNG, or WebP strictly from magic bytes (never from filename or Content-Type).
 * Returns `null` for SVG, HTML, GIF, blank, truncated, or any other format.
 */
export function detectImageFormat(bytes: Uint8Array): DetectedImageFormat | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }

  if (
    bytes.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((value, index) => bytes[index] === value)
  ) {
    return { contentType: 'image/png', extension: 'png' };
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  ) {
    return { contentType: 'image/webp', extension: 'webp' };
  }

  return null;
}

/**
 * Generates a deterministic, random-UUID-based object storage key derived strictly from
 * organisation id, media id, and sniffed MIME extension. Never includes the original filename.
 */
export function buildCreativeMediaStorageKey(
  organisationId: string,
  mediaId: string,
  extension: CreativeMediaExtension,
): string {
  return `orgs/${organisationId}/media/${mediaId}.${extension}`;
}
