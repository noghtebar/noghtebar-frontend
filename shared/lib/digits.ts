const persianDigits = "۰۱۲۳۴۵۶۷۸۹";

export function toAsciiDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) - (digit >= "۰" ? 0x06f0 : 0x0660)),
  );
}

export function toPersianDigits(value: string | number) {
  return toAsciiDigits(String(value)).replace(
    /[0-9]/g,
    (digit) => persianDigits[Number(digit)],
  );
}

export function toAsciiDecimal(value: string) {
  return toAsciiDigits(value).replace(/٫/g, ".");
}
