import { number } from "./api";

export function routeDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [
    hours ? number(hours) + " ساعت" : "",
    remainder || !hours ? number(remainder) + " دقیقه" : "",
  ].filter(Boolean).join(" و ");
}
