import jwt from 'jsonwebtoken';
import { z } from 'zod';
import config from '../config';

/** A login lasts this long. Renewing the access token doesn't extend it. */
export const SESSION_SECONDS = 60 * 60;
const ACCESS_TOKEN_SECONDS = 60;
export const KNOWN_DEVICE_SECONDS = 180 * 24 * 60 * 60;

const sessionSchema = z.object({
  /** Must be the admin's email on every request. */
  email: z.string(),
  // Matches the saved version until the sessions are ended.
  version: z.number(),
  exp: z.number(),
});
const deviceSchema = z.object({ isKnownDevice: z.literal(true) });

// The password hash of the settings is part of the key, so changing it there
// ends every session.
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
  jwt.sign({ email: config.adminEmail, version }, getAccessKey(), {
    expiresIn: Math.min(ACCESS_TOKEN_SECONDS, sessionSecondsLeft),
  });

export const createRefreshToken = (version: number) =>
  jwt.sign({ email: config.adminEmail, version }, getRefreshKey(), {
    expiresIn: SESSION_SECONDS,
  });

export const verifyAccessToken = (token: string) =>
  verify(token, getAccessKey(), sessionSchema);

const readCookie = <T>(token: unknown, schema: z.ZodType<T>) => {
  if (typeof token !== 'string') return null;
  try {
    return verify(token, getRefreshKey(), schema);
  } catch {
    return null;
  }
};

/** Returns null for a token that is missing, old or not ours. */
export const readRefreshToken = (token: unknown) =>
  readCookie(token, sessionSchema);

/** Marks a browser that has logged in before. It gives no access by itself. */
export const createDeviceToken = () =>
  jwt.sign({ isKnownDevice: true }, getRefreshKey(), {
    expiresIn: KNOWN_DEVICE_SECONDS,
  });

export const isKnownDevice = (token: unknown) =>
  readCookie(token, deviceSchema) !== null;
