import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      // 2FA login waits for this email, so a mail server that stops answering must fail quickly.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    })
  : nodemailer.createTransport({ jsonTransport: true });

type Mail = { to: string; subject: string; text: string };

// delivered: the mail server accepted this recipient. simulated: no SMTP is configured, so nothing
// was sent (development prints it instead). Neither: the server refused it.
export type SendResult = { delivered: boolean; simulated: boolean };

const addressOf = (entry: string | { address: string }) =>
  (typeof entry === "string" ? entry : entry.address).toLowerCase();

// An object, so tests can replace send() and read what would have gone out. Throws when the mail
// server can't be reached or answers with an error.
export const mailer = {
  send: async ({ to, subject, text }: Mail): Promise<SendResult> => {
    const info = await transport.sendMail({ from: env.MAIL_FROM, to, subject, text });
    if (!env.SMTP_HOST) {
      // Emails contain codes and reset links, so this only ever runs on a developer's machine.
      if (env.isDevelopment)
        logger.info({ to, subject, text }, "SMTP not configured, email not sent");
      return { delivered: false, simulated: true };
    }
    const accepted = (info.accepted ?? []).map(addressOf);
    const rejected = info.rejected ?? [];
    return {
      delivered: rejected.length === 0 && accepted.includes(to.toLowerCase()),
      simulated: false,
    };
  },
};
