"use client";

import { useEffect, type ComponentPropsWithoutRef } from "react";
import { toAsciiDecimal, toAsciiDigits, toPersianDigits } from "../lib/digits";
import { inputRules, type InputRule } from "../lib/input-validation";

type ValueChange = { onValueChange?: (value: string) => void };

const ungroup = (value: string) => toAsciiDecimal(value).replace(/[,٬\s]/g, "");

function groupThousands(value: string) {
  const raw = ungroup(value);
  const match = raw.match(/^(-?)(\d+)(\.\d*)?$/);
  if (!match) return raw;
  return match[1] + match[2].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (match[3] || "");
}

function localizeValue(field: HTMLInputElement | HTMLTextAreaElement, grouped = false) {
  const previous = field.value;
  const value = grouped ? groupThousands(previous) : toPersianDigits(previous);
  if (value !== field.value) {
    const { selectionStart, selectionEnd, selectionDirection } = field;
    field.value = value;
    if (selectionStart !== null && selectionEnd !== null) {
      field.setSelectionRange(
        grouped ? groupedCaret(previous, value, selectionStart) : selectionStart,
        grouped ? groupedCaret(previous, value, selectionEnd) : selectionEnd,
        selectionDirection ?? undefined,
      );
    }
  }
}

function groupedCaret(previous: string, value: string, position: number) {
  let remaining = ungroup(previous.slice(0, position)).length;
  let next = 0;
  while (remaining > 0 && next < value.length) {
    if (value[next++] !== ",") remaining--;
  }
  return next;
}

function validateNumber(field: HTMLInputElement, grouped: boolean) {
  const value = grouped ? ungroup(field.value) : toAsciiDecimal(field.value);
  const number = document.createElement("input");
  number.type = "number";
  for (const attr of ["min", "max", "step"]) {
    const constraint = field.getAttribute(attr);
    if (constraint !== null) number.setAttribute(attr, constraint);
  }
  number.value = value;
  field.setCustomValidity(
    value && !number.value ? "عدد معتبر وارد کنید." : number.validationMessage,
  );
}

export function LocalizedInput({
  onValueChange,
  value,
  defaultValue,
  placeholder,
  type = "text",
  inputMode,
  name,
  autoComplete,
  rule,
  allowUnchanged,
  groupAmount = false,
  ...props
}: ComponentPropsWithoutRef<"input"> & ValueChange & {
  rule?: InputRule;
  allowUnchanged?: boolean;
  groupAmount?: boolean;
}) {
  const numeric = type === "number";
  const decimal = numeric || inputMode === "decimal";
  const validation = rule ? inputRules[rule] : undefined;
  function validate(field: HTMLInputElement) {
    if (numeric) validateNumber(field, groupAmount);
    if (!validation) return;
    const unchanged = allowUnchanged && field.value === field.defaultValue;
    field.setCustomValidity(
      field.value && !unchanged && !validation.accepts(field.value) ? validation.message : "",
    );
  }
  const localize =
    ["text", "search", "tel", "number"].includes(type) &&
    name !== "username" &&
    name !== "password" &&
    !autoComplete?.endsWith("password");

  if (!localize) {
    return (
      <input
        {...props}
        type={type}
        name={name}
        autoComplete={autoComplete}
        inputMode={inputMode}
        value={value}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onChange={
          onValueChange
            ? (event) => onValueChange(event.currentTarget.value)
            : props.onChange
        }
      />
    );
  }

  return (
    <input
      {...props}
      type={numeric ? "text" : type}
      inputMode={
        inputMode ??
        (validation && rule !== "mobile" ? "numeric" : numeric
          ? Number(props.step ?? 1) % 1 === 0
            ? "numeric"
            : "decimal"
          : undefined)
      }
      name={name}
      dir={props.dir ?? (validation || groupAmount ? "ltr" : undefined)}
      maxLength={validation?.maxLength ?? props.maxLength}
      pattern={allowUnchanged ? undefined : validation?.pattern ?? props.pattern}
      autoComplete={autoComplete}
      value={value == null ? value : groupAmount ? groupThousands(String(value)) : toPersianDigits(String(value))}
      defaultValue={
        defaultValue == null
          ? defaultValue
          : groupAmount ? groupThousands(String(defaultValue)) : toPersianDigits(String(defaultValue))
      }
      placeholder={
        placeholder === undefined ? undefined : toPersianDigits(placeholder)
      }
      data-localized-digits={groupAmount ? "amount" : decimal ? "decimal" : "text"}
      ref={
        numeric || validation
          ? (field) => {
              if (field) validate(field);
            }
          : undefined
      }
      onInput={(event) => {
        if (validation) validate(event.currentTarget);
        props.onInput?.(event);
      }}
      onChange={(event) => {
        const field = event.currentTarget;
        localizeValue(field, groupAmount);
        validate(field);
        props.onChange?.(event);
        onValueChange?.(
          (groupAmount ? ungroup : decimal ? toAsciiDecimal : toAsciiDigits)(field.value),
        );
      }}
    />
  );
}

export function LocalizedTextarea({
  value,
  defaultValue,
  placeholder,
  onValueChange,
  ...props
}: ComponentPropsWithoutRef<"textarea"> & ValueChange) {
  return (
    <textarea
      {...props}
      value={value == null ? value : toPersianDigits(String(value))}
      defaultValue={
        defaultValue == null
          ? defaultValue
          : toPersianDigits(String(defaultValue))
      }
      placeholder={
        placeholder === undefined ? undefined : toPersianDigits(placeholder)
      }
      data-localized-digits="text"
      onChange={(event) => {
        localizeValue(event.currentTarget);
        props.onChange?.(event);
        onValueChange?.(toAsciiDigits(event.currentTarget.value));
      }}
    />
  );
}

// Covers native submissions and the FormData calls used by the React forms.
export default function InputNormalizer() {
  useEffect(() => {
    function normalizeForm({ target, formData }: FormDataEvent) {
      if (!(target instanceof HTMLFormElement)) return;
      for (const field of Array.from(target.elements)) {
        if (
          !(
            field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement
          )
        )
          continue;
        const mode = field.dataset.localizedDigits;
        if (!mode || !field.name || field.matches(":disabled")) continue;
        const values = formData.getAll(field.name);
        if (values.length !== 1 || typeof values[0] !== "string") continue;
        const value = (mode === "amount" ? ungroup : mode === "decimal" ? toAsciiDecimal : toAsciiDigits)(
          values[0],
        );
        if (value !== values[0]) formData.set(field.name, value);
      }
    }

    document.addEventListener("formdata", normalizeForm, true);
    return () => document.removeEventListener("formdata", normalizeForm, true);
  }, []);
  return null;
}
