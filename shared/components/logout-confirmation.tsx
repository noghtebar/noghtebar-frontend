"use client";

import { useState } from "react";
import { Modal } from "./ui";

export default function LogoutConfirmation({
  onClose,
  onLogout,
}: {
  onClose: () => void;
  onLogout: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onLogout();
      onClose();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="خروج از حساب"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <p>مطمئنی می‌خوای از این حساب خارج بشی؟</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="wizard-actions">
        <button
          type="button"
          className="secondary-btn"
          autoFocus
          disabled={busy}
          onClick={onClose}
        >
          انصراف
        </button>
        <button
          type="button"
          className="danger-btn"
          disabled={busy}
          onClick={() => void confirm()}
        >
          {busy ? "در حال خروج…" : "بله، خارج شو"}
        </button>
      </div>
    </Modal>
  );
}
