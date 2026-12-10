import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import * as comments from '../comment/comment.controller';
import { createCommentSchema } from '../comment/comment.schemas';
import * as c from './post.controller';
import { createPostSchema, idParam, pageQuery, postIdParam, updatePostSchema } from './post.schemas';

const r = Router();
r.use(requireAuth);

// --- Posts ---
r.post('/', validate({ body: createPostSchema }), c.create);
r.get('/', validate({ query: pageQuery }), c.listMine); // posts of the logged-in user
r.get('/:id', validate({ params: idParam }), c.getOne);
r.patch('/:id', validate({ params: idParam, body: updatePostSchema }), c.update);
r.delete('/:id', validate({ params: idParam }), c.remove);

// --- Comments of a post ---
r.post('/:postId/comments', validate({ params: postIdParam, body: createCommentSchema }), comments.create);
r.get('/:postId/comments', validate({ params: postIdParam, query: pageQuery }), comments.listForPost);

export default r;
