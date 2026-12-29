"use client";

import { useId, useMemo } from "react";
import { COUNTRIES, countryName } from "@/lib/countries";

type Props = {
  value: string;
  onChange: (code: string) => void;
  locale: string;
  label: string;
  /** Shown while nothing is chosen. */
  placeholder: string;
  invalid?: boolean;
};

/** The countries a parcel is sent to from Israel. Native select: works with the phone picker, the keyboard and browser autofill. */
export default function CountrySelect({ value, onChange, locale, label, placeholder, invalid = false }: Props) {
  const id = useId();
  const countries = useMemo(
    () =>
      COUNTRIES.filter(({ code }) => code !== "IL").map((c) => ({ code: c.code, name: countryName(c.code, locale) })).sort((a, b) =>
        a.name.localeCompare(b.name, locale),
      ),
    [locale],
  );

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        name="country"
        autoComplete="country"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        aria-invalid={invalid || undefined}
        className={`h-12 w-full rounded-lg border bg-surface px-3 text-base text-ink ${invalid ? "border-danger" : "border-line"}`}
      >
        <option value="" disabled>{placeholder}</option>
        {countries.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
