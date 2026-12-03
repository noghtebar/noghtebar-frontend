import Link from "next/link";
import PublicShell from "@/components/public-shell";
import { FAQ } from "@/components/public-tools";
export const metadata = {
  title: "پرسش‌های متداول",
  description:
    "پاسخ پرسش‌های ثبت بار، مدارک، بازرسی، نصب برنامه و پیگیری در نقطه بار.",
  alternates: { canonical: "/faq" },
};
export default function Page() {
  return (
    <PublicShell>
      <main id="main" className="content-page">
        <section className="content-hero">
          <h1>پرسش‌های متداول</h1>
        </section>
        <div className="public-tool-wrap">
          <FAQ />
        </div>
      </main>
    </PublicShell>
  );
}
