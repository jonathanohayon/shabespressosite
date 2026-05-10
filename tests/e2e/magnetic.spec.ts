import { test, expect } from "@playwright/test";

test.describe("magnetic cursor", () => {
  test("ring + dot are mounted on desktop", async ({ page }) => {
    await page.goto("/fr");
    await expect(page.getByTestId("magnetic-cursor-ring")).toBeAttached();
    await expect(page.getByTestId("magnetic-cursor-dot")).toBeAttached();
  });

  test("ring follows mouse position", async ({ page }) => {
    await page.goto("/fr");
    await page.mouse.move(400, 300);
    await page.waitForTimeout(400);
    const ring = page.getByTestId("magnetic-cursor-ring");
    const transform = await ring.evaluate(
      (el) => getComputedStyle(el).transform,
    );
    expect(transform).not.toBe("none");
    expect(transform).toContain("matrix");
  });
});

test.describe("magnetic button", () => {
  test("inner content translates toward mouse when within 80px", async ({ page }) => {
    await page.goto("/fr");

    const cta = page.locator('[data-testid="magnetic-hero-primary"]');
    await expect(cta).toBeVisible();

    const box = (await cta.boundingBox())!;
    // Move mouse just outside the right edge but within 80px radius
    await page.mouse.move(box.x + box.width + 30, box.y + box.height / 2);
    await page.waitForTimeout(400);

    const inner = cta.locator(":scope > div").first();
    const transform = await inner.evaluate(
      (el) => getComputedStyle(el).transform,
    );
    // Spring settled, expect a non-identity matrix with positive translateX
    expect(transform).toContain("matrix");
    const tx = Number(transform.split(",")[4]); // matrix(a, b, c, d, tx, ty)
    expect(tx).toBeGreaterThan(0);
    expect(tx).toBeLessThanOrEqual(12);
  });
});
