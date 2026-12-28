import { toAsciiDecimal, toAsciiDigits } from "./digits";

export type CharacterMode = "text" | "letters" | "digits" | "decimal" | "time";

export function filterInputCharacters(value: string, mode: CharacterMode, signed = false) {
  if (mode === "text") return value;
  if (mode === "letters") return value.replace(/[^\p{L}\p{M} \u200c\u200d'’\-]/gu, "");
  const raw = toAsciiDecimal(value);
  if (!signed && raw.trimStart().startsWith("-")) return "";
  const sign = signed && raw.startsWith("-") ? "-" : "";
  if (mode === "digits") return sign + raw.replace(/\D/g, "");
  const separator = mode === "time" ? ":" : ".";
  const [whole, ...fraction] = (mode === "time" ? raw.replace(/[^\d:]/g, "") : raw.replace(/[^\d.]/g, "")).split(separator);
  return sign + whole + (fraction.length ? separator + fraction.join("") : "");
}

const localizedDigit = "[0-9۰-۹٠-٩]";

function digitRule(length: number, message: string, extra?: (digits: string) => boolean) {
  const format = new RegExp(`^[0-9]{${length}}$`);
  return {
    maxLength: length,
    pattern: `${localizedDigit}{${length}}`,
    message,
    accepts: (value: string) => {
      const digits = toAsciiDigits(value);
      return format.test(digits) && (!extra || extra(digits));
    },
  };
}

export const inputRules = {
  mobile: {
    ...digitRule(11, "شماره موبایل معتبر وارد کنید.", (digits) => digits.startsWith("09")),
    pattern: `[0۰٠][9۹٩]${localizedDigit}{9}`,
  },
  nationalId: digitRule(10, "کد ملی معتبر وارد کنید.", (digits) => {
    if (new Set(digits).size === 1) return false;
    const rest = [...digits.slice(0, 9)].reduce(
      (sum, digit, index) => sum + Number(digit) * (10 - index),
      0,
    ) % 11;
    return Number(digits[9]) === (rest < 2 ? rest : 11 - rest);
  }),
  postalCode: digitRule(10, "کد پستی معتبر وارد کنید.", (digits) =>
    !/[02]/.test(digits.slice(0, 5)) && digits[4] !== "5" &&
    new Set(digits.slice(0, 4)).size > 1,
  ),
  licenseNumber: digitRule(10, "شماره گواهینامه باید ۱۰ رقم باشد."),
  smartCard: digitRule(7, "شماره هوشمند باید ۷ رقم باشد."),
  smsCode: digitRule(4, "کد چهاررقمی را کامل وارد کنید."),
  authenticatorCode: digitRule(6, "کد شش‌رقمی را کامل وارد کنید."),
};

export type InputRule = keyof typeof inputRules;

const plateFormat = /^(\d{2})\s+(\S+)\s+(\d{3})\s+ایران\s+(\d{2})$/;

export function matchVehiclePlate(value: string) {
  return toAsciiDigits(value.trim()).match(plateFormat);
}
