export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  longDescription: string;
  price: number;
  originalPrice: number;
  currency: string;
  image: string;
  images: string[];
  features: string[];
  specs: { label: string; value: string }[];
  stripePriceId: string;
};

export const products: Product[] = [
  {
    id: "soprano-shabespresso",
    slug: "soprano-shabespresso",
    name: "Soprano Shabespresso",
    description: "Machine espresso manuelle portable 2-en-1, sans électricité. Certifiée Kosher.",
    longDescription:
      "La Soprano Shabespresso est une machine à espresso manuelle portable conçue pour les amateurs de café en déplacement — et parfaite pour le Shabbat. Sans batterie ni électricité, elle produit un espresso riche avec une crème de 9mm. Compatible capsules Nespresso et café moulu.",
    price: 1,
    originalPrice: 295,
    currency: "ILS",
    image: "/soprano.jpg",
    images: ["/soprano.jpg", "/soprano-capsules.png", "/soprano-video.mp4"],
    features: [
      "Sans batterie ni électricité",
      "Compatible capsules Nespresso + café moulu",
      "Pression ajustable 15-18 bars",
      "Crème de 9mm",
      "Entièrement démontable pour nettoyage",
      "Certifiée Kosher (Mahon Techlogia VaHalacha, Badatz Ohel Moshe)",
      "Garantie 12 mois",
      "Livraison en Israël et international",
    ],
    specs: [
      { label: "Poids", value: "560g" },
      { label: "Capacité réservoir", value: "80ml" },
      { label: "Volume espresso", value: "30-50ml" },
      { label: "Pression", value: "15-18 bars" },
      { label: "Matériau", value: "Acier inox 314 et BPA" },
      { label: "Dimensions", value: "7cm × 7cm × 24.5cm" },
      { label: "Couleur", value: "Noir" },
    ],
    stripePriceId: "price_REMPLACER_PAR_VOTRE_PRICE_ID",
  },
  {
    id: "tenor-shabespresso",
    slug: "tenor-shabespresso",
    name: "Tenor Shabespresso",
    description: "Machine espresso manuelle haut de gamme, tout inox, sans électricité. Certifiée Kosher.",
    longDescription:
      "Le Tenor Shabespresso est la machine à espresso manuelle premium d'Aromesso. Entièrement en acier inoxydable, il génère 9 bars de pression pour un espresso d'exception avec une crème de 9mm. Sans batterie ni électricité — parfait pour le Shabbat, les voyages et l'extérieur. Son design ergonomique anti-dérapant offre une prise en main optimale.",
    price: 990,
    originalPrice: 990,
    currency: "ILS",
    image: "/tenor.jpg",
    images: ["/tenor.jpg"],
    features: [
      "Sans batterie ni électricité",
      "Compatible capsules Nespresso + café moulu",
      "9 bars de pression manuelle",
      "Crème de 9mm",
      "Corps ergonomique anti-dérapant",
      "Entièrement démontable pour nettoyage",
      "Construction tout inox, sans BPA",
      "Certifiée Kosher (Badatz Ohel Moshe, Mahon Technologia veHalacha)",
      "Livraison en Israël et international",
    ],
    specs: [
      { label: "Poids", value: "860g" },
      { label: "Capacité réservoir", value: "80ml" },
      { label: "Pression", value: "9 bars" },
      { label: "Crème", value: "9mm" },
      { label: "Matériau", value: "Acier inoxydable sans BPA" },
      { label: "Compatibilité", value: "Capsules Nespresso + café moulu" },
    ],
    stripePriceId: "price_REMPLACER_PAR_VOTRE_PRICE_ID_TENOR",
  },
  {
    id: "platinium-shabespresso",
    slug: "platinium-shabespresso",
    name: "Platinium Shabespresso",
    description: "Machine espresso à levier artisanale haut de gamme, 1-16 bars, 11.5kg. Le summum du café fait main.",
    longDescription:
      "Le Platinium Shabespresso (modèle SB1) est la machine à levier artisanale premium d'Aromesso. Conçue pour l'élégance et la durabilité, elle offre une pression ajustable de 1 à 16 bars pour un contrôle total sur votre extraction. Certifiée Kosher par Tsomet, Badatz Ohel Moshe et Bayt Vegan à Jérusalem.",
    price: 1920,
    originalPrice: 2400,
    currency: "ILS",
    image: "/platinium.jpg",
    images: ["/platinium.jpg"],
    features: [
      "Levier manuel 51mm — contrôle total de l'extraction",
      "Pression ajustable 1-16 bars (9 bars constant ou variable)",
      "Chambre de 80ml",
      "Compatible capsules café premium",
      "Construction artisanale, élégante et durable",
      "Certifiée Kosher (Tsomet, Badatz Ohel Moshe, Bayt Vegan — Jérusalem)",
      "Livraison en Israël et international",
    ],
    specs: [
      { label: "Modèle", value: "SB1" },
      { label: "Poids", value: "11.5 kg" },
      { label: "Dimensions", value: "20 × 33 × 43 cm" },
      { label: "Pression", value: "1-16 bars" },
      { label: "Capacité chambre", value: "80ml" },
      { label: "Système", value: "Levier à main 51mm" },
    ],
    stripePriceId: "price_REMPLACER_PAR_VOTRE_PRICE_ID_PLATINIUM",
  },
];

export function getProductBySlug(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}
