import "server-only";

import { revalidatePath } from "next/cache";

/** The next visit to any shop page renders it again, with today's catalogue. */
export function refreshShopPages(): void {
  revalidatePath("/[locale]", "layout");
}
