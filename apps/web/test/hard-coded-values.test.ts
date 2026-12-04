import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { describeHardCodedValues, findHardCodedValues } from './hard-coded-values';

const WEB_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCANNED_FOLDERS = ['src/app', 'src/components'];

/** Every .ts and .tsx file under the scanned folders, `ui/` (shadcn-generated) included. */
function sourceFiles(): string[] {
  return SCANNED_FOLDERS.flatMap((folder) =>
    readdirSync(join(WEB_ROOT, folder), { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.tsx?$/.test(path))
      .map((path) => join(WEB_ROOT, folder, path)),
  );
}

describe('no hard-coded design values in pages and components', () => {
  describe('happy paths', () => {
    it('src/app and src/components use tokens only', () => {
      const files = sourceFiles();
      expect(files.length).toBeGreaterThan(0);
      const found = files.flatMap((path) =>
        findHardCodedValues(readFileSync(path, 'utf8'), relative(WEB_ROOT, path)),
      );
      expect(found, describeHardCodedValues(found)).toEqual([]);
    });

    it('allows token utilities and the type scale', () => {
      const source = `className="bg-primary text-primary-foreground text-sm border-input ring-ring shadow-sm"`;
      expect(findHardCodedValues(source, 'x.tsx')).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('catches a font-size literal such as text-[13px], also behind a variant', () => {
      const source = `className="text-sm md:text-[13px]"`;
      expect(findHardCodedValues(source, 'x.tsx').map(({ literal }) => literal)).toEqual([
        'text-[13px]',
      ]);
    });

    it("allows shadcn's arbitrary variants and layout values", () => {
      const source = `className="has-[>svg]:px-2 aria-[invalid]:border-destructive data-[size=sm]:gap-2 w-[42rem] h-[1px] size-[18px] grid-cols-[1fr_auto]"`;
      expect(findHardCodedValues(source, 'x.tsx')).toEqual([]);
    });

    it('does not mistake a non-hex in-page link (#colours) or an id for a hex colour', () => {
      const source = `<a href="#colours">Colours</a> <section id="design-input-default" />`;
      expect(findHardCodedValues(source, 'x.tsx')).toEqual([]);
    });

    it('allows an in-page link whose id looks like hex, in every quoting style', () => {
      const source = [
        `<a href="#add">Add</a>`,
        `<a href='#faded'>Faded</a>`,
        'const link = <a href={`#bad`}>Bad</a>;',
        `<Link href="#cafe" />`,
      ].join('\n');
      expect(findHardCodedValues(source, 'x.tsx')).toEqual([]);
    });
  });

  describe('error cases', () => {
    it('still catches a hex colour that only looks like an anchor', () => {
      const source = [
        `style={{ color: '#add' }}`,
        `const fill = "#faded0";`,
        `<a data-href="x" style={{ color: '#bad' }}>`,
      ].join('\n');
      expect(findHardCodedValues(source, 'x.tsx').map(({ literal }) => literal)).toEqual([
        '#add',
        '#faded0',
        '#bad',
      ]);
    });

    it('catches every kind of colour literal and arbitrary colour, size or shadow utility', () => {
      const source = [
        `style={{ color: '#e8af48' }}`,
        `style={{ color: 'rgb(0 0 0)', background: 'hsl(0 0% 0%)' }}`,
        `const amber = 'oklch(0.8 0.14 75)';`,
        `className="bg-[var(--x)] border-[#fff] ring-[3px] shadow-[0_0_0_1px] from-[red] to-[blue]"`,
        `className="bg-(--brand) text-(length:--big) !bg-[red] drop-shadow-[0_1px_red] outline-[3px]"`,
        `const mixed = 'color-mix(in oklch, red, blue)';`,
      ].join('\n');
      expect(findHardCodedValues(source, 'x.tsx').map(({ literal }) => literal)).toEqual([
        '#e8af48',
        'rgb(',
        'hsl(',
        'oklch(',
        '#fff',
        'bg-[var(--x)]',
        'border-[#fff]',
        'ring-[3px]',
        'shadow-[0_0_0_1px]',
        'from-[red]',
        'to-[blue]',
        'bg-(--brand)',
        'text-(length:--big)',
        'bg-[red]',
        'drop-shadow-[0_1px_red]',
        'outline-[3px]',
        'color-mix(',
      ]);
    });

    it('names the file, the line and the offending literal in the message', () => {
      const found = findHardCodedValues(
        'const a = 1;\nclassName="text-[13px]"',
        'src/app/page.tsx',
      );
      expect(describeHardCodedValues(found)).toBe(
        'src/app/page.tsx:2: "text-[13px]" is a hard-coded design value; use a token.',
      );
    });
  });
});
