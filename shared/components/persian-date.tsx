"use client";
import { LocalizedInput } from "./input-normalizer";
import { tehranDate } from "../lib/jalali-date";
import moment from "moment-jalaali";
import { useEffect, useId, useState } from "react";
export function persianParts(date: Date) {
  const value = tehranDate(date);
  if (!value.isValid()) return { year: 0, month: 0, day: 0 };
  return { year: value.jYear(), month: value.jMonth() + 1, day: value.jDate() };
}
export function persianToISO(year: number, month: number, day: number) {
  if (!year || !month || !day) return "";
  const input = year + "/" + month + "/" + day;
  const value = moment.utc(input, "jYYYY/jM/jD", true);
  return value.isValid() && value.format("jYYYY/jM/jD") === input
    ? value.format("YYYY-MM-DD")
    : "";
}
const months = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];
export default function PersianDate({
  name,
  label,
  value,
  required,
  onChange,
  includeTime = false,
}: {
  name: string;
  label: string;
  value?: string | number;
  required?: boolean;
  onChange?: (value: string) => void;
  includeTime?: boolean;
}) {
  const [initialDate, initialTime = ""] = String(value ?? "").split("T");
  const now = persianParts(new Date()),
    parsed = initialDate
      ? persianParts(new Date(initialDate + "T12:00:00Z"))
      : null;
  const [year, setYear] = useState(parsed?.year || 0),
    [month, setMonth] = useState(parsed?.month || 0),
    [day, setDay] = useState(parsed?.day || 0);
  const [time, setTime] = useState(initialTime.slice(0, 5));
  const id = useId();
  const iso = persianToISO(year, month, day);
  const days =
    month <= 6 ? 31 : month < 12 ? 30 : persianToISO(year, 12, 30) ? 30 : 29;
  useEffect(() => {
    if (day > days) setDay(0);
  }, [days, day]);
  function choose(next: { year?: number; month?: number; day?: number }) {
    const nextYear = next.year ?? year;
    const nextMonth = next.month ?? month;
    const nextDay = next.day ?? day;
    if (next.year !== undefined) setYear(next.year);
    if (next.month !== undefined) setMonth(next.month);
    if (next.day !== undefined) setDay(next.day);
    const iso = persianToISO(nextYear, nextMonth, nextDay);
    if (iso) onChange?.(iso);
  }
  const min = name === "birth_date" ? now.year - 100 : now.year - 1,
    max = name === "birth_date" ? now.year - 18 : now.year + 20,
    years = Array.from({ length: max - min + 1 }, (_, i) => max - i);
  return (
    <fieldset className="persian-date">
      <legend>
        {label.replace(" (میلادی)", "")} {required ? "*" : ""}
      </legend>
      <div>
        <select
          aria-label={label + " روز"}
          value={day > 0 && day <= days ? day : ""}
          required={required}
          onChange={(e) => choose({ day: Number(e.target.value) })}
        >
          <option value="" hidden={required} disabled={required}>روز</option>
          {Array.from({ length: days }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {(i + 1).toLocaleString("fa-IR")}
            </option>
          ))}
        </select>
        <select
          aria-label={label + " ماه"}
          value={month || ""}
          required={required}
          onChange={(e) => choose({ month: Number(e.target.value) })}
        >
          <option value="" hidden={required} disabled={required}>ماه</option>
          {months.map((m, i) => (
            <option value={i + 1} key={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          aria-label={label + " سال"}
          value={years.includes(year) ? year : ""}
          required={required}
          onChange={(e) => choose({ year: Number(e.target.value) })}
        >
          <option value="" hidden={required} disabled={required}>سال</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y.toLocaleString("fa-IR", { useGrouping: false })}
            </option>
          ))}
        </select>
      </div>
      {includeTime && (
        <label>
          ساعت
          <LocalizedInput
            dir="ltr"
            characters="time"
            value={time}
            onValueChange={setTime}
            placeholder="۱۴:۳۰"
            pattern="(?:[۰۱][۰-۹]|۲[۰-۳]):[۰-۵][۰-۹]"
            maxLength={5}
            required={required || Boolean(iso)}
          />
        </label>
      )}
      <input
        type="hidden"
        name={name}
        value={includeTime ? (iso && time ? iso + "T" + time : "") : iso}
      />
      <small>تقویم شمسی · ذخیره استاندارد تاریخ در سامانه</small>
    </fieldset>
  );
}
