import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Cart" });
  // A cart is personal and always empty for a crawler.
  return { title: `${t("title")} | Shabespresso`, robots: { index: false } };
}

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
