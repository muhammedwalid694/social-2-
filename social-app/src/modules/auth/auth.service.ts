import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env';
import { ApiError } from '../../utils/ApiError';
import { generateOtp, hashToken, randomToken, safeEqual } from '../../utils/crypto';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { sendMail } from '../../utils/mailer';
import { User, UserDoc } from '../user/user.model';
import { toSelf } from '../user/user.serializer';
import { RefreshToken } from './refreshToken.model';

export type ClientMeta = { userAgent?: string; ip?: string };

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const BCRYPT_ROUNDS = 12;

const invalidCredentials = () => new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
const invalidRefresh = (msg = 'Invalid or expired refresh token') => new ApiError(401, 'INVALID_REFRESH_TOKEN', msg);

export const hashPassword = (p: string) => bcrypt.hash(p, BCRYPT_ROUNDS);

/* ---------------------------- Tokens / Sessions ---------------------------- */

export async function issueTokens(user: UserDoc, meta: ClientMeta, family?: string) {
  const jti = randomUUID();
  const fam = family ?? randomUUID();
  const refreshToken = signRefreshToken(user.id, jti, fam);
  await RefreshToken.create({
    jti,
    user: user._id,
    family: fam,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    userAgent: meta.userAgent?.slice(0, 300),
    ip: meta.ip,
  });
  return {
    accessToken: signAccessToken(user.id),
    refreshToken,
    tokenType: 'Bearer' as const,
    expiresIn: env.ACCESS_TOKEN_TTL_MIN * 60,
  };
}

export const revokeAllSessions = (userId: string) =>
  RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });

/* ------------------------------ Registration ------------------------------ */

async function sendVerificationEmail(user: UserDoc) {
  const token = randomToken();
  user.emailVerificationTokenHash = hashToken(token);
  user.emailVerificationExpires = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);
  user.emailVerificationSentAt = new Date();
  await user.save();

  const link = `${env.APP_URL}/api/auth/verify-email?email=${encodeURIComponent(user.email)}&token=${token}`;
  await sendMail(
    user.email,
    'Verify your email',
    `Hi ${user.name},\n\nPlease verify your email by opening this link (valid for 24 hours):\n${link}\n`,
    `<p>Hi ${user.name},</p><p>Please verify your email (valid for 24 hours):</p><p><a href="${link}">Verify email</a></p>`,
  );
}

export async function register(input: { name: string; username: string; email: string; password: string }) {
  const existing = await User.findOne({ $or: [{ email: input.email }, { username: input.username }] }).select(
    'email username',
  );
  if (existing) {
    const field = existing.email === input.email ? 'email' : 'username';
    throw new ApiError(409, 'DUPLICATE', `This ${field} is already in use`);
  }
  const user = await User.create({
    name: input.name,
    username: input.username,
    email: input.email,
    passwordHash: await hashPassword(input.password),
  });
  await sendVerificationEmail(user);
  return toSelf(user);
}

export async function verifyEmail(email: string, token: string) {
  const user = await User.findOne({ email }).select(
    '+emailVerificationTokenHash +emailVerificationExpires',
  );
  const bad = new ApiError(400, 'INVALID_TOKEN', 'Invalid or expired verification link');
  if (!user) throw bad;
  if (user.isEmailVerified) return;
  if (
    !user.emailVerificationTokenHash ||
    !user.emailVerificationExpires ||
    user.emailVerificationExpires < new Date() ||
    !safeEqual(user.emailVerificationTokenHash, hashToken(token))
  ) {
    throw bad;
  }
  user.isEmailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();
}

export async function resendVerification(email: string) {
  const user = await User.findOne({ email }).select('+emailVerificationSentAt');
  if (!user || user.isEmailVerified) return; // generic response: never reveal account state
  if (user.emailVerificationSentAt && Date.now() - user.emailVerificationSentAt.getTime() < RESEND_COOLDOWN_MS) {
    return;
  }
  await sendVerificationEmail(user);
}

/* --------------------------------- Login --------------------------------- */

export async function login(email: string, password: string, meta: ClientMeta) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    // dummy compare to keep timing similar
    await bcrypt.compare(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin');
    throw invalidCredentials();
  }
  if (!(await bcrypt.compare(password, user.passwordHash))) throw invalidCredentials();
  if (!user.isEmailVerified) {
    throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Please verify your email before logging in');
  }
  const tokens = await issueTokens(user, meta);
  return { user: toSelf(user), ...tokens };
}

/* ------------------------- Refresh / Logout / Revoke ------------------------- */

export async function refresh(token: string, meta: ClientMeta) {
  let payload: ReturnType<typeof verifyRefreshToken>;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw invalidRefresh();
  }
  if (!payload.jti || !payload.sub) throw invalidRefresh();

  // Atomic rotation: only one request can revoke an active token
  const doc = await RefreshToken.findOneAndUpdate(
    { jti: payload.jti, revokedAt: null },
    { revokedAt: new Date() },
  );

  if (!doc) {
    // Token unknown, or already used => possible theft. Kill the whole family.
    const used = await RefreshToken.findOne({ jti: payload.jti });
    if (used) {
      await RefreshToken.updateMany({ family: used.family, revokedAt: null }, { revokedAt: new Date() });
    }
    throw invalidRefresh('Refresh token reuse detected, please log in again');
  }
  if (doc.expiresAt < new Date() || !safeEqual(doc.tokenHash, hashToken(token))) throw invalidRefresh();

  const user = await User.findById(doc.user);
  if (!user) throw invalidRefresh();

  return issueTokens(user, meta, doc.family);
}

