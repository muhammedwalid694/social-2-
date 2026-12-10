import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { ApiError } from '../../utils/ApiError';
import { ClientMeta, hashPassword, issueTokens, revokeAllSessions } from '../auth/auth.service';
import { RefreshToken } from '../auth/refreshToken.model';
import { Comment } from '../comment/comment.model';
import { Post } from '../post/post.model';
import { Follow } from './follow.model';
import { acceptAllPending, canViewAccount, getRelationships, withRelationship } from './follow.service';
import { User, UserDoc } from './user.model';
import { Relationship, toPublic, toSelf } from './user.serializer';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ------------------------------ Profile ------------------------------ */

export async function getMe(userId: string) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  return { ...toSelf(user), hasPassword: Boolean(user.passwordHash) };
}

export async function updateProfile(
  userId: string,
  input: { name?: string; username?: string; bio?: string; avatar?: string },
) {
  if (input.username) {
    const taken = await User.exists({ username: input.username, _id: { $ne: userId } });
    if (taken) throw new ApiError(409, 'DUPLICATE', 'This username is already in use');
  }
  const user = await User.findByIdAndUpdate(userId, { $set: input }, { new: true, runValidators: true });
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  return toSelf(user);
}

export async function getProfile(viewerId: string, username: string) {
  const target = await User.findOne({ username, isEmailVerified: true });
  if (!target) throw new ApiError(404, 'NOT_FOUND', 'User not found');

  const isSelf = target.id === viewerId;
  const rel: Relationship = isSelf
    ? 'self'
    : (await getRelationships(viewerId, [target.id])).get(target.id) ?? 'none';
  const canViewDetails = await canViewAccount(viewerId, target);

  return { ...toPublic(target, canViewDetails), relationship: rel, canViewDetails };
}

/* ------------------------------ Search ------------------------------ */

export async function search(viewerId: string, q: string, page: number, limit: number) {
  const safe = escapeRegex(q);
  const filter = {
    isEmailVerified: true,
    _id: { $ne: viewerId },
    $or: [{ username: new RegExp(`^${safe}`, 'i') }, { name: new RegExp(safe, 'i') }],
  };
  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ followersCount: -1, username: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  const rels = await getRelationships(viewerId, users.map((u) => u.id));
  return { items: users.map((u) => withRelationship(u, viewerId, rels)), page, limit, total };
}

/* ---------------------------- Suggestions ---------------------------- */

/** "People you may know": friends-of-friends ranked by mutual count, padded with popular users. */
export async function suggestions(viewerId: string, limit: number) {
  const me = new Types.ObjectId(viewerId);
  const myFollows = await Follow.find({ follower: me }).select('following status');
  const exclude: Types.ObjectId[] = [me, ...myFollows.map((f) => f.following)];
  const accepted = myFollows.filter((f) => f.status === 'accepted').map((f) => f.following);

  let ranked: { _id: Types.ObjectId; mutual: number }[] = [];
  if (accepted.length) {
    ranked = await Follow.aggregate([
      { $match: { follower: { $in: accepted }, status: 'accepted', following: { $nin: exclude } } },
      { $group: { _id: '$following', mutual: { $sum: 1 } } },
      { $sort: { mutual: -1 } },
      { $limit: limit },
    ]);
  }

  const result: (ReturnType<typeof toPublic> & { mutualFollowers: number; relationship: Relationship })[] = [];

  if (ranked.length) {
    const users = await User.find({ _id: { $in: ranked.map((r) => r._id) }, isEmailVerified: true });
    const byId = new Map(users.map((u) => [u.id as string, u]));
    for (const r of ranked) {
      const u = byId.get(r._id.toString());
      if (u) result.push({ ...toPublic(u), mutualFollowers: r.mutual, relationship: 'none' });
    }
  }

  if (result.length < limit) {
    const skip = [...exclude, ...result.map((r) => new Types.ObjectId(r.id))];
    const popular = await User.find({ _id: { $nin: skip }, isEmailVerified: true })
      .sort({ followersCount: -1, createdAt: -1 })
      .limit(limit - result.length);
    for (const u of popular) result.push({ ...toPublic(u), mutualFollowers: 0, relationship: 'none' });
  }

  return result;
}

/* ------------------------ Account settings & privacy ------------------------ */

export async function setPrivacy(userId: string, isPrivate: boolean) {
  const before = await User.findByIdAndUpdate(userId, { isPrivate }, { new: false });
  if (!before) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  if (before.isPrivate && !isPrivate) await acceptAllPending(userId);
  const user = (await User.findById(userId)) as UserDoc;
  return toSelf(user);
}

export async function changePassword(
  userId: string,
  input: { currentPassword?: string; newPassword: string },
  meta: ClientMeta,
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');

  if (user.passwordHash) {
    if (!input.currentPassword || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'WRONG_PASSWORD', 'Current password is incorrect');
    }
  }
  user.passwordHash = await hashPassword(input.newPassword);
  user.passwordChangedAt = new Date();
  await user.save();

  // sign out everywhere, then start a fresh session for this device
  await revokeAllSessions(userId);
  return issueTokens(user, meta);
}

export async function deleteAccount(userId: string, password?: string) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  if (user.passwordHash) {
    if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ApiError(400, 'WRONG_PASSWORD', 'Password is incorrect');
    }
  }

  // posts & comments cleanup
  const myComments = await Comment.find({ author: userId }).select('post');
  const perPost = new Map<string, number>();
  for (const c of myComments) perPost.set(c.post.toString(), (perPost.get(c.post.toString()) ?? 0) + 1);
  const myPostIds = await Post.find({ author: userId }).distinct('_id');
  await Comment.deleteMany({ $or: [{ author: userId }, { post: { $in: myPostIds } }] });
  if (perPost.size) {
    await Post.bulkWrite(
      [...perPost].map(([id, n]) => ({
        updateOne: { filter: { _id: new Types.ObjectId(id) }, update: { $inc: { commentsCount: -n } } },
      })),
    );
  }
  await Post.deleteMany({ author: userId });

  const [iFollow, followMe] = await Promise.all([
    Follow.find({ follower: userId, status: 'accepted' }).select('following'),
    Follow.find({ following: userId, status: 'accepted' }).select('follower'),
  ]);
  await Promise.all([
    User.updateMany({ _id: { $in: iFollow.map((f) => f.following) } }, { $inc: { followersCount: -1 } }),
    User.updateMany({ _id: { $in: followMe.map((f) => f.follower) } }, { $inc: { followingCount: -1 } }),
    Follow.deleteMany({ $or: [{ follower: userId }, { following: userId }] }),
    RefreshToken.deleteMany({ user: userId }),
  ]);
  await user.deleteOne();
}
