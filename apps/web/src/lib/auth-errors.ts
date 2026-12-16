export type AuthClientError = {
  code?: string | null;
  status?: number | null;
  message?: string | null;
};

export type SignInErrorKey =
  | 'rateLimited'
  | 'invalidCredentials'
  | 'emailNotVerified'
  | 'genericError';

export type SignUpErrorKey =
  | 'rateLimited'
  | 'unableToCreateAccount'
  | 'invalidPassword'
  | 'invalidEmail'
  | 'genericError';

export type TwoFactorErrorKey =
  | 'twoFactorLocked'
  | 'twoFactorExpired'
  | 'invalidTwoFactorCode'
  | 'genericError';

export type OAuthQueryErrorKey = 'accountNotLinked' | 'oauthFailed' | null;

export function mapSignInError(error: AuthClientError | null | undefined): SignInErrorKey {
  if (!error) return 'genericError';
  if (error.status === 429 || error.code === 'TOO_MANY_REQUESTS') {
    return 'rateLimited';
  }
  if (error.code === 'EMAIL_NOT_VERIFIED') {
    return 'emailNotVerified';
  }
  if (
    error.code === 'INVALID_EMAIL_OR_PASSWORD' ||
    error.code === 'USER_NOT_FOUND' ||
    error.code === 'INVALID_PASSWORD' ||
    error.status === 401
  ) {
    return 'invalidCredentials';
  }
  return 'genericError';
}

export function mapSignUpError(error: AuthClientError | null | undefined): SignUpErrorKey {
  if (!error) return 'genericError';
  if (error.status === 429 || error.code === 'TOO_MANY_REQUESTS') {
    return 'rateLimited';
  }
  if (
    error.code === 'USER_ALREADY_EXISTS' ||
    error.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'
  ) {
    return 'unableToCreateAccount';
  }
  if (error.code === 'PASSWORD_TOO_SHORT' || error.code === 'PASSWORD_TOO_LONG') {
    return 'invalidPassword';
  }
  if (error.code === 'INVALID_EMAIL') {
    return 'invalidEmail';
  }
  return 'genericError';
}

export function mapTwoFactorError(error: AuthClientError | null | undefined): TwoFactorErrorKey {
  if (!error) return 'genericError';
  if (
    error.status === 429 ||
    error.code === 'ACCOUNT_TEMPORARILY_LOCKED' ||
    error.code === 'TOO_MANY_REQUESTS'
  ) {
    return 'twoFactorLocked';
  }
  if (error.code === 'INVALID_TWO_FACTOR_COOKIE') {
    return 'twoFactorExpired';
  }
  if (error.code === 'INVALID_CODE' || error.code === 'INVALID_BACKUP_CODE') {
    return 'invalidTwoFactorCode';
  }
  return 'genericError';
}

export function mapOAuthQueryError(code: string | null | undefined): OAuthQueryErrorKey {
  if (!code) return null;
  if (code === 'account_not_linked') return 'accountNotLinked';
  return 'oauthFailed';
}
