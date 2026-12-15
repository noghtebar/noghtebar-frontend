"use client";

import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { toPersianDigits } from "@/lib/digits";
import { formatJalali, tehranDate } from "@/lib/jalali-date";
import { persianParts, persianToISO } from "./persian-date";

export default function PickupCalendar({ value, onChange }: {
  value: string;
  onChange: (date: string) => void;
}) {
  const today = tehranDate(new Date()).format("YYYY-MM-DD");
  const monthOf = (date: string) => {
    const { year, month } = persianParts(new Date(date + "T12:00:00Z"));
    return { year, month };
  };
  const [open, setOpen] = useState(false);
  const currentMonth = monthOf(today);
  const selectedMonth = value && monthOf(value).year ? monthOf(value) : currentMonth;
  const [view, setView] = useState(selectedMonth);
  const first = persianToISO(view.year, view.month, 1);
  const blanks = (tehranDate(first).day() + 1) % 7;
  const days = view.month <= 6 ? 31 : persianToISO(view.year, view.month, 30) ? 30 : 29;

  function moveMonth(delta: -1 | 1) {
    setView(({ year, month }) => {
      if (month + delta === 0) return { year: year - 1, month: 12 };
      if (month + delta === 13) return { year: year + 1, month: 1 };
      return { year, month: month + delta };
    });
  }

  return (
    <fieldset className="shipment-schedule-options">
      <legend>تاریخ بارگیری *</legend>
      <button type="button" className="secondary-btn pickup-calendar-toggle" aria-expanded={open}
        onClick={() => {
          if (!open) setView(selectedMonth);
          setOpen(!open);
        }}>
        <CalendarClock size={17} aria-hidden />
        {value ? formatJalali(value) : "انتخاب تاریخ"}
      </button>
      {open && (
        <section className="pickup-calendar">
          <div className="pickup-calendar-navigation">
            <button type="button" className="icon-btn" aria-label="ماه قبل"
              disabled={first <= persianToISO(currentMonth.year, currentMonth.month, 1)}
              onClick={() => moveMonth(-1)}><ChevronRight size={17} /></button>
            <strong aria-live="polite">{formatJalali(first, "jMMMM jYYYY")}</strong>
            <button type="button" className="icon-btn" aria-label="ماه بعد"
              onClick={() => moveMonth(1)}><ChevronLeft size={17} /></button>
          </div>
          <div className="pickup-calendar-days">
            {["ش", "ی", "د", "س", "چ", "پ", "ج"].map((day) => <span key={day}>{day}</span>)}
            {Array.from({ length: blanks }, (_, i) => <span key={"blank-" + i} />)}
            {Array.from({ length: days }, (_, i) => {
              const date = persianToISO(view.year, view.month, i + 1);
              return <button type="button" className="secondary-btn" key={date}
                aria-label={formatJalali(date)} aria-pressed={value === date}
                aria-current={date === today ? "date" : undefined} disabled={date < today}
                onClick={() => { onChange(date); setOpen(false); }}>
                {toPersianDigits(i + 1)}
              </button>;
            })}
          </div>
        </section>
      )}
    </fieldset>
  );
}
