import { costPerSale, type CampaignAd, type CampaignCard, type CampaignState } from "@/lib/marketing/report";
import type { AdContent, AdFigures, Campaign } from "@/lib/marketing/types";
import { shopDate } from "@/lib/catalog/dates";
import Badge from "../Badge";
import { formatCount, formatMoney, formatPeriod } from "../format";

const SHOWN = 5;
const STATES: Record<CampaignState, string> = { running: "En cours", planned: "Programmée", paused: "En pause", ended: "Terminée" };
const GOALS: Record<string, string> = {
  OUTCOME_SALES: "Ventes",
  CONVERSIONS: "Ventes",
  LINK_CLICKS: "Clics vers le site",
  OUTCOME_TRAFFIC: "Clics vers le site",
  MESSAGES: "Messages",
  OUTCOME_ENGAGEMENT: "Réactions et messages",
  OUTCOME_AWARENESS: "Être vu",
  OUTCOME_LEADS: "Contacts",
};
const BUTTONS: Record<string, string> = {
  SHOP_NOW: "Acheter",
  ORDER_NOW: "Commander",
  BUY_NOW: "Acheter",
  LEARN_MORE: "En savoir plus",
  SEE_DETAILS: "Voir les détails",
  WHATSAPP_MESSAGE: "Écrire sur WhatsApp",
  MESSAGE_PAGE: "Écrire un message",
};

const inMeta = (list: "campaigns" | "ads", account: string, id: string) =>
  `https://adsmanager.facebook.com/adsmanager/manage/${list}?${new URLSearchParams({ act: account, [`selected_${list === "ads" ? "ad" : "campaign"}_ids`]: id })}`;

function resultOf(figures: AdFigures): string {
  const cost = costPerSale(figures);
  const spent = `${formatMoney(figures.spend)} dépensés`;
  if (cost === null) return `${spent}, aucune vente reliée`;
  return `${spent}, ${formatCount(figures.sales)} vente${figures.sales > 1 ? "s" : ""}, ${formatMoney(cost)} par vente`;
}

type Props = { cards: CampaignCard[]; pictures: string[]; /** Shows the details at once. */ open: boolean };

/** What each campaign says and shows, with the way to it on Meta. */
export default function CampaignCards({ cards, pictures, open }: Props) {
  if (!cards.length) return null;
  const stored = new Set(pictures);
  const list = (some: CampaignCard[]) => some.map((card) => <Card key={card.row.id} card={card} stored={stored} open={open} />);
  return (
    <section aria-labelledby="fiches" className="mt-8">
      <h2 id="fiches" className="text-lg font-semibold">{cards.length > 1 ? "Les campagnes, leurs textes et leurs images" : "La campagne, ses textes et ses images"}</h2>
      <p className="mt-0.5 mb-3 text-sm text-muted">Touchez une campagne pour l’ouvrir. Ses résultats comptent depuis son début.</p>
      <div className="space-y-3">
        {list(cards.slice(0, SHOWN))}
        {cards.length > SHOWN && (
          <details className="group/more">
            <summary className="btn btn-quiet w-full list-none text-sm group-open/more:mb-3 [&::-webkit-details-marker]:hidden">
              Campagnes plus anciennes ({cards.length - SHOWN})
            </summary>
            <div className="space-y-3">{list(cards.slice(SHOWN))}</div>
          </details>
        )}
      </div>
    </section>
  );
}

const coverOf = (ads: CampaignAd[], stored: Set<string>) =>
  ads.flatMap(({ content }) => (content ? [content.picture, ...content.cards.map((c) => c.picture)] : [])).find((id) => id !== null && stored.has(id)) ?? null;

function Card({ card: { row, details, state, ads }, stored, open }: { card: CampaignCard; stored: Set<string>; open: boolean }) {
  const planned = formatPeriod(shopDate(new Date(details.from)), details.to ? shopDate(new Date(details.to)) : row.last);
  // One that was paused stopped before the end it was given.
  const dates = state === "paused" ? formatPeriod(row.first, row.last) : planned;
  return (
    <details className="panel group min-w-0" open={open}>
      <summary className="flex cursor-pointer list-none items-center gap-3 p-3 sm:gap-4 sm:p-4 [&::-webkit-details-marker]:hidden">
        <Still id={coverOf(ads, stored)} className="size-16 shrink-0 rounded-lg object-cover sm:size-20" />
        <div className="min-w-0 flex-1 text-sm">
          <h3 dir="auto" className="line-clamp-2 text-base font-semibold break-words">{row.name}</h3>
          <p className="mt-0.5 text-muted">
            <Badge tone={state === "running" ? "good" : "quiet"}>{STATES[state]}</Badge> · {dates}
          </p>
          <p className="mt-0.5">{resultOf(row.figures)}</p>
        </div>
        <span aria-hidden="true" className="shrink-0 text-xl text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>
      </summary>
      <div className="border-t border-line p-3 sm:p-4">
        <Facts campaign={details} dates={dates} />
        <Away href={inMeta("campaigns", details.account, details.id)}>Ouvrir la campagne dans Meta</Away>
        <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ads.map((ad) => <AdItem key={ad.id} ad={ad} account={details.account} stored={stored} />)}
        </ul>
      </div>
    </details>
  );
}

