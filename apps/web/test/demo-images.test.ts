import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildCheckpoint } from '@/lib/data/checkpoints';

// Every creative image the demo shows is a local SVG in public/demo/ (Q4). This test lives in
// test/ because it reads files, which src/ may not do.
const publicDir = fileURLToPath(new URL('../public', import.meta.url));
const demoDir = `${publicDir}/demo`;

const imageSources = buildCheckpoint('results_in').creativeSets.flatMap((set) =>
  set.creatives.map((creative) => creative.imageSrc),
);
const svgFiles = readdirSync(demoDir).filter((name) => name.endsWith('.svg'));

describe('creative images', () => {
  describe('happy paths', () => {
    it.each(imageSources)('%s exists in public/', (src) => {
      expect(existsSync(`${publicDir}${src}`)).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('there are ten demo illustrations plus the neutral creative placeholder', () => {
      expect(imageSources).toHaveLength(10);
      expect(new Set(imageSources).size).toBe(10);
      const expected = [
        ...imageSources.map((src) => src.replace('/demo/', '')),
        'creative-placeholder.svg',
      ].sort();
      expect(svgFiles.sort()).toEqual(expected);
    });

    it.each(svgFiles)('%s has a title for screen readers', (name) => {
      expect(readFileSync(`${demoDir}/${name}`, 'utf8')).toMatch(/<title[^>]*>[^<]+<\/title>/);
    });
  });

  describe('error cases', () => {
    it.each(svgFiles)('%s has no script, link or remote reference', (name) => {
      const svg = readFileSync(`${demoDir}/${name}`, 'utf8');
      expect(svg).not.toMatch(/<script|<a[\s>]|href=|<image|<foreignObject/i);
      expect(svg.match(/https?:\/\/[^"]+/g) ?? []).toEqual(['http://www.w3.org/2000/svg']);
    });
  });
});
