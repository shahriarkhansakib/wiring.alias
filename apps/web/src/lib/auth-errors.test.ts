import { describe, expect, it } from 'vitest';
import {
  mapOAuthQueryError,
  mapSignInError,
  mapSignUpError,
  mapTwoFactorError,
} from './auth-errors';

describe('auth error mapping', () => {
  describe('happy paths', () => {
    it('maps wrong password and unknown email to the same invalidCredentials key', () => {
      expect(mapSignInError({ code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 })).toBe(
        'invalidCredentials',
      );
      expect(mapSignInError({ code: 'USER_NOT_FOUND', status: 401 })).toBe('invalidCredentials');
      expect(mapSignInError({ code: 'INVALID_PASSWORD', status: 401 })).toBe('invalidCredentials');
    });

    it('maps existing email on sign-up to unableToCreateAccount', () => {
      expect(mapSignUpError({ code: 'USER_ALREADY_EXISTS', status: 422 })).toBe(
        'unableToCreateAccount',
      );
      expect(mapSignUpError({ code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', status: 422 })).toBe(
        'unableToCreateAccount',
      );
    });

    it('maps email verification, password validation, and 2FA codes', () => {
      expect(mapSignInError({ code: 'EMAIL_NOT_VERIFIED', status: 403 })).toBe('emailNotVerified');
      expect(mapSignUpError({ code: 'PASSWORD_TOO_SHORT', status: 400 })).toBe('invalidPassword');
      expect(mapSignUpError({ code: 'INVALID_EMAIL', status: 400 })).toBe('invalidEmail');
      expect(mapTwoFactorError({ code: 'INVALID_CODE', status: 400 })).toBe('invalidTwoFactorCode');
      expect(mapTwoFactorError({ code: 'INVALID_BACKUP_CODE', status: 400 })).toBe(
        'invalidTwoFactorCode',
      );
      expect(mapTwoFactorError({ code: 'INVALID_TWO_FACTOR_COOKIE', status: 400 })).toBe(
        'twoFactorExpired',
      );
    });
  });

  describe('edge cases', () => {
    it('maps OAuth query error codes and ignores empty values', () => {
      expect(mapOAuthQueryError(null)).toBeNull();
      expect(mapOAuthQueryError('')).toBeNull();
      expect(mapOAuthQueryError('account_not_linked')).toBe('accountNotLinked');
      expect(mapOAuthQueryError('state_not_found')).toBe('oauthFailed');
    });

    it('maps unknown error codes to genericError', () => {
      expect(mapSignInError({ code: 'SOMETHING_NEW', status: 500 })).toBe('genericError');
      expect(mapSignUpError({ code: 'SOMETHING_NEW', status: 500 })).toBe('genericError');
      expect(mapTwoFactorError({ code: 'SOMETHING_NEW', status: 500 })).toBe('genericError');
    });
  });

  describe('error cases', () => {
    it('maps 429 rate-limit responses across sign-in, sign-up, and 2FA', () => {
      expect(mapSignInError({ status: 429 })).toBe('rateLimited');
      expect(mapSignInError({ code: 'TOO_MANY_REQUESTS' })).toBe('rateLimited');
      expect(mapSignUpError({ status: 429 })).toBe('rateLimited');
      expect(mapTwoFactorError({ status: 429 })).toBe('twoFactorLocked');
      expect(mapTwoFactorError({ code: 'ACCOUNT_TEMPORARILY_LOCKED', status: 429 })).toBe(
        'twoFactorLocked',
      );
    });

    it('handles null and undefined errors safely', () => {
      expect(mapSignInError(null)).toBe('genericError');
      expect(mapSignUpError(undefined)).toBe('genericError');
      expect(mapTwoFactorError(null)).toBe('genericError');
    });
  });
});
