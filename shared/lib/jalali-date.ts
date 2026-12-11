import moment from "moment-jalaali";
import { toPersianDigits } from "./digits";

moment.loadPersian({ dialect: "persian-modern", usePersianDigits: false });

const tehranClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

export function tehranDate(value: string | Date) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return moment.utc(value, "YYYY-MM-DD", true);
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return moment.invalid();
  const parts = Object.fromEntries(
    tehranClock.formatToParts(date).map(({ type, value }) => [type, Number(value)]),
  );
  return moment.utc([parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second]);
}

export function formatJalali(
  value?: string | Date | null,
  pattern = "jYYYY/jMM/jDD",
) {
  if (!value) return "—";
  const date = tehranDate(value);
  return date.isValid() ? toPersianDigits(date.format(pattern)) : "—";
}

export const jalaliDateTime = (value?: string | null) =>
  formatJalali(value, "jYYYY/jMM/jDD، HH:mm");
