import jwt from 'jsonwebtoken';
import { z } from 'zod';
import config from '../config';

/** A login lasts this long. Renewing the access token doesn't extend it. */
export const SESSION_SECONDS = 60 * 60;
const ACCESS_TOKEN_SECONDS = 60;
export const KNOWN_DEVICE_SECONDS = 180 * 24 * 60 * 60;

const sessionSchema = z.object({
  // Matches the saved version until the sessions are ended.
  version: z.number(),
  exp: z.number(),
});
const deviceSchema = z.object({ isKnownDevice: z.literal(true) });

// The password hash is part of the key, so a new password ends every session.
const getAccessKey = () => config.jwtAccessSecret + config.adminPasswordHash;
const getRefreshKey = () => config.jwtRefreshSecret + config.adminPasswordHash;

const verify = <T>(token: string, key: string, schema: z.ZodType<T>) => {
  const result = schema.safeParse(
    jwt.verify(token, key, { algorithms: ['HS256'] }),
  );
  if (!result.success) throw new jwt.JsonWebTokenError('Unknown token');
  return result.data;
};

/** Never lasts longer than the session it belongs to. */
export const createAccessToken = (
  version: number,
  sessionSecondsLeft: number,
) =>
  jwt.sign({ version }, getAccessKey(), {
    expiresIn: Math.min(ACCESS_TOKEN_SECONDS, sessionSecondsLeft),
  });

export const createRefreshToken = (version: number) =>
  jwt.sign({ version }, getRefreshKey(), { expiresIn: SESSION_SECONDS });

export const verifyAccessToken = (token: string) =>
  verify(token, getAccessKey(), sessionSchema);

export const verifyRefreshToken = (token: string) =>
  verify(token, getRefreshKey(), sessionSchema);

/** Marks a browser that has logged in before. It gives no access by itself. */
export const createDeviceToken = () =>
  jwt.sign({ isKnownDevice: true }, getRefreshKey(), {
    expiresIn: KNOWN_DEVICE_SECONDS,
  });

export const isKnownDevice = (token: unknown) => {
  if (typeof token !== 'string') return false;
  try {
    return verify(token, getRefreshKey(), deviceSchema).isKnownDevice;
  } catch {
    return false;
  }
};
