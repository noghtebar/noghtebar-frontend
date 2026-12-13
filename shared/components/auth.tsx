"use client";
import { toAsciiDigits, toPersianDigits } from "@/lib/digits";
import { LocalizedInput } from "@/components/input-normalizer";
import {
  api,
  ApiError,
  panelPaths,
  roles,
  type Role,
  type User,
} from "@/lib/api";
import { siteHref } from "@/lib/deployment-links";
import { ArrowLeft } from "lucide-react";
import Link from "@/lib/navigation";
import { useRouter, useSearchParams } from "@/lib/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Brand } from "./ui";
import SupportContact from "./support-contact";
import { usePanelTheme } from "./theme-toggle";

function countdown(seconds: number) {
  return toPersianDigits(
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"),
  );
}
const demoPhones: Partial<Record<Role, string>> = {
  owner: "09120000001",
  driver: "09120000002",
  operator: "09120000003",
  inspector: "09120000004",
};

function submitCompleteCode(form: HTMLFormElement) {
  const code = form.querySelector<HTMLInputElement>('input[name="code"]');
  if (!code || code.disabled || !/^[0-9]{4}$/.test(toAsciiDigits(code.value))) return;
  const mfa = form.querySelector<HTMLInputElement>('input[name="mfa"]');
  // An account with MFA would lose its SMS code if submitted without the second factor.
  if (mfa && !/^[0-9]{6}$/.test(toAsciiDigits(mfa.value))) return;
  if (form.checkValidity()) form.requestSubmit();
}

