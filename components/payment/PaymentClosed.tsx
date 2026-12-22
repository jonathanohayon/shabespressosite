import { useTranslations } from "next-intl";
import { WHATSAPP_URL } from "@/components/info/contact";

type Props = { items: { name: string; quantity: number }[] };

/** Takes the place of the whole checkout while `ONLINE_PAYMENT_OPEN` is false. */
export default function PaymentClosed({ items }: Props) {
  const t = useTranslations("Payment.closed");
  const message = [t("message"), ...items.map(({ name, quantity }) => `${quantity} × ${name}`)].join("\n");

  return (
    <>
      <h2 className="font-display text-2xl font-bold">{t("title")}</h2>
      <p className="mt-3 leading-relaxed text-muted">{t("text")}</p>
      <a
        href={items.length ? `${WHATSAPP_URL}?text=${encodeURIComponent(message)}` : WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary mt-6 w-full sm:w-auto"
      >
        {t("button")}
      </a>
    </>
  );
}
