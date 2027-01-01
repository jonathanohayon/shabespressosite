/**
 * What the figures suggest doing, most useful first. Pure. Each rule needs enough
 * figures to say something, and gives the ones it rests on: no figure, no advice.
 */

import { addDays } from "@/lib/catalog/dates";
import { formatCount, formatDay, formatMoney, formatPercent } from "../format";
import { costPerSale, ratio, type MarketingReport, type Row, type Side } from "@/lib/marketing/report";

export type Advice = {
  id: "drop" | "market" | "abroad" | "video" | "no-sale" | "too-early" | "model";
  title: string;
  /** The figures it rests on. */
  because: string;
  /** What to do, or to check first when the figures do not show the cause. */
  then: string;
};

/** Below these, a difference is more likely chance than a fact. */
const MIN_SESSIONS = 100;
const MIN_CARTS = 40;
const MIN_SALES = 5;
const MIN_PLAYS = 500;
const MIN_SPEND = 50;
const TRIAL_DAYS = 7;
const CLEARLY_MORE = 1.5;

const quoted = (name: string) => `« ${name.length > 60 ? `${name.slice(0, 57).trimEnd()}…` : name} »`;
const plural = (n: number, one: string, many: string) => `${formatCount(n)} ${n < 2 ? one : many}`;

type Step = { name: string; from: number; to: number; then: string };

function biggestDrop({ site }: Side): Advice | null {
  const steps: Step[] = [
    {
      name: "sur la page produit, avant le panier", from: site.products, to: site.carts,
      then: "Retravaillez d’abord la page de la machine : photo, prix, livraison et garantie visibles sans faire défiler.",
    },
    {
      name: "au panier, avant le paiement", from: site.carts, to: site.checkouts,
      then: "Affichez les frais de livraison avant le panier, et réduisez ce qu’il demande.",
    },
    {
      name: "au paiement, avant la commande", from: site.checkouts, to: site.orders,
      then: "Faites un achat d’essai sur téléphone, avec chaque moyen de paiement.",
    },
  ];
  if (site.products < MIN_SESSIONS) return null;
  const [worst] = steps.filter((s) => s.from >= MIN_CARTS && s.to <= s.from).sort((a, b) => a.to / a.from - b.to / b.from);
  if (!worst) return null;
  return {
    id: "drop",
    title: `La plupart des visiteurs s’arrêtent ${worst.name}`,
    because: `${formatPercent(1 - worst.to / worst.from)} partent à cette étape : ${formatCount(worst.from)} visites y arrivent, ${formatCount(worst.to)} continuent.`,
    then: worst.then,
  };
}

function cheaperMarket({ IL, US }: MarketingReport["markets"]): Advice | null {
  const [il, us] = [costPerSale(IL.ads), costPerSale(US.ads)];
  if (il === null || us === null || IL.ads.sales < MIN_SALES || US.ads.sales < MIN_SALES) return null;
  const [cheap, dear] = il < us ? [il, us] : [us, il];
  if (dear < cheap * CLEARLY_MORE) return null;
  const [better, worse] = il < us ? ["en Israël", "aux États-Unis"] : ["aux États-Unis", "en Israël"];
  return {
    id: "market",
    title: `Mettre le budget ${better} d’abord`,
    because: `Une vente y coûte ${formatMoney(cheap)} de publicité, contre ${formatMoney(dear)} ${worse}.`,
    then: `Augmentez ${better} par paliers, et gardez ${worse} un petit budget d’essai.`,
  };
}

function americanCarts({ IL, US }: MarketingReport["markets"]): Advice | null {
  const [il, us] = [ratio(IL.site.orders, IL.site.carts), ratio(US.site.orders, US.site.carts)];
  if (il === null || us === null || IL.site.carts < MIN_CARTS || US.site.carts < MIN_CARTS || il < us * CLEARLY_MORE) return null;
  return {
    id: "abroad",
    title: "Les acheteurs américains abandonnent leur panier",
    because: `${formatPercent(us)} des paniers américains deviennent une commande (${formatCount(US.site.orders)} sur ${formatCount(US.site.carts)}), contre ${formatPercent(il)} en Israël.`,
    then: "Cause probable, à vérifier : les frais de livraison et le prix en shekels. Essayez un prix en dollars, livraison comprise.",
  };
}

