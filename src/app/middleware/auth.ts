import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import { User } from '../modules/auth/user.model';
import catchAsync from '../utils/catchAsync';
import { verifyAccessToken } from '../utils/token';

/** Lets only the logged-in admin continue. */
const auth = catchAsync(async (req, res, next) => {
  const [type, token] = req.headers.authorization?.split(' ') ?? [];
  if (type !== 'Bearer' || !token) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
  }

  const { id, version } = verifyAccessToken(token);
  if (!(await User.exists({ _id: id, sessionVersion: version }))) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Your session has ended. Please log in again.',
    );
  }
  res.locals.userId = id;
  next();
});

export default auth;
