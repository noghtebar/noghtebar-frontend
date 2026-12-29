"use client";
import { useState, type FormEvent } from "react";
import { Alert, Button, Paper, TextField } from "@mui/material";
import { api, ApiError } from "@/lib/api";
import { toAsciiDigits, toPersianDigits } from "@/lib/digits";
import { filterInputCharacters, inputRules } from "@/lib/input-validation";
import { localizeValue } from "@/components/input-normalizer";
import PublicMaterial from "./public-material";

const labels = {
  name: "نام و نام خانوادگی",
  phone: "شماره موبایل",
  message: "موضوع همکاری یا پرسش",
};
type Field = keyof typeof labels;
type Errors = Partial<Record<Field, string>>;
const fields = Object.keys(labels) as Field[];

export default function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name")).trim(),
      phone = toAsciiDigits(String(data.get("phone")).trim()),
      message = String(data.get("message")).trim();
    const invalid: Errors = {};
    if (!name) invalid.name = "نام و نام خانوادگی را وارد کنید.";
    if (!inputRules.mobile.accepts(phone)) invalid.phone = inputRules.mobile.message;
    if (message.length < 10)
      invalid.message = "پیام باید دست‌کم ۱۰ نویسه داشته باشد.";
    function showErrors(current: Errors) {
      setErrors(current);
      const first = fields.find((field) => current[field]);
      if (first) (form.elements.namedItem(first) as HTMLElement)?.focus();
    }
    setFailure("");
    showErrors(invalid);
    if (Object.keys(invalid).length) return;
    setBusy(true);
    try {
      await api("contact/", "POST", { name, phone, message });
      setSent(true);
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        reason.fields &&
        fields.some((f) => reason.fields?.[f])
      )
        showErrors(reason.fields);
      else setFailure((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PublicMaterial>
      {sent ? (
        <div className="card info-card">
          <Alert severity="success" role="status">
            <h2>درخواست شما ثبت شد.</h2>
            <p>
              درخواست در مرکز ارتباط با مشتری قرار گرفت. برای موارد مربوط به
              محموله موجود، پشتیبانی حساب و کد محموله را استفاده کنید.
            </p>
          </Alert>
          <Button onClick={() => setSent(false)}>ثبت موضوع دیگر</Button>
        </div>
      ) : (
        <Paper
          component="form"
          noValidate
          onSubmit={submit}
          variant="outlined"
          sx={{ display: "grid", gap: 2.5, minWidth: 0, p: { xs: 2, sm: 3 } }}
        >
          <h2>شروع یک گفت‌وگو</h2>
          {fields.map((field) => (
            <TextField
              key={field}
              id={"contact-" + field}
              name={field}
              label={labels[field]}
              fullWidth
              required
              type={field === "phone" ? "tel" : "text"}
              multiline={field === "message"}
              rows={field === "message" ? 6 : undefined}
              autoComplete={
                field === "phone"
                  ? "tel"
                  : field === "name"
                    ? "name"
                    : undefined
              }
              error={!!errors[field]}
              helperText={errors[field]}
              onChange={(event) => {
                const mode = field === "name" ? "letters" : field === "phone" ? "digits" : "text";
                const filter = (value: string) => filterInputCharacters(value, mode);
                localizeValue(event.target, (value) => toPersianDigits(filter(value)), filter);
                if (errors[field])
                  setErrors((prev) => ({ ...prev, [field]: undefined }));
              }}
              slotProps={{
                input: { readOnly: busy },
                htmlInput: {
                  maxLength: { name: 100, phone: inputRules.mobile.maxLength, message: 2000 }[field],
                  dir: field === "phone" ? "ltr" : "rtl",
                },
              }}
            />
          ))}
          <p className="muted">
            رمز عبور، کد احراز و مدارک هویتی را در این فرم نفرستید.
          </p>
          {failure && <Alert severity="error">{failure}</Alert>}
          <Button
            type="submit"
            variant="contained"
            loading={busy}
            loadingPosition="start"
          >
            {busy ? "در حال ثبت…" : "ارسال درخواست"}
          </Button>
        </Paper>
      )}
    </PublicMaterial>
  );
}
