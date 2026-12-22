import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import { getSessionVersion } from '../modules/auth/session.model';
import catchAsync from '../utils/catchAsync';
import { verifyAccessToken } from '../utils/token';

/** Lets only the logged-in admin continue. */
const auth = catchAsync(async (req, _res, next) => {
  const [type, token] = req.headers.authorization?.split(' ') ?? [];
  if (type !== 'Bearer' || !token) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
  }

  const { version } = verifyAccessToken(token);
  if (version !== (await getSessionVersion())) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Your session has ended. Please log in again.',
    );
  }
  next();
});

export default auth;
