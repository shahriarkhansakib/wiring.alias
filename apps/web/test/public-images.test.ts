import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The app serves three illustrations: the placeholder that every generated ad starts with (its path
// is saved in the database, so the folder keeps its name) and the two samples on /design. This test
// lives in test/ because it reads files, which src/ may not do.
const imagesDir = fileURLToPath(new URL('../public/demo', import.meta.url));
const svgFiles = readdirSync(imagesDir).sort();

describe('served illustrations', () => {
  describe('happy paths', () => {
    it('are the ad placeholder and the two /design samples, nothing else', () => {
      expect(svgFiles).toEqual([
        'creative-placeholder.svg',
        'kanchan-cookie-box-story.svg',
        'kanchan-custom-cake-feed.svg',
      ]);
    });
  });

  describe('edge cases', () => {
    it.each(svgFiles)('%s has a title for screen readers', (name) => {
      expect(readFileSync(`${imagesDir}/${name}`, 'utf8')).toMatch(/<title[^>]*>[^<]+<\/title>/);
    });
  });

  describe('error cases', () => {
    it.each(svgFiles)('%s has no script, link or remote reference', (name) => {
      const svg = readFileSync(`${imagesDir}/${name}`, 'utf8');
      expect(svg).not.toMatch(/<script|<a[\s>]|href=|<image|<foreignObject/i);
      expect(svg.match(/https?:\/\/[^"]+/g) ?? []).toEqual(['http://www.w3.org/2000/svg']);
    });
  });
});
