const small = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه", "ده",
  "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"];
const tens = ["", "", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"];
const hundreds = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"];
const scales = ["", "هزار", "میلیون", "میلیارد", "تریلیون", "کوادریلیون"];

export function persianAmount(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) return "";
  if (!amount) return "صفر";
  const groups = [];
  for (let scale = 0; amount; scale++, amount = Math.floor(amount / 1000)) {
    const chunk = amount % 1000;
    if (!chunk) continue;
    const rest = chunk % 100;
    const parts = [hundreds[Math.floor(chunk / 100)]];
    if (rest < 20) parts.push(small[rest]);
    else parts.push(tens[Math.floor(rest / 10)], small[rest % 10]);
    groups.unshift([parts.filter(Boolean).join(" و "), scales[scale]].filter(Boolean).join(" "));
  }
  return groups.join(" و ");
}
