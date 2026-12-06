"use client";

import Popper from "@mui/material/Popper";
import useAutocomplete from "@mui/material/useAutocomplete";
import { toAsciiDigits, toPersianDigits } from "@/lib/digits";
import { useState } from "react";

type Suggestion = string | { value: string; detail: string };

export default function SuggestedInput({
  label,
  options,
  className,
  name,
  value,
  defaultValue = "",
  maxLength,
  placeholder,
  required,
  onValueChange,
}: {
  label: string;
  options: Suggestion[];
  className?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  maxLength?: number;
  placeholder?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const [draft, setDraft] = useState(defaultValue);
  const {
    anchorEl,
    setAnchorEl,
    popupOpen,
    groupedOptions,
    getRootProps,
    getInputLabelProps,
    getInputProps,
    getListboxProps,
    getOptionProps,
  } = useAutocomplete<Suggestion, false, false, true>({
    freeSolo: true,
    openOnFocus: true,
    options,
    inputValue: toPersianDigits(value ?? draft),
    getOptionLabel: (option) =>
      toPersianDigits(typeof option === "string" ? option : option.value),
    getOptionKey: (option) =>
      typeof option === "string" ? option : option.value + option.detail,
    onInputChange: (_, next) => {
      const normalized = toAsciiDigits(next);
      if (value === undefined) setDraft(normalized);
      onValueChange?.(normalized);
    },
  });

  return (
    <div {...getRootProps()} ref={setAnchorEl} className={className}>
      <label {...getInputLabelProps()}>
        {label}
        {required && <span className="required"> *</span>}
        <input
          {...getInputProps()}
          name={name}
          required={required}
          maxLength={maxLength}
          placeholder={placeholder}
          data-localized-digits="text"
        />
      </label>
      <Popper
        open={popupOpen && Boolean(groupedOptions.length)}
        anchorEl={anchorEl}
        container={anchorEl?.closest("dialog") || undefined}
        placement="bottom"
        dir="rtl"
        sx={{ width: anchorEl?.getBoundingClientRect().width, zIndex: 1400 }}
        modifiers={[
          { name: "offset", options: { offset: [0, 6] } },
          { name: "preventOverflow", options: { padding: 12 } },
          { name: "flip", options: { padding: 12 } },
        ]}
      >
        <ul {...getListboxProps()} className="suggestion-menu">
          {groupedOptions.map((option, index) => {
            const { key, ...props } = getOptionProps({ option, index });
            return (
              <li key={key} {...props}>
                <span>
                  {toPersianDigits(
                    typeof option === "string" ? option : option.value,
                  )}
                </span>
                {typeof option !== "string" && (
                  <small className="muted">{option.detail}</small>
                )}
              </li>
            );
          })}
        </ul>
      </Popper>
    </div>
  );
}
