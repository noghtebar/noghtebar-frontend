import { toPersianDigits } from "@/lib/digits";
import Link from "next/link";
import PublicShell from "@/components/public-shell";
import { ContactForm } from "@/components/public-tools";
import { business, supportPhone } from "@/lib/business";
export const metadata = {
  title: "تماس با ما",
  description: "درخواست همکاری و پرسش خود را برای تیم عملیات نقطه بار ثبت کنید.",
  alternates: { canonical: "/contact" },
};
export default function Page() {
  return (
    <PublicShell>
      <main id="main" className="content-page">
        <section className="content-hero">
          <h1>تماس با ما</h1>
        </section>
        <div className="public-contact-grid">
          <ContactForm />
          <aside className="card info-card">
            <h2>برای محموله موجود</h2>
            <p>
              از مرکز پشتیبانی پنل خود استفاده کنید و کد محموله را بنویسید تا
              سابقه و موضوع در کنار هم قرار بگیرند.
            </p>
            <p>
              <a className="text-link" href={"tel:" + supportPhone} dir="ltr">
                {toPersianDigits(supportPhone ?? "")}
              </a>
            </p>
            {business.operator && <p>بهره‌بردار سامانه، {business.operator}</p>}
            {business.email && (
              <p>
                <a
                  className="text-link"
                  href={"mailto:" + business.email}
                  dir="ltr"
                >
                  {business.email}
                </a>
              </p>
            )}
            <Link className="secondary-btn" href="/apps">
              ورود به پنل‌ها
            </Link>
            <h2>برای همکاری تازه</h2>
            <p>
              نوع بار، مبدأ، مقصد و زمان حمل را بنویسید.
            </p>
          </aside>
        </div>
      </main>
    </PublicShell>
  );
}
