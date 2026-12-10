import { UserDoc } from '../user/user.model';
import { PostDoc } from './post.model';

export const authorBrief = (u: UserDoc) => ({
  id: u.id as string,
  username: u.username,
  name: u.name,
  avatar: u.avatar,
});

export const serializePost = (post: PostDoc, author: UserDoc, viewerId: string) => ({
  id: post.id as string,
  content: post.content,
  commentsCount: post.commentsCount,
  author: authorBrief(author),
  isOwner: post.author.toString() === viewerId,
  createdAt: post.createdAt,
  updatedAt: post.updatedAt,
});
