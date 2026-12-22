import jwt, { SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import config from '../config';

const payloadSchema = z.object({
  id: z.string(),
  // Matches the user's sessionVersion until the sessions are ended.
  version: z.number(),
});

export type TTokenPayload = z.infer<typeof payloadSchema>;

const sign = (payload: TTokenPayload, secret: string, expiresIn: string) =>
  jwt.sign(payload, secret, {
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });

const verify = (token: string, secret: string) => {
  const result = payloadSchema.safeParse(
    jwt.verify(token, secret, { algorithms: ['HS256'] }),
  );
  if (!result.success) throw new jwt.JsonWebTokenError('Unknown token');
  return result.data;
};

export const createAccessToken = (payload: TTokenPayload) =>
  sign(payload, config.jwtAccessSecret, config.jwtAccessExpiresIn);

export const createRefreshToken = (payload: TTokenPayload) =>
  sign(payload, config.jwtRefreshSecret, config.jwtRefreshExpiresIn);

export const verifyAccessToken = (token: string) =>
  verify(token, config.jwtAccessSecret);

export const verifyRefreshToken = (token: string) =>
  verify(token, config.jwtRefreshSecret);
