/**
 * Finds design values written straight into component code instead of coming from the tokens in
 * src/styles/tokens.css:
 * - colour literals: `#hex`, `rgb(`, `rgba(`, `hsl(`, `hsla(`, `oklch(`;
 * - Tailwind arbitrary values for colour, font size and shadow utilities: `bg-[`, `text-[`,
 *   `border-[`, `ring-[`, `fill-[`, `stroke-[`, `shadow-[`, `from-[`, `via-[`, `to-[`.
 *
 * Arbitrary variants (`has-[>svg]:`, `aria-[invalid]:`, `data-[size=sm]:`) and layout values
 * (`w-[`, `h-[`, `size-[`, `grid-cols-[`) are allowed: shadcn's generated code uses them and they
 * are not design tokens.
 */

export type HardCodedValue = { file: string; line: number; literal: string };

const COLOUR_LITERAL =
  /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])|\b(?:rgba?|hsla?|oklch)\(/g;

/** A utility at the start of a class (after whitespace, a quote or a variant's `:`). */
const ARBITRARY_DESIGN_UTILITY =
  /(?<=^|[\s'"`:])(?:bg|text|border|ring|fill|stroke|shadow|from|via|to)-\[[^\]\s]*\]/g;

/** Every hard-coded value in one source file, with its 1-based line number. */
export function findHardCodedValues(source: string, file: string): HardCodedValue[] {
  const found: HardCodedValue[] = [];
  source.split('\n').forEach((text, index) => {
    for (const pattern of [COLOUR_LITERAL, ARBITRARY_DESIGN_UTILITY]) {
      for (const [literal] of text.matchAll(pattern)) {
        found.push({ file, line: index + 1, literal });
      }
    }
  });
  return found;
}

/** One readable line per finding, for the test failure message. */
export function describeHardCodedValues(values: HardCodedValue[]): string {
  return values
    .map(
      ({ file, line, literal }) =>
        `${file}:${line}: "${literal}" is a hard-coded design value; use a token.`,
    )
    .join('\n');
}
