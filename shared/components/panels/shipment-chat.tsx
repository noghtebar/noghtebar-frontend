"use client";
import { jalaliDateTime } from "@/lib/jalali-date";
import { LocalizedInput } from "@/components/input-normalizer";
import { useChatSubscription, usePortalRefresh } from "@/lib/realtime";
import { ApiError, api } from "@/lib/api";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Note = {
  id: number;
  body: string;
  created_at: string;
  author_name: string;
  role: string;
  mine: boolean;
};

export default function ShipmentChat({
  shipmentId,
  role,
}: {
  shipmentId: number;
  role: "owner" | "driver" | "operator" | "inspector";
}) {
  const [rows, setRows] = useState<Note[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");

  const [channel, setChannel] = useState(
    role === "driver" ? "driver_operator" : "owner_operator",
  );

  const version = useRef(0);
  useEffect(() => {
    setRows([]);
    return () => { version.current++; };
  }, [shipmentId, channel]);

  async function load() {
    const request = ++version.current;
    try {
      const messages = await api<Note[]>(
        "shipments/" + shipmentId + "/messages/?channel=" + channel,
      );
      if (request !== version.current) return;
      setRows(messages);
      setError("");
    } catch (e) {
      if (request !== version.current) return;
      if (e instanceof ApiError && [401, 403, 404].includes(e.status)) setRows([]);
      setError((e as Error).message);
    }
  }

  useChatSubscription(shipmentId, channel);
  usePortalRefresh(true, (event) =>
    event.resource_id === shipmentId && (
      event.type === "shipment.access.changed" ||
      ((event.type === "shipment.messages.changed" || event.type === "chat.subscribed") &&
        event.channel === channel)
    ),
    load, shipmentId + ":" + channel);

  return (
    <section className="card detail-section">
      <h2>
        {channel === "driver_operator" ? "گفتگوی اپراتور و راننده" : "گفتگوی اپراتور و صاحب بار"}
      </h2>
      {role === "operator" && (
        <div className="wizard-actions">
          <button
            type="button"
            className={channel === "owner_operator" ? "btn" : "secondary-btn"}
            onClick={() => setChannel("owner_operator")}
          >
            صاحب بار
          </button>
          <button
            type="button"
            className={channel === "driver_operator" ? "btn" : "secondary-btn"}
            onClick={() => setChannel("driver_operator")}
          >
            راننده
          </button>
        </div>
      )}
      <div className="chat-log">
        {rows.length ? (
          rows.map((item) => (
            <p key={item.id} className={item.mine ? "mine" : ""}>
              <b>{item.author_name}</b>
              <span>{item.body}</span>
              <small>{jalaliDateTime(item.created_at)}</small>
            </p>
          ))
        ) : (
          <p className="muted">پیامی ثبت نشده است.</p>
        )}
      </div>
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          const text = body.trim();
          if (!text) return;
          void api("shipments/" + shipmentId + "/messages/", "POST", {
            body: text,
            channel,
          })
            .then(() => {
              setBody("");
              return load();
            })
            .catch((e) => setError((e as Error).message));
        }}
      >
        <LocalizedInput
          value={body}
          maxLength={1000}
          aria-label="پیام برای اپراتور"
          placeholder="پیام خود را بنویسید"
          onValueChange={(inputValue) => setBody(inputValue)}
        />
        <button className="btn" type="submit" aria-label="ارسال پیام">
          <Send size={16} />
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
