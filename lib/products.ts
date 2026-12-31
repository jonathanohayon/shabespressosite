import type { Locale } from "@/config/locales";

/** A text in every supported language. French is the reference. */
export type Localized<T> = { fr: T; en: T; he: T };

export type Spec = { label: string; value: string };

export type Product = {
  id: string;
  slug: string;
  /** Plain string on purpose: payment, invoice and e-mail code read it as is. */
  name: string;
  /** For a name made of ordinary words. `productName` gives the one to show. */
  names?: Localized<string>;
  /** Sold beside the machines, and never counted among them. */
  accessory?: true;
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
 * to <bdi dir="ltr">, but it also works in attributes and metadata. Word joiners
 * keep a range on one line.
 */
const ltr = (text: string) => `\u2066${text.replaceAll("–", "\u2060–\u2060")}\u2069`;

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
      fr: "La Soprano se glisse dans un sac et prépare un espresso à la main, sans batterie ni électricité. Elle accepte les capsules Nespresso comme le café moulu, et donne une crème de 5 mm.",
      en: "The Soprano fits in a bag and makes espresso by hand, with no battery and no electricity. It takes both Nespresso capsules and ground coffee, and gives a 5 mm crema.",
      he: "Soprano נכנסת לתיק ומכינה אספרסו בכוח היד, בלי סוללה ובלי חשמל. היא מתאימה גם לקפסולות נספרסו וגם לקפה טחון, ומפיקה שכבת קרמה של 5 מ״מ.",
    },
    price: 295,
    originalPrice: 295,
    currency: "ILS",
    image: "/soprano-hero.jpg",
    images: ["/soprano-hero.jpg", "/soprano.jpg", "/soprano-capsules.png", "/soprano-video.mp4"],
    features: {
      fr: [
        "Sans batterie ni électricité",
        "Capsules Nespresso et café moulu",
        "9 bars de pression manuelle",
        "Crème de 5 mm",
        "Entièrement démontable pour le nettoyage",
        "Cacherout : Badatz Ohel Moshe",
        "Garantie 12 mois",
      ],
      en: [
        "No battery, no electricity",
        "Nespresso capsules and ground coffee",
        "9 bar of manual pressure",
        "5 mm crema",
        "Comes apart fully for cleaning",
        "Kashrut: Badatz Ohel Moshe",
        "12-month warranty",
      ],
      he: [
        "בלי סוללה ובלי חשמל",
        "לקפסולות נספרסו ולקפה טחון",
        "לחץ ידני של 9 בר",
        "שכבת קרמה של 5 מ״מ",
        "מתפרקת לגמרי לניקוי",
        "כשרות: בד״ץ אהל משה",
        "אחריות ל-12 חודשים",
      ],
    },
    specs: {
      fr: [
        { label: "Poids", value: "560 g" },
        { label: "Capacité du réservoir", value: "80 ml" },
        { label: "Volume d'espresso", value: "30–50 ml" },
        { label: "Pression", value: "9 bars" },
        { label: "Matériau", value: "Acier inox 314, sans BPA" },
        { label: "Dimensions", value: "7 × 7 × 24,5 cm" },
        { label: "Couleur", value: "Noir" },
      ],
      en: [
        { label: "Weight", value: "560 g" },
        { label: "Water tank", value: "80 ml" },
        { label: "Espresso volume", value: "30–50 ml" },
        { label: "Pressure", value: "9 bar" },
        { label: "Material", value: "314 stainless steel, BPA-free" },
        { label: "Dimensions", value: "7 × 7 × 24.5 cm" },
        { label: "Colour", value: "Black" },
      ],
      he: [
        { label: "משקל", value: "560 גרם" },
        { label: "נפח מכל המים", value: "80 מ״ל" },
        { label: "נפח האספרסו", value: `${ltr("30–50")} מ״ל` },
        { label: "לחץ", value: "9 בר" },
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
      fr: "Entièrement en acier inoxydable, le Tenor atteint 9 bars de pression à la main et donne une crème de 5 mm. Son corps antidérapant tient bien en main, à la maison, en voyage ou en plein air, sans batterie ni électricité.",
      en: "Made entirely of stainless steel, the Tenor reaches 9 bar of pressure by hand and gives a 5 mm crema. Its non-slip body sits firmly in the hand at home, on a trip or outdoors, with no battery and no electricity.",
      he: "Tenor עשויה כולה מנירוסטה, מגיעה ללחץ של 9 בר בכוח היד ומפיקה שכבת קרמה של 5 מ״מ. הגוף אינו מחליק ויושב היטב ביד, בבית, בנסיעות או בטבע, בלי סוללה ובלי חשמל.",
    },
    price: 990,
    originalPrice: 990,
    currency: "ILS",
    image: "/tenor-kitchen.jpg",
    images: ["/tenor-kitchen.jpg"],
    features: {
      fr: [
        "Sans batterie ni électricité",
        "Capsules Nespresso et café moulu",
        "9 bars de pression manuelle",
        "Crème de 5 mm",
        "Corps ergonomique antidérapant",
        "Entièrement démontable pour le nettoyage",
        "Construction tout inox, sans BPA",
        "Cacherout : Badatz Ohel Moshe",
      ],
      en: [
        "No battery, no electricity",
        "Nespresso capsules and ground coffee",
        "9 bar of manual pressure",
        "5 mm crema",
        "Ergonomic, non-slip body",
        "Comes apart fully for cleaning",
        "All stainless steel, BPA-free",
        "Kashrut: Badatz Ohel Moshe",
      ],
      he: [
        "בלי סוללה ובלי חשמל",
        "לקפסולות נספרסו ולקפה טחון",
        "לחץ ידני של 9 בר",
        "שכבת קרמה של 5 מ״מ",
        "גוף ארגונומי מונע החלקה",
        "מתפרקת לגמרי לניקוי",
        `כולה נירוסטה, ללא ${ltr("BPA")}`,
        "כשרות: בד״ץ אהל משה",
      ],
    },
    specs: {
      fr: [
        { label: "Poids", value: "860 g" },
        { label: "Capacité du réservoir", value: "80 ml" },
        { label: "Pression", value: "9 bars" },
        { label: "Crème", value: "5 mm" },
        { label: "Matériau", value: "Acier inoxydable, sans BPA" },
        { label: "Compatibilité", value: "Capsules Nespresso et café moulu" },
      ],
      en: [
        { label: "Weight", value: "860 g" },
        { label: "Water tank", value: "80 ml" },
        { label: "Pressure", value: "9 bar" },
        { label: "Crema", value: "5 mm" },
        { label: "Material", value: "Stainless steel, BPA-free" },
        { label: "Works with", value: "Nespresso capsules and ground coffee" },
      ],
      he: [
        { label: "משקל", value: "860 גרם" },
        { label: "נפח מכל המים", value: "80 מ״ל" },
        { label: "לחץ", value: "9 בר" },
        { label: "קרמה", value: "5 מ״מ" },
        { label: "חומר", value: `נירוסטה, ללא ${ltr("BPA")}` },
        { label: "התאמה", value: "קפסולות נספרסו וקפה טחון" },
      ],
    },
  },
  {
    // Former name kept as the id: carts already saved in browsers refer to it.
    id: "platinium-shabespresso",
    slug: "baryton-shabespresso",
    name: "Baryton Shabespresso",
    description: {
      fr: "Machine à levier, pression réglable de 1 à 16 bars.",
      en: "A lever machine with adjustable pressure, 1 to 16 bar.",
      he: `מכונת ידית, לחץ מתכוונן ${ltr("1–16")} בר.`,
    },
    longDescription: {
      fr: "Le Baryton (modèle SB1) est une machine à levier, faite pour rester sur le plan de travail. Le levier règle la pression de 1 à 16 bars, constante ou variable, et vous laisse la main sur toute l'extraction.",
      en: "The Baryton (model SB1) is a lever machine, made to stay on the counter. The lever sets the pressure from 1 to 16 bar, constant or variable, and leaves the whole extraction in your hands.",
      he: `${ltr("Baryton")} (דגם ${ltr("SB1")}) היא מכונת ידית שנועדה להישאר על השיש. הידית קובעת את הלחץ, ${ltr("1–16")} בר, קבוע או משתנה, ומשאירה את כל תהליך החליטה בידיים שלכם.`,
    },
    price: 1920,
    originalPrice: 2400,
    currency: "ILS",
    image: "/baryton-warm.jpg",
    images: ["/baryton-warm.jpg"],
    features: {
      fr: [
        "Levier manuel de 51 mm, pour contrôler l'extraction",
        "Pression ajustable de 1 à 16 bars (9 bars constants ou variable)",
        "Chambre de 80 ml",
        "Café moulu, mouture espresso",
        "Cacherout : Badatz Ohel Moshe",
      ],
      en: [
        "51 mm hand lever for control over the extraction",
        "Adjustable pressure, 1 to 16 bar (constant 9 bar or variable)",
        "80 ml chamber",
        "Ground coffee, espresso grind",
        "Kashrut: Badatz Ohel Moshe",
      ],
      he: [
        "ידית הפעלה 51 מ״מ, לשליטה בחליטה",
        `לחץ מתכוונן, ${ltr("1–16")} בר (9 בר קבוע או משתנה)`,
        "תא בנפח 80 מ״ל",
        "קפה טחון, בטחינה לאספרסו",
        "כשרות: בד״ץ אהל משה",
      ],
    },
    specs: {
      fr: [
        { label: "Modèle", value: "SB1" },
        { label: "Poids", value: "5,5 kg" },
        { label: "Dimensions", value: "14 × 30 × 36 cm" },
        { label: "Pression", value: "1–16 bars" },
        { label: "Capacité de la chambre", value: "80 ml" },
        { label: "Système", value: "Levier à main, 51 mm" },
      ],
      en: [
        { label: "Model", value: "SB1" },
        { label: "Weight", value: "5.5 kg" },
        { label: "Dimensions", value: "14 × 30 × 36 cm" },
        { label: "Pressure", value: "1–16 bar" },
        { label: "Chamber", value: "80 ml" },
        { label: "System", value: "Hand lever, 51 mm" },
      ],
      he: [
        { label: "דגם", value: ltr("SB1") },
        { label: "משקל", value: "5.5 ק״ג" },
        { label: "מידות", value: `${ltr("14 × 30 × 36")} ס״מ` },
        { label: "לחץ", value: `${ltr("1–16")} בר` },
        { label: "נפח התא", value: "80 מ״ל" },
        { label: "מערכת", value: "ידית הפעלה, 51 מ״מ" },
      ],
    },
    tsometApproval: "0959-0126-001",
  },
  {
    id: "soprano-glasses",
    slug: "soprano-glasses",
    accessory: true,
    name: "Lot de 3 verres Soprano",
    names: {
      fr: "Lot de 3 verres Soprano",
      en: "Set of 3 Soprano glasses",
      he: "סט 3 כוסות Soprano",
    },
    description: {
      fr: "Trois verres pour la Soprano, transparents, sans le motif de flammes.",
      en: "Three clear glasses for the Soprano, without the flame pattern.",
      he: "שלוש כוסות שקופות ל-Soprano, בלי עיטור הלהבות.",
    },
    longDescription: {
      fr: "Le verre de la Soprano, en lot de trois : pour servir plusieurs cafés de suite, ou remplacer le vôtre.",
      en: "The Soprano's own glass, in a set of three: to serve several coffees in a row, or to replace yours.",
      he: "הכוס של Soprano, בסט של שלוש: להגיש כמה כוסות קפה ברצף, או להחליף את הכוס שלכם.",
    },
    price: 66,
    originalPrice: 66,
    currency: "ILS",
    image: "/soprano-glasses-plain.jpg",
    images: ["/soprano-glasses-plain.jpg", "/soprano-glass-plain.jpg"],
    features: {
      fr: ["Lot de 3 verres", "Se fixe sous la Soprano, comme le verre d'origine", "Transparent, sans motif de flammes"],
      en: ["Set of 3 glasses", "Fits under the Soprano, like the original glass", "Clear, without the flame pattern"],
      he: ["סט של 3 כוסות", "מתחברת מתחת ל-Soprano, כמו הכוס המקורית", "שקופה, בלי עיטור להבות"],
    },
    specs: { fr: [], en: [], he: [] },
  },
  {
    id: "soprano-capsule-adapter",
    slug: "soprano-capsule-adapter",
    accessory: true,
    name: "Adaptateur capsules Nespresso",
    names: {
      fr: "Adaptateur capsules Nespresso",
      en: "Nespresso capsule adapter",
      he: "מתאם לקפסולות נספרסו",
    },
    description: {
      fr: "L'adaptateur de la Soprano pour les capsules Nespresso Original.",
      en: "The Soprano's adapter for Nespresso Original capsules.",
      he: "המתאם של Soprano לקפסולות Nespresso Original.",
    },
    longDescription: {
      fr: "La pièce qui tient la capsule dans la Soprano. Pour remplacer la vôtre, ou en garder une d'avance.",
      en: "The part that holds the capsule in the Soprano. To replace yours, or to keep a spare.",
      he: "החלק שמחזיק את הקפסולה בתוך Soprano. להחלפת המתאם שלכם, או כרזרבה.",
    },
    price: 33,
    originalPrice: 33,
    currency: "ILS",
    image: "/soprano-capsule-adapter.jpg",
    images: ["/soprano-capsule-adapter.jpg"],
    features: {
      fr: ["Pour la Soprano", "Pour les capsules Nespresso Original", "Vendu à l'unité, sans capsule"],
      en: ["For the Soprano", "For Nespresso Original capsules", "Sold singly, without a capsule"],
      he: ["ל-Soprano", "לקפסולות Nespresso Original", "נמכר ביחידה, ללא קפסולה"],
    },
    specs: { fr: [], en: [], he: [] },
  },
];

export const machines = products.filter(({ accessory }) => !accessory);
export const accessories = products.filter(({ accessory }) => accessory);

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

/** A product's name in one language. A product no longer sold keeps the name it came with. */
export const productName = ({ id, name }: Pick<Product, "id" | "name">, locale: string): string =>
  products.find((p) => p.id === id)?.names?.[locale as Locale] ?? name;

/** Resolves a product's texts to one language, falling back to French. */
export function localizeProduct(product: Product, locale: string): LocalizedProduct {
  const pick = <T,>(text: Localized<T>): T => text[locale as Locale] ?? text.fr;
  return {
    ...product,
    name: productName(product, locale),
    description: pick(product.description),
    longDescription: pick(product.longDescription),
    features: pick(product.features),
    specs: pick(product.specs),
  };
}