function shortVideos({ current: { ads } }: MarketingReport): Advice | null {
  if (ads.plays < MIN_PLAYS) return null;
  const seconds = ads.watched / ads.plays;
  if (seconds > 8) return null;
  return {
    id: "video",
    title: `Dire l’essentiel dans les ${formatCount(Math.max(3, Math.round(seconds)))} premières secondes`,
    because: `Une vidéo est regardée ${formatCount(seconds)} secondes en moyenne, et ${formatPercent(ads.p100 / ads.plays)} des lectures vont jusqu’au bout.`,
    then: "Montrez la machine, Chabbat et l’espresso dès la première image, avec le texte à l’écran.",
  };
}

function withoutSale({ ads, current }: MarketingReport): Advice | null {
  const usual = costPerSale(current.ads);
  if (usual === null) return null;
  const limit = Math.max(MIN_SPEND, usual * 2);
  const costly = ads.filter((ad) => ad.figures.sales === 0 && ad.figures.spend >= limit);
  if (!costly.length) return null;
  const spent = costly.reduce((sum, ad) => sum + ad.figures.spend, 0);
  return {
    id: "no-sale",
    title: costly.length === 1 ? `Ne pas relancer telle quelle la pub ${quoted(costly[0].name)}` : `Ne pas relancer telles quelles ${costly.length} pubs sans vente`,
    because: `${formatMoney(spent)} dépensés sans une vente comptée par Meta, alors qu’une vente coûte ${formatMoney(usual)} en moyenne.`,
    then: "Si son but était d’attirer des clics, choisissez plutôt l’objectif « Ventes ».",
  };
}

/** Campaigns that just started, and still ran on the last day. */
function tooEarly({ campaigns, days }: MarketingReport): Advice | null {
  const young = campaigns.filter((c) => c.last >= addDays(days.to, -1) && c.first > addDays(days.to, -TRIAL_DAYS) && c.first <= days.to && c.figures.sales < MIN_SALES);
  if (!young.length) return null;
  const list = young.map((c) => `${quoted(c.name)} : ${formatMoney(c.figures.spend)} dépensés, ${plural(c.figures.sales, "vente", "ventes")}`);
  return {
    id: "too-early",
    title: young.length === 1 ? "Attendre avant de juger la nouvelle campagne" : "Attendre avant de juger les nouvelles campagnes",
    because: `${list.join(" ; ")}.`,
    then: `C’est trop peu pour conclure. Comparez-les après une semaine pleine, à partir du ${formatDay(addDays(young.map((c) => c.first).sort().at(-1)!, TRIAL_DAYS))}.`,
  };
}

function bestCampaign({ campaigns }: MarketingReport): Advice | null {
  const proven = campaigns.filter((c) => c.figures.sales >= MIN_SALES);
  if (proven.length < 2) return null;
  const cost = (c: Row) => c.figures.spend / c.figures.sales;
  const [best] = proven.sort((a, b) => cost(a) - cost(b));
  return {
    id: "model",
    title: `Prendre la campagne ${quoted(best.name)} comme modèle`,
    because: `C’est la moins chère par vente depuis le début : ${formatMoney(cost(best))}, avec ${formatCount(best.figures.sales)} ventes pour ${formatMoney(best.figures.spend)}.`,
    then: "Réutilisez sa vidéo et son public. La période compte aussi : une fête a pu l’aider.",
  };
}

export function marketingAdvice(report: MarketingReport): Advice[] {
  return [
    biggestDrop(report.current),
    cheaperMarket(report.markets),
    americanCarts(report.markets),
    shortVideos(report),
    withoutSale(report),
    tooEarly(report),
    bestCampaign(report),
  ].filter((advice) => advice !== null);
}
