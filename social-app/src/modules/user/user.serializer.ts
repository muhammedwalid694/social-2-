import { UserDoc } from './user.model';

export type Relationship = 'self' | 'following' | 'requested' | 'none';

export const toPublic = (u: UserDoc, showDetails = true) => ({
  id: u.id as string,
  username: u.username,
  name: u.name,
  avatar: u.avatar,
  bio: showDetails ? u.bio : '',
  isPrivate: u.isPrivate,
  followersCount: u.followersCount,
  followingCount: u.followingCount,
  createdAt: u.createdAt,
});

export const toSelf = (u: UserDoc) => ({
  ...toPublic(u),
  email: u.email,
  isEmailVerified: u.isEmailVerified,
  hasPassword: undefined as undefined | boolean, // filled by service when known
  hasGoogle: Boolean(u.googleId),
});
