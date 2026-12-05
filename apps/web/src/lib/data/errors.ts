/**
 * The rule an action or read broke. Screens use the code to choose what to show (for example
 * `forbidden` → "You don't have access to this client"); tests assert on it.
 *
 * - `not_signed_in`: the action needs a signed-in persona.
 * - `forbidden`: the persona may not see or change this organisation's data (D2), or this side of
 *   an approval is not theirs.
 * - `not_found`: no record with that id.
 * - `invalid_transition`: the record is not in a state that allows this step (approving
 *   something already approved, generating a plan twice, …).
 * - `meta_not_connected`: publishing needs the client's Meta ad account (D9).
 * - `empty_comment`: a change request needs a comment (D6).
 * - `invalid_input`: anything else wrong with the input (a blank email, an unknown checkpoint).
 * - `unknown_email`: no persona signs in with that email.
 */
export type DemoErrorCode =
  | 'not_signed_in'
  | 'forbidden'
  | 'not_found'
  | 'invalid_transition'
  | 'meta_not_connected'
  | 'empty_comment'
  | 'invalid_input'
  | 'unknown_email';

/** The one error type the data layer throws on purpose. The message names the rule and record. */
export class DemoError extends Error {
  readonly code: DemoErrorCode;

  constructor(code: DemoErrorCode, message: string) {
    super(message);
    this.name = 'DemoError';
    this.code = code;
  }
}

export function isDemoError(error: unknown): error is DemoError {
  return error instanceof DemoError;
}
