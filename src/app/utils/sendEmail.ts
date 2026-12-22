import nodemailer from 'nodemailer';
import config from '../config';

type TEmail = {
  to: string;
  subject: string;
  text: string;
  replyTo?: { name: string; address: string };
};

/**
 * Sends an email from the Gmail account in the settings. A failure is logged
 * and never stops the request, because the important part is already saved.
 */
export const sendEmail = async (email: TEmail) => {
  const { user, pass } = config.email;
  if (!user || !pass) return;

  try {
    await nodemailer
      .createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 8000,
      })
      .sendMail({ from: { name: 'Portfolio', address: user }, ...email });
  } catch (error) {
    console.error('The email could not be sent:', error);
  }
};
