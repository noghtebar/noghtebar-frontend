import { toPersianDigits } from "./digits";

const scales = ["", "هزار", "میلیون", "میلیارد", "تریلیون", "کوادریلیون"];

export function persianAmount(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) return "";
  if (amount === 0) return toPersianDigits(0);

  const groups: string[] = [];
  for (let scale = 0; amount; scale++, amount = Math.floor(amount / 1000)) {
    const chunk = amount % 1000;
    if (chunk === 0) continue;

    const digits = toPersianDigits(chunk);
    const unit = scales[scale];
    groups.unshift(unit ? `${digits} ${unit}` : digits);
  }
  return groups.join(" و ");
}
