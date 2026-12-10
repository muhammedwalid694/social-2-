import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';

export const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('hex');
export const generateOtp = () => String(randomInt(100000, 1000000));

export function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
