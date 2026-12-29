import Image from "next/image";

/** The owners' marks in colour, from activemerchant/payment_icons (MIT). */
const LOGOS = {
  visa: "Visa",
  mastercard: "Mastercard",
  googlepay: "Google Pay",
  applepay: "Apple Pay",
  paypal: "PayPal",
  bit: "bit",
};

type Props = {
  id: keyof typeof LOGOS;
  /** The name is written beside it. */
  decorative?: boolean;
  className?: string;
};

export default function PaymentLogo({ id, decorative, className = "h-6" }: Props) {
  return <Image src={`/payment/${id}.svg`} alt={decorative ? "" : LOGOS[id]} width={38} height={24} unoptimized className={`w-auto ${className}`} />;
}
