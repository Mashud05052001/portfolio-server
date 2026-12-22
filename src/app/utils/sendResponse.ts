import { Response } from 'express';
import httpStatus from 'http-status';

const sendResponse = (res: Response, message: string, data: unknown = null) => {
  res.status(httpStatus.OK).json({ success: true, message, data });
};

export default sendResponse;
