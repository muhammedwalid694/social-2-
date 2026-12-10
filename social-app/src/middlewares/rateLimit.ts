import rateLimit from 'express-rate-limit';

const make = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, try again later' } },
  });

export const globalLimiter = make(15 * 60 * 1000, 300);
export const authLimiter = make(15 * 60 * 1000, 20);
export const otpLimiter = make(15 * 60 * 1000, 8);
