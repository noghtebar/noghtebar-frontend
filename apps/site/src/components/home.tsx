"use client";
import {
  LocalizedInput,
  LocalizedTextarea,
} from "@/components/input-normalizer";
import { toPersianDigits } from "@/lib/digits";
import { api, roles, type Role } from "@/lib/api";
import { appHref } from "@/lib/deployment-links";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Layers3,
  Menu,
  PackageCheck,
  PanelsTopLeft,
  Route,
  Search,
  ShieldCheck,
  Truck,
  X,
} from "lucide-react";
import Link from "@/lib/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Badge, Brand, Modal } from "@/components/ui";
import PublicFooter from "./public-footer";
import PublicMobileNav from "./public-mobile-nav";
import SupportPhone from "./support-phone";
import SupportContact from "@/components/support-contact";
const services = [
  {
    icon: Route,
    title: "پیگیری شفاف محموله",
    text: "وضعیت بار و تاریخچه مراحل حمل را در یک صفحه دنبال کنید؛ از تأیید سفارش تا تحویل نهایی.",
  },
  {
    icon: ShieldCheck,
    title: "بازرسی در مبدأ و مقصد",
    text: "چک‌لیست بسته‌بندی، وزن، خودرو و شماره پلمب؛ هر تأیید با نام متصدی و زمان ثبت می‌شود.",
  },
  {
    icon: PackageCheck,
    title: "اسناد در کنار محموله",
    text: "تصاویر، رسید و مدارک حمل را کنار همان سفارش نگه دارید و در زمان لازم دریافت کنید.",
  },
  {
    icon: Truck,
    title: "تأمین و تخصیص ناوگان",
    text: "پیشنهاد رانندگان را بررسی کنید. خودروی متناسب با وزن و نوع بار به مسیر شما تخصیص می‌یابد.",
  },
  {
    icon: Layers3,
    title: "مالی روشن و منظم",
    text: "کرایه توافق‌شده، صورتحساب و مرجع تسویه؛ یک تصویر روشن از حساب هر محموله.",
  },
  {
    icon: PanelsTopLeft,
    title: "چهار نقش، یک مسیر",
    text: "صاحب بار، راننده، اپراتور و متصدی، هر کدام ابزارهای متناسب با کار خود را در اختیار دارند.",
  },
];
const roleNotes: Record<Role, string> = {
  owner: "ثبت، مدیریت و پیگیری محموله‌ها",
  driver: "اعلام آمادگی، پیشنهاد و مدیریت سفر",
  operator: "هماهنگی ناوگان و مرکز عملیات",
  inspector: "بازرسی، پلمب و تأیید سلامت بار",
};

