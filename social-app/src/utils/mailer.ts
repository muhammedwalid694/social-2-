import nodemailer from 'nodemailer';
import { env } from '../config/env';

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export async function sendMail(to: string, subject: string, text: string, html?: string) {
  if (!transporter) {
    // Dev fallback: print the email instead of sending it
    console.log(`\n📧 [DEV MAIL] to=${to}\nsubject=${subject}\n${text}\n`);
    return;
  }
  await transporter.sendMail({ from: env.MAIL_FROM, to, subject, text, html: html ?? text });
}
