"use client";

import { useId, useState } from "react";

type Props = {
  title: string;
  note?: string;
  /** The same figures as text, for the table view. */
  table: { head: string[]; rows: string[][] };
  className?: string;
  children: React.ReactNode;
};

/** Frame of every chart: title, and a switch to the same data as a table. */
export default function ChartCard({ title, note, table, className = "", children }: Props) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();

  return (
    <section aria-labelledby={id} className={`panel min-w-0 p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id={id} className="font-semibold">{title}</h2>
          {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
        </div>
        <button
          type="button"
          aria-pressed={asTable}
          aria-label={`${title} : afficher en tableau`}
          onClick={() => setAsTable(!asTable)}
          className="-my-2 -mr-2 min-h-11 shrink-0 rounded-lg px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
        >
          {asTable ? "Graphique" : "Tableau"}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-auto" tabIndex={0} role="region" aria-label={`${title}, tableau`}>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr>
                {table.head.map((h, i) => (
                  <th key={h} scope="col" className={`sticky top-0 bg-surface py-2 font-semibold ${i ? "pl-4 text-right" : "text-left"}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row[0]} className="border-t border-line">
                  {row.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row" className="py-2 text-left font-normal">{cell}</th>
                    ) : (
                      <td key={i} className="py-2 pl-4 text-right">{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
