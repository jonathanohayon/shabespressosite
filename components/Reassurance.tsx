import { useTranslations } from "next-intl";
import { ONLINE_PAYMENT_OPEN } from "@/config/payment";
import { Link } from "@/lib/navigation";

/** Only promises the shop already makes elsewhere; each leads to its terms. */
const POINTS = [
  { key: "warranty", href: "/shipping-returns#warranty", icon: "M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5" },
  { key: "pickup", href: "/pickup-points", icon: "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5" },
  { key: "payment", icon: "M5.5 10.5h13v10h-13zM8 10.5V7a4 4 0 0 1 8 0v3.5M12 14.5v2" },
  { key: "certificates", href: "/certificates", icon: "M6 3h12v18H6zM9 7.5h6M9 11h6M9.5 16l1.8 1.8 3.2-3.3" },
  { key: "delivery", href: "/shipping-returns#delivery", icon: "M2.5 6.5h12v10h-12zM14.5 10h4l3 3.5v3h-7M6.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4" },
  { key: "returns", href: "/shipping-returns#cancel", icon: "M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4" },
] as const;

const SHOWN = POINTS.filter(({ key }) => ONLINE_PAYMENT_OPEN || key !== "payment");

type Props = {
  /** For the cart: leaving it would lose what the buyer has typed. */
  newTab?: boolean;
  /** The warranty, the certificates and the pickup are the machines'. */
  accessory?: boolean;
  className?: string;
};

export default function Reassurance({ newTab, accessory, className = "" }: Props) {
  const t = useTranslations("Reassurance");

  return (
    <ul aria-label={t("label")} className={`grid gap-x-6 text-sm sm:grid-cols-2 ${className}`}>
      {SHOWN.filter(({ key }) => !accessory || (key !== "warranty" && key !== "certificates" && key !== "pickup")).map((point) => (
        <li key={point.key} className="flex min-h-11 items-center gap-3 text-muted">
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
          >
            <path d={point.icon} />
          </svg>
          {"href" in point ? (
            <Link
              href={point.href}
              {...(newTab ? { target: "_blank", rel: "noopener" } : {})}
              className="flex min-h-11 items-center underline-offset-4 hover:text-copper hover:underline"
            >
              {t(point.key)}
              {newTab && <span className="sr-only"> {t("newTab")}</span>}
            </Link>
          ) : (
            t(point.key)
          )}
        </li>
      ))}
    </ul>
  );
}
