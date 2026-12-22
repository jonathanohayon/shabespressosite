import { useTranslations } from "next-intl";
import { WHATSAPP_URL } from "@/components/info/contact";

/** The shop knows this order as paid: no means of payment, no "try again". */
export default function AlreadyPaid({ order }: { order: string }) {
  const t = useTranslations("Payment.alreadyPaid");
  return (
    <>
      <p className="font-semibold">{t("title")}</p>
      <p className="mt-2">{t("text", { order })}</p>
      <a
        href={`${WHATSAPP_URL}?text=${encodeURIComponent(t("message", { order }))}`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary mt-5"
      >
        {t("write")}
      </a>
    </>
  );
}
