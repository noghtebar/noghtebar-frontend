import type { Shipment } from "./api";

type Report = NonNullable<Shipment["inspections"]>[number];

export function inspectionStatus(report: Report) {
  const status = report.review_status ??
    (report.passed ? "approved" : report.decision === "stopped" ? "rejected" : "submitted");
  return {
    draft: { label: "پیش‌نویس", next: "متصدی باید گزارش را تکمیل و ارسال کند." },
    submitted: { label: "در انتظار تصمیم اپراتور", next: "اپراتور باید گزارش را بررسی کند." },
    rejected: { label: "نیازمند اصلاح", next: "متصدی باید موارد اعلام‌شده را بررسی کند." },
    approved: { label: "تأیید شده", next: "" },
  }[status];
}
