export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  retryAfterSeconds: number;
}

export interface RateLimiterPort {
  consume(key: string, options: RateLimitOptions): Promise<RateLimitResult>;
}

export function createNoopRateLimiter(): RateLimiterPort {
  return {
    async consume(): Promise<RateLimitResult> {
      return {
        allowed: true,
        count: 0,
        retryAfterSeconds: 0,
      };
    },
  };
}
