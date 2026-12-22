"use client";

/** Most often the database does not answer. */
export default function PanelError({ reset }: { reset: () => void }) {
  return (
    <section role="alert" className="panel px-6 py-14 text-center">
      <h1 className="text-xl font-semibold">Données indisponibles</h1>
      <p className="mx-auto mt-2 max-w-md text-muted">
        Cette page n’a pas pu charger ses données. La boutique, elle, continue d’afficher les machines.
      </p>
      <button type="button" className="btn btn-quiet mt-6" onClick={reset}>Réessayer</button>
    </section>
  );
}
