import httpStatus from 'http-status';
import { model, Schema } from 'mongoose';
import AppError from '../errors/AppError';

type TRateLimit = { _id: string; count: number; expiresAt: Date };

// Kept in the database, because a hosted API can run as several copies that
// don't share memory.
const RateLimit = model<TRateLimit>(
  'ratelimits',
  new Schema<TRateLimit>({
    _id: { type: String, required: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  }),
);

type TRule = {
  max: number;
  minutes: number;
  /** Used in the message, such as "Too many login attempts." */
  what: string;
};

/** Counts one attempt for `key` and stops it when there were too many. */
export const countAttempt = async (
  key: string,
  { max, minutes, what }: TRule,
) => {
  const now = new Date();
  const isActive = { $gt: ['$expiresAt', now] };

  // One database step, so attempts sent at the same time are all counted.
  const attempt = await RateLimit.findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          count: { $cond: [isActive, { $add: ['$count', 1] }, 1] },
          expiresAt: {
            $cond: [
              isActive,
              '$expiresAt',
              new Date(now.getTime() + minutes * 60_000),
            ],
          },
        },
      },
    ],
    { upsert: true, returnDocument: 'after', updatePipeline: true },
  );

  if (attempt && attempt.count > max) {
    const left = Math.ceil(
      (attempt.expiresAt.getTime() - now.getTime()) / 60_000,
    );
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      `Too many ${what}. Try again in ${left} ${left === 1 ? 'minute' : 'minutes'}.`,
    );
  }
};

export const clearAttempts = (key: string) => RateLimit.deleteOne({ _id: key });
