import bcrypt from 'bcrypt';
import { CookieOptions, Request, Router } from 'express';
import httpStatus from 'http-status';
import { z } from 'zod';
import config from '../../config';
import AppError from '../../errors/AppError';
import auth from '../../middleware/auth';
import catchAsync from '../../utils/catchAsync';
import { hashPassword, newPasswordSchema } from '../../utils/password';
import { clearAttempts, countAttempt } from '../../utils/rateLimit';
import { sendEmail } from '../../utils/sendEmail';
import sendResponse from '../../utils/sendResponse';
import {
  createAccessToken,
  createDeviceToken,
  createRefreshToken,
  isKnownDevice,
  KNOWN_DEVICE_SECONDS,
  readRefreshToken,
  SESSION_SECONDS,
} from '../../utils/token';
import { getClientIp } from '../../utils/visitor';
import {
  changePassword,
  endAllSessions,
  getAdmin,
  isActiveSession,
} from './admin.model';
import {
  CODE_SECONDS,
  createCode,
  createReset,
  RESET_MINUTES,
  saveCode,
  useCode,
  useReset,
} from './oneTime.model';

const REFRESH_COOKIE = 'refreshToken';
const DEVICE_COOKIE = 'knownDevice';
const LOGIN_COOKIE = 'waitingLogin';
// Without an end date, the browser also forgets it when it is closed.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'strict',
  path: '/api/auth',
};

// Every answer to "Forgot password" takes at least this long, so the time does
// not show whether an email was sent.
const RESET_ANSWER_MS = 3000;

const what = 'login attempts';
const email = z.string('Email is required').trim().toLowerCase();
const loginSchema = z.object({
  email,
  password: z.string('Password is required'),
});
const codeSchema = z.object({ code: z.string('Code is required').trim() });
const forgotSchema = z.object({ email });
const resetSchema = z.object({
  token: z.string('The link is not complete'),
  password: newPasswordSchema,
});

/** What the dashboard gets after a login and after each renewal. */
const toSession = (version: number, secondsLeft: number) => ({
  accessToken: createAccessToken(version, secondsLeft),
  secondsLeft,
});

/** Who asked, for the emails to the admin. */
const describeVisitor = (req: Request) => {
  const time = new Date().toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'long',
    timeStyle: 'short',
  });
  return [
    `Time: ${time} (Bangladesh)`,
    `Address: ${getClientIp(req)}`,
    `Browser: ${req.get('user-agent') ?? 'unknown'}`,
  ].join('\n');
};

const emailAdmin = async (subject: string, ...paragraphs: string[]) => {
  const isSent = await sendEmail({
    to: config.adminEmail,
    subject,
    text: paragraphs.join('\n\n'),
  });
  if (!isSent) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'The email could not be sent. Try again in a moment.',
    );
  }
};

/**
 * Stops guessing from many addresses at once. A browser the admin has used
 * before is left out, so an attacker can't lock the admin out this way.
 */
const countForEveryone = async (
  req: Request,
  key: string,
  rule: Parameters<typeof countAttempt>[1],
) => {
  if (!isKnownDevice(req.cookies[DEVICE_COOKIE])) await countAttempt(key, rule);
};

const router = Router();

// Step 1: the right email and password send a code to the admin's email.
router.post(
  '/login',
  catchAsync(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const ipKey = `login-ip:${getClientIp(req)}`;
    await countAttempt(ipKey, { max: 5, minutes: 15, what });
    await countForEveryone(req, 'login-all', { max: 30, minutes: 60, what });

    // The password is checked even when the email is wrong, so both cases take
    // the same time.
    const { version, passwordHash } = await getAdmin();
    const isPassword = await bcrypt.compare(password, passwordHash);
    if (!isPassword || email !== config.adminEmail) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Wrong email or password');
    }
    await clearAttempts(ipKey);

    const code = createCode();
    await emailAdmin(
      `${code} is your login code`,
      `Your code for the portfolio dashboard is ${code}. It works for one minute.`,
      describeVisitor(req),
      'If this was not you, somebody knows your password. Do not share the code, and choose a new password with "Forgot password?" on the login page.',
    );
    // Saved after the email is on its way, so the minute starts now.
    res.cookie(LOGIN_COOKIE, await saveCode(code, version), {
      ...cookieOptions,
      maxAge: CODE_SECONDS * 1000,
    });
    sendResponse(res, 'Enter the code from the email', {
      codeSecondsLeft: CODE_SECONDS,
    });
  }),
);

// Step 2: the code starts the session.
router.post(
  '/login/confirm',
  catchAsync(async (req, res) => {
    const { code } = codeSchema.parse(req.body);
    const id = req.cookies[LOGIN_COOKIE];
    const { version } = await getAdmin();
    const result =
      typeof id === 'string' ? await useCode(id, code, version) : 'expired';

    if (result === 'wrong') {
      throw new AppError(httpStatus.BAD_REQUEST, 'This code is wrong');
    }
    res.clearCookie(LOGIN_COOKIE, cookieOptions);
    if (result === 'expired') {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        'This code no longer works. Log in again to get a new one.',
      );
    }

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

const sendResetLink = async (req: Request) => {
  const link = `${config.clientUrls[0]}/reset-password#${await createReset()}`;
  await emailAdmin(
    'Choose a new dashboard password',
    `Open this link to choose a new password. It works once, for ${RESET_MINUTES} minutes:`,
    link,
    describeVisitor(req),
    'If this was not you, ignore this email. Your password stays the same.',
  );
};

// The answer is the same for every email, so it gives nothing away.
router.post(
  '/forgot-password',
  catchAsync(async (req, res) => {
    const { email } = forgotSchema.parse(req.body);
    const what = 'password requests';
    const ipKey = `reset-ip:${getClientIp(req)}`;
    await countAttempt(ipKey, { max: 3, minutes: 60, what });
    await countForEveryone(req, 'reset-all', {
      max: 20,
      minutes: 24 * 60,
      what,
    });

    await Promise.all([
      email === config.adminEmail && sendResetLink(req),
      new Promise((resolve) => setTimeout(resolve, RESET_ANSWER_MS)),
    ]);
    sendResponse(
      res,
      'If this is the email of the admin, a link is on its way',
    );
  }),
);

router.post(
  '/reset-password',
  catchAsync(async (req, res) => {
    const { token, password } = resetSchema.parse(req.body);
    if (!(await useReset(token))) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'This link no longer works. Ask for a new one.',
      );
    }

    await changePassword(await hashPassword(password));
    // The password is already changed, so a failed email is no problem here.
    await sendEmail({
      to: config.adminEmail,
      subject: 'Your dashboard password was changed',
      text: `${describeVisitor(req)}\n\nIf this was not you, somebody can read your email. Secure your email account first, then change the password again.`,
    });
    sendResponse(res, 'Password is changed successfully');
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
    const session = readRefreshToken(req.cookies[REFRESH_COOKIE]);
    const now = Math.floor(Date.now() / 1000);
    if (!session || session.exp <= now || !(await isActiveSession(session))) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions);
      throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
    }

    sendResponse(
      res,
      'Session renewed successfully',
      toSession(session.version, session.exp - now),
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
