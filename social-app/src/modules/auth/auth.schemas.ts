import { z } from 'zod';

export const emailField = z.string().trim().toLowerCase().email().max(254);
export const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');
export const usernameField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{3,30}$/, 'Username must be 3-30 chars: letters, numbers, _ or .');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  username: usernameField,
  email: emailField,
  password: passwordField,
});

export const verifyEmailQuery = z.object({
  email: emailField,
  token: z.string().min(10).max(200),
});

export const emailOnlySchema = z.object({ email: emailField });

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1).max(72),
});

export const refreshSchema = z.object({ refreshToken: z.string().min(10) });

export const resetPasswordSchema = z.object({
  email: emailField,
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  newPassword: passwordField,
});

export const googleSchema = z.object({ idToken: z.string().min(10) });
