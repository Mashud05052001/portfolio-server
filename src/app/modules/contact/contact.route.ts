import { Router } from 'express';
import httpStatus from 'http-status';
import { z } from 'zod';
import config from '../../config';
import AppError from '../../errors/AppError';
import auth from '../../middleware/auth';
import catchAsync from '../../utils/catchAsync';
import { countAttempt } from '../../utils/rateLimit';
import { sendEmail } from '../../utils/sendEmail';
import sendResponse from '../../utils/sendResponse';
import { getClientIp, isFromWebsite } from '../../utils/visitor';
import { Profile } from '../profile/profile.model';
import { Message, messageSchema } from './contact.model';

const what = 'messages';
const requestSchema = messageSchema.extend({
  /** A random id that the website keeps in a cookie. */
  device: z.uuid('Unknown device'),
});

const router = Router();

router.post(
  '/',
  catchAsync(async (req, res) => {
    // Without the website, a script could invent a new device every time.
    if (!isFromWebsite(req)) {
      throw new AppError(httpStatus.FORBIDDEN, 'Only the website can do this');
    }
    const { device, ...message } = requestSchema.parse(req.body);

    await countAttempt(`contact-device:${device}`, {
      max: 2,
      minutes: 60,
      what,
    });
    // Stops somebody who clears the browser to look like a new device. It is
    // higher, because people in one office or home share an address.
    await countAttempt(`contact-ip:${getClientIp(req)}`, {
      max: 5,
      minutes: 60,
      what,
    });
    // Protects the Gmail account from an attack with many addresses.
    await countAttempt('contact-all', { max: 40, minutes: 24 * 60, what });

    // Saved first, so a problem with the email never loses a message.
    await Message.create(message);
    const profile = await Profile.findOne().select('email');
    await sendEmail({
      to: profile?.email ?? config.adminEmail,
      replyTo: { name: message.name, address: message.email },
      subject: `Portfolio message from ${message.name}`,
      text: `Name: ${message.name}\nEmail: ${message.email}\n\n${message.message}`,
    });
    sendResponse(res, 'Message is sent successfully');
  }),
);

router.get(
  '/',
  auth,
  catchAsync(async (_req, res) => {
    const messages = await Message.find().sort('-createdAt').limit(200);
    sendResponse(res, 'Messages are retrieved successfully', messages);
  }),
);

router.delete(
  '/:id',
  auth,
  catchAsync(async (req, res) => {
    if (!(await Message.findByIdAndDelete(req.params.id))) {
      throw new AppError(httpStatus.NOT_FOUND, 'Message is not found');
    }
    sendResponse(res, 'Message is deleted successfully');
  }),
);

export const ContactRoutes = router;
