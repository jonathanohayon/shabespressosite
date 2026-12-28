"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Coupon } from "@/lib/coupons/types";
import { adminRequest, saveFailure } from "../api";
import Badge from "../Badge";
import ConfirmDialog from "../ConfirmDialog";
import { formatDayShort } from "../format";
import { appliesTo, couponStatus, gives, type CouponStatus, type SharedMachine } from "./coupon";
import ShareCoupon from "./ShareCoupon";

const STATUS: Record<CouponStatus, { text: string; tone: "good" | "bad" | "quiet" }> = {
  active: { text: "Actif", tone: "good" },
  scheduled: { text: "Programmé", tone: "quiet" },
  expired: { text: "Expiré", tone: "quiet" },
  used_up: { text: "Épuisé", tone: "quiet" },
  inactive: { text: "Désactivé", tone: "quiet" },
};

const COLUMNS = "xl:grid xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_9rem_5.5rem_6.5rem_11rem] xl:items-center xl:gap-4";
const ACTION = "min-h-11 underline underline-offset-4 hover:text-copper disabled:text-muted";

type Props = {
  coupons: Coupon[];
  machines: SharedMachine[];
  today: string;
  /** The public address of the shop, for the links. */
  origin: string;
  /** Id of the coupon whose link shows on arrival: the one just created. */
  share: string | null;
};

export default function CouponList({ coupons, machines, today, origin, share }: Props) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<Coupon | null>(null);
  const [sharing, setSharing] = useState(share);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function send(coupon: Coupon, path: string, method: "POST" | "DELETE", body?: object) {
    setBusy(true);
    setFailed(null);
    const { status } = await adminRequest(`coupons/${encodeURIComponent(coupon.id)}${path}`, method, body);
    setBusy(false);
    setDeleting(null);
    if (status !== 200 && status !== 204) setFailed(status === 404 ? `${coupon.code} n’existe plus : il a déjà été supprimé.` : saveFailure(status));
    if (status !== 503) router.refresh();
  }

  const shared = coupons.find((c) => c.id === sharing);
  function closeShare() {
    setSharing(null);
    // Reloading the page must not open it again.
    window.history.replaceState(null, "", "/admin/coupons");
  }

  if (coupons.length === 0) {
    return <p className="panel mt-6 px-6 py-14 text-center text-muted">Aucun coupon pour l’instant. Créez le premier avec « Nouveau coupon ».</p>;
  }

  return (
    <>
      <p role="alert" className="mt-4 text-danger empty:hidden">{failed}</p>
      <div className="panel mt-6">
        <div aria-hidden="true" className={`hidden border-b border-line px-5 py-3 text-sm text-muted ${COLUMNS}`}>
          <span>Code</span><span>Donne</span><span>Dates</span><span>Utilisé</span><span>État</span><span />
        </div>
        <ul className="divide-y divide-line">
          {coupons.map((c) => {
            const status = STATUS[couponStatus(c, today)];
            return (
              <li key={c.id} className={`px-4 py-4 text-sm xl:px-5 xl:py-3 ${COLUMNS}`}>
                <div className="min-w-0">
                  <p className="font-semibold break-words">{c.code}</p>
                  <p className="break-words text-muted">{c.name}</p>
                </div>
                <div className="mt-2 xl:mt-0">
                  <span className="font-semibold">{gives(c)}</span>
                  <span className="block text-muted">{appliesTo(c, machines)}</span>
                </div>
                <p className="mt-2 xl:mt-0">
                  {`Dès le ${formatDayShort(c.startsOn)}`}
                  <span className="text-muted xl:block"><span className="xl:hidden">, </span>{c.endsOn ? `jusqu’au ${formatDayShort(c.endsOn)}` : "sans fin"}</span>
                </p>
                <p className="mt-1 tabular-nums xl:mt-0">
                  <span className="text-muted xl:sr-only">Utilisé : </span>{c.uses}{c.maxUses === null ? <span className="text-muted"> fois</span> : ` / ${c.maxUses}`}
                  {c.maxUses !== null && c.uses > c.maxUses && <span className="block text-danger">{c.uses - c.maxUses} de trop</span>}
                </p>
                <p className="mt-1 xl:mt-0"><span className="text-muted xl:sr-only">État : </span><Badge tone={status.tone}>{status.text}</Badge></p>
                <div className="mt-2 flex flex-wrap gap-x-5 xl:mt-0 xl:grid xl:grid-cols-2 xl:justify-items-start">
                  <button type="button" aria-label={`Partager ${c.code}`} onClick={() => setSharing(c.id)} className={`${ACTION} font-semibold`}>Partager</button>
                  <Link href={`/admin/coupons/${encodeURIComponent(c.id)}`} aria-label={`Modifier ${c.code}`} className={`inline-flex items-center ${ACTION}`}>Modifier</Link>
                  <button type="button" disabled={busy} aria-label={`${c.active ? "Désactiver" : "Réactiver"} ${c.code}`} onClick={() => send(c, "/active", "POST", { active: !c.active })} className={ACTION}>
                    {c.active ? "Désactiver" : "Réactiver"}
                  </button>
                  <button type="button" disabled={busy} aria-label={`Supprimer ${c.code}`} onClick={() => setDeleting(c)} className={`${ACTION} text-danger`}>Supprimer</button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {coupons.some((c) => c.maxUses !== null && c.uses > c.maxUses) && (
        <p className="mt-3 text-sm text-muted">« De trop » : plusieurs acheteurs ont payé au même moment avec les dernières utilisations. Leurs commandes sont valables.</p>
      )}
      {shared && <ShareCoupon coupon={shared} machines={machines} origin={origin} today={today} onClose={closeShare} />}
      {deleting && (
        <ConfirmDialog title={`Supprimer ${deleting.code} ?`} confirmLabel="Supprimer" cancelLabel="Garder" busy={busy} onConfirm={() => send(deleting, "", "DELETE")} onCancel={() => setDeleting(null)}>
          <p>Les acheteurs ne pourront plus utiliser ce code. Les commandes déjà passées ne changent pas.</p>
          <p className="text-muted">Pour l’arrêter un moment seulement, choisissez plutôt « Désactiver ».</p>
        </ConfirmDialog>
      )}
    </>
  );
}
