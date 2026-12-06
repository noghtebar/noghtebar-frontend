"use client";
import Badge from "@mui/material/Badge";
import PushPreferences from "./push-preferences";
import { usePortalRefresh } from "@/lib/realtime";
import { ago, api, type Page } from "@/lib/api";
import type { Mutate, Notice } from "@/lib/workspace-types";
import { ArrowLeft, Bell, Check } from "lucide-react";
import Link from "@/lib/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Empty } from "../ui";

export function NotificationBell({
  base,
  count,
}: {
  base: string;
  count: number;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("mousedown", close);
    };
  }, [open]);
  usePortalRefresh(open, (event) => event.type === "notifications.changed", async () => {
    try {
      const page = await api<Page<Notice>>("notifications/?page=1");
      setItems(page.results.slice(0, 5));
      setError("");
    } catch (reason) {
      setError((reason as Error).message);
    }
  });
  return (
    <div className="notice-menu" ref={box}>
      <button
        type="button"
        className="icon-btn notification-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={count ? `اعلان‌ها، ${count.toLocaleString("fa-IR")} خوانده‌نشده` : "اعلان‌ها"}
        onClick={() => setOpen((value) => !value)}
      >
        <Badge invisible={!count} badgeContent={count > 99 ? "۹۹+" : count.toLocaleString("fa-IR")}
          sx={{"& .MuiBadge-badge": {backgroundColor:"var(--teal-dark)", color:"white", fontFamily:"inherit"}}}>
          <Bell size={20} />
        </Badge>
      </button>
      {open && (
        <div className="notice-popover" role="dialog" aria-label="اعلان‌های اخیر">
          {error ? (
            <p className="error">{error}</p>
          ) : items === null ? (
            <p className="muted">در حال دریافت اعلان‌ها…</p>
          ) : items.length === 0 ? (
            <p className="muted">اعلانی ثبت نشده است.</p>
          ) : (
            items.map((item) => (
              <p key={item.id} className={item.read ? "" : "unread"}>
                <b>{item.title}</b>
                {item.body && <small>{item.body}</small>}
              </p>
            ))
          )}
          <Link href={base + "/notifications"} onClick={() => setOpen(false)}>
            همه اعلان‌ها
            <ArrowLeft size={15} />
          </Link>
        </div>
      )}
    </div>
  );
}
export default function Notifications({
  notices,
  busy,
  mutate,
  base,
  pager,
}: {
  notices: Page<Notice>;
  busy: boolean;
  mutate: Mutate;
  base: string;
  pager: (count: number) => ReactNode;
}) {
  const marked = useRef(false);
  useEffect(() => {
    if (marked.current || !notices.results.some((item) => !item.read)) return;
    marked.current = true;
    void mutate("notifications/read_all/", {}, "");
  }, [notices]);
  return (
    <>
      <PushPreferences />
      <div className="page-heading">
        <div>
          <h1>اعلان‌های شما</h1>
          <p>خبرهای مرتبط با محموله‌ها و مراحل حمل</p>
        </div>
        <button
          className="secondary-btn"
          disabled={busy}
          onClick={() => mutate("notifications/read_all/", {})}
        >
          <Check size={17} />
          همه را خواندم
        </button>
      </div>
      <section className="card">
        {notices.results.length ? (
          notices.results.map((n) => (
            <div className={"notice " + (!n.read ? "unread" : "")} key={n.id}>
              <span className="notice-icon">
                <Bell size={20} />
              </span>
              <div>
                <b>{n.title}</b>
                {n.body && <p>{n.body}</p>}
                <small>{ago(n.created_at)}</small>
                {n.acknowledged_at ? (
                  <p>دریافت تأیید شد.</p>
                ) : n.acknowledge_by && (
                  <p>مهلت تأیید: {new Date(n.acknowledge_by).toLocaleString("fa-IR")}</p>
                )}
              </div>
              <div className="wizard-actions">
                {!n.read && (
                  <button
                    className="secondary-btn"
                    disabled={busy}
                    onClick={() => void mutate("notifications/" + n.id + "/read/", {})}
                  >
                    خواندم
                  </button>
                )}
                {!!n.acknowledge_by && !n.acknowledged_at && (
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => void mutate("notifications/" + n.id + "/acknowledge/", {}, "دریافت تأیید شد.")}
                  >
                    دریافت شد
                  </button>
                )}
                {n.kind === "offer" && n.shipment && (
                  <>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        void mutate("shipments/" + n.shipment + "/accept/", {})
                      }
                    >
                      قبول بار
                    </button>
                    <button
                      className="danger-btn"
                      disabled={busy}
                      onClick={() =>
                        void mutate("shipments/" + n.shipment + "/decline/", {})
                      }
                    >
                      رد پیشنهاد
                    </button>
                  </>
                )}
                {n.shipment && (
                  <Link
                    className="text-link"
                    href={base + "/shipments/" + n.shipment}
                  >
                    مشاهده
                    <ArrowLeft size={15} />
                  </Link>
                )}
              </div>
            </div>
          ))
        ) : (
          <Empty
            title="همه‌چیز آرام است"
            text="اعلان‌های جدید در این صفحه نمایش داده می‌شوند."
          />
        )}
        {pager(notices.count)}
      </section>
    </>
  );
}
