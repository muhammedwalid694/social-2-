import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth';
import { validate } from '../../middlewares/validate';
import { idParam } from '../post/post.schemas';
import * as c from './comment.controller';
import { updateCommentSchema } from './comment.schemas';

// Mounted at /api/comments  (comments of a post live under /api/posts/:postId/comments)
const r = Router();
r.use(requireAuth);

r.get('/:id', validate({ params: idParam }), c.getOne);
r.patch('/:id', validate({ params: idParam, body: updateCommentSchema }), c.update);
r.delete('/:id', validate({ params: idParam }), c.remove);

export default r;
