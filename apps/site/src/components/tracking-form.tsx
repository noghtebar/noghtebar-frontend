"use client";

import { useState, type FormEvent } from "react";
import PublicMaterial from "./public-material";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import { api, ApiError, date, statuses, type Shipment } from "@/lib/api";

type Tracking = Pick<
  Shipment,
  "code" | "origin" | "destination" | "status" | "updated_at"
>;

export default function TrackingForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Tracking | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const code = String(new FormData(event.currentTarget).get("code") || "")
      .trim()
      .toUpperCase();
    setError("");
    setResult(null);
    setBusy(true);
    try {
      setResult(
        await api<Tracking>("tracking/?code=" + encodeURIComponent(code)),
      );
    } catch (error) {
      setError(
        error instanceof ApiError && error.status === 404
          ? "محموله‌ای با این کد پیدا نشد. کد را دوباره بررسی کنید."
          : (error as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicMaterial>
      <Paper
        component="form"
        variant="outlined"
        dir="rtl"
        onSubmit={submit}
        sx={{ p: { xs: 2, sm: 3 }, display: "grid", gap: 2.5 }}
      >
        <TextField
          id="tracking-code"
          name="code"
          required
          fullWidth
          label="کد پیگیری محموله"
          placeholder="AL-XXXXXXXXXX"
          onChange={() => {
            setError("");
            setResult(null);
          }}
          slotProps={{
            input: { readOnly: busy },
            htmlInput: {
              dir: "ltr",
              maxLength: 30,
              pattern: ".*\\S.*",
              autoCapitalize: "characters",
              spellCheck: false,
            },
          }}
          sx={{ "& input": { minHeight: 0 } }}
        />
        <Button
          type="submit"
          variant="contained"
          disableElevation
          loading={busy}
          loadingPosition="start"
          sx={{ minHeight: 44, justifySelf: { sm: "start" } }}
        >
          {busy ? "در حال پیگیری…" : "پیگیری محموله"}
        </Button>
        {error && <Alert severity="error">{error}</Alert>}
        {result && (
          <section
            role="status"
            className="tracking-result"
            style={{ marginTop: 0 }}
          >
            <h2>
              {result.origin} ← {result.destination}
            </h2>
            <b>{statuses[result.status] || result.status}</b>
            <p>آخرین تغییر: {date(result.updated_at)}</p>
            <bdi dir="ltr">{result.code}</bdi>
            <p>جزئیات بیشتر در حساب افراد مرتبط با سفر قابل مشاهده است.</p>
          </section>
        )}
      </Paper>
    </PublicMaterial>
  );
}
