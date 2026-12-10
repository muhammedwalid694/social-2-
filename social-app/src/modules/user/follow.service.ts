import { Types } from 'mongoose';
import { ApiError } from '../../utils/ApiError';
import { Follow } from './follow.model';
import { User, UserDoc } from './user.model';
import { Relationship, toPublic } from './user.serializer';

export async function getRelationships(viewerId: string, targetIds: string[]) {
  const map = new Map<string, Relationship>();
  if (!targetIds.length) return map;
  const rows = await Follow.find({ follower: viewerId, following: { $in: targetIds } }).select('following status');
  for (const r of rows) map.set(r.following.toString(), r.status === 'accepted' ? 'following' : 'requested');
  return map;
}

export function withRelationship(u: UserDoc, viewerId: string, rels: Map<string, Relationship>) {
  const relationship: Relationship = u.id === viewerId ? 'self' : rels.get(u.id) ?? 'none';
  return { ...toPublic(u), relationship };
}

/** Adjust counters when a follow becomes (or stops being) accepted. */
async function adjustCounters(followerId: Types.ObjectId | string, followingId: Types.ObjectId | string, delta: 1 | -1) {
  await Promise.all([
    User.updateOne({ _id: followerId }, { $inc: { followingCount: delta } }),
    User.updateOne({ _id: followingId }, { $inc: { followersCount: delta } }),
  ]);
}

export async function follow(viewerId: string, targetId: string) {
  if (viewerId === targetId) throw new ApiError(400, 'INVALID_ACTION', 'You cannot follow yourself');
  const target = await User.findOne({ _id: targetId, isEmailVerified: true });
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'User not found');

  const existing = await Follow.findOne({ follower: viewerId, following: targetId });
  if (existing) {
    return { status: existing.status === 'accepted' ? 'following' : 'requested' };
  }

  const status = target.isPrivate ? 'pending' : 'accepted';
  try {
    await Follow.create({ follower: viewerId, following: targetId, status });
  } catch (e: any) {
    if (e?.code === 11000) return { status: status === 'accepted' ? 'following' : 'requested' }; // race
    throw e;
  }
  if (status === 'accepted') await adjustCounters(viewerId, targetId, 1);
  return { status: status === 'accepted' ? 'following' : 'requested' };
}

/** Unfollow, or cancel a pending follow request. */
export async function unfollow(viewerId: string, targetId: string) {
  const doc = await Follow.findOneAndDelete({ follower: viewerId, following: targetId });
  if (!doc) throw new ApiError(404, 'NOT_FOLLOWING', 'You are not following this user');
  if (doc.status === 'accepted') await adjustCounters(viewerId, targetId, -1);
}

export async function listRequests(userId: string, page: number, limit: number) {
  const filter = { following: userId, status: 'pending' as const };
  const [rows, total] = await Promise.all([
    Follow.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate<{ follower: UserDoc }>('follower'),
    Follow.countDocuments(filter),
  ]);
  return {
    items: rows.filter((r) => r.follower).map((r) => ({ ...toPublic(r.follower), requestedAt: r.createdAt })),
    page,
    limit,
    total,
  };
}

export async function acceptRequest(userId: string, followerId: string) {
  const doc = await Follow.findOneAndUpdate(
    { follower: followerId, following: userId, status: 'pending' },
    { status: 'accepted' },
  );
  if (!doc) throw new ApiError(404, 'NOT_FOUND', 'Follow request not found');
  await adjustCounters(followerId, userId, 1);
}

export async function rejectRequest(userId: string, followerId: string) {
  const res = await Follow.deleteOne({ follower: followerId, following: userId, status: 'pending' });
  if (res.deletedCount === 0) throw new ApiError(404, 'NOT_FOUND', 'Follow request not found');
}

/** When an account becomes public, all pending requests are accepted automatically. */
export async function acceptAllPending(userId: string) {
  const pending = await Follow.find({ following: userId, status: 'pending' }).select('follower');
  if (!pending.length) return;
  await Follow.updateMany({ following: userId, status: 'pending' }, { status: 'accepted' });
  await Promise.all([
    User.updateMany({ _id: { $in: pending.map((p) => p.follower) } }, { $inc: { followingCount: 1 } }),
    User.updateOne({ _id: userId }, { $inc: { followersCount: pending.length } }),
  ]);
}

export async function canViewAccount(viewerId: string, target: UserDoc) {
  if (!target.isPrivate || target.id === viewerId) return true;
  return Boolean(await Follow.exists({ follower: viewerId, following: target.id, status: 'accepted' }));
}

async function list(kind: 'followers' | 'following', viewerId: string, userId: string, page: number, limit: number) {
  const target = await User.findOne({ _id: userId, isEmailVerified: true });
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  if (!(await canViewAccount(viewerId, target))) {
    throw new ApiError(403, 'PRIVATE_ACCOUNT', 'This account is private');
  }
  const filter =
    kind === 'followers'
      ? { following: userId, status: 'accepted' as const }
      : { follower: userId, status: 'accepted' as const };
  const field = kind === 'followers' ? 'follower' : 'following';

  const [rows, total] = await Promise.all([
    Follow.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate<Record<string, UserDoc>>(field),
    Follow.countDocuments(filter),
  ]);
  const users = rows.map((r) => (r as any)[field] as UserDoc).filter(Boolean);
  const rels = await getRelationships(viewerId, users.map((u) => u.id));
  return { items: users.map((u) => withRelationship(u, viewerId, rels)), page, limit, total };
}

export const listFollowers = (v: string, id: string, p: number, l: number) => list('followers', v, id, p, l);
export const listFollowing = (v: string, id: string, p: number, l: number) => list('following', v, id, p, l);
