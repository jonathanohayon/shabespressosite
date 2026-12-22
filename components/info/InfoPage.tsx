import type { ReactNode } from "react";

/** Shared frame of the information pages: one title, one intro, a readable column. */
export function InfoPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="container-page py-12 md:py-20">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl leading-tight text-ink md:text-5xl">{title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">{intro}</p>
        <div className="mt-10">{children}</div>
      </div>
    </div>
  );
}

export function InfoSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="border-t border-line py-7">
      <h2 className="font-display text-2xl text-ink">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-muted">{children}</div>
    </section>
  );
}