/** Revoke the session (token family) this refresh token belongs to. Always succeeds. */
export async function logout(token: string) {
  try {
    const payload = verifyRefreshToken(token);
    if (payload.family) {
      await RefreshToken.updateMany({ family: payload.family, revokedAt: null }, { revokedAt: new Date() });
    }
  } catch {
    /* ignore invalid tokens */
  }
}

export const logoutAll = async (userId: string) => {
  await revokeAllSessions(userId);
};

export async function listSessions(userId: string) {
  const docs = await RefreshToken.find({ user: userId, revokedAt: null, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .select('family userAgent ip createdAt expiresAt');
  return docs.map((d) => ({
    id: d.family,
    userAgent: d.userAgent,
    ip: d.ip,
    createdAt: d.createdAt,
    expiresAt: d.expiresAt,
  }));
}

/** Revoke one specific session (by family id) belonging to the user. */
export async function revokeSession(userId: string, family: string) {
  const res = await RefreshToken.updateMany({ user: userId, family, revokedAt: null }, { revokedAt: new Date() });
  if (res.modifiedCount === 0) throw new ApiError(404, 'NOT_FOUND', 'Session not found');
}

/* ----------------------------- Password reset ----------------------------- */

const otpHash = (otp: string, userId: string) => hashToken(`${otp}:${userId}`);

export async function forgotPassword(email: string) {
  const user = await User.findOne({ email }).select('+passwordResetSentAt');
  if (!user) return; // generic response
  if (user.passwordResetSentAt && Date.now() - user.passwordResetSentAt.getTime() < RESEND_COOLDOWN_MS) return;

  const otp = generateOtp();
  user.passwordResetOtpHash = otpHash(otp, user.id);
  user.passwordResetExpires = new Date(Date.now() + OTP_TTL_MS);
  user.passwordResetAttempts = 0;
  user.passwordResetSentAt = new Date();
  await user.save();

  await sendMail(
    user.email,
    'Your password reset code',
    `Your password reset code is ${otp}. It expires in 10 minutes. If you did not request it, ignore this email.`,
  );
}

export async function resetPassword(email: string, otp: string, newPassword: string) {
  const user = await User.findOne({ email }).select(
    '+passwordResetOtpHash +passwordResetExpires +passwordResetAttempts +passwordHash',
  );
  const bad = new ApiError(400, 'INVALID_OTP', 'Invalid or expired code');
  if (!user || !user.passwordResetOtpHash || !user.passwordResetExpires) throw bad;

  if (user.passwordResetExpires < new Date() || (user.passwordResetAttempts ?? 0) >= OTP_MAX_ATTEMPTS) {
    user.passwordResetOtpHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
    throw bad;
  }
  if (!safeEqual(user.passwordResetOtpHash, otpHash(otp, user.id))) {
    user.passwordResetAttempts = (user.passwordResetAttempts ?? 0) + 1;
    await user.save();
    throw bad;
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  user.passwordResetOtpHash = undefined;
  user.passwordResetExpires = undefined;
  user.passwordResetAttempts = 0;
  user.isEmailVerified = true; // they proved control of the mailbox
  await user.save();
  await revokeAllSessions(user.id);
}

/* ------------------------------ Google OAuth ------------------------------ */

let googleClient: OAuth2Client | null = null;

async function uniqueUsername(base: string) {
  const clean = base.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20) || 'user';
  for (let i = 0; i < 5; i++) {
    const candidate = i === 0 ? clean.padEnd(3, '0') : `${clean}${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await User.exists({ username: candidate }))) return candidate;
  }
  return `${clean}${randomToken(4)}`;
}

export async function googleLogin(idToken: string, meta: ClientMeta) {
  if (!env.GOOGLE_CLIENT_ID) throw new ApiError(501, 'NOT_CONFIGURED', 'Google sign-in is not configured');
  googleClient ??= new OAuth2Client(env.GOOGLE_CLIENT_ID);

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw new ApiError(401, 'INVALID_GOOGLE_TOKEN', 'Invalid Google token');
  }
  if (!payload?.sub || !payload.email || !payload.email_verified) {
    throw new ApiError(401, 'INVALID_GOOGLE_TOKEN', 'Google account email is not verified');
  }

  const email = payload.email.toLowerCase();
  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });

  if (user) {
    if (!user.googleId) user.googleId = payload.sub; // link existing local account
    user.isEmailVerified = true;
    if (!user.avatar && payload.picture) user.avatar = payload.picture;
    await user.save();
  } else {
    user = await User.create({
      name: (payload.name ?? email.split('@')[0]).slice(0, 60),
      username: await uniqueUsername(email.split('@')[0]),
      email,
      googleId: payload.sub,
      isEmailVerified: true,
      avatar: payload.picture ?? '',
    });
  }

  const tokens = await issueTokens(user, meta);
  return { user: toSelf(user), ...tokens };
}
