import { toAsciiDigits } from "./digits";

export function isTenDigitCode(value: string) {
  return /^[0-9]{10}$/.test(toAsciiDigits(value.trim()));
}

export function normalizeMobile(value: string) {
  const raw = toAsciiDigits(value).trim();
  if (/[^0-9+().\s-]/.test(raw)) return "";
  const digits = raw.replace(/[^0-9]/g, "");
  if (/^989[0-9]{9}$/.test(digits)) return "0" + digits.slice(2);
  if (/^9[0-9]{9}$/.test(digits)) return "0" + digits;
  return digits;
}

export function isMobile(value: string) {
  return /^09[0-9]{9}$/.test(normalizeMobile(value));
}
