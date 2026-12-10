import { ApiError } from '../../utils/ApiError';
import { Comment } from '../comment/comment.model';
import { canViewAccount } from '../user/follow.service';
import { User, UserDoc } from '../user/user.model';
import { Post, PostDoc } from './post.model';
import { serializePost } from './post.serializer';

/** Loads a post + its author and makes sure the viewer is allowed to see it (private accounts). */
export async function getViewablePost(viewerId: string, postId: string) {
  const post = await Post.findById(postId);
  if (!post) throw new ApiError(404, 'NOT_FOUND', 'Post not found');
  const author = await User.findById(post.author);
  if (!author) throw new ApiError(404, 'NOT_FOUND', 'Post not found');
  if (!(await canViewAccount(viewerId, author))) {
    throw new ApiError(403, 'PRIVATE_ACCOUNT', 'This account is private');
  }
  return { post, author };
}

async function getOwnedPost(userId: string, postId: string): Promise<{ post: PostDoc; author: UserDoc }> {
  const post = await Post.findById(postId);
  if (!post) throw new ApiError(404, 'NOT_FOUND', 'Post not found');
  if (post.author.toString() !== userId) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the post owner can do this');
  }
  const author = await User.findById(userId);
  if (!author) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  return { post, author };
}

export async function createPost(userId: string, content: string) {
  const author = await User.findById(userId);
  if (!author) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  const post = await Post.create({ author: userId, content });
  return serializePost(post, author, userId);
}

/** All posts created by the logged-in user. */
export async function listMyPosts(userId: string, page: number, limit: number) {
  const author = await User.findById(userId);
  if (!author) throw new ApiError(404, 'NOT_FOUND', 'User not found');
  const filter = { author: userId };
  const [posts, total] = await Promise.all([
    Post.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Post.countDocuments(filter),
  ]);
  return { items: posts.map((p) => serializePost(p, author, userId)), page, limit, total };
}

export async function getPost(viewerId: string, postId: string) {
  const { post, author } = await getViewablePost(viewerId, postId);
  return serializePost(post, author, viewerId);
}

export async function updatePost(userId: string, postId: string, content: string) {
  const { post, author } = await getOwnedPost(userId, postId);
  post.content = content;
  await post.save();
  return serializePost(post, author, userId);
}

export async function deletePost(userId: string, postId: string) {
  const { post } = await getOwnedPost(userId, postId);
  await Promise.all([Comment.deleteMany({ post: post._id }), post.deleteOne()]);
}
