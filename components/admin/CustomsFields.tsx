import { COUNTRIES, findCountry } from "@/lib/countries";

/** As typed: "2,7" is 2.7. */
export type CustomsRow = { country: string; duty: string; vat: string };

type Props = { rows: CustomsRow[]; onChange: (rows: CustomsRow[]) => void };

export default function CustomsFields({ rows, onChange }: Props) {
  const listed = new Set(rows.map(({ country }) => country));
  // Its own French names, in its own order: Node and browsers neither name nor sort all countries alike.
  const others = COUNTRIES.filter(({ code }) => code !== "IL" && !listed.has(code));
  const place = ({ country }: CustomsRow) => COUNTRIES.findIndex(({ code }) => code === country);
  const edit = (country: string, change: Partial<CustomsRow>) =>
    onChange(rows.map((row) => (row.country === country ? { ...row, ...change } : row)));

  return (
    <fieldset className="panel p-4 sm:p-6">
      <legend className="float-left w-full text-lg font-semibold">Frais de douane par pays</legend>
      <div className="clear-both pt-2">
        <p className="max-w-2xl text-sm text-muted">
          Ajoutés au total du client pour les machines où « Frais de douane » est activé, dans Produits & prix. Les droits se
          calculent sur la machine et sa livraison, puis la TVA du pays sur le tout. Pour un pays absent de cette liste, le
          client ne peut pas commander ces machines : il doit d’abord vous écrire.
        </p>
        {rows.length > 0 && (
          <div className="mt-4 max-w-2xl overflow-x-auto">
            <table className="w-full text-start">
              <thead>
                <tr className="text-sm text-muted">
                  <th scope="col" className="pb-2 text-start font-normal">Pays</th>
                  <th scope="col" className="w-28 pb-2 text-start font-normal">Droits (%)</th>
                  <th scope="col" className="w-28 pb-2 text-start font-normal">TVA (%)</th>
                  <th scope="col" className="w-20"><span className="sr-only">Retirer</span></th>
                </tr>
              </thead>
              <tbody>
                {[...rows].sort((a, b) => place(a) - place(b)).map(({ country, duty, vat }) => {
                  const name = findCountry(country)?.name ?? country;
                  return (
                    <tr key={country}>
                      <th scope="row" className="py-1 pe-3 text-start font-medium">{name}</th>
                      <td className="py-1 pe-3">
                        <input aria-label={`Droits, ${name}`} inputMode="decimal" value={duty} onChange={(e) => edit(country, { duty: e.target.value })} className="field" />
                      </td>
                      <td className="py-1 pe-3">
                        <input aria-label={`TVA, ${name}`} inputMode="decimal" value={vat} onChange={(e) => edit(country, { vat: e.target.value })} className="field" />
                      </td>
                      <td className="py-1 text-end">
                        <button
                          type="button"
                          aria-label={`Retirer ${name}`}
                          className="min-h-11 text-sm text-muted underline underline-offset-4 hover:text-ink"
                          onClick={() => onChange(rows.filter((row) => row.country !== country))}
                        >
                          Retirer
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <label className="mt-4 block sm:max-w-xs">
          <span className="text-sm">Ajouter un pays</span>
          <select value="" onChange={(e) => onChange([...rows, { country: e.target.value, duty: "", vat: "" }])} className="field mt-1">
            <option value="" disabled>Choisir…</option>
            {others.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
      </div>
    </fieldset>
  );
}
