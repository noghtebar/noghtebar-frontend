"use client";
import { api, panelPaths, roles, type Role, type User } from "@/lib/api";
import { siteHref } from "@/lib/deployment-links";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";
import Link from "@/lib/navigation";
import { useRouter, useSearchParams } from "@/lib/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Brand } from "./ui";

const phoneRoles: Role[] = ["owner", "driver", "inspector"];
const demoPhones: Partial<Record<Role, string>> = {
  owner: "09120000001",
  driver: "09120000002",
  inspector: "09120000004",
};

export default function Auth({
  register = false,
  fixedRole,
  onSignedIn,
}: {
  register?: boolean;
  fixedRole?: Role;
  onSignedIn?: (user: User) => void;
}) {
  const params = useSearchParams(),
    router = useRouter();
  const initial = fixedRole || (params.get("role") as Role);
  const [role, setRole] = useState<Role>(
      Object.keys(roles).includes(initial) &&
        (!register || ["owner", "driver"].includes(initial))
        ? initial
        : "owner",
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [demo, setDemo] = useState(false),
    [demoCode, setDemoCode] = useState(""),
    [sent, setSent] = useState(false),
    [remember, setRemember] = useState(true);
  const phoneLogin = !register && phoneRoles.includes(role);
  useEffect(() => {
    api<{ demo_enabled: boolean }>("auth/csrf/")
      .then((r) => setDemo(r.demo_enabled))
      .catch(() => {});
  }, []);
  useEffect(() => {
    setSent(false);
    setDemoCode("");
    setError("");
  }, [role, register]);
  function enter(user: User) {
    if (onSignedIn) {
      onSignedIn(user);
      return;
    }
    router.push(
      "/" +
        panelPaths[user.role] +
        (user.role === "driver" && !user.driver_market_enabled
          ? "/onboarding"
          : ""),
    );
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const values = Object.fromEntries(new FormData(e.currentTarget));
      const user = await api<User>(
        "auth/" + (register ? "register/" : "login/"),
        "POST",
        register
          ? {
              first_name: values.first_name,
              last_name: values.last_name,
              phone: values.phone,
              role,
            }
          : { ...values, role },
      );
      enter(user);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function phoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const mobile = String(data.get("phone") || "");
    const code = String(data.get("code") || "");
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        const result = await api<{ detail: string; demo_code?: string }>(
          "auth/otp/request/",
          "POST",
          { phone: mobile },
        );
        setSent(true);
        setDemoCode(result.demo_code || "");
        if (!result.demo_code) setError("");
      } else {
        enter(
          await api<User>("auth/otp/verify/", "POST", {
            phone: mobile,
            code,
            remember,
            role,
          }),
        );
      }
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      id="main"
      className={"auth-layout" + (fixedRole || register ? " role-auth" : "")}
      data-role={role}
    >
      <div className="auth-form-side">
        <div className="auth-top">
          <Brand />
          <Link href={siteHref("/")} className="text-link">
            صفحه اصلی <ArrowLeft size={17} />
          </Link>
        </div>
        <div className="auth-box">
          <span className="eyebrow">فضای کار یکپارچه نقطه بار</span>
          <h1>
            {register
              ? role === "driver"
                ? "ثبت‌نام راننده"
                : "شروع یک همکاری تازه"
              : fixedRole
                ? "ورود به برنامهٔ " + roles[fixedRole]
                : "خوش آمدید."}
          </h1>
          <p className="muted">
            {register
              ? "نام، نام خانوادگی و شماره موبایل کافی است. ورود بعدی با کد پیامکی انجام می‌شود."
              : phoneLogin
                ? "شماره موبایل را وارد کنید تا کد پیامکی برایتان ارسال شود."
                : fixedRole
                  ? "برای ادامه، مشخصات حساب خود را وارد کنید."
                  : "برای ادامه، نقش و مشخصات حساب خود را وارد کنید."}
          </p>
          {!fixedRole && (
            <div className="role-tabs" role="group" aria-label="انتخاب نقش">
              {(Object.keys(roles) as Role[])
                .filter((item) => !register || ["owner", "driver"].includes(item))
                .map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={role === item ? "active" : ""}
                    aria-pressed={role === item}
                    onClick={() => setRole(item)}
                  >
                    {roles[item]}
                  </button>
                ))}
            </div>
          )}
          {phoneLogin ? (
            <form onSubmit={(event) => void phoneSubmit(event)}>
              <label>
                {role === "inspector" ? "موبایل متصدی" : "شماره موبایل"}
                <input
                  key={role}
                  name="phone"
                  dir="ltr"
                  required
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09123456789"
                  defaultValue={demo && demoPhones[role] ? demoPhones[role] : ""}
                />
              </label>
              {sent && (
                <label>
                  کد پیامک
                  <input
                    name="code"
                    dir="ltr"
                    required
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="one-time-code"
                  />
                </label>
              )}
              {demoCode && (
                <p className="demo-note">
                  کد آزمایشی: <code>{demoCode}</code>
                </p>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                مرا روی این دستگاه به خاطر بسپار
              </label>
              <button className="btn block" disabled={busy}>
                {sent ? "تأیید و ورود" : "دریافت کد"}
              </button>
            </form>
          ) : (
            <form onSubmit={(event) => void submit(event)}>
              {register && (
                <div className="form-grid">
                  <label>
                    نام
                    <input
                      name="first_name"
                      required
                      maxLength={150}
                      autoComplete="given-name"
                    />
                  </label>
                  <label>
                    نام خانوادگی
                    <input
                      name="last_name"
                      required
                      maxLength={150}
                      autoComplete="family-name"
                    />
                  </label>
                  <label className="full">
                    شماره موبایل
                    <input
                      name="phone"
                      required
                      pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
                      dir="ltr"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="09123456789"
                    />
                  </label>
                </div>
              )}
              {!register && (
                <>
                  <label>
                    نام کاربری
                    <input
                      key={"username" + role}
                      name="username"
                      dir="ltr"
                      required
                      autoComplete="username"
                      placeholder={demo ? role + ".demo" : "نام کاربری"}
                      maxLength={150}
                    />
                  </label>
                  <label>
                    رمز عبور
                    <div className="password-input">
                      <input
                        name="password"
                        type={show ? "text" : "password"}
                        required
                        dir="ltr"
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={show ? "پنهان کردن رمز" : "نمایش رمز"}
                        onClick={() => setShow(!show)}
                      >
                        {show ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                  </label>
                  <label>
                    کد دومرحله‌ای (اگر فعال کرده‌اید)
                    <input
                      name="code"
                      inputMode="numeric"
                      maxLength={6}
                      dir="ltr"
                      autoComplete="one-time-code"
                      pattern="[0-9۰-۹٠-٩]{6}"
                    />
                  </label>
                </>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="btn block" disabled={busy}>
                {busy
                  ? "لطفاً صبر کنید…"
                  : register
                    ? role === "driver"
                      ? "ساخت حساب و تکمیل پرونده"
                      : "ایجاد حساب کاربری"
                    : "ورود به پنل " + roles[role]}
                <ArrowLeft size={18} />
              </button>
            </form>
          )}
          {demo && !register && !phoneLogin && (
            <div className="demo-note">
              <b>محیط آزمایشی با داده‌های نمونه</b>
              <p>
                نام کاربری: <code>{role}.demo</code>
                <br />
                رمز عبور: <code>AlamutDemo!2026</code>
              </p>
            </div>
          )}
          {(!fixedRole || ["owner", "driver"].includes(fixedRole)) && (
            <p className="auth-switch">
              {register ? "قبلاً ثبت‌نام کرده‌اید؟" : "حساب کاربری ندارید؟"}{" "}
              <Link
                href={(register ? "/login" : "/register") + "?role=" + role}
              >
                {register ? "ورود به سامانه" : "ثبت‌نام رایگان"}
              </Link>
            </p>
          )}
          <small className="muted">
            ثبت‌نام به معنی شروع همکاری است. احراز مدارک راننده توسط اپراتور
            انجام می‌شود. <Link href={siteHref("/privacy")}>حریم خصوصی</Link>
          </small>
        </div>
        <small className="auth-bottom">نقطه بار · هر مسیر، یک تعهد است.</small>
      </div>
      <aside className="auth-photo">
        <img src="/alamut-road.jpg" alt="جاده‌ای میان کوهستان" />
        <div className="auth-photo-overlay" />
        <div>
          <ShieldCheck size={42} strokeWidth={1} />
          <h2>
            مسیر مطمئن،
            <br />
            <em>همکاری ماندگار.</em>
          </h2>
          <p>
            از اولین کیلومتر تا تحویل نهایی،
            <br />
            همه جزئیات در کنار شماست.
          </p>
        </div>
      </aside>
    </main>
  );
}
