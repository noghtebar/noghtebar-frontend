"use client";

import { useEffect, useRef } from "react";

type PortalEvent = {
  v: 1;
  type: string;
  event_id?: number;
  resource_id?: number;
  channel?: string;
};

export const shipmentEvent = (event: PortalEvent) =>
  ["shipment.changed", "shipment.access.changed", "notifications.changed"].includes(event.type);

export const profileEvent = (event: PortalEvent) =>
  event.type === "profile.changed" || event.type === "notifications.changed";

const topic = "alamut:portal-event";
const subscriptionTopic = "alamut:chat-subscription";
type Chat = { resource_id: number; channel: string };
let activeChat: Chat | null = null;
let isConnected = false;

export function useChatSubscription(id: number, channel: string) {
  useEffect(() => {
    const chat = { resource_id: id, channel };
    activeChat = chat;
    window.dispatchEvent(new Event(subscriptionTopic));
    return () => {
      if (activeChat === chat) {
        activeChat = null;
        window.dispatchEvent(new Event(subscriptionTopic));
      }
    };
  }, [id, channel]);
}

function publish(detail: PortalEvent) {
  if (detail.type === "disconnected") isConnected = false;
  window.dispatchEvent(new CustomEvent(topic, { detail }));
}

export function usePortalSocket(userId?: number) {
  useEffect(() => {
    if (!userId) return;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    let delay = 500;
    const seenEvents = new Set<number>();
    let subscriptionTimer: ReturnType<typeof setTimeout> | undefined;
    function sendSubscription() {
      clearTimeout(subscriptionTimer);
      subscriptionTimer = setTimeout(() => {
        if (socket?.readyState !== WebSocket.OPEN || !isConnected) return;
        socket.send(JSON.stringify({ type: "chat.subscribe", ...activeChat }));
      }, 150);
    }
    window.addEventListener(subscriptionTopic, sendSubscription);

    function connect() {
      const url = new URL("/ws/v1/events/", window.location.href);
      if (process.env.NEXT_PUBLIC_ALAMUT_MULTI_APP === "0") {
        url.searchParams.set("panel", window.location.pathname.split("/")[1]);
      }
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url);
      socket.onmessage = ({ data }) => {
        if (!active) return;
        try {
          const event = JSON.parse(data) as PortalEvent;
          if (event.v !== 1 || typeof event.type !== "string") return;
          if (event.type === "ready") {
            delay = 500;
            isConnected = true;
            if (activeChat) sendSubscription();
          }
          if (event.event_id !== undefined) {
            if (seenEvents.has(event.event_id)) return;
            if (seenEvents.size >= 256) {
              const oldest = seenEvents.values().next().value;
              if (oldest !== undefined) seenEvents.delete(oldest);
            }
            seenEvents.add(event.event_id);
          }
          publish(event);
        } catch {
          // Ignore messages that do not match the protocol.
        }
      };
      socket.onclose = ({ code }) => {
        if (!active) return;
        publish({ v: 1, type: "disconnected" });
        if (code === 4401)
          window.dispatchEvent(new CustomEvent("alamut:session-expired"));
        if (code === 4401 || code === 4403) return;
        retry = setTimeout(connect, delay * (1 + Math.random() / 3));
        delay = Math.min(delay * 2, 30_000);
      };
    }
    connect();
    return () => {
      active = false;
      window.removeEventListener(subscriptionTopic, sendSubscription);
      clearTimeout(subscriptionTimer);
      clearTimeout(retry);
      socket?.close();
      publish({ v: 1, type: "disconnected" });
    };
  }, [userId]);
}

export function usePortalRefresh(
  enabled: boolean,
  matches: (event: PortalEvent) => boolean,
  refresh: (signal: AbortSignal) => Promise<unknown>,
  scope?: string,
  intervalMs?: number,
) {
  const latest = useRef({ matches, refresh });
  useEffect(() => {
    latest.current = { matches, refresh };
  });
  useEffect(() => {
    if (!enabled) return;
    let connected = isConnected;
    const controller = new AbortController();
    let running = false;
    let pending = false;
    let lastRefresh = Date.now();

    async function sync() {
      if (running) {
        pending = true;
        return;
      }
      running = true;
      try {
        do {
          pending = false;
          await latest.current.refresh(controller.signal);
        } while (pending && !controller.signal.aborted);
      } catch {
        // The next event or reconciliation tick retries the read.
      } finally {
        lastRefresh = Date.now();
        running = false;
      }
    }
    const onEvent = (message: Event) => {
      const event = (message as CustomEvent<PortalEvent>).detail;
      if (event.type === "ready") connected = true;
      if (event.type === "disconnected") connected = false;
      if (event.type === "ready" || latest.current.matches(event)) void sync();
    };
    const onVisible = () => {
      if (!document.hidden) void sync();
    };
    const timer = setInterval(() => {
      if (!document.hidden && Date.now() - lastRefresh >= (intervalMs ?? (connected ? 60_000 : 15_000))) {
        void sync();
      }
    }, 5000);
    window.addEventListener(topic, onEvent);
    window.addEventListener("online", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    void sync();
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener(topic, onEvent);
      window.removeEventListener("online", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, scope, intervalMs]);
}
