import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth';
import { authLimiter, otpLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { z } from 'zod';
import * as c from './auth.controller';
import {
  emailOnlySchema,
  googleSchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailQuery,
} from './auth.schemas';

const r = Router();

r.post('/register', authLimiter, validate({ body: registerSchema }), c.register);
r.get('/verify-email', validate({ query: verifyEmailQuery }), c.verifyEmail);
r.post('/resend-verification', authLimiter, validate({ body: emailOnlySchema }), c.resendVerification);

r.post('/login', authLimiter, validate({ body: loginSchema }), c.login);
r.post('/google', authLimiter, validate({ body: googleSchema }), c.google);

r.post('/refresh', validate({ body: refreshSchema }), c.refresh);
r.post('/logout', validate({ body: refreshSchema }), c.logout);
r.post('/logout-all', requireAuth, c.logoutAll);
r.get('/sessions', requireAuth, c.sessions);
r.delete(
  '/sessions/:sessionId',
  requireAuth,
  validate({ params: z.object({ sessionId: z.string().uuid() }) }),
  c.revokeSession,
);

r.post('/forgot-password', otpLimiter, validate({ body: emailOnlySchema }), c.forgotPassword);
r.post('/reset-password', otpLimiter, validate({ body: resetPasswordSchema }), c.resetPassword);

r.get('/me', requireAuth, c.me);

export default r;
