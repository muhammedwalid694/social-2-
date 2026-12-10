import { z } from 'zod';
import { passwordField, usernameField } from '../auth/auth.schemas';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const idParam = z.object({ id: objectId });
export const usernameParam = z.object({ username: usernameField });
export const followerParam = z.object({ followerId: objectId });

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const searchQuery = pageQuery.extend({
  q: z.string().trim().min(1).max(50),
});

export const suggestionsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    username: usernameField,
    bio: z.string().trim().max(160),
    avatar: z.string().trim().url().max(500).or(z.literal('')),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const privacySchema = z.object({ isPrivate: z.boolean() });

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(72).optional(), // optional only for Google-only accounts
  newPassword: passwordField,
});

export const deleteAccountSchema = z.object({
  password: z.string().max(72).optional(),
});
