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
