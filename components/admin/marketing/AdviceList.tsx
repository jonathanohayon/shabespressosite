import type { Advice } from "./advice";

/** Numbered: the first is the one to do first. */
export default function AdviceList({ advice }: { advice: Advice[] }) {
  return (
    <section aria-labelledby="conseils" className="panel mt-4 p-4 sm:p-6">
      <h2 id="conseils" className="text-lg font-semibold">Ce que les chiffres conseillent</h2>
      <p className="mt-0.5 text-sm text-muted">Calculé à partir des chiffres de cette page, du plus utile au moins urgent.</p>
      {advice.length === 0 ? (
        <p className="mt-4">Pas encore assez de chiffres sur cette sélection pour conseiller quelque chose de sûr. Choisissez une période plus longue.</p>
      ) : (
        <ol className="mt-5 grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
          {advice.map(({ id, title, because, then }, i) => (
            <li key={id} className="grid grid-cols-[2rem_1fr] gap-3">
              <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-sand text-sm font-semibold">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="leading-8 font-semibold text-balance">{title}</h3>
                <p className="mt-0.5">{because}</p>
                <p className="mt-1 text-sm text-muted">{then}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
