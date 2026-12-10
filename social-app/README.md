# Social App — Auth & User Modules (TypeScript)

Express + TypeScript + MongoDB (Mongoose) + Zod + JWT.

## Run
```bash
npm install
cp .env.example .env        # edit secrets
docker compose up -d        # MongoDB (or use your own MONGO_URI)
npm run dev                 # http://localhost:3000
npm run build && npm start  # production
```
If `SMTP_HOST` is empty, emails (verification link / OTP) are printed in the console.

## Auth Module — `/api/auth`
| Method | Path | Description |
|---|---|---|
| POST | /register | name, username, email, password → sends verification email |
| GET | /verify-email?email=&token= | Verify email (link from the email) |
| POST | /resend-verification | `{email}` |
| POST | /login | `{email,password}` → `accessToken` (15m) + `refreshToken` (7d) |
| POST | /refresh | `{refreshToken}` → new pair (rotation + reuse detection) |
| POST | /logout | `{refreshToken}` → revoke this session |
| POST | /logout-all | (auth) revoke all sessions |
| GET | /sessions, DELETE /sessions/:id | (auth) list / revoke devices |
| POST | /forgot-password | `{email}` → 6-digit OTP by email (10 min, 5 attempts) |
| POST | /reset-password | `{email,otp,newPassword}` → revokes all sessions |
| POST | /google | `{idToken}` Google OAuth 2.0 sign-in (needs `GOOGLE_CLIENT_ID`) |
| GET | /me | (auth) current user |

Security notes: bcrypt (12 rounds), refresh tokens stored hashed & rotated per use; reusing an old
refresh token revokes the whole token family; OTP/verification tokens stored hashed; generic responses
on forgot/resend (no account enumeration); rate limiting; helmet; Zod validation.

## User Module — `/api/users` (Bearer access token)
| Method | Path | Description |
|---|---|---|
| GET / PATCH | /me | Get / update profile (name, username, bio, avatar) |
| DELETE | /me | Delete account (`{password}`) |
| PATCH | /me/privacy | `{isPrivate:true|false}` (public → auto-accepts pending requests) |
| PATCH | /me/password | `{currentPassword,newPassword}` |
| GET | /me/follow-requests | Pending requests (private accounts) |
| POST | /me/follow-requests/:followerId/accept | Accept |
| DELETE | /me/follow-requests/:followerId | Reject |
| GET | /search?q=&page=&limit= | Search by username / name |
| GET | /suggestions?limit= | People you may know (mutual follows, then popular) |
| POST / DELETE | /:id/follow | Follow (→ `requested` if private) / Unfollow or cancel request |
| GET | /:id/followers, /:id/following | Paginated; 403 if private and not following |
| GET | /:username | Profile + `relationship` (`self|following|requested|none`); private profile hides bio |

All responses: `{ success, data | message }` or `{ success:false, error:{code,message,details} }`.

## Posts Module — `/api/posts` (Bearer access token)
| Method | Path | Description |
|---|---|---|
| POST | / | Create post `{content}` (authenticated) |
| GET | / | All posts created by the **logged-in user** (`?page=&limit=`) |
| GET | /:id | Single post by id (private accounts: only accepted followers / owner) |
| PATCH | /:id | Update post `{content}` — **owner only** (403 otherwise) |
| DELETE | /:id | Delete post — **owner only** (its comments are deleted too) |

## Comments Module
| Method | Path | Description |
|---|---|---|
| POST | /api/posts/:postId/comments | Create comment `{content}` on a post |
| GET | /api/posts/:postId/comments | All comments of a post (`?page=&limit=`) |
| GET | /api/comments/:id | Single comment by id |
| PATCH | /api/comments/:id | Update — **comment owner only** |
| DELETE | /api/comments/:id | Delete — **comment owner or post owner** |

Notes: `post.commentsCount` is kept in sync; deleting an account also removes its posts/comments.
