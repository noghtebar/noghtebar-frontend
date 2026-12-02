import { supportPhone } from "@/lib/business";

export default function SupportPhone() {
  return (
    <a className="support-phone" href={"tel:" + supportPhone}>
      <span>شماره تماس:</span>
      <b dir="ltr">{supportPhone}</b>
    </a>
  );
}
