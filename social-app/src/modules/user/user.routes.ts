import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth';
import { authLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import * as c from './user.controller';
import {
  changePasswordSchema,
  deleteAccountSchema,
  followerParam,
  idParam,
  pageQuery,
  privacySchema,
  searchQuery,
  suggestionsQuery,
  updateProfileSchema,
  usernameParam,
} from './user.schemas';

const r = Router();
r.use(requireAuth);

// --- Profile (own) ---
r.get('/me', c.getMe);
r.patch('/me', validate({ body: updateProfileSchema }), c.updateMe);
r.delete('/me', authLimiter, validate({ body: deleteAccountSchema }), c.deleteAccount);

// --- Account settings & privacy ---
r.patch('/me/privacy', validate({ body: privacySchema }), c.setPrivacy);
r.patch('/me/password', authLimiter, validate({ body: changePasswordSchema }), c.changePassword);

// --- Follow requests (for private accounts) ---
r.get('/me/follow-requests', validate({ query: pageQuery }), c.requests);
r.post('/me/follow-requests/:followerId/accept', validate({ params: followerParam }), c.acceptRequest);
r.delete('/me/follow-requests/:followerId', validate({ params: followerParam }), c.rejectRequest);

// --- Discovery ---
r.get('/search', validate({ query: searchQuery }), c.search);
r.get('/suggestions', validate({ query: suggestionsQuery }), c.suggestions);

// --- Follow / Unfollow ---
r.post('/:id/follow', validate({ params: idParam }), c.follow);
r.delete('/:id/follow', validate({ params: idParam }), c.unfollow);
r.get('/:id/followers', validate({ params: idParam, query: pageQuery }), c.followers);
r.get('/:id/following', validate({ params: idParam, query: pageQuery }), c.following);

// --- Public profile by username (keep last) ---
r.get('/:username', validate({ params: usernameParam }), c.getProfile);

export default r;
