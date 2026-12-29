import { useId, type ReactNode } from "react";
import { Pencil, type LucideIcon } from "lucide-react";
import Link from "@/lib/navigation";
import { toPersianDigits } from "@/lib/digits";

export function ReviewGroup({ title, icon: Icon, children }: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section className="review-group" aria-labelledby={headingId}>
      <header className="review-group-header">
        <Icon size={20} aria-hidden="true" />
        <h3 id={headingId}>{title}</h3>
      </header>
      <div className="review-group-fields">{children}</div>
    </section>
  );
}

export default function ReviewField({ label, value, onEdit, href, disabled, field }: {
  label: string;
  value: ReactNode;
  onEdit?: () => void;
  href?: string;
  disabled?: boolean;
  field?: string;
}) {
  const valueId = useId();
  const content = <>
    <span className="wizard-review-label">
      {label}
      {(onEdit || href) && <Pencil size={16} aria-hidden="true" />}
    </span>
    <span id={valueId}>{typeof value === "string" || typeof value === "number" ? toPersianDigits(value) : value ?? "—"}</span>
  </>;
  if (href) return (
    <Link href={href} className="wizard-review-edit" aria-label={"درخواست اصلاح " + label}
      aria-describedby={valueId}>{content}</Link>
  );
  if (onEdit) return (
    <button type="button" className={"wizard-review-edit" + (field ? " vehicle-review-field" : "")}
      onClick={onEdit} aria-label={"ویرایش " + label} aria-describedby={valueId}
      data-review-field={field} disabled={disabled}>{content}</button>
  );
  return <div className="wizard-review-value">{content}</div>;
}
