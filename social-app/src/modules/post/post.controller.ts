import { asyncHandler } from '../../utils/asyncHandler';
import * as posts from './post.service';

export const create = asyncHandler(async (req, res) => {
  const post = await posts.createPost(req.userId!, req.body.content);
  res.status(201).json({ success: true, data: { post } });
});

export const listMine = asyncHandler(async (req, res) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  res.json({ success: true, data: await posts.listMyPosts(req.userId!, page, limit) });
});

export const getOne = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { post: await posts.getPost(req.userId!, req.params.id) } });
});

export const update = asyncHandler(async (req, res) => {
  const post = await posts.updatePost(req.userId!, req.params.id, req.body.content);
  res.json({ success: true, data: { post } });
});

export const remove = asyncHandler(async (req, res) => {
  await posts.deletePost(req.userId!, req.params.id);
  res.json({ success: true, message: 'Post deleted' });
});
