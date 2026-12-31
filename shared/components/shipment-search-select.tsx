"use client";

import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import { useState, type ReactNode } from "react";

const pageSize = 48;

export type ShipmentOption = {
  id: string | number;
  name: string;
  province?: string;
};

function fold(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640\u200c\u200d\s]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک");
}

function highlighted(text: string, input: string) {
  const query = fold(input);
  const index = fold(text).indexOf(query);
  if (!query || index < 0) return text;
  const letters = text
    .split("")
    .flatMap((character, position) => (fold(character) ? [position] : []));
  if (letters.length !== fold(text).length) return text;
  const start = letters[index];
  const end = letters[index + query.length - 1] + 1;
  if (start === undefined || !Number.isFinite(end)) return text;
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export default function ShipmentSearchSelect<T extends ShipmentOption>({
  options,
  value,
  onChange,
  label,
  placeholder,
  emptyMessage,
  error,
  sticky,
  filterOptions,
  getOptionLabel = (item) => item.name,
  openOnFocus = false,
  required = true,
  inlineMenu = false,
  addressInput,
  inputValue,
  onType,
}: {
  options: T[];
  value: T | null;
  onChange: (value: T | null) => void;
  label: string;
  placeholder: string;
  emptyMessage: string;
  error?: string;
  sticky?: T;
  filterOptions?: (rows: T[], state: { inputValue: string }) => T[];
  getOptionLabel?: (item: T) => string;
  openOnFocus?: boolean;
  required?: boolean;
  inlineMenu?: boolean;
  inputValue?: string;
  onType?: (value: string) => void;
  addressInput?: {
    value: string;
    onType: (value: string) => void;
    open: boolean;
    onClose: () => void;
    search: () => void;
    cityAction: ReactNode;
    searchAction: ReactNode;
  };
}) {
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [cityOpen, setCityOpen] = useState(false);
  return (
    <Autocomplete
      className="shipment-search"
      disablePortal={inlineMenu}
      freeSolo={Boolean(addressInput)}
      clearOnBlur={!addressInput}
      forcePopupIcon={!addressInput}
      inputValue={addressInput?.value ?? inputValue}
      open={inlineMenu ? (addressInput?.open ?? cityOpen) : undefined}
      onOpen={inlineMenu ? () => { if (!addressInput) setCityOpen(true); } : undefined}
      onClose={inlineMenu ? () => {
        setCityOpen(false);
        addressInput?.onClose();
      } : undefined}
      options={options}
      value={value}
      openOnFocus={openOnFocus}
      getOptionKey={(item) => typeof item === "string" ? item : item.id}
      getOptionLabel={(item) => typeof item === "string" ? item : getOptionLabel(item)}
      isOptionEqualToValue={(a, b) => typeof b !== "string" && a.id === b.id}
      onChange={(_, item) => {
        if (typeof item !== "string" && (item || !addressInput)) onChange(item);
      }}
      onInputChange={(_, input, reason) => {
        setVisibleCount(pageSize);
        if (reason === "input" || reason === "clear") (addressInput?.onType ?? onType)?.(input);
      }}
      onKeyDown={(event) => {
        if (addressInput && !addressInput.open && event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.defaultMuiPrevented = true;
          addressInput.search();
        }
      }}
      noOptionsText={emptyMessage}
      clearText="پاک کردن"
      openText="نمایش گزینه‌ها"
      closeText="بستن"
      slotProps={{
        popper: inlineMenu ? { className: "shipment-search-inline-popper" } : undefined,
        paper: { className: "shipment-search-menu", dir: "rtl" },
        listbox: {
          onScroll: (event) => {
            const list = event.currentTarget;
            if (
              list.childElementCount >= visibleCount + (sticky ? 1 : 0) &&
              list.scrollHeight - list.scrollTop - list.clientHeight < 48
            ) {
              setVisibleCount(visibleCount + pageSize);
            }
          },
        },
      }}
      filterOptions={filterOptions ?? ((rows, { inputValue }) => {
        const query = fold(inputValue);
        const matches = rows.filter((item) => item.id !== sticky?.id);
        if (!query) {
          const visible = matches.slice(0, visibleCount);
          return sticky ? [...visible, sticky] : visible;
        }
        const ranked = matches
          .flatMap((item) => {
            const name = fold(item.name);
            const rank =
              name === query
                ? 0
                : name.startsWith(query)
                  ? 1
                  : name.includes(query)
                    ? 2
                    : fold(item.province || "").includes(query)
                      ? 3
                      : 4;
            return rank === 4 ? [] : [{ item, rank, length: name.length }];
          })
          .sort((a, b) => a.rank - b.rank || a.length - b.length);
        const visible = ranked.slice(0, visibleCount).map(({ item }) => item);
        return sticky ? [...visible, sticky] : visible;
      })}
      renderOption={({ key, ...props }, item, { inputValue }) => (
        <li
          key={key}
          {...props}
          data-sticky={item.id === sticky?.id || undefined}
        >
          <span>{highlighted(item.name, inputValue)}</span>
          {item.province && <small>استان {item.province}</small>}
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          slotProps={addressInput ? {
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, maxLength: 500 },
            input: {
              ...params.slotProps.input,
              startAdornment: addressInput.cityAction,
              endAdornment: <>{addressInput.searchAction}{params.slotProps.input.endAdornment}</>,
            },
          } : params.slotProps}
          size="small"
          required={required}
          label={label}
          placeholder={placeholder}
          error={Boolean(error)}
          helperText={error}
        />
      )}
    />
  );
}
