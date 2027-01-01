"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

const MARKETS = [
  { value: "", label: "Tous les pays" },
  { value: "IL", label: "Israël" },
  { value: "US", label: "États-Unis" },
];

type Props = {
  market: string;
  campaign: string;
  campaigns: { id: string; name: string }[];
  withMessaging: boolean;
  /** Nothing to leave out otherwise. */
  hasMessaging: boolean;
};

/** Each choice goes in the address: it can be kept, sent and reloaded. */
export default function Filters({ market, campaign, campaigns, withMessaging, hasMessaging }: Props) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const choose = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };

  return (
    <div aria-busy={pending} className={`mt-4 grid gap-3 sm:flex sm:flex-wrap sm:items-center ${pending ? "opacity-60" : ""}`}>
      <div role="group" aria-label="Pays" className="grid grid-cols-3 rounded-lg border border-line bg-surface p-1 sm:flex">
        {MARKETS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={market === value}
            onClick={() => choose("pays", value)}
            className="min-h-9 cursor-pointer rounded-md px-2 text-sm whitespace-nowrap text-muted hover:text-ink aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-paper sm:px-4"
          >
            {label}
          </button>
        ))}
      </div>
      <select aria-label="Campagne" value={campaign} onChange={(e) => choose("campagne", e.target.value)} className="field text-sm sm:w-72">
        <option value="">Toutes les campagnes</option>
        {campaigns.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      {hasMessaging && !campaign && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={withMessaging} onChange={(e) => choose("whatsapp", e.target.checked ? "1" : "")} className="size-5 accent-copper" />
          Compter les visites des pubs WhatsApp
        </label>
      )}
    </div>
  );
}
