/** Reads the last days again, every hour. Without its keys, a source is left as it is. */
import "server-only";

import { addDays, shopDate, type ShopDate } from "@/lib/catalog/dates";
import { metaConfig, readMeta } from "./meta";
import { noteFailure, readSources, storeAds, storeVisits } from "./store";
import type { SourceName, Span } from "./types";
import { readWix, wixConfig } from "./wix";

/** Meta still attributes sales to an ad for a week after the click. */
const READ_AGAIN_DAYS = 8;
const FIRST_READING_DAYS = { ads: 365, site: 60 };
/** Long spans are read in pieces: both services refuse or cut large answers. */
const PIECE_DAYS = 30;

/** From a few days before the last one known, or from the beginning, up to today. */
export function piecesToRead(last: ShopDate | null, today: ShopDate, firstReading: number): Span[] {
  const pieces: Span[] = [];
  let from = addDays(last ?? today, last ? 1 - READ_AGAIN_DAYS : 1 - firstReading);
  while (from <= today) {
    const end = addDays(from, PIECE_DAYS - 1);
    pieces.push({ from, to: end < today ? end : today });
    from = addDays(end, 1);
  }
  return pieces;
}

async function refresh(source: SourceName, last: ShopDate | null, read: (span: Span, now: Date) => Promise<void>) {
  const now = new Date();
  try {
    for (const span of piecesToRead(last, shopDate(now), FIRST_READING_DAYS[source])) await read(span, now);
  } catch (error) {
    // The code only: a message could carry the address asked for.
    console.error("[marketing] figures not read, next try in an hour", { source, code: (error as { code?: string }).code });
    await noteFailure(source, now);
  }
}

export async function refreshMarketing(): Promise<void> {
  const [meta, wix] = [metaConfig(), wixConfig()];
  if (!meta && !wix) return;
  const known = await readSources();
  if (meta) {
    await refresh("ads", known.ads?.to ?? null, async (span, now) => {
      const { ads, days } = await readMeta(meta, span);
      await storeAds(ads, days, span, now);
    });
  }
  if (wix) {
    await refresh("site", known.site?.to ?? null, async (span, now) =>
      storeVisits(await readWix(wix, span, addDays(span.to, 1)), span, now));
  }
}
