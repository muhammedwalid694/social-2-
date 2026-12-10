import { HydratedDocument, Schema, model } from 'mongoose';

export interface IUser {
  name: string;
  username: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  isEmailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpires?: Date;
  emailVerificationSentAt?: Date;
  passwordResetOtpHash?: string;
  passwordResetExpires?: Date;
  passwordResetAttempts?: number;
  passwordResetSentAt?: Date;
  bio: string;
  avatar: string;
  isPrivate: boolean;
  followersCount: number;
  followingCount: number;
  passwordChangedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    emailVerificationSentAt: { type: Date, select: false },
    passwordResetOtpHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    passwordResetAttempts: { type: Number, default: 0, select: false },
    passwordResetSentAt: { type: Date, select: false },
    bio: { type: String, default: '', maxlength: 160 },
    avatar: { type: String, default: '' },
    isPrivate: { type: Boolean, default: false },
    followersCount: { type: Number, default: 0, min: 0 },
    followingCount: { type: Number, default: 0, min: 0 },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true },
);

userSchema.index({ followersCount: -1 });

export type UserDoc = HydratedDocument<IUser>;
export const User = model<IUser>('User', userSchema);
