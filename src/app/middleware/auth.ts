import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import { isActiveSession } from '../modules/auth/admin.model';
import catchAsync from '../utils/catchAsync';
import { verifyAccessToken } from '../utils/token';

/** Lets only the logged-in admin continue. Every request is checked. */
const auth = catchAsync(async (req, _res, next) => {
  const [type, token] = req.headers.authorization?.split(' ') ?? [];
  if (type !== 'Bearer' || !token) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
  }

  if (!(await isActiveSession(verifyAccessToken(token)))) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Your session has ended. Please log in again.',
    );
  }
  next();
});

export default auth;
