import httpStatus from 'http-status';
import { model, Schema } from 'mongoose';
import AppError from '../../errors/AppError';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

type TLoginAttempt = { _id: string; count: number; expiresAt: Date };

// Kept in the database, because a hosted API can run as several copies that
// don't share memory.
const LoginAttempt = model<TLoginAttempt>(
  'loginattempts',
  new Schema<TLoginAttempt>({
    _id: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  }),
);

/** Counts a login attempt and stops it after too many from the same address. */
export const countLoginAttempt = async (ip: string) => {
  const now = new Date();
  const isActive = { $gt: ['$expiresAt', now] };

  // One database step, so attempts sent at the same time are all counted.
  const attempt = await LoginAttempt.findOneAndUpdate(
    { _id: ip },
    [
      {
        $set: {
          count: { $cond: [isActive, { $add: ['$count', 1] }, 1] },
          expiresAt: {
            $cond: [
              isActive,
              '$expiresAt',
              new Date(now.getTime() + WINDOW_MS),
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: 'after', updatePipeline: true },
  );

  if (attempt && attempt.count > MAX_ATTEMPTS) {
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      'Too many login attempts. Try again in 15 minutes.',
    );
  }
};

export const clearLoginAttempts = (ip: string) =>
  LoginAttempt.deleteOne({ _id: ip });
