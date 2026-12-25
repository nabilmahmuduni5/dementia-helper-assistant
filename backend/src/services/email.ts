import nodemailer from "nodemailer";
import { config } from "../config.ts";

const transport = config.EMAIL_USER
  ? nodemailer.createTransport({
      host: config.EMAIL_HOST,
      port: config.EMAIL_PORT,
      secure: config.EMAIL_PORT === 465,
      auth: { user: config.EMAIL_USER, pass: config.EMAIL_PASSWORD },
    })
  : null;

export async function sendResetEmail(to: string, link: string) {
  if (!transport) {
    if (config.NODE_ENV === "production") console.error("EMAIL_USER is not set, so no email was sent.");
    else console.log(`\nPassword reset link for ${to}:\n${link}\n`);
    return;
  }
  await transport.sendMail({
    from: { name: "Dementia Helper Assistant", address: config.EMAIL_USER },
    to,
    subject: "Choose a new password",
    text: `Hello,\n\nOpen this link to choose a new password. It works for 30 minutes.\n\n${link}\n\nIf you did not ask for this, you can ignore this email. Your password stays the same.`,
  });
}
