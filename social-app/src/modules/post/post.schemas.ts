import { z } from 'zod';

export const postIdParam = z.object({ postId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid post id') });
export const idParam = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id') });

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createPostSchema = z.object({
  content: z.string().trim().min(1, 'Content is required').max(2000),
});
export const updatePostSchema = createPostSchema;
