import type { PickupPoint } from "@/lib/catalog/types";

const FIELDS = [
  { key: "address", label: "Adresse", rows: 2 },
  { key: "hours", label: "Horaires", rows: 3 },
  { key: "instructions", label: "Consignes", rows: 3 },
] as const;

type Props = {
  city: PickupPoint;
  languages: readonly { code: "fr" | "en" | "he"; label: string }[];
  /** A point just added shows everything there is to fill in. */
  startOpen?: boolean;
  onChange: (change: Partial<PickupPoint>) => void;
};

/** Everything a buyer needs to collect an order. All of it is public on the site. */
export default function PickupFields({ city, languages, startOpen, onChange }: Props) {
  const contact = [city.contact, city.phone].map((text) => text.trim()).filter(Boolean).join(", ");
  return (
    <details open={startOpen} className="group mt-2">
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm">
        <span className="underline underline-offset-4">Adresse, horaires et contact</span>
        <span className="text-muted group-open:hidden"> · {contact || "aucun contact"}</span>
      </summary>
      <p className="text-sm text-muted">
        Visible par tous sur le site. Laissez vide ce que vous ne voulez pas afficher ; un texte rempli doit l’être dans
        les trois langues.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label>
          <span className="text-sm">Nom du contact</span>
          <input
            maxLength={60}
            value={city.contact}
            onChange={(e) => onChange({ contact: e.target.value })}
            className="field mt-1"
          />
        </label>
        <label>
          <span className="text-sm">Téléphone</span>
          <input
            type="tel"
            dir="ltr"
            maxLength={30}
            value={city.phone}
            onChange={(e) => onChange({ phone: e.target.value })}
            className="field mt-1"
          />
        </label>
      </div>
      {FIELDS.map(({ key, label, rows }) => (
        <fieldset key={key} className="mt-4">
          <legend className="font-semibold">{label}</legend>
          <div className="mt-1 grid gap-4 sm:grid-cols-3">
            {languages.map(({ code, label: language }) => (
              <label key={code}>
                <span className="text-sm">{language}</span>
                <textarea
                  rows={rows}
                  maxLength={500}
                  value={city[key][code]}
                  dir={code === "he" ? "rtl" : undefined}
                  lang={code}
                  onChange={(e) => onChange({ [key]: { ...city[key], [code]: e.target.value } })}
                  className="field mt-1"
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </details>
  );
}
