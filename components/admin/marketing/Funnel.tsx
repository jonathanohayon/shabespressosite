import type { VisitFigures } from "@/lib/marketing/types";
import { formatCount, formatPercent } from "../format";

export const STEPS: { key: keyof VisitFigures; label: string }[] = [
  { key: "visits", label: "Visites du site" },
  { key: "products", label: "Page produit vue" },
  { key: "carts", label: "Panier ouvert" },
  { key: "checkouts", label: "Paiement commencé" },
  { key: "orders", label: "Commande" },
];

/** Each bar against the visits; between two bars, the share that left. */
export default function Funnel({ figures }: { figures: VisitFigures }) {
  const top = Math.max(1, figures.visits);
  const lost = STEPS.map(({ key }, i) => {
    const before = i ? figures[STEPS[i - 1].key] : 0;
    return before > 0 ? Math.max(0, 1 - figures[key] / before) : null;
  });
  const worst = Math.max(...lost.map((l) => l ?? 0));

  return (
    <ol>
      {STEPS.map(({ key, label }, i) => {
        const left = lost[i];
        return (
          <li key={key}>
            {left !== null && (
              <p className={`my-1.5 border-l-2 py-1 pl-3 text-sm ${left === worst && worst > 0 ? "border-danger font-semibold text-danger" : "border-line text-muted"}`}>
                <span aria-hidden="true">↓ </span>
                {formatPercent(left)} partent ici
                {left === worst && worst > 0 && ", la plus grosse perte"}
              </p>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm">{label}</span>
              <span className="font-semibold tabular-nums">{formatCount(figures[key])}</span>
            </div>
            <div className="mt-1 h-5 rounded-r bg-sand" aria-hidden="true">
              <div className="h-full rounded-r bg-copper" style={{ width: `${Math.min(100, (figures[key] / top) * 100)}%`, minWidth: figures[key] ? 3 : 0 }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
