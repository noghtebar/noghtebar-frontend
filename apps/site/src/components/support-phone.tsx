import { toPersianDigits } from "@/lib/digits";
import { supportPhone } from "@/lib/business";
import { Phone } from "lucide-react";

export default function SupportPhone({ landing = false }: { landing?: boolean }) {
  const number = toPersianDigits(supportPhone ?? "");

  return (
    <a
      className="support-phone"
      href={"tel:" + supportPhone}
      aria-label={landing ? `تماس با پشتیبانی ${number}` : undefined}
    >
      {landing && (
        <span className="support-phone-icon" aria-hidden="true">
          <Phone size={16} />
        </span>
      )}
      <span className="support-phone-label">
        {landing ? "تماس با پشتیبانی" : "شماره تماس:"}
      </span>
      <b dir="ltr">{number}</b>
    </a>
  );
}
