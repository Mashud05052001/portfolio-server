import bcrypt from 'bcrypt';
import { CookieOptions, Request, Router } from 'express';
import httpStatus from 'http-status';
import { z } from 'zod';
import config from '../../config';
import AppError from '../../errors/AppError';
import auth from '../../middleware/auth';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import {
  createAccessToken,
  createRefreshToken,
  SESSION_SECONDS,
  TTokenPayload,
  verifyRefreshToken,
} from '../../utils/token';
import { clearLoginAttempts, countLoginAttempt } from './loginAttempt.model';
import { User } from './user.model';

const REFRESH_COOKIE = 'refreshToken';
// Without an end date, the browser also forgets it when it is closed.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'strict',
  path: '/api/auth',
};

// Compared when the email is unknown, so both cases take the same time.
const unusedHash = bcrypt.hash('no account has this', config.bcryptSaltRounds);

const loginSchema = z.object({
  email: z.string('Email is required').trim().toLowerCase(),
  password: z.string('Password is required'),
});

/** What the dashboard gets after a login and after each renewal. */
const toSession = (payload: TTokenPayload, secondsLeft: number) => ({
  accessToken: createAccessToken(payload, secondsLeft),
  secondsLeft,
});

/**
 * The visitor's own address. Dashboard requests come through the website, which
 * proves itself with the shared secret and passes the address on.
 */
const getClientIp = (req: Request) => {
  const isFromWebsite =
    config.proxySecret && req.get('x-proxy-secret') === config.proxySecret;
  return (isFromWebsite && req.get('x-client-ip')) || req.ip || 'unknown';
};

const router = Router();

router.post(
  '/login',
  catchAsync(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const ip = getClientIp(req);
    await countLoginAttempt(ip);

    const user = await User.findOne({ email }).select('+password');
    const isCorrect = await bcrypt.compare(
      password,
      user?.password ?? (await unusedHash),
    );
    if (!user || !isCorrect) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Wrong email or password');
    }

    await clearLoginAttempts(ip);
    const payload = { id: user.id, version: user.sessionVersion };
    res.cookie(REFRESH_COOKIE, createRefreshToken(payload), cookieOptions);
    sendResponse(
      res,
      'User logged in successfully',
      toSession(payload, SESSION_SECONDS),
    );
  }),
);

router.get(
  '/me',
  auth,
  catchAsync(async (_req, res) => {
    const user = await User.findById(res.locals.userId);
    sendResponse(res, 'User is retrieved successfully', { email: user?.email });
  }),
);

// Gives a new access token until the session is over. The refresh cookie stays
// the same, so nobody can stay logged in longer than one hour.
router.post(
  '/refresh-token',
  catchAsync(async (req, res) => {
    const token = req.cookies[REFRESH_COOKIE];
    if (typeof token !== 'string') {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
    }

    const { id, version, exp } = verifyRefreshToken(token);
    const secondsLeft = exp - Math.floor(Date.now() / 1000);
    if (
      secondsLeft < 1 ||
      !(await User.exists({ _id: id, sessionVersion: version }))
    ) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
    }

    sendResponse(
      res,
      'Session renewed successfully',
      toSession({ id, version }, secondsLeft),
    );
  }),
);

// Ends the session on every device.
router.post(
  '/logout',
  auth,
  catchAsync(async (_req, res) => {
    await User.updateOne(
      { _id: res.locals.userId },
      { $inc: { sessionVersion: 1 } },
    );
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
    sendResponse(res, 'User logged out successfully');
  }),
);

export const AuthRoutes = router;
