"use client";

import { toPersianDigits } from "@/lib/digits";
import { supportPhone } from "@/lib/support";
import { Phone } from "lucide-react";
import { useState } from "react";
import { Modal } from "./ui";

export default function SupportContact() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="support-contact-trigger"
        aria-label="نمایش شماره تماس"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Phone size={24} aria-hidden="true" />
      </button>
      {open && (
        <Modal
          className="support-contact-dialog"
          title="تماس با نقطه بار"
          onClose={() => setOpen(false)}
        >
          <div className="support-contact-number">
            <a href={"tel:" + supportPhone} dir="ltr">
              {toPersianDigits(supportPhone)}
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}
