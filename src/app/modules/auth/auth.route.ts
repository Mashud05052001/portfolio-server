import bcrypt from 'bcrypt';
import { CookieOptions, Request, Router } from 'express';
import httpStatus from 'http-status';
import { z } from 'zod';
import config from '../../config';
import AppError from '../../errors/AppError';
import auth from '../../middleware/auth';
import catchAsync from '../../utils/catchAsync';
import { clearAttempts, countAttempt } from '../../utils/rateLimit';
import { sendEmail } from '../../utils/sendEmail';
import sendResponse from '../../utils/sendResponse';
import {
  createAccessToken,
  createDeviceToken,
  createRefreshToken,
  isKnownDevice,
  KNOWN_DEVICE_SECONDS,
  SESSION_SECONDS,
  verifyRefreshToken,
} from '../../utils/token';
import { getClientIp } from '../../utils/visitor';
import { endAllSessions, getSessionVersion } from './session.model';

const REFRESH_COOKIE = 'refreshToken';
const DEVICE_COOKIE = 'knownDevice';
// Without an end date, the browser also forgets it when it is closed.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'strict',
  path: '/api/auth',
};

const what = 'login attempts';
const loginSchema = z.object({
  email: z.string('Email is required').trim().toLowerCase(),
  password: z.string('Password is required'),
});

/** What the dashboard gets after a login and after each renewal. */
const toSession = (version: number, secondsLeft: number) => ({
  accessToken: createAccessToken(version, secondsLeft),
  secondsLeft,
});

/** Tells the admin about a login from a browser that was not used before. */
const sendLoginAlert = (req: Request) => {
  const time = new Date().toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'long',
    timeStyle: 'short',
  });
  return sendEmail({
    to: config.adminEmail,
    subject: 'New login to your portfolio dashboard',
    text: [
      'Somebody logged in to your dashboard from a new browser.',
      '',
      `Time: ${time} (Bangladesh)`,
      `Address: ${getClientIp(req)}`,
      `Browser: ${req.get('user-agent') ?? 'unknown'}`,
      '',
      'If it was you, ignore this email. If not, change your password now: run "npm run hash-password" and save the new hash on Vercel as ADMIN_PASSWORD_HASH.',
    ].join('\n'),
  });
};

const router = Router();

router.post(
  '/login',
  catchAsync(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const ipKey = `login-ip:${getClientIp(req)}`;
    await countAttempt(ipKey, { max: 5, minutes: 15, what });
    // Stops guessing from many addresses at once. A browser the admin has used
    // before is left out, so an attacker can't lock the admin out this way.
    const isNewDevice = !isKnownDevice(req.cookies[DEVICE_COOKIE]);
    if (isNewDevice) {
      await countAttempt('login-all', { max: 30, minutes: 60, what });
    }

    // The password is checked even when the email is wrong, so both cases take
    // the same time.
    const isPassword = await bcrypt.compare(password, config.adminPasswordHash);
    if (!isPassword || email !== config.adminEmail) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Wrong email or password');
    }

    await clearAttempts(ipKey);
    if (isNewDevice) await sendLoginAlert(req);
    const version = await getSessionVersion();
    res.cookie(REFRESH_COOKIE, createRefreshToken(version), cookieOptions);
    res.cookie(DEVICE_COOKIE, createDeviceToken(), {
      ...cookieOptions,
      maxAge: KNOWN_DEVICE_SECONDS * 1000,
    });
    sendResponse(
      res,
      'User logged in successfully',
      toSession(version, SESSION_SECONDS),
    );
  }),
);

router.get('/me', auth, (_req, res) => {
  sendResponse(res, 'User is retrieved successfully', {
    email: config.adminEmail,
  });
});

// Gives a new access token until the session is over. The refresh cookie stays
// the same, so nobody can stay logged in longer than one hour.
router.post(
  '/refresh-token',
  catchAsync(async (req, res) => {
    const token = req.cookies[REFRESH_COOKIE];
    if (typeof token !== 'string') {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
    }

    const { version, exp } = verifyRefreshToken(token);
    const secondsLeft = exp - Math.floor(Date.now() / 1000);
    if (secondsLeft < 1 || version !== (await getSessionVersion())) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
    }

    sendResponse(
      res,
      'Session renewed successfully',
      toSession(version, secondsLeft),
    );
  }),
);

// Ends the session on every device.
router.post(
  '/logout',
  auth,
  catchAsync(async (_req, res) => {
    await endAllSessions();
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
    sendResponse(res, 'User logged out successfully');
  }),
);

export const AuthRoutes = router;
