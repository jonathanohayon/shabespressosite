"use client";

import { Link } from "@/lib/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/context/CartContext";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

type Status = "verifying" | "ok" | "failed";

export default function SuccessPage() {
  const { clearCart } = useCart();
  const t = useTranslations("Success");
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>("verifying");
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.top && window.top !== window.self) {
      window.top.location.href = window.location.href;
      return;
    }

    const params: Record<string, string> = {};
    searchParams.forEach((v, k) => (params[k] = v));

    if (Object.keys(params).length === 0) {
      setStatus("ok");
      clearCart();
      return;
    }

    fetch("/api/hyp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.ok) {
          setStatus("ok");
          let pending: unknown = null;
          try {
            const raw = localStorage.getItem("shabespresso:pending-order");
            if (raw) {
              pending = JSON.parse(raw);
              localStorage.removeItem("shabespresso:pending-order");
            }
          } catch {}
          clearCart();
          if (pending) {
            const orderId = params.Order || params.OrderId || "";
            const payload = JSON.stringify({ ...(pending as object), orderId });
            fetch("/api/yeshinvoice/send", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: payload,
            }).catch(() => {});
            fetch("/api/email/order-confirmation", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: payload,
            }).catch(() => {});
          }
        } else {
          setStatus("failed");
          setErrorCode(data.ccode ?? "unknown");
        }
      })
      .catch(() => {
        setStatus("failed");
        setErrorCode("network");
      });
  }, [searchParams, clearCart]);

  if (status === "verifying") {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="text-6xl mb-6 animate-pulse">⏳</div>
        <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#1c0f08] mb-4">
          Vérification du paiement…
        </h1>
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="text-6xl mb-6">❌</div>
        <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-4">
          Paiement non confirmé
        </h1>
        <p className="text-[#7a5c45] mb-2">
          La signature Hyp n&apos;a pas pu être validée (code {errorCode}).
        </p>
        <p className="text-[#9a7255] text-sm mb-10">
          Aucun débit n&apos;a été effectué si le code est différent de 0.
        </p>
        <Link
          href="/cart"
          className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase"
        >
          Retour au panier
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-24 text-center">
      <div className="text-6xl mb-6">{t("icon")}</div>
      <h1 className="font-[family-name:var(--font-playfair)] text-4xl font-bold text-[#1c0f08] mb-4">
        {t("title")}
      </h1>
      <p className="text-[#7a5c45] mb-2">{t("desc")}</p>
      <p className="text-[#9a7255] text-sm mb-10">{t("delivery")}</p>
      <Link
        href="/"
        className="btn-gold inline-block px-10 py-4 rounded-full text-sm tracking-widest uppercase"
      >
        {t("back")}
      </Link>
    </div>
  );
}
