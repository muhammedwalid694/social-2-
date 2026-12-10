import { HydratedDocument, Schema, Types, model } from 'mongoose';

export interface IPost {
  author: Types.ObjectId;
  content: string;
  commentsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const postSchema = new Schema<IPost>(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    commentsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

postSchema.index({ author: 1, createdAt: -1 });

export type PostDoc = HydratedDocument<IPost>;
export const Post = model<IPost>('Post', postSchema);
