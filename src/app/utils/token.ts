import jwt from 'jsonwebtoken';
import { z } from 'zod';
import config from '../config';

/** A login lasts this long. Renewing the access token doesn't extend it. */
export const SESSION_SECONDS = 60 * 60;
const ACCESS_TOKEN_SECONDS = 60;

const payloadSchema = z.object({
  id: z.string(),
  // Matches the user's sessionVersion until the sessions are ended.
  version: z.number(),
});
const verifiedSchema = payloadSchema.extend({ exp: z.number() });

export type TTokenPayload = z.infer<typeof payloadSchema>;

const sign = (payload: TTokenPayload, secret: string, expiresIn: number) =>
  jwt.sign(payload, secret, { expiresIn });

const verify = (token: string, secret: string) => {
  const result = verifiedSchema.safeParse(
    jwt.verify(token, secret, { algorithms: ['HS256'] }),
  );
  if (!result.success) throw new jwt.JsonWebTokenError('Unknown token');
  return result.data;
};

/** Never lasts longer than the session it belongs to. */
export const createAccessToken = (
  payload: TTokenPayload,
  sessionSecondsLeft: number,
) =>
  sign(
    payload,
    config.jwtAccessSecret,
    Math.min(ACCESS_TOKEN_SECONDS, sessionSecondsLeft),
  );

export const createRefreshToken = (payload: TTokenPayload) =>
  sign(payload, config.jwtRefreshSecret, SESSION_SECONDS);

export const verifyAccessToken = (token: string) =>
  verify(token, config.jwtAccessSecret);

export const verifyRefreshToken = (token: string) =>
  verify(token, config.jwtRefreshSecret);
