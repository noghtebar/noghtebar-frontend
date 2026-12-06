"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
export function ServiceStatus() {
  const [state, setState] = useState("در حال بررسی…"),
    [busy, setBusy] = useState(false),
    [time, setTime] = useState("");
  async function check() {
    setBusy(true);
    try {
      const r = await api<{ status: string }>("health/");
      setState(
        r.status === "ok"
          ? "اتصال به سرویس و دیتابیس برقرار است."
          : "سرویس نیاز به بررسی دارد.",
      );
    } catch {
      setState(
        "ارتباط با سرویس برقرار نشد. ممکن است اتصال دستگاه یا سرویس دچار اختلال باشد.",
      );
    } finally {
      setBusy(false);
      setTime(new Date().toLocaleString("fa-IR"));
    }
  }
  useEffect(() => {
    void check();
  }, []);
  return (
    <section className="card info-card">
      <h2>وضعیت فعلی اتصال</h2>
      <p role="status">{state}</p>
      <small>آخرین بررسی: {time || "—"}</small>
      <p>این بررسی لحظه‌ای است؛ تاریخچه تضمین دسترس‌پذیری یا SLA نیست.</p>
      <button
        className="secondary-btn"
        disabled={busy}
        onClick={() => void check()}
      >
        بررسی دوباره
      </button>
    </section>
  );
}
