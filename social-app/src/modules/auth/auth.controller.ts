import { Request } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { User } from '../user/user.model';
import { toSelf } from '../user/user.serializer';
import { ApiError } from '../../utils/ApiError';
import * as auth from './auth.service';

const meta = (req: Request) => ({ userAgent: req.get('user-agent'), ip: req.ip });

export const register = asyncHandler(async (req, res) => {
  const user = await auth.register(req.body);
  res.status(201).json({
    success: true,
    message: 'Registered. Please check your email to verify your account.',
    data: { user },
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  await auth.verifyEmail(req.query.email as string, req.query.token as string);
  res.json({ success: true, message: 'Email verified successfully' });
});

export const resendVerification = asyncHandler(async (req, res) => {
  await auth.resendVerification(req.body.email);
  res.json({ success: true, message: 'If the account exists and is unverified, a new email was sent' });
});

export const login = asyncHandler(async (req, res) => {
  const data = await auth.login(req.body.email, req.body.password, meta(req));
  res.json({ success: true, data });
});

export const refresh = asyncHandler(async (req, res) => {
  const data = await auth.refresh(req.body.refreshToken, meta(req));
  res.json({ success: true, data });
});

export const logout = asyncHandler(async (req, res) => {
  await auth.logout(req.body.refreshToken);
  res.json({ success: true, message: 'Logged out' });
});

export const logoutAll = asyncHandler(async (req, res) => {
  await auth.logoutAll(req.userId!);
  res.json({ success: true, message: 'Logged out from all devices' });
});

export const sessions = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await auth.listSessions(req.userId!) });
});

export const revokeSession = asyncHandler(async (req, res) => {
  await auth.revokeSession(req.userId!, req.params.sessionId);
  res.json({ success: true, message: 'Session revoked' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  await auth.forgotPassword(req.body.email);
  res.json({ success: true, message: 'If the email exists, a reset code was sent' });
});

export const resetPassword = asyncHandler(async (req, res) => {
  await auth.resetPassword(req.body.email, req.body.otp, req.body.newPassword);
  res.json({ success: true, message: 'Password reset successfully. Please log in again.' });
});

export const google = asyncHandler(async (req, res) => {
  const data = await auth.googleLogin(req.body.idToken, meta(req));
  res.json({ success: true, data });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select('+passwordHash');
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'User no longer exists');
  res.json({ success: true, data: { user: { ...toSelf(user), hasPassword: Boolean(user.passwordHash) } } });
});
