"use client";
import { useState } from "react";
import { Chip, Drawer, useMediaQuery } from "@mui/material";
import { statuses } from "@/lib/api";
import { LocalizedInput } from "../input-normalizer";

type Props = {
  search: string;
  status: string;
  showStatus: boolean;
  apply: (search: string, status: string) => void;
};

export default function ShipmentFilters({
  search,
  status,
  showStatus,
  apply,
}: Props) {
  const compact = useMediaQuery("(max-width: 767px)");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(search);
  const [selection, setSelection] = useState(status);
  const controls = (
    <form
      className="shipment-filter-form"
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        apply(text.trim(), compact ? selection : status);
      }}
    >
      <LocalizedInput
        aria-label="جستجوی محموله"
        value={text}
        onValueChange={setText}
        placeholder="کد، نام محموله یا شهر…"
      />
      {showStatus && (
        <select
          aria-label="فیلتر وضعیت"
          value={compact ? selection : status}
          onChange={(e) => {
            setSelection(e.target.value);
            if (!compact) apply(search, e.target.value);
          }}
        >
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(statuses).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      )}
      <button type="submit" className="secondary-btn">
        {compact ? "اعمال فیلترها" : "جستجو"}
      </button>
    </form>
  );
  return (
    <div className="shipment-filters">
      {compact ? (
        <>
          <button
            className="secondary-btn"
            type="button"
            onClick={() => {
              setText(search);
              setSelection(status);
              setOpen(true);
            }}
          >
            فیلتر محموله‌ها
          </button>
          <Drawer
            anchor="bottom"
            open={open}
            onClose={() => setOpen(false)}
            slotProps={{
              paper: {
                dir: "rtl",
                role: "dialog",
                "aria-labelledby": "shipment-filter-title",
                sx: { p: 2, gap: 2 },
              },
            }}
          >
            <h2 id="shipment-filter-title">فیلتر محموله‌ها</h2>
            {controls}
            <button
              type="button"
              className="text-link"
              onClick={() => setOpen(false)}
            >
              انصراف
            </button>
          </Drawer>
        </>
      ) : (
        controls
      )}
      {(search || status) && (
        <div className="shipment-filter-chips">
          {search && (
            <Chip
              label={"جستجو: " + search}
              onDelete={() => {
                setText("");
                apply("", status);
              }}
            />
          )}
          {status && (
            <Chip
              label={"وضعیت: " + (statuses[status] || status)}
              onDelete={() => {
                setSelection("");
                apply(search, "");
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
