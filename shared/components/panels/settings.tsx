"use client";
import { toPersianDigits } from "@/lib/digits";
import Security from "./security";
import ThemeToggle from "../theme-toggle";
import { api, roles, type Role, type User } from "@/lib/api";
import { useState, type Dispatch, type SetStateAction } from "react";
import { Camera, LogOut, UserRound } from "lucide-react";
import { ActionForm } from "../forms";
import { PhotoUploadPicker } from "../upload-preview";
export default function Account({
  user,
  role,
  setUser,
  setToast,
  onLogout,
}: {
  user: User;
  role: Role;
  setUser: Dispatch<SetStateAction<User | null>>;
  setToast: Dispatch<SetStateAction<string>>;
  onLogout: () => void;
}) {
  const [savingPhoto, setSavingPhoto] = useState(false);

  async function updatePhoto(file?: File) {
    setSavingPhoto(true);
    try {
      const body = file ? new FormData() : undefined;
      if (file) body?.set("file", file);
      if (role === "driver") {
        const saved = await api<{ user: User }>(
          "onboarding/avatar/",
          file ? "POST" : "DELETE",
          body,
        );
        setUser(saved.user);
      } else if (body) {
        setUser(await api<User>("auth/avatar/", "POST", body));
      }
      setToast(file ? "تصویر پروفایل ذخیره شد." : "تصویر پروفایل حذف شد.");
    } catch (reason) {
      setToast((reason as Error).message);
      return false;
    } finally {
      setSavingPhoto(false);
    }
  }

  const personal = role === "owner" || role === "driver";
  const logoutButton = (
    <button type="button" className="danger-btn" onClick={onLogout}>
      <LogOut size={18} aria-hidden="true" />
      خروج از حساب
    </button>
  );
  const avatarPicker = (
    <PhotoUploadPicker accept=".jpg,.jpeg,.png" disabled={savingPhoto} onUpload={updatePhoto}
      labelClassName={personal ? "secondary-btn upload-btn account-photo-picker" : "text-link"}>
      {personal && <Camera size={19} aria-hidden="true" />}
      {savingPhoto
        ? "در حال ذخیره…"
        : personal
          ? "تغییر عکس پروفایل"
          : "تصویر پروفایل"}
    </PhotoUploadPicker>
  );
  if (personal) {
    const review =
      role === "owner" ? user.kyc_status : user.driver_onboarding_status;
    const approved = review === "approved" || (!review && user.verified);
    const inReview = review === "pending" || review === "submitted";
    const status = approved
      ? "approved"
      : inReview
        ? "pending"
        : review === "rejected"
          ? "rejected"
          : "missing";
    const labels = {
      approved: "احراز هویت تأیید شد",
      pending: "در انتظار بررسی",
      rejected: "نیازمند اصلاح",
      missing: "احراز هویت تکمیل نشده",
    };
    return (
      <div className="personal-account">
        <section
          className="card form-card personal-account-card"
          aria-label="اطلاعات شخصی"
        >
          <div className="personal-account-heading">
            {user.avatar_url ? (
              <img
                className="personal-account-avatar"
                src={user.avatar_url}
                alt=""
              />
            ) : (
              <span className="personal-account-avatar" aria-hidden="true">
                {user.first_name?.[0] || <UserRound size={34} />}
              </span>
            )}
            <div>
              <p className="personal-account-role">{roles[role]}</p>
              <h2>{user.name || "اطلاعات شخصی"}</h2>
              <span className={"personal-account-status " + status}>
                {labels[status]}
              </span>
            </div>
          </div>
          <dl className="personal-account-details">
            <div>
              <dt>شماره موبایل</dt>
              <dd>
                <bdi dir="ltr">
                  {user.phone ? toPersianDigits(user.phone) : "—"}
                </bdi>
              </dd>
            </div>
          </dl>
          <div className="personal-account-actions">
            {avatarPicker}
            {user.avatar_url && <a className="text-link" href={user.avatar_url} download>دانلود عکس پروفایل</a>}
            {role === "driver" && user.avatar_url && (
              <button
                type="button"
                className="text-link"
                disabled={savingPhoto}
                onClick={() => void updatePhoto()}
              >
                حذف عکس
              </button>
            )}
            {logoutButton}
          </div>
        </section>
      </div>
    );
  }

  return (
    <>
      <div className="settings-grid">
        <section className="card form-card">
          <h2>ظاهر برنامه</h2>
          <p className="muted">
            زمینه روشن یا تیره فقط روی همین دستگاه ذخیره می‌شود.
          </p>
          <div className="theme-setting">
            <span>حالت نمایش</span>
            <ThemeToggle />
          </div>
        </section>
        <Security />
        <section className="card form-card">
          <h2>اطلاعات شخصی</h2>
          <div className="profile-summary">
            {user.avatar_url ? (
              <img className="avatar large" src={user.avatar_url} alt="" />
            ) : (
              <span className="avatar large">
                {user.first_name?.[0] || "م"}
              </span>
            )}
            <div>
              <b>{user.name || user.username}</b>
              <p>
                {roles[role]} ·{" "}
                {user.verified ? "احراز شده" : "در انتظار احراز"}
              </p>
              {avatarPicker}
              {user.avatar_url && <a className="text-link" href={user.avatar_url} download>دانلود عکس پروفایل</a>}
            </div>
          </div>
          <ActionForm
            fields={[
              {
                name: "first_name",
                label: "نام",
                value: user.first_name,
                required: true,
              },
              {
                name: "last_name",
                label: "نام خانوادگی",
                value: user.last_name,
                required: true,
              },
              {
                name: "phone",
                label: "موبایل",
                type: "tel",
                value: user.phone,
                required: true,
              },
              {
                name: "email",
                label: "ایمیل",
                type: "email",
                value: user.email,
              },
              {
                name: "company",
                label: "شرکت",
                value: user.company,
                full: true,
              },
            ]}
            onSubmit={async (d) => {
              setUser(await api("auth/me/", "PATCH", d));
              setToast("اطلاعات حساب ذخیره شد.");
            }}
          />
          <div className="form-actions">{logoutButton}</div>
        </section>
        <section className="card form-card">
          <h2>تغییر رمز عبور</h2>
          <p className="muted">از رمز طولانی و غیرتکراری استفاده کنید.</p>
          <ActionForm
            fields={[
              {
                name: "old_password",
                label: "رمز فعلی",
                type: "password",
                required: true,
                full: true,
              },
              {
                name: "new_password",
                label: "رمز جدید",
                type: "password",
                required: true,
                full: true,
              },
            ]}
            submit="ذخیره رمز جدید"
            onSubmit={async (d) => {
              await api("auth/password/", "POST", d);
              setToast("رمز عبور تغییر کرد.");
            }}
          />
        </section>
      </div>
    </>
  );
}
