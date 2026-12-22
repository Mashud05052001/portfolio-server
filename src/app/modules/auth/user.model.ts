import { model, Schema } from 'mongoose';

type TUser = {
  email: string;
  password: string;
  role: 'Admin';
  sessionVersion: number;
};

export const User = model<TUser>(
  'users',
  new Schema<TUser>(
    {
      email: { type: String, required: true },
      password: { type: String, required: true, select: false },
      role: { type: String, enum: ['Admin'], default: 'Admin' },
      // Raising this ends every session that is still open.
      sessionVersion: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);
