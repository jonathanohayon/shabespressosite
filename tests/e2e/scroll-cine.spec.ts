import { test, expect } from "@playwright/test";

test("hero video currentTime advances with scroll on desktop", async ({ page }) => {
  await page.goto("/fr");
  await page.waitForLoadState("networkidle");

  const initialTime = await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement | null;
    return v ? v.currentTime : -1;
  });
  expect(initialTime).toBeLessThan(0.5);

  // Scroll halfway down the hero section
  await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 0.5, behavior: "instant" }));
  await page.waitForTimeout(300);

  const scrolledTime = await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement | null;
    return v ? v.currentTime : -1;
  });
  expect(scrolledTime).toBeGreaterThan(initialTime + 1);
});
