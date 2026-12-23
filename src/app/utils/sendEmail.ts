import nodemailer from 'nodemailer';
import config from '../config';

type TEmail = {
  to: string;
  subject: string;
  text: string;
  replyTo?: { name: string; address: string };
};

/**
 * Sends an email from the Gmail account in the settings and says whether that
 * worked. A failure is logged and never thrown, so the caller decides what it
 * means.
 */
export const sendEmail = async (email: TEmail): Promise<boolean> => {
  const { user, pass } = config.email;
  if (!user || !pass) {
    if (config.isProduction) return false;
    // On your own computer the login code is then shown in the terminal.
    console.log(`\nEmail to ${email.to}: ${email.subject}\n${email.text}\n`);
    return true;
  }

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
    return true;
  } catch (error) {
    console.error('The email could not be sent:', error);
    return false;
  }
};
