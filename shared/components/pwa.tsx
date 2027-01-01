"use client";
import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";
import { panelApps, type PanelKey } from "@/lib/panels";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
const installPrompts: Partial<Record<PanelKey, InstallEvent>> = {};
export default function PWA({
  panel,
  showInstallation = true,
}: {
  panel: PanelKey;
  showInstallation?: boolean;
}) {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null),
    [installed, setInstalled] = useState(false),
    [online, setOnline] = useState(true),
    [help, setHelp] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [session, setSession] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const app = panelApps[panel];
  useEffect(() => {
    let cancelled = false;
    const standalone = window.matchMedia("(display-mode: standalone)");
    setInstalled(
      standalone.matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
    );
    setOnline(navigator.onLine);
    setPrompt(installPrompts[panel] || null);
    const network = () => setOnline(navigator.onLine),
      onInstall = (e: Event) => {
        if (!showInstallation) return;
        e.preventDefault();
        installPrompts[panel] = e as InstallEvent;
        setPrompt(e as InstallEvent);
      },
      done = () => {
        setInstalled(true);
        delete installPrompts[panel];
        setPrompt(null);
      },
      expired = () => setSession(true);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", done);
    window.addEventListener("alamut:session-expired", expired);
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker
        .register("/pwa/worker?panel=" + panel, {
          scope: "/" + panel + "/",
          updateViaCache: "none",
        })
        .then(async () => {
          const ready = await navigator.serviceWorker.ready;
          if (cancelled) return;
          if (ready.scope.endsWith("/" + panel + "/")) setPrepared(true);
        })
        .catch(() => {
          if (!cancelled)
            setError(
              "آماده‌سازی آفلاین انجام نشد؛ اتصال امن و مجوزهای مرورگر را بررسی کنید.",
            );
        });
    }
    return () => {
      cancelled = true;
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", done);
      window.removeEventListener("alamut:session-expired", expired);
    };
  }, [panel, showInstallation]);
  async function install() {
    if (!prompt) {
      setHelp(!help);
      return;
    }
    setBusy(true);
    try {
      await prompt.prompt();
      await prompt.userChoice;
      delete installPrompts[panel];
      setPrompt(null);
    } catch {
      setError(
        "نصب انجام نشد؛ از منوی مرورگر، نصب برنامه یا افزودن به صفحه اصلی را انتخاب کنید.",
      );
    } finally {
      setBusy(false);
    }
  }
  if ((installed || !showInstallation) && online && !session && !error) return null;
  return (
    <div className="pwa-tools">
      {showInstallation && !installed && (
        <div className="pwa-toolbar">
          <span>برنامه موبایل {app.short}</span>
          {prepared && (
            <small className="pwa-ready" role="status">
              صفحه آفلاین آماده است
            </small>
          )}
          <button
            className="text-link"
            disabled={busy}
            onClick={() => void install()}
          >
            <Download size={16} />
            نصب پنل {app.short}
          </button>
          <button
            className="text-link"
            onClick={() => setHelp(!help)}
          >
            راهنمای نصب
          </button>
        </div>
      )}
      {!online && (
        <p className="connection-banner" role="status">
          <WifiOff size={18} aria-hidden="true" />
          اینترنت قطع است. پیش از تکرار عملیات، وضعیت آن را بررسی کنید.
        </p>
      )}
      {session && (
        <p className="connection-banner" role="alert">
          نشست شما پایان یافته است.{" "}
          <a href={"/" + panel + "/app"}>ورود دوباره به همین پنل</a>
        </p>
      )}
      {showInstallation && help && !installed && (
        <div className="info-note">
          <b>نصب مستقل {app.name}</b>
          <p>
            Android و دسکتاپ: از گزینه «نصب برنامه» در منوی Chrome یا Edge
            استفاده کنید. iPhone و iPad: در Safari، Share و سپس Add to Home
            Screen را بزنید.
          </p>
          <p>
            هر پنل آیکون و حساب مربوط به خودش را دارد. رصد GPS با بسته‌شدن برنامه
            ادامه پیدا نمی‌کند.
          </p>
          {typeof window !== "undefined" && !window.isSecureContext && (
            <p>
              برای نصب و آفلاین در موبایل باید سایت روی دامنه HTTPS باز شود؛
              آدرس محلی رایانه روی گوشی قابل استفاده نیست.
            </p>
          )}
        </div>
      )}
      {error && (
        <p className="info-note" role="status">
          {error}
        </p>
      )}
    </div>
  );
}
