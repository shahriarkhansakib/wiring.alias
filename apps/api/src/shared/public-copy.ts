/**
 * Guards for text that ends up in a client's public ads.
 *
 * Until issue #209, a brief's key message could be a filler sentence or a knowledge fact: our own
 * "Approved campaign brief v1 for …" record, or an answer from the public chat such as
 * "Budget and duration: ৳30,000 for 14 days". New briefs no longer do that, but briefs saved
 * before still hold such a sentence, so anything that reuses a saved key message checks it here.
 */
const INTERNAL_COPY_PATTERNS = [
  /^Clear value proposition tailored to the client campaign\.?$/i,
  /^Approved campaign brief v\d+ for /i,
  /^(What they sell|Campaign goal|Delivery areas|Budget and duration): /i,
];

/** True when the text was written for Alias, not for the client's customers. */
export function isInternalCopy(text: string): boolean {
  const trimmed = text.trim();
  return INTERNAL_COPY_PATTERNS.some((pattern) => pattern.test(trimmed));
}
