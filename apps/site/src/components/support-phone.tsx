import { toPersianDigits } from "@/lib/digits";
import { supportPhone } from "@/lib/business";

export default function SupportPhone() {
  return (
    <a className="support-phone" href={"tel:" + supportPhone}>
      <span>شماره تماس:</span>
      <b dir="ltr">{toPersianDigits(supportPhone ?? "")}</b>
    </a>
  );
}
