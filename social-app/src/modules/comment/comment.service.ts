import { ApiError } from '../../utils/ApiError';
import { Post } from '../post/post.model';
import { authorBrief } from '../post/post.serializer';
import { getViewablePost } from '../post/post.service';
import { User, UserDoc } from '../user/user.model';
import { Comment, CommentDoc } from './comment.model';

const serializeComment = (c: CommentDoc, author: UserDoc, postOwnerId: string, viewerId: string) => ({
  id: c.id as string,
  postId: c.post.toString(),
  content: c.content,
  author: authorBrief(author),
  isOwner: c.author.toString() === viewerId,
  canDelete: c.author.toString() === viewerId || postOwnerId === viewerId,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

async function loadComment(commentId: string) {
  const comment = await Comment.findById(commentId);
  if (!comment) throw new ApiError(404, 'NOT_FOUND', 'Comment not found');
  return comment;
}

export async function createComment(viewerId: string, postId: string, content: string) {
  const { post } = await getViewablePost(viewerId, postId);
  const author = await User.findById(viewerId);
  if (!author) throw new ApiError(404, 'NOT_FOUND', 'User not found');

  const comment = await Comment.create({ post: post._id, author: viewerId, content });
  await Post.updateOne({ _id: post._id }, { $inc: { commentsCount: 1 } });
  return serializeComment(comment, author, post.author.toString(), viewerId);
}

export async function listPostComments(viewerId: string, postId: string, page: number, limit: number) {
  const { post } = await getViewablePost(viewerId, postId);
  const filter = { post: post._id };
  const [comments, total] = await Promise.all([
    Comment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Comment.countDocuments(filter),
  ]);
  const authors = await User.find({ _id: { $in: comments.map((c) => c.author) } });
  const byId = new Map(authors.map((u) => [u.id as string, u]));
  const items = comments
    .filter((c) => byId.has(c.author.toString()))
    .map((c) => serializeComment(c, byId.get(c.author.toString())!, post.author.toString(), viewerId));
  return { items, page, limit, total };
}

export async function getComment(viewerId: string, commentId: string) {
  const comment = await loadComment(commentId);
  const { post } = await getViewablePost(viewerId, comment.post.toString());
  const author = await User.findById(comment.author);
  if (!author) throw new ApiError(404, 'NOT_FOUND', 'Comment not found');
  return serializeComment(comment, author, post.author.toString(), viewerId);
}

export async function updateComment(viewerId: string, commentId: string, content: string) {
  const comment = await loadComment(commentId);
  if (comment.author.toString() !== viewerId) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the comment owner can update this comment');
  }
  const [author, post] = await Promise.all([User.findById(viewerId), Post.findById(comment.post)]);
  if (!author || !post) throw new ApiError(404, 'NOT_FOUND', 'Comment not found');

  comment.content = content;
  await comment.save();
  return serializeComment(comment, author, post.author.toString(), viewerId);
}

/** Allowed for the comment owner OR the owner of the post. */
export async function deleteComment(viewerId: string, commentId: string) {
  const comment = await loadComment(commentId);
  const post = await Post.findById(comment.post);
  const isCommentOwner = comment.author.toString() === viewerId;
  const isPostOwner = post?.author.toString() === viewerId;
  if (!isCommentOwner && !isPostOwner) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the comment owner or the post owner can delete this comment');
  }
  await comment.deleteOne();
  if (post) await Post.updateOne({ _id: post._id, commentsCount: { $gt: 0 } }, { $inc: { commentsCount: -1 } });
}
