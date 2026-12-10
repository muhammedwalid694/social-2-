import { asyncHandler } from '../../utils/asyncHandler';
import * as comments from './comment.service';

export const create = asyncHandler(async (req, res) => {
  const comment = await comments.createComment(req.userId!, req.params.postId, req.body.content);
  res.status(201).json({ success: true, data: { comment } });
});

export const listForPost = asyncHandler(async (req, res) => {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  res.json({ success: true, data: await comments.listPostComments(req.userId!, req.params.postId, page, limit) });
});

export const getOne = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { comment: await comments.getComment(req.userId!, req.params.id) } });
});

export const update = asyncHandler(async (req, res) => {
  const comment = await comments.updateComment(req.userId!, req.params.id, req.body.content);
  res.json({ success: true, data: { comment } });
});

export const remove = asyncHandler(async (req, res) => {
  await comments.deleteComment(req.userId!, req.params.id);
  res.json({ success: true, message: 'Comment deleted' });
});
