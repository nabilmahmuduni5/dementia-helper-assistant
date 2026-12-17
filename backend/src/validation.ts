import { z } from "zod";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a full email address, like name@example.com."));
const newPassword = z
  .string()
  .min(10, "Use at least 10 characters.")
  // bcrypt reads only the first 72 bytes, so a longer password would be cut without warning
  .refine((p) => Buffer.byteLength(p) <= 72, "This password is too long. Use at most 72 characters.");
const password = z.string().min(1, "Enter your password.").max(200);

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "Use at most 80 characters."),
  email,
  password: newPassword,
});
export const loginSchema = z.object({ email, password });
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({ token: z.string().min(20).max(100), password: newPassword });
export const deleteSchema = z.object({ password });
