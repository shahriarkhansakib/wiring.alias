import { describe, expect, it } from 'vitest';
import { buildCreativeMediaStorageKey, detectImageFormat } from './media.js';

const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const TINY_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const TINY_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe('creative media helpers', () => {
  describe('happy paths', () => {
    it('detects JPEG, PNG, and WebP strictly from magic bytes', () => {
      expect(detectImageFormat(TINY_JPEG)).toEqual({
        contentType: 'image/jpeg',
        extension: 'jpg',
      });
      expect(detectImageFormat(TINY_PNG)).toEqual({
        contentType: 'image/png',
        extension: 'png',
      });
      expect(detectImageFormat(TINY_WEBP)).toEqual({
        contentType: 'image/webp',
        extension: 'webp',
      });
    });

    it('builds random UUID-based storage keys containing no original filename', () => {
      const orgId = '11111111-1111-4111-8111-111111111111';
      const mediaId = '22222222-2222-4222-8222-222222222222';
      expect(buildCreativeMediaStorageKey(orgId, mediaId, 'png')).toBe(
        `orgs/${orgId}/media/${mediaId}.png`,
      );
    });
  });

  describe('edge cases', () => {
    it('handles exact minimum header lengths', () => {
      expect(detectImageFormat(new Uint8Array([0xff, 0xd8, 0xff]))).toEqual({
        contentType: 'image/jpeg',
        extension: 'jpg',
      });
      expect(
        detectImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      ).toEqual({ contentType: 'image/png', extension: 'png' });
    });
  });

  describe('error cases', () => {
    it('rejects SVG, HTML, GIF, empty, and truncated files', () => {
      const encoder = new TextEncoder();
      expect(detectImageFormat(new Uint8Array(0))).toBeNull();
      expect(detectImageFormat(new Uint8Array([0xff, 0xd8]))).toBeNull();
      expect(
        detectImageFormat(encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"/>')),
      ).toBeNull();
      expect(detectImageFormat(encoder.encode('<!doctype html><html></html>'))).toBeNull();
      expect(detectImageFormat(encoder.encode('GIF89a'))).toBeNull();
      expect(detectImageFormat(encoder.encode('RIFF\x00\x00\x00\x00WAVE'))).toBeNull();
    });
  });
});
