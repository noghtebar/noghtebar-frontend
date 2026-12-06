"use client";

import {
  configureStore,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { useEffect, useState, type ReactNode } from "react";
import { Provider, useSelector, useStore } from "react-redux";
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
  persistStore,
  type Persistor,
} from "redux-persist";
import type { PanelKey } from "@/lib/panels";

const notifications = createSlice({
  name: "notifications",
  initialState: { unreadCount: 0, hasCurrentCount: false },
  reducers: {
    setUnreadCount(state, action: PayloadAction<number>) {
      state.unreadCount = action.payload;
      state.hasCurrentCount = true;
    },
  },
});

export const { setUnreadCount } = notifications.actions;

const storage = {
  async getItem(key: string) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* Storage may be blocked. */
    }
  },
  async removeItem(key: string) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* Storage may be blocked. */
    }
  },
};

function makeStore(panel: PanelKey) {
  const store = configureStore({
    reducer: persistReducer(
      {
        key: "alamut-notifications-" + panel,
        storage,
        whitelist: ["unreadCount"],
        stateReconciler(inbound, _previous, current) {
          const count = inbound?.unreadCount;
          // The server response may arrive before storage finishes rehydrating.
          return !current.hasCurrentCount &&
            Number.isSafeInteger(count) &&
            count >= 0
            ? { ...current, unreadCount: count }
            : current;
        },
      },
      notifications.reducer,
    ),
    middleware: (defaults) =>
      defaults({
        serializableCheck: {
          ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        },
      }),
  });
  let persistor: Persistor | undefined;
  return Object.assign(store, {
    startPersistence() {
      persistor ??= persistStore(store);
    },
    async clearUnread() {
      store.dispatch(setUnreadCount(0));
      await persistor?.flush();
    },
  });
}

type NotificationStore = ReturnType<typeof makeStore>;
export const useNotificationStore = useStore.withTypes<NotificationStore>();
export const useUnreadCount = () =>
  useSelector(
    (state: ReturnType<NotificationStore["getState"]>) => state.unreadCount,
  );

export default function NotificationProvider({
  panel,
  children,
}: {
  panel: PanelKey;
  children: ReactNode;
}) {
  const [store] = useState(() => makeStore(panel));
  useEffect(() => {
    store.startPersistence();
    const expire = () => void store.clearUnread();
    window.addEventListener("alamut:session-expired", expire);
    return () => window.removeEventListener("alamut:session-expired", expire);
  }, [store]);
  return <Provider store={store}>{children}</Provider>;
}
