import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { legacyRedirects } from "@/config/legacy-redirects";
import { products } from "@/lib/products";

describe("old Wix addresses", () => {
  it("lead to pages that exist, in one permanent hop", () => {
    for (const { destination, permanent } of legacyRedirects) {
      const path = destination.replace(/^\/(en|:locale)/, "");
      const slug = path.match(/^\/products\/(.+)$/)?.[1];
      if (slug) expect(products.map((p) => p.slug)).toContain(slug);
      else expect(existsSync(`app/[locale]${path}/page.tsx`), path).toBe(true);
      expect(permanent).toBe(true);
    }
  });
});
