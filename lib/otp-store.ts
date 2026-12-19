import { randomInt, timingSafeEqual } from 'node:crypto';

type OtpRecord = { otp: string; expiresAt: number; attempts: number };
const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const otpStore = new Map<string, OtpRecord>();

// Development-only store. Production requires Redis (shared persistence, TTL, rate limits).
export function createOtp(phone: string): string {
  const otp = randomInt(100000, 1000000).toString();
  otpStore.set(phone, { otp, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0 });
  return otp;
}

export function verifyOtp(phone: string, enteredOtp: string): { ok: boolean; error?: string } {
  const record = otpStore.get(phone);
  if (!record) return { ok: false, error: 'OTP not found. Please request a new OTP.' };
  if (Date.now() > record.expiresAt) {
    otpStore.delete(phone);
    return { ok: false, error: 'OTP expired. Please request a new OTP.' };
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    otpStore.delete(phone);
    return { ok: false, error: 'Too many attempts. Request a new OTP.' };
  }
  record.attempts++;
  const a = Buffer.from(record.otp);
  const b = Buffer.from(enteredOtp);
  const valid = a.length === b.length && timingSafeEqual(a, b);
  if (!valid) {
    if (record.attempts >= MAX_ATTEMPTS) otpStore.delete(phone);
    return { ok: false, error: 'Invalid OTP.' };
  }
  otpStore.delete(phone);
  return { ok: true };
}
