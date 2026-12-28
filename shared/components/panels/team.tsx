"use client";
import { LocalizedInput } from "@/components/input-normalizer";
import { toAsciiDigits, toPersianDigits } from "@/lib/digits";
import { number, roles, vehicles, type User } from "@/lib/api";
import { capacityTenths } from "@/lib/vehicle-standards";
import type { Mutate } from "@/lib/workspace-types";
import Link from "@/lib/navigation";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";

function verificationLabel(user: User) {
  const status = user.role === "owner" ? user.kyc_status : user.driver_onboarding_status;
  const approved = user.role === "owner"
    ? status === "approved"
    : user.verified && (user.role !== "driver" || status === "approved");
  if (approved) {
    return <span className="verified"><ShieldCheck size={16} />احراز شده</span>;
  }
  const label = status === "rejected" ? "نیازمند اصلاح"
    : status === "draft" || status === "missing" ? "پرونده ارسال نشده" : "در انتظار بررسی";
  return <span className="muted">{label}</span>;
}

export default function Team({
  team,
  busy,
  mutate,
  canVerify = true,
}: {
  team: User[];
  busy: boolean;
  mutate: Mutate;
  canVerify?: boolean;
}) {
  const [q, setQ] = useState(""),
    [filter, setFilter] = useState("");
  const rows = team.filter(
    (u) =>
      (!filter || u.role === filter) &&
      toAsciiDigits(
        u.name +
        u.username +
        u.phone +
        (u.vehicle?.plate || "") +
        u.company
      ).includes(q),
  );
  return (
    <>
      <section className="card">
        <div className="list-toolbar">
          <label>
            جست‌وجوی کاربر و ناوگان
            <LocalizedInput
              type="search"
              value={q}
              onValueChange={(inputValue) => setQ(inputValue)}
              placeholder="نام، موبایل، نام کاربری یا پلاک"
            />
          </label>
          <label>
            نقش
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">همه نقش‌ها</option>
              {["owner", "driver", "inspector"].map((role) => (
                <option key={role} value={role}>
                  {roles[role as keyof typeof roles]}
                </option>
              ))}
            </select>
          </label>
          <span>{number(rows.length)} کاربر</span>
        </div>
        <div className="table-wrap app-records">
          <table role="table" aria-label="کاربران و ناوگان">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  نام
                </th>
                <th role="columnheader" scope="col">
                  نقش
                </th>
                <th role="columnheader" scope="col">
                  شماره تماس
                </th>
                <th role="columnheader" scope="col">
                  خودرو / شرکت
                </th>
                <th role="columnheader" scope="col">
                  احراز حساب
                </th>
                <th role="columnheader" scope="col">
                  عملیات
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map((u) => (
                <tr role="row" key={u.id}>
                  <td role="cell">
                    <b>{u.name || u.username}</b>
                    <small className="block muted">{u.username}</small>
                  </td>
                  <td role="cell" data-label="نقش">
                    {roles[u.role]}
                  </td>
                  <td role="cell" data-label="شماره تماس">
                    <bdi>{toPersianDigits(u.phone ?? "")}</bdi>
                  </td>
                  <td role="cell" data-label="خودرو / شرکت">
                    {u.vehicle ? (
                      <>
                        <b>{toPersianDigits(u.vehicle.plate ?? "")}</b>
                        <small className="block muted">
                          {vehicles[u.vehicle.kind]} ·{" "}
                          {number(capacityTenths(u.vehicle.capacity))} تن ·{" "}
                          {u.vehicle.available ? "آماده حمل" : "خارج از دسترس"}
                        </small>
                      </>
                    ) : (
                      u.company || "—"
                    )}
                  </td>
                  <td role="cell" data-label="احراز حساب">
                    {verificationLabel(u)}
                  </td>
                  <td role="cell" data-actions="true">
                    {!canVerify ? (
                      <span className="muted">نمایش اطلاعات</span>
                    ) : u.role === "driver" ? (
                      <Link
                        className="secondary-btn"
                        href={"/admin/driver-review/" + u.id}
                      >
                        پرونده و مدارک
                      </Link>
                    ) : (
                      <button
                        className="secondary-btn"
                        disabled={busy}
                        onClick={() =>
                          mutate("team/" + u.id + "/verify/", {
                            verified: !u.verified,
                          })
                        }
                      >
                        {u.verified ? "لغو تأیید" : "تأیید مدارک"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