export default function Home({
  journalCount = 0,
  slides = null,
}: {
  journalCount?: number;
  slides?: ReactNode;
}) {
  const [entry, setEntry] = useState(false),
    [menu, setMenu] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tracking, setTracking] = useState<{
      code: string;
      origin: string;
      destination: string;
      status: string;
    } | null>(null),
    [trackError, setTrackError] = useState(""),
    [journalPage, setJournalPage] = useState(0);
  const journalPages = Math.max(1, Math.ceil(journalCount / 3));
  async function contact(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = Object.fromEntries(new FormData(e.currentTarget));
      await api("contact/", "POST", d);
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function track(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTrackError("");
    setTracking(null);
    const d = new FormData(e.currentTarget);
    try {
      setTracking(
        await api(
          "tracking/?code=" + encodeURIComponent(String(d.get("code"))),
        ),
      );
    } catch {
      setTrackError("محموله‌ای با این کد پیدا نشد. کد پیگیری را بررسی کنید.");
    }
  }
  return (
    <div className="public-site mobile-public landing-page">
      <main id="main">
        <section className="hero" id="top">
          <img
            className="hero-image"
            fetchPriority="high"
            width={1920}
            height={1080}
            src="/alamut-road.jpg"
            alt="کامیون در جاده کوهستانی، هنگام سپیده‌دم"
          />
          <div className="hero-shade" />
          <header className="public-header">
            <Brand light />
            <nav
              aria-label="منوی اصلی"
              className={menu ? "public-nav open" : "public-nav"}
            >
              {[
                ["خدمات ما", "#services"],
                ["روش کار", "#approach"],
                ["شبکه حمل", "#network"],
                ["مقالات", "#journal"],
                ["تماس با ما", "#contact"],
              ].map(([t, h]) => (
                <a key={h} href={h} onClick={() => setMenu(false)}>
                  {t}
                </a>
              ))}
              <button
                type="button"
                className="outline-btn landing-sign-in"
                onClick={() => setEntry(true)}
              >
                ورود <ArrowUpLeft size={16} />
              </button>
            </nav>
            <div className="landing-header-actions">
              <button
                type="button"
                className="outline-btn landing-sign-in"
                onClick={() => setEntry(true)}
              >
                ورود <ArrowUpLeft size={16} />
              </button>
              <SupportPhone landing />
              <button
                type="button"
                className="menu-toggle icon-btn"
                aria-label="منو"
                aria-expanded={menu}
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X /> : <Menu />}
              </button>
            </div>
          </header>
          <div className="hero-content">
            <h1>
              مسیر مطمئن،
              <br />
              <em>حمل هوشمند.</em>
            </h1>
            <p className="hero-description">
              ثبت درخواست حمل، تأمین ناوگان و پیگیری بار تا تحویل.
            </p>
            <div className="hero-actions">
              <button className="btn" onClick={() => setEntry(true)}>
                ورود به پنل‌ها
                <ArrowLeft size={18} />
              </button>
              <a href="#services">
                با خدمات ما آشنا شوید <ArrowUpLeft size={17} />
              </a>
            </div>
          </div>
          <div className="hero-foot">
            <a href="#manifesto">
              درباره نقطه بار <ArrowDown size={14} />
            </a>
          </div>
        </section>
        <section className="manifesto section-wrap" id="manifesto">
          <div className="editorial-grid">
            <h2>
              لجستیک زنجیره‌ای
              <br />
              از <em>تصمیم‌های انسانی</em> است.
            </h2>
            <div>
              <p>
                پشت هر پالت، قطعه و محموله، کسی منتظر رسیدنش است. ما از اولین
                گفت‌وگو تا تحویل نهایی، این را از یاد نمی‌بریم.
              </p>
              <p className="muted">
                نقطه بار کنار کسب‌وکارها می‌ایستد تا جابه‌جایی کالا، رابطه‌ای
                باشد که بشود به آن تکیه کرد.
              </p>
              <a className="text-link" href="#approach">
                کمی درباره روش کار ما <ArrowUpLeft size={18} />
              </a>
            </div>
          </div>
        </section>
        <section className="services section-wrap" id="services">
          <div className="section-heading">
            <h2>خدمات حمل‌ونقل</h2>
          </div>
          <div className="service-grid">
            {services.map((s) => (
              <article key={s.title} className="service-card">
                <div className="service-top">
                  <s.icon size={29} strokeWidth={1.3} />
                </div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <div>
                  <a
                    href="#contact"
                    aria-label={"اطلاعات بیشتر درباره " + s.title}
                  >
                    <ArrowUpLeft size={20} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="approach" id="approach">
          <div className="section-wrap approach-grid">
            <div>
              <h2>
                سفر خوب با
                <br />
                <em>یک گفت‌وگوی خوب</em>
                <br />
                شروع می‌شود.
              </h2>
              <p>
                هیچ دو محموله‌ای شبیه هم نیستند. اول گوش می‌دهیم، بعد برنامه‌ای
                می‌چینیم که به بار، آدم‌ها و مقصد بخورد.
              </p>
              <a className="outline-btn" href="#contact">
                تماس با ما
                <ArrowLeft size={18} />
              </a>
            </div>
            <div className="steps">
              {[
                [
                  "اول گوش می‌دهیم.",
                  "چه چیزی جابه‌جا می‌شود و چه چیزی برای شما مهم است؟",
                ],
                [
                  "برنامه روشن می‌چینیم.",
                  "مسیر، خودروی مناسب و تصویری مشترک از مراحل بعدی.",
                ],
                [
                  "تا آخر در جریان می‌مانیم.",
                  "از بارگیری و بازرسی تا تحویل و تأیید شما.",
                ],
              ].map(([t, p], i) => (
                <div key={t}>
                  <span>{toPersianDigits(i + 1).padStart(2, "۰")}</span>
                  <div>
                    <h3>{t}</h3>
                    <p>{p}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="network section-wrap" id="network">
          <div className="editorial-grid">
            <div>
              <h2>
                از هر نقطه،
                <br />
                به <em>نقطه‌ای از ایران.</em>
              </h2>
              <p>
                هر جا که کسب‌وکار شما لازم دارد کالایش برسد، جزئیات شایسته
                توجه‌اند. مسیرها را با همراهی آدم‌ها، دقیق و مرحله‌به‌مرحله
                هماهنگ می‌کنیم.
              </p>
              <a className="text-link" href="#contact">
                بگویید بار کجا باید برود
                <ArrowUpLeft size={18} />
              </a>
            </div>
            <div className="network-photo">
              <img
                src="/alamut-road.jpg"
                alt="راه‌های کوهستانی ایران"
                loading="lazy"
              />
            </div>
          </div>
          <form className="tracking-box" onSubmit={track}>
            <div>
              <h3>پیگیری محموله</h3>
            </div>
            <label>
              <span className="sr-only">کد پیگیری</span>
              <LocalizedInput
                name="code"
                placeholder="AL-XXXXXXXXXX"
                required
                dir="ltr"
                maxLength={20}
              />
            </label>
            <button className="btn" type="submit">
              <Search size={18} /> پیگیری محموله
            </button>
            {trackError && (
              <p className="error full" role="alert">
                {trackError}
              </p>
            )}
            {tracking && (
              <div className="track-result full">
                <b dir="ltr">{toPersianDigits(tracking.code ?? "")}</b>
                <span>
                  {tracking.origin} ← {tracking.destination}
                </span>
                <Badge status={tracking.status} />
              </div>
            )}
          </form>
        </section>
        <section className="journal section-wrap" id="journal">
          <div className="section-heading">
            <h2>
              تازه‌های <em>مقالات.</em>
            </h2>
          </div>
          {journalCount ? (
            <>
              <div className="journal-pages" data-page={journalPage}>
                {slides}
              </div>
              <div className="journal-controls">
                <button
                  type="button"
                  aria-label="نمونه‌های قبلی"
                  disabled={journalPage === 0}
                  onClick={() =>
                    setJournalPage((page) => Math.max(0, page - 1))
                  }
                >
                  <ChevronRight size={18} />
                </button>
                <Link href="/articles">همه مطالب</Link>
                <button
                  type="button"
                  aria-label="نمونه‌های بعدی"
                  disabled={journalPage >= journalPages - 1}
                  onClick={() =>
                    setJournalPage((page) =>
                      Math.min(journalPages - 1, page + 1),
                    )
                  }
                >
                  <ChevronLeft size={18} />
                </button>
              </div>
            </>
          ) : (
            <p className="journal-empty">
              <Link href="/articles">همه مقالات</Link>
            </p>
          )}
        </section>
        <section className="contact-section" id="contact">
          <div className="section-wrap">
            <div className="editorial-grid">
              <div>
                <h2>
                  چه چیزی
                  <br />
                  باید <em>جابه‌جا شود؟</em>
                </h2>
              </div>
              {sent ? (
                <div className="contact-success" role="status">
                  <CheckCircle2 size={50} />
                  <h3>درخواست ثبت شد</h3>
                  <button className="text-link" onClick={() => setSent(false)}>
                    ثبت درخواست دیگر
                  </button>
                </div>
              ) : (
                <form className="contact-form" onSubmit={contact}>
                  <label>
                    نام و نام خانوادگی
                    <LocalizedInput
                      name="name"
                      characters="letters"
                      required
                      maxLength={100}
                      autoComplete="name"
                      placeholder="نام شما"
                    />
                  </label>
                  <label>
                    شماره موبایل
                    <LocalizedInput
                      name="phone"
                      required
                      rule="mobile"
                      dir="ltr"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="09123456789"
                    />
                  </label>
                  <label>
                    چه باری را می‌خواهید حمل کنید؟
                    <LocalizedTextarea
                      name="message"
                      required
                      maxLength={2000}
                      rows={4}
                      placeholder="نوع بار، مبدأ، مقصد و زمان مورد نظر…"
                    />
                  </label>
                  {error && (
                    <p className="error" role="alert">
                      {error}
                    </p>
                  )}
                  <button className="btn" disabled={busy}>
                    ارسال درخواست
                    <ArrowLeft size={18} />
                  </button>
                  <small>بدون تعهد. فقط شروعی خوب.</small>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
      <PublicMobileNav />
      <SupportContact />
      {entry && (
        <Modal title="کدام پنل را می‌خواهید؟" onClose={() => setEntry(false)}>
          <div className="entry-choices">
            {(Object.keys(roles) as Role[]).map((r) => (
              <Link
                key={r}
                href={appHref("/" + (r === "operator" ? "admin" : r) + "/app")}
              >
                <span>
                  <strong>{roles[r]}</strong>
                  <small>{roleNotes[r]}</small>
                </span>
                <ArrowUpLeft size={22} />
              </Link>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
