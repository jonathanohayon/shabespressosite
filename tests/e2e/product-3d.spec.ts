import { test, expect } from "@playwright/test";

test("3D capsule canvas mounts when hovering a product card on desktop", async ({ page }) => {
  await page.goto("/fr");
  await page.waitForLoadState("networkidle");

  // Scroll the products grid into view so IntersectionObserver triggers preload
  const firstCard = page.locator('[data-testid="product-card"]').first();
  await firstCard.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);

  // Hover the card image area
  await firstCard.hover();
  await page.waitForTimeout(800); // allow dynamic import + crossfade

  await expect(firstCard.locator("canvas")).toBeVisible();
});