function Facts({ campaign: { goal, places, dailyBudget, totalBudget, ages }, dates }: { campaign: Campaign; dates: string }) {
  const facts = [
    ["Objectif", GOALS[goal]],
    ["Montrée à", places.join(" · ")],
    ["Dates", dates],
    ["Budget", dailyBudget ? `${formatMoney(dailyBudget)} par jour` : totalBudget ? `${formatMoney(totalBudget)} en tout` : ""],
    // Meta's oldest age means "and over".
    ["Âge", ages ? (ages.max >= 65 ? `${ages.min} ans et plus` : `${ages.min} à ${ages.max} ans`) : ""],
  ].filter(([, value]) => value);
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt className="text-muted">{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AdItem({ ad, account, stored }: { ad: CampaignAd; account: string; stored: Set<string> }) {
  const { content } = ad;
  const post = content?.post ? `https://www.facebook.com/${content.post}` : null;
  return (
    <li className="flex min-w-0 flex-col rounded-lg border border-line p-3 text-sm">
      {content && <Media content={content} stored={stored} href={content.instagram ?? post} />}
      {content?.title && <p dir="auto" className="mt-3 text-muted">{ad.name}</p>}
      <p dir="auto" className={`font-semibold break-words ${content?.title ? "" : "mt-3"}`}>{content?.title || ad.name}</p>
      {content?.text && <p dir="auto" className="mt-1 break-words whitespace-pre-line">{content.text}</p>}
      {content?.description && content.description !== content.title && <p dir="auto" className="mt-1 break-words whitespace-pre-line text-muted">{content.description}</p>}
      <p className="mt-3 text-muted">
        {resultOf(ad.figures)}
        {content?.button && BUTTONS[content.button] && <>. Bouton : {BUTTONS[content.button]}</>}
      </p>
      <p className="mt-auto flex flex-wrap gap-x-4">
        {post && <Away href={post}>Publication Facebook</Away>}
        {content?.instagram && <Away href={content.instagram}>Publication Instagram</Away>}
        <Away href={inMeta("ads", account, ad.id)}>La pub dans Meta</Away>
      </p>
    </li>
  );
}

function Media({ content: { kind, picture, cards }, stored, href }: { content: AdContent; stored: Set<string>; href: string | null }) {
  const known = (id: string | null) => (id !== null && stored.has(id) ? id : null);
  if (kind === "carousel") {
    return (
      <ul className="flex snap-x gap-2 overflow-x-auto" tabIndex={0} aria-label="Images du carrousel">
        {cards.map((card, i) => (
          <li key={i} className="w-40 shrink-0 snap-start">
            <Still id={known(card.picture)} className="aspect-square w-full rounded-lg object-cover" />
            <p dir="auto" className="mt-1 text-muted">{card.title}</p>
          </li>
        ))}
      </ul>
    );
  }
  const still = <Still id={known(picture)} className="aspect-[4/5] w-full rounded-lg object-contain" />;
  if (kind !== "video" || !href) return still;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="relative block">
      {still}
      <span className="absolute bottom-2 left-2 rounded-full bg-ink/85 px-3 py-1.5 font-semibold text-paper"><span aria-hidden="true">▶ </span>Voir la vidéo</span>
    </a>
  );
}

function Still({ id, className }: { id: string | null; className: string }) {
  if (id === null) return <div className={`grid place-items-center bg-sand p-1 text-center text-xs text-muted ${className}`}>Sans image</div>;
  // Behind the sign-in: the image optimizer could not read it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/admin/marketing/pictures/${id}`} alt="" loading="lazy" className={`bg-sand ${className}`} />;
}

function Away({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:text-copper">
      {children}
      <span aria-hidden="true">{"\u00a0"}↗</span>
    </a>
  );
}
