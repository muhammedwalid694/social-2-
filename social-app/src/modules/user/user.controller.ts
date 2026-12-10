import { Request } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as follows from './follow.service';
import * as users from './user.service';

const meta = (req: Request) => ({ userAgent: req.get('user-agent'), ip: req.ip });

export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: await users.getMe(req.userId!) } });
});

export const updateMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: await users.updateProfile(req.userId!, req.body) } });
});

export const getProfile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: await users.getProfile(req.userId!, req.params.username) } });
});

export const search = asyncHandler(async (req, res) => {
  const { q, page, limit } = req.query as unknown as { q: string; page: number; limit: number };
  res.json({ success: true, data: await users.search(req.userId!, q, page, limit) });
});

export const suggestions = asyncHandler(async (req, res) => {
  const { limit } = req.query as unknown as { limit: number };
  res.json({ success: true, data: { items: await users.suggestions(req.userId!, limit) } });
});

export const follow = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await follows.follow(req.userId!, req.params.id) });
});

export const unfollow = asyncHandler(async (req, res) => {
  await follows.unfollow(req.userId!, req.params.id);
  res.json({ success: true, message: 'Unfollowed' });
});

export const followers = asyncHandler(async (req, res) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  res.json({ success: true, data: await follows.listFollowers(req.userId!, req.params.id, page, limit) });
});

export const following = asyncHandler(async (req, res) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  res.json({ success: true, data: await follows.listFollowing(req.userId!, req.params.id, page, limit) });
});

export const requests = asyncHandler(async (req, res) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  res.json({ success: true, data: await follows.listRequests(req.userId!, page, limit) });
});

export const acceptRequest = asyncHandler(async (req, res) => {
  await follows.acceptRequest(req.userId!, req.params.followerId);
  res.json({ success: true, message: 'Follow request accepted' });
});

export const rejectRequest = asyncHandler(async (req, res) => {
  await follows.rejectRequest(req.userId!, req.params.followerId);
  res.json({ success: true, message: 'Follow request rejected' });
});

export const setPrivacy = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: await users.setPrivacy(req.userId!, req.body.isPrivate) } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const tokens = await users.changePassword(req.userId!, req.body, meta(req));
  res.json({ success: true, message: 'Password changed. Other sessions were signed out.', data: tokens });
});

export const deleteAccount = asyncHandler(async (req, res) => {
  await users.deleteAccount(req.userId!, req.body?.password);
  res.json({ success: true, message: 'Account deleted' });
});
