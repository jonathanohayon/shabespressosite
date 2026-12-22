import Link from "next/link";
import AdminNav from "@/components/admin/AdminNav";
import { SENDER_IS_TEST } from "@/config/brand";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <AdminNav />
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-6xl">
          {SENDER_IS_TEST && (
            <p role="note" className="panel mb-6 border-danger px-4 py-3 sm:px-5">
              <strong className="font-semibold text-danger">Les acheteurs ne reçoivent peut-être pas leur confirmation de commande.</strong>{" "}
              Le site envoie ses e-mails depuis une adresse de test. Une fois le domaine de la boutique vérifié, renvoyez les confirmations échouées depuis{" "}
              <Link href="/admin/commandes?filtre=a-traiter" className="underline underline-offset-4">les commandes à traiter</Link>.
            </p>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
