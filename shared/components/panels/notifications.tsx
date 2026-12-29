"use client";
import { jalaliDateTime } from "@/lib/jalali-date";
import Alert from "@mui/material/Alert";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import Popover from "@mui/material/Popover";
import Typography from "@mui/material/Typography";
import { ago, api, type Page } from "@/lib/api";
import { usePortalRefresh } from "@/lib/realtime";
import PushPreferences from "./push-preferences";
import { toPersianDigits } from "@/lib/digits";
import type { Mutate, Notice } from "@/lib/workspace-types";
import { ArrowLeft, Bell, Check } from "lucide-react";
import Link, { useRouter } from "@/lib/navigation";
import { useId, useState, type ReactNode } from "react";
import { Empty } from "../ui";
import { useUnreadCount } from "../notification-provider";

export function NotificationBell({
  base,
  latestNoticeId,
  onReadAll,
}: {
  base: string;
  latestNoticeId?: number;
  onReadAll: () => Promise<void>;
}) {
  const count = useUnreadCount();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [listError, setListError] = useState("");
  const [readError, setReadError] = useState("");
  const [marking, setMarking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const panelId = useId();

  usePortalRefresh(Boolean(anchor), (event) => event.type === "notifications.changed", async (signal) => {
    try {
      const page = await api<Page<Notice>>("notifications/?page=1&unread=1", "GET", undefined, signal);
      if (!signal.aborted) {
        setItems(page.results.filter((notice) => !notice.read).slice(0, 5));
        setListError("");
      }
    } catch (reason) {
      if (!signal.aborted) setListError((reason as Error).message);
    }
  }, String(attempt));

  async function readAll() {
    setReadError("");
    setMarking(true);
    try {
      await onReadAll();
      setItems([]);
      setAttempt((current) => current + 1);
    } catch (reason) {
      setReadError((reason as Error).message);
    } finally {
      setMarking(false);
    }
  }

  return (
    <>
      <IconButton
        className="notification-btn"
        color="inherit"
        aria-label={count ? `اعلان‌ها، ${toPersianDigits(count)} خوانده‌نشده` : "اعلان‌ها"}
        aria-expanded={Boolean(anchor)}
        aria-haspopup="dialog"
        aria-controls={anchor ? panelId : undefined}
        onClick={(event) => {
          setItems(null);
          setListError("");
          setReadError("");
          setAnchor(event.currentTarget);
        }}
      >
        <Badge
          color="primary"
          invisible={!count}
          badgeContent={toPersianDigits(count > 99 ? "99+" : count)}
        >
          <Bell
            key={latestNoticeId}
            size={20}
            aria-hidden="true"
            className={count ? "notification-bell-ringing" : undefined}
          />
        </Badge>
      </IconButton>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: {
            id: panelId,
            className: "notifications-paper",
            role: "dialog",
            "aria-label": "اعلان‌های اخیر",
            dir: "rtl",
          },
        }}
      >
        <Box sx={{ display: "grid", gap: 1, p: 1.5 }}>
          <Typography component="h2" variant="subtitle1">
            اعلان‌های اخیر
          </Typography>
          {listError ? (
            <Alert severity="error">
              {listError}
              <Button
                size="small"
                onClick={() => {
                  setListError("");
                  setItems(null);
                  setAttempt((current) => current + 1);
                }}
              >
                تلاش مجدد
              </Button>
            </Alert>
          ) : items === null ? (
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1 }}
              role="status"
            >
              <CircularProgress size={16} aria-hidden />
              در حال دریافت اعلان‌ها…
            </Box>
          ) : items.length === 0 ? (
            <Typography variant="body2">
              اعلان خوانده‌نشده‌ای ندارید.
            </Typography>
          ) : (
            <List disablePadding aria-label="فهرست اعلان‌های اخیر">
              {items.map((item) => (
                <ListItem
                  key={item.id}
                  className={item.read ? undefined : "unread"}
                  disableGutters
                  sx={{ display: "grid", gap: 0.5, px: 1, borderRadius: 1 }}
                >
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: item.read ? 400 : 700 }}
                  >
                    {item.title}
                  </Typography>
                  {item.body && (
                    <Typography variant="caption">{item.body}</Typography>
                  )}
                </ListItem>
              ))}
            </List>
          )}
          {readError && <Alert severity="error">{readError}</Alert>}
          <Button
            variant="outlined"
            size="small"
            disabled={!count || marking || (items === null && !listError)}
            onClick={() => void readAll()}
          >
            {marking ? "در حال ثبت…" : "علامت‌گذاری همه به‌عنوان خوانده‌شده"}
          </Button>
          <Link
            className="text-link"
            href={base + "/notifications"}
            onClick={() => setAnchor(null)}
          >
            همه اعلان‌ها
            <ArrowLeft size={15} />
          </Link>
        </Box>
      </Popover>
    </>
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
  const router = useRouter();
  const [detail, setDetail] = useState<Notice | null>(null);
  const detailTitle = useId();
  const detailBody = useId();

  function readNotice(notice: Notice) {
    return mutate("notifications/" + notice.id + "/read/", {}, "");
  }

  return (
    <>
      <div className="section-actions">
        <button
          className="secondary-btn"
          disabled={busy}
          onClick={() => mutate("notifications/read_all/", {})}
        >
          <Check size={17} />
          همه را خواندم
        </button>
      </div>
      <PushPreferences />
      <section className="card notification-list" aria-label="فهرست اعلان‌ها">
        {notices.results.length ? (
          notices.results.map((n) => {
            const href = n.shipment ? base + "/shipments/" + n.shipment : null;
            const needsAcknowledgement = n.acknowledge_by && !n.acknowledged_at;
            const isOffer = n.kind === "offer" && n.shipment;
            const viewLabel = "مشاهدهٔ " + n.title;
            const viewContent = (
              <>
                مشاهده <ArrowLeft size={15} aria-hidden="true" />
              </>
            );
            return (
              <article
                className={"notice notice-card" + (n.read ? "" : " unread")}
                key={n.id}
              >
                <span className="notice-icon" aria-hidden="true">
                  <Bell size={20} />
                </span>
                <div className="notice-content">
                  <b>{n.title}</b>
                  {n.body && <p>{n.body}</p>}
                  <small>{ago(n.created_at)}</small>
                  {n.read && <p>خوانده‌شده</p>}
                  {n.acknowledged_at ? (
                    <p>دریافت تأیید شد.</p>
                  ) : (
                    n.acknowledge_by && (
                      <p>مهلت تأیید: {jalaliDateTime(n.acknowledge_by)}</p>
                    )
                  )}
                </div>
                {href ? (
                  <Link
                    className="text-link notice-open"
                    href={href}
                    aria-label={viewLabel}
                    onClick={(event) => {
                      if (
                        n.read ||
                        event.defaultPrevented ||
                        event.button !== 0 ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.altKey
                      ) return;

                      event.preventDefault();
                      void readNotice(n).then(() => router.push(href));
                    }}
                  >
                    {viewContent}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="text-link notice-open"
                    aria-label={viewLabel}
                    aria-haspopup="dialog"
                    onClick={() => {
                      setDetail(n);
                      if (!n.read) void readNotice(n);
                    }}
                  >
                    {viewContent}
                  </button>
                )}
                {(!n.read || needsAcknowledgement || isOffer) && (
                  <div className="notice-actions">
                    {!n.read && (
                      <button
                        className="secondary-btn"
                        disabled={busy}
                        onClick={() => void readNotice(n)}
                      >
                        خواندم
                      </button>
                    )}
                    {needsAcknowledgement && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          void mutate(
                            `notifications/${n.id}/acknowledge/`,
                            {},
                            "دریافت تأیید شد.",
                          )
                        }
                      >
                        دریافت شد
                      </button>
                    )}
                    {isOffer && (
                      <>
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            void mutate(
                              "shipments/" + n.shipment + "/accept/",
                              {},
                            )
                          }
                        >
                          قبول بار
                        </button>
                        <button
                          className="danger-btn"
                          disabled={busy}
                          onClick={() =>
                            void mutate(
                              "shipments/" + n.shipment + "/decline/",
                              {},
                            )
                          }
                        >
                          رد پیشنهاد
                        </button>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })
        ) : (
          <Empty
            title="همه‌چیز آرام است"
            text="اعلان‌های جدید در این صفحه نمایش داده می‌شوند."
          />
        )}
        {pager(notices.count)}
      </section>
      <Dialog
        open={detail !== null}
        onClose={() => setDetail(null)}
        aria-labelledby={detailTitle}
        aria-describedby={detailBody}
        slotProps={{ paper: { dir: "rtl" } }}
      >
        <DialogTitle id={detailTitle}>{detail?.title}</DialogTitle>
        <DialogContent id={detailBody}>
          {detail?.body && (
            <Typography sx={{ mb: 1, whiteSpace: "pre-wrap" }}>
              {detail.body}
            </Typography>
          )}
          {detail && (
            <Typography variant="caption">
              {jalaliDateTime(detail.created_at)}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetail(null)}>بستن</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
