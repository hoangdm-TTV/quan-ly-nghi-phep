"use client";

import { useEffect, useState } from "react";

type Props = {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
};

function formatForDisplay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function parseDisplayDate(value: string): string | undefined {
  if (!value) return "";
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return undefined;

  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1900 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${yearText}-${monthText}-${dayText}`;
}

export default function DateFilterInput({
  id,
  name,
  value,
  onChange,
  className,
}: Props) {
  const [draft, setDraft] = useState(() => formatForDisplay(value));
  const [touched, setTouched] = useState(false);
  const parsedDraft = parseDisplayDate(draft);
  const hasError = touched && parsedDraft === undefined;

  useEffect(() => {
    setDraft(formatForDisplay(value));
  }, [value]);

  return (
    <>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={10}
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        value={draft}
        aria-invalid={hasError}
        aria-describedby={hasError ? `${id}-format-error` : undefined}
        onChange={(event) => {
          const nextValue = event.target.value;
          setDraft(nextValue);
          const parsed = parseDisplayDate(nextValue);
          if (parsed !== undefined) onChange(parsed);
        }}
        onBlur={() => setTouched(true)}
        className={className}
      />
      {hasError && (
        <span
          id={`${id}-format-error`}
          className="mt-1 block text-xs text-rose-700"
        >
          Nhập ngày theo định dạng dd/mm/yyyy.
        </span>
      )}
      <input type="hidden" name={name} value={value} />
    </>
  );
}
