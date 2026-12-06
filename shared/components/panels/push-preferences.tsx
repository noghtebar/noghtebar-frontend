"use client";

import { api } from "@/lib/api";
import { useEffect, useState } from "react";

export default function PushPreferences() {
  const [key, setKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return;
    let active = true;
    void api<{ public_key: string; registered: boolean }>("push/subscriptions/").then(async (config) => {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (active) {
        setKey(config.public_key);
        setEnabled(config.registered && !!subscription);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function toggle() {
    setBusy(true);
    setStatus("");
    try {
      if (enabled) {
        await api("push/subscriptions/", "DELETE");
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        await subscription?.unsubscribe();
        setEnabled(false);
        return;
      }
      if (await Notification.requestPermission() !== "granted") {
        setStatus("مجوز اعلان دستگاه داده نشد.");
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) {
        setStatus("پنل را دوباره باز کنید و پس از فعال‌شدن برنامه دوباره تلاش کنید.");
        return;
      }
      const subscription = await registration.pushManager.getSubscription() ??
        await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const data = subscription.toJSON();
      await api("push/subscriptions/", "POST", { endpoint: data.endpoint, ...data.keys });
      setEnabled(true);
    } catch {
      setStatus("تنظیم اعلان دستگاه انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  if (!key && !enabled) return null;
  return (
    <div>
      <button className="secondary-btn" type="button" disabled={busy} onClick={() => void toggle()}>
        {enabled ? "غیرفعال‌کردن اعلان دستگاه" : "فعال‌کردن اعلان دستگاه"}
      </button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
