import type { Locale } from "@/config/locales";

/** A text in every supported language. French is the reference. */
export type Localized<T> = { fr: T; en: T; he: T };

export type Spec = { label: string; value: string };

export type Product = {
  id: string;
  slug: string;
  /** Plain string on purpose: payment, invoice and e-mail code read it as is. */
  name: string;
  description: Localized<string>;
  longDescription: Localized<string>;
  price: number;
  originalPrice: number;
  currency: string;
  image: string;
  images: string[];
  features: Localized<string[]>;
  specs: Localized<Spec[]>;
  /** Tsomet halachic approval number, only on machines that have one. */
  tsometApproval?: string;
};

/** A product with its texts resolved to one language. */
export type LocalizedProduct = Omit<Product, "description" | "longDescription" | "features" | "specs"> & {
  description: string;
  longDescription: string;
  features: string[];
  specs: Spec[];
};

/**
 * Isolates a left-to-right run (range, dimensions) inside Hebrew text, with the
 * Unicode LRI/PDI marks, so "15–18" is never displayed as "18–15". Equivalent
 * to <bdi dir="ltr">, but it also works in attributes and metadata.
 */
const ltr = (text: string) => `\u2066${text}\u2069`;

export const products: Product[] = [
  {
    id: "soprano-shabespresso",
    slug: "soprano-shabespresso",
    name: "Soprano Shabespresso",
    description: {
      fr: "Machine à espresso manuelle et portable, pour capsules et café moulu.",
      en: "A portable manual espresso maker for capsules and ground coffee.",
      he: "מכונת אספרסו ידנית וניידת, לקפסולות ולקפה טחון.",
    },
    longDescription: {
      fr: "La Soprano se glisse dans un sac et prépare un espresso à la main, sans batterie ni électricité. Elle accepte les capsules Nespresso comme le café moulu, et donne une crème de 9 mm.",
      en: "The Soprano fits in a bag and makes espresso by hand, with no battery and no electricity. It takes both Nespresso capsules and ground coffee, and gives a 9 mm crema.",
      he: "הסופרנו נכנסת לכל תיק ומכינה אספרסו בעבודת יד, בלי סוללה ובלי חשמל. היא מתאימה גם לקפסולות נספרסו וגם לקפה טחון, ומפיקה שכבת קרמה של 9 מ״מ.",
    },
    price: 295,
    originalPrice: 295,
    currency: "ILS",
    image: "/soprano.jpg",
    images: ["/soprano.jpg", "/soprano-capsules.png", "/soprano-video.mp4"],
    features: {
      fr: [
        "Sans batterie ni électricité",
        "Capsules Nespresso et café moulu",
        "Pression ajustable de 15 à 18 bars",
        "Crème de 9 mm",
        "Entièrement démontable pour le nettoyage",
        "Cacherout : Badatz Ohel Moshe",
        "Garantie 12 mois",
      ],
      en: [
        "No battery, no electricity",
        "Nespresso capsules and ground coffee",
        "Adjustable pressure, 15 to 18 bar",
        "9 mm crema",
        "Comes apart fully for cleaning",
        "Kashrut: Badatz Ohel Moshe",
        "12-month warranty",
      ],
      he: [
        "בלי סוללה ובלי חשמל",
        "לקפסולות נספרסו ולקפה טחון",
        `לחץ מתכוונן, ${ltr("15–18")} בר`,
        "שכבת קרמה של 9 מ״מ",
        "מתפרקת לגמרי לניקוי",
        "כשרות: בד״ץ אהל משה",
        "אחריות ל־12 חודשים",
      ],
    },
    specs: {
      fr: [
        { label: "Poids", value: "560 g" },
        { label: "Capacité du réservoir", value: "80 ml" },
        { label: "Volume d'espresso", value: "30–50 ml" },
        { label: "Pression", value: "15–18 bars" },
        { label: "Matériau", value: "Acier inox 314, sans BPA" },
        { label: "Dimensions", value: "7 × 7 × 24,5 cm" },
        { label: "Couleur", value: "Noir" },
      ],
      en: [
        { label: "Weight", value: "560 g" },
        { label: "Water tank", value: "80 ml" },
        { label: "Espresso volume", value: "30–50 ml" },
        { label: "Pressure", value: "15–18 bar" },
        { label: "Material", value: "314 stainless steel, BPA-free" },
        { label: "Dimensions", value: "7 × 7 × 24.5 cm" },
        { label: "Colour", value: "Black" },
      ],
      he: [
        { label: "משקל", value: "560 גרם" },
        { label: "נפח מכל המים", value: "80 מ״ל" },
        { label: "נפח האספרסו", value: `${ltr("30–50")} מ״ל` },
        { label: "לחץ", value: `${ltr("15–18")} בר` },
        { label: "חומר", value: `נירוסטה 314, ללא ${ltr("BPA")}` },
        { label: "מידות", value: `${ltr("7 × 7 × 24.5")} ס״מ` },
        { label: "צבע", value: "שחור" },
      ],
    },
  },
  {
    id: "tenor-shabespresso",
    slug: "tenor-shabespresso",
    name: "Tenor Shabespresso",
    description: {
      fr: "Machine à espresso manuelle tout inox, 9 bars à la force de la main.",
      en: "An all-stainless-steel manual espresso maker: 9 bar, by hand.",
      he: "מכונת אספרסו ידנית כולה מנירוסטה, 9 בר בכוח היד.",
    },
    longDescription: {
      fr: "Entièrement en acier inoxydable, le Tenor atteint 9 bars de pression à la main et donne une crème de 9 mm. Son corps antidérapant tient bien en main, à la maison, en voyage ou en plein air, sans batterie ni électricité.",
      en: "Made entirely of stainless steel, the Tenor reaches 9 bar of pressure by hand and gives a 9 mm crema. Its non-slip body sits firmly in the hand at home, on a trip or outdoors, with no battery and no electricity.",
      he: "הטנור עשוי כולו נירוסטה, מגיע ללחץ של 9 בר בכוח היד ומפיק שכבת קרמה של 9 מ״מ. הגוף מונע ההחלקה יושב היטב ביד, בבית, בנסיעות או בטבע, בלי סוללה ובלי חשמל.",
    },
    price: 990,
    originalPrice: 990,
    currency: "ILS",
    image: "/tenor.jpg",
    images: ["/tenor.jpg"],
    features: {
      fr: [
        "Sans batterie ni électricité",
        "Capsules Nespresso et café moulu",
        "9 bars de pression manuelle",
        "Crème de 9 mm",
        "Corps ergonomique antidérapant",
        "Entièrement démontable pour le nettoyage",
        "Construction tout inox, sans BPA",
        "Cacherout : Badatz Ohel Moshe",
      ],
      en: [
        "No battery, no electricity",
        "Nespresso capsules and ground coffee",
        "9 bar of manual pressure",
        "9 mm crema",
        "Ergonomic, non-slip body",
        "Comes apart fully for cleaning",
        "All stainless steel, BPA-free",
        "Kashrut: Badatz Ohel Moshe",
      ],
      he: [
        "בלי סוללה ובלי חשמל",
        "לקפסולות נספרסו ולקפה טחון",
        "לחץ ידני של 9 בר",
        "שכבת קרמה של 9 מ״מ",
        "גוף ארגונומי מונע החלקה",
        "מתפרק לגמרי לניקוי",
        `כולו נירוסטה, ללא ${ltr("BPA")}`,
        "כשרות: בד״ץ אהל משה",
      ],
    },
    specs: {
      fr: [
        { label: "Poids", value: "860 g" },
        { label: "Capacité du réservoir", value: "80 ml" },
        { label: "Pression", value: "9 bars" },
        { label: "Crème", value: "9 mm" },
        { label: "Matériau", value: "Acier inoxydable, sans BPA" },
        { label: "Compatibilité", value: "Capsules Nespresso et café moulu" },
      ],
      en: [
        { label: "Weight", value: "860 g" },
        { label: "Water tank", value: "80 ml" },
        { label: "Pressure", value: "9 bar" },
        { label: "Crema", value: "9 mm" },
        { label: "Material", value: "Stainless steel, BPA-free" },
        { label: "Works with", value: "Nespresso capsules and ground coffee" },
      ],
      he: [
        { label: "משקל", value: "860 גרם" },
        { label: "נפח מכל המים", value: "80 מ״ל" },
        { label: "לחץ", value: "9 בר" },
        { label: "קרמה", value: "9 מ״מ" },
        { label: "חומר", value: `נירוסטה, ללא ${ltr("BPA")}` },
        { label: "התאמה", value: "קפסולות נספרסו וקפה טחון" },
      ],
    },
  },
  {
    id: "platinium-shabespresso",
    slug: "platinium-shabespresso",
    name: "Platinium Shabespresso",
    description: {
      fr: "Machine à levier artisanale, pression réglable de 1 à 16 bars.",
      en: "A handcrafted lever machine with adjustable pressure, 1 to 16 bar.",
      he: `מכונת מנוף בעבודת יד, לחץ מתכוונן ${ltr("1–16")} בר.`,
    },
    longDescription: {
      fr: "Le Platinium (modèle SB1) est une machine à levier artisanale, faite pour rester sur le plan de travail. Le levier règle la pression de 1 à 16 bars, constante ou variable, et vous laisse la main sur toute l'extraction.",
      en: "The Platinium (model SB1) is a handcrafted lever machine, made to stay on the counter. The lever sets the pressure from 1 to 16 bar, constant or variable, and leaves the whole extraction in your hands.",
      he: `הפלטיניום (דגם ${ltr("SB1")}) היא מכונת מנוף בעבודת יד, שנועדה להישאר על השיש. המנוף קובע את הלחץ, ${ltr("1–16")} בר, קבוע או משתנה, ומשאיר את כל תהליך החליטה בידיים שלכם.`,
    },
    price: 1920,
    originalPrice: 2400,
    currency: "ILS",
    image: "/platinium.jpg",
    images: ["/platinium.jpg"],
    features: {
      fr: [
        "Levier manuel de 51 mm, pour contrôler l'extraction",
        "Pression ajustable de 1 à 16 bars (9 bars constants ou variable)",
        "Chambre de 80 ml",
        "Compatible avec les capsules de café premium",
        "Construction artisanale et durable",
        "Cacherout : Badatz Ohel Moshe",
      ],
      en: [
        "51 mm hand lever for control over the extraction",
        "Adjustable pressure, 1 to 16 bar (constant 9 bar or variable)",
        "80 ml chamber",
        "Works with premium coffee capsules",
        "Handcrafted and built to last",
        "Kashrut: Badatz Ohel Moshe",
      ],
      he: [
        "מנוף ידני 51 מ״מ, לשליטה בחליטה",
        `לחץ מתכוונן, ${ltr("1–16")} בר (9 בר קבוע או משתנה)`,
        "תא בנפח 80 מ״ל",
        "מתאימה לקפסולות קפה פרימיום",
        "בנייה בעבודת יד, עמידה לאורך זמן",
        "כשרות: בד״ץ אהל משה",
      ],
    },
    specs: {
      fr: [
        { label: "Modèle", value: "SB1" },
        { label: "Poids", value: "11,5 kg" },
        { label: "Dimensions", value: "20 × 33 × 43 cm" },
        { label: "Pression", value: "1–16 bars" },
        { label: "Capacité de la chambre", value: "80 ml" },
        { label: "Système", value: "Levier à main, 51 mm" },
      ],
      en: [
        { label: "Model", value: "SB1" },
        { label: "Weight", value: "11.5 kg" },
        { label: "Dimensions", value: "20 × 33 × 43 cm" },
        { label: "Pressure", value: "1–16 bar" },
        { label: "Chamber", value: "80 ml" },
        { label: "System", value: "Hand lever, 51 mm" },
      ],
      he: [
        { label: "דגם", value: ltr("SB1") },
        { label: "משקל", value: "11.5 ק״ג" },
        { label: "מידות", value: `${ltr("20 × 33 × 43")} ס״מ` },
        { label: "לחץ", value: `${ltr("1–16")} בר` },
        { label: "נפח התא", value: "80 מ״ל" },
        { label: "מערכת", value: "מנוף ידני, 51 מ״מ" },
      ],
    },
    tsometApproval: "0959-0126-001",
  },
];

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

/** Resolves a product's texts to one language, falling back to French. */
export function localizeProduct(product: Product, locale: string): LocalizedProduct {
  const pick = <T,>(text: Localized<T>): T => text[locale as Locale] ?? text.fr;
  return {
    ...product,
    description: pick(product.description),
    longDescription: pick(product.longDescription),
    features: pick(product.features),
    specs: pick(product.specs),
  };
}
