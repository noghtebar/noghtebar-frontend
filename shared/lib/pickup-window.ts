import { toAsciiDigits, toPersianDigits } from "./digits";
import { tehranDate } from "./jalali-date";

export function pickupWindowExpired(day: string, window: string, now: Date) {
  if (!day) return false;
  const local = tehranDate(now);
  const today = local.format("YYYY-MM-DD");
  const endHour = Number(window.split("-")[1]);
  return day < today || (day === today && endHour <= local.hour());
}

export function formatPickupWindows(value: string | readonly string[] | null | undefined) {
  const windows = typeof value === "string" ? value.split(/[,،]/) : value ?? [];
  const ranges: { start: number; end: number }[] = [];
  const other: string[] = [];
  for (const window of new Set(windows.map(item => item.trim()).filter(Boolean))) {
    const match = /^(?:از ساعت\s+)?(\d{1,2})\s*(?:-|تا)\s*(\d{1,2})$/.exec(toAsciiDigits(window));
    if (match && +match[1] < +match[2] && +match[2] <= 24) {
      ranges.push({ start: +match[1], end: +match[2] });
    } else {
      other.push(toPersianDigits(window));
    }
  }
  ranges.sort((left, right) => left.start - right.start);
  const merged: typeof ranges = [];
  for (const range of ranges) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push(range);
    }
  }
  return [
    ...merged.map(({ start, end }) => toPersianDigits(start + " تا " + end)),
    ...other,
  ].join("، ");
}
