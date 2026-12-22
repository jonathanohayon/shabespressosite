import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Certificates from "@/components/home/Certificates";
import Faq from "@/components/home/Faq";
import FinalCta from "@/components/home/FinalCta";
import Hero from "@/components/home/Hero";
import Machines from "@/components/home/Machines";
import RevealOnScroll from "@/components/home/RevealOnScroll";
import Reviews from "@/components/home/Reviews";
import Shipping from "@/components/home/Shipping";
import Steps from "@/components/home/Steps";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Home.meta" });
  return pageMetadata({ locale, path: "", title: t("title"), description: t("description") });
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Hero />
      <Steps />
      <Machines />
      <Reviews />
      <Certificates />
      <Faq />
      <Shipping />
      <FinalCta />
      <RevealOnScroll />
    </>
  );
}
