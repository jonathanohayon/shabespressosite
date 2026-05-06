"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  COUNTRIES,
  countryName,
  findCountry,
  flagEmoji,
  normalize,
} from "@/lib/countries";

type Props = {
  value: string;
  onChange: (code: string) => void;
  locale: string;
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
};

const LABELS: Record<string, { label: string; placeholder: string; search: string; empty: string }> = {
  fr: {
    label: "Pays",
    placeholder: "Sélectionner un pays…",
    search: "Rechercher un pays…",
    empty: "Aucun pays trouvé",
  },
  en: {
    label: "Country",
    placeholder: "Select a country…",
    search: "Search a country…",
    empty: "No country found",
  },
  he: {
    label: "מדינה",
    placeholder: "בחר מדינה…",
    search: "חפש מדינה…",
    empty: "לא נמצאה מדינה",
  },
};

export default function CountrySelect({
  value,
  onChange,
  locale,
  label,
  placeholder,
  searchPlaceholder,
}: Props) {
  const t = LABELS[locale] ?? LABELS.fr;
  const lblText = label ?? t.label;
  const phText = placeholder ?? t.placeholder;
  const searchText = searchPlaceholder ?? t.search;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const selected = findCountry(value);
  const selectedName = selected ? countryName(selected.code, locale) : "";

  const localized = useMemo(
    () =>
      COUNTRIES.map((c) => ({
        code: c.code,
        name: countryName(c.code, locale),
        fallback: c.name,
      })).sort((a, b) => a.name.localeCompare(b.name, locale)),
    [locale],
  );

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return localized;
    return localized.filter(
      (c) =>
        normalize(c.name).includes(q) ||
        normalize(c.fallback).includes(q) ||
        c.code.toLowerCase().includes(q),
    );
  }, [query, localized]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-idx="${activeIdx}"]`,
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIdx, open]);

  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const c = filtered[activeIdx];
      if (c) pick(c.code);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative">
      <label className="block text-xs uppercase tracking-widest text-[#7a5c45] mb-2">
        {lblText}
      </label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full px-4 py-3 rounded-xl border border-[rgba(196,82,26,0.2)] bg-white text-[#1c0f08] focus:outline-none focus:border-[#c4521a] flex items-center justify-between gap-2 text-left"
      >
        <span className="flex items-center gap-2 truncate">
          {selected ? (
            <>
              <span className="text-xl leading-none">{flagEmoji(selected.code)}</span>
              <span className="truncate">{selectedName}</span>
            </>
          ) : (
            <span className="text-[#7a5c45]">{phText}</span>
          )}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`text-[#7a5c45] transition-transform shrink-0 ${open ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-full rounded-xl border border-[rgba(196,82,26,0.2)] bg-white shadow-lg overflow-hidden">
          <div className="p-2 border-b border-[rgba(196,82,26,0.15)]">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={searchText}
              className="w-full px-3 py-2 rounded-lg border border-[rgba(196,82,26,0.2)] bg-white text-sm text-[#1c0f08] focus:outline-none focus:border-[#c4521a]"
            />
          </div>
          <div
            ref={listRef}
            role="listbox"
            className="max-h-72 overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-[#7a5c45]">
                {t.empty}
              </div>
            ) : (
              filtered.map((c, i) => {
                const active = i === activeIdx;
                const isSelected = c.code === value;
                return (
                  <button
                    key={c.code}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-idx={i}
                    onMouseEnter={() => setActiveIdx(i)}
                    onClick={() => pick(c.code)}
                    className={`w-full flex items-center gap-3 px-4 py-2 text-left text-sm transition ${
                      active ? "bg-[#c4521a]/10" : ""
                    } ${isSelected ? "text-[#c4521a] font-semibold" : "text-[#1c0f08]"}`}
                  >
                    <span className="text-xl leading-none">{flagEmoji(c.code)}</span>
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="text-xs text-[#7a5c45] tabular-nums">{c.code}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