export default function Auth({
  fixedRole,
  onSignedIn,
}: {
  fixedRole?: Role;
  onSignedIn?: (user: User) => void;
}) {
  usePanelTheme();
  const params = useSearchParams(),
    router = useRouter();
  const submitting = useRef(false);
  const initial = fixedRole || (params.get("role") as Role);
  const [role, setRole] = useState<Role>(
      Object.hasOwn(roles, initial) ? initial : "owner",
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [demo, setDemo] = useState(false),
    [localLoginCodes, setLocalLoginCodes] = useState(false),
    [demoCode, setDemoCode] = useState(""),
    [sent, setSent] = useState(false),
    [phone, setPhone] = useState(""),
    [expiresAt, setExpiresAt] = useState(0),
    [retryAt, setRetryAt] = useState(0),
    [now, setNow] = useState(0),
    [remember, setRemember] = useState(true);
  const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const retryIn = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const countingDown = remaining > 0 || retryIn > 0;
  const staffPhoneLogin = role === "inspector" || role === "operator";
  const requiresPassword = role === "operator" && !localLoginCodes;
  const rememberDevice = (
    <label className="check-line">
      <input
        type="checkbox"
        checked={remember}
        disabled={busy}
        onChange={(event) => setRemember(event.target.checked)}
      />
      منو در این دستگاه به خاطر بسپار
    </label>
  );
  useEffect(() => {
    api<{ demo_enabled: boolean; local_login_codes: boolean }>("auth/csrf/")
      .then((r) => {
        setDemo(r.demo_enabled);
        setLocalLoginCodes(r.local_login_codes);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    setSent(false);
    setPhone("");
    setDemoCode("");
    setError("");
    setExpiresAt(0);
    setRetryAt(0);
  }, [role]);
  useEffect(() => {
    if (!countingDown) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [countingDown]);

  function enter(user: User) {
    if (onSignedIn) {
      onSignedIn(user);
      return;
    }
    router.replace("/" + panelPaths[user.role] + "/app");
  }
  function showPhoneError(reason: unknown) {
    setError((reason as Error).message);
    if (!(reason instanceof ApiError)) return;
    if (reason.retryAfter) {
      const time = Date.now();
      setNow(time);
      setRetryAt(time + reason.retryAfter * 1000);
    }
    if (reason.code === "otp_locked" || reason.code === "otp_expired") {
      setExpiresAt(0);
      setDemoCode("");
    }
  }
  async function sendCode(mobile: string) {
    if (submitting.current || retryIn) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ expires_in: number; demo_code?: string }>(
        "auth/otp/request/",
        "POST",
        { phone: mobile, role },
      );
      const time = Date.now();
      setPhone(mobile);
      setNow(time);
      setExpiresAt(time + result.expires_in * 1000);
      setRetryAt(0);
      setSent(true);
      setDemoCode(result.demo_code || "");
    } catch (reason) {
      showPhoneError(reason);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function phoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!sent) {
      await sendCode(String(data.get("phone") || ""));
      return;
    }
    const code = toAsciiDigits(String(data.get("code") || ""));
    if (submitting.current || Date.now() >= expiresAt || retryIn || !/^[0-9]{4}$/.test(code)) {
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      enter(
        await api<User>("auth/otp/verify/", "POST", {
          phone,
          code,
          password: requiresPassword
            ? String(data.get("password") || "")
            : undefined,
          mfa: toAsciiDigits(String(data.get("mfa") || "")),
          remember,
          role,
        }),
      );
    } catch (reason) {
      showPhoneError(reason);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <main
      id="main"
      className={"auth-layout" + (fixedRole ? " role-auth" : "")}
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
          <h1>
            {sent
              ? localLoginCodes
                ? "تأیید کد ورود"
                : "تأیید کد پیامکی"
              : fixedRole
                ? "ورود به برنامهٔ " + roles[fixedRole]
                : "ورود به نقطه بار"}
          </h1>
          {sent && (
            <p className="muted">
              شماره موبایل <bdi dir="ltr">{toPersianDigits(phone)}</bdi>
            </p>
          )}
          {!fixedRole && (
            <div className="role-tabs" role="group" aria-label="انتخاب نقش">
              {(Object.keys(roles) as Role[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={role === item ? "active" : ""}
                  aria-pressed={role === item}
                  disabled={busy}
                  onClick={() => setRole(item)}
                >
                  {roles[item]}
                </button>
              ))}
            </div>
          )}
          <form
            className="auth-phone-form"
            onInput={(event) => {
              if (!sent || submitting.current) return;
              const target = event.target;
              if (
                target instanceof HTMLInputElement &&
                ["code", "password", "mfa"].includes(target.name)
              ) {
                submitCompleteCode(event.currentTarget);
              }
            }}
            onSubmit={(event) => void phoneSubmit(event)}
          >
            {sent ? (
              <label key={expiresAt}>
                {localLoginCodes ? "کد ورود" : "کد پیامک"}
                <LocalizedInput
                  name="code"
                  dir="ltr"
                  required
                  inputMode="numeric"
                  maxLength={4}
                  pattern="[0-9۰-۹٠-٩]{4}"
                  autoFocus
                  autoComplete="one-time-code"
                  disabled={busy || !remaining || Boolean(retryIn)}
                />
              </label>
            ) : (
              <label key={role}>
                {role === "inspector" ? "موبایل متصدی" : "شماره موبایل"}
                <LocalizedInput
                  name="phone"
                  dir="ltr"
                  required
                  inputMode="tel"
                  pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
                  maxLength={11}
                  autoComplete="tel"
                  placeholder="09123456789"
                  defaultValue={
                    phone || (demo || (localLoginCodes && staffPhoneLogin) ? demoPhones[role] : "")
                  }
                />
              </label>
            )}
            {!sent && localLoginCodes && staffPhoneLogin && (
              <p className="muted">
                شمارهٔ نمونهٔ این پنل <bdi dir="ltr">{toPersianDigits(demoPhones[role] || "")}</bdi>.
              </p>
            )}
            {sent && requiresPassword && (
              <label>
                رمز عبور
                <input
                  name="password"
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  required
                />
              </label>
            )}
            {sent && staffPhoneLogin && (
              <label>
                کد دومرحله‌ای (اگر فعال کرده‌اید)
                <LocalizedInput
                  name="mfa"
                  inputMode="numeric"
                  maxLength={6}
                  dir="ltr"
                  pattern="[0-9۰-۹٠-٩]{6}"
                />
              </label>
            )}
            {retryIn > 0 ? (
              <p className="muted">
                زمان تا تلاش دوباره <bdi dir="ltr">{countdown(retryIn)}</bdi>
              </p>
            ) : (
              sent && (
                <p className="muted">
                  {remaining ? (
                    <>
                      اعتبار کد <bdi dir="ltr">{countdown(remaining)}</bdi>
                    </>
                  ) : (
                    "اعتبار کد تمام شده است."
                  )}
                </p>
              )
            )}
            {!sent && rememberDevice}
            {demoCode && remaining > 0 && (
              <p className="demo-note">
                کد ورود توسعه <code>{toPersianDigits(demoCode)}</code>
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button
              className="btn block"
              disabled={busy || Boolean(retryIn) || (sent && !remaining)}
            >
              {sent ? "تأیید و ورود" : "دریافت کد"}
            </button>
            <div className="auth-form-links">
              {sent && (
                <button
                  type="button"
                  className="text-link"
                  disabled={busy || Boolean(remaining || retryIn)}
                  onClick={() => void sendCode(phone)}
                >
                  ارسال دوبارهٔ کد
                </button>
              )}
              {sent && (
                <button
                  type="button"
                  className="text-link"
                  disabled={busy}
                  onClick={() => {
                    setSent(false);
                    setDemoCode("");
                    setError("");
                    setExpiresAt(0);
                    setRetryAt(0);
                  }}
                >
                  تغییر شماره
                </button>
              )}
              <Link className="text-link" href={siteHref("/privacy")}>
                حریم خصوصی
              </Link>
            </div>
          </form>
        </div>
      </div>
      <aside className="auth-photo">
        <img src="/alamut-road.jpg" alt="جاده‌ای میان کوهستان" />
        <div className="auth-photo-overlay" />
      </aside>
      <SupportContact />
    </main>
  );
}
