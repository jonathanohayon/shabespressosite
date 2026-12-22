import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function load(env: Record<string, string>) {
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return import("@/config/brand");
}

beforeEach(() => {
  vi.resetModules();
  // Whatever the machine running the tests has set must not matter.
  vi.stubEnv("NEXT_PUBLIC_BASE_URL", undefined);
  vi.stubEnv("RAILWAY_PUBLIC_DOMAIN", undefined);
  vi.stubEnv("EMAIL_ASSETS_BASE_URL", undefined);
});

afterEach(() => vi.unstubAllEnvs());

describe("SITE_BASE_URL", () => {
  it("prefers NEXT_PUBLIC_BASE_URL, without its trailing slash", async () => {
    const { SITE_BASE_URL } = await load({
      NODE_ENV: "production",
      NEXT_PUBLIC_BASE_URL: "https://shop.example/",
      RAILWAY_PUBLIC_DOMAIN: "shop.up.railway.app",
    });
    expect(SITE_BASE_URL).toBe("https://shop.example");
  });

  it("falls back to the Railway domain over https", async () => {
    const { SITE_BASE_URL } = await load({
      NODE_ENV: "production",
      NEXT_PUBLIC_BASE_URL: "",
      RAILWAY_PUBLIC_DOMAIN: "shop.up.railway.app",
    });
    expect(SITE_BASE_URL).toBe("https://shop.up.railway.app");
  });

  it("uses localhost outside production", async () => {
    const { SITE_BASE_URL } = await load({ NODE_ENV: "development" });
    expect(SITE_BASE_URL).toBe("http://localhost:3000");
  });

  it("throws in production when nothing is set, naming the variable", async () => {
    await expect(load({ NODE_ENV: "production" })).rejects.toThrow(
      /NEXT_PUBLIC_BASE_URL is not set/,
    );
  });
});

describe("ASSET_BASE_URL", () => {
  it("prefers EMAIL_ASSETS_BASE_URL, without its trailing slash", async () => {
    const { ASSET_BASE_URL } = await load({
      NEXT_PUBLIC_BASE_URL: "https://shop.example",
      EMAIL_ASSETS_BASE_URL: "https://cdn.example/",
    });
    expect(ASSET_BASE_URL).toBe("https://cdn.example");
  });

  it("falls back to the site URL", async () => {
    const { ASSET_BASE_URL } = await load({
      NEXT_PUBLIC_BASE_URL: "https://shop.example",
    });
    expect(ASSET_BASE_URL).toBe("https://shop.example");
  });
});

describe("SENDER_IS_TEST", () => {
  it.each([
    ["", true], // the fallback
    ["Shop <onboarding@resend.dev>", true],
    ["shop@mail.Resend.dev", true],
    ["Shop <orders@shop.example>", false],
    ["Resend.dev <orders@shop.example>", false],
    ["orders@notresend.dev", false],
  ])("%s: %s", async (EMAIL_FROM, expected) => {
    expect((await load({ EMAIL_FROM })).SENDER_IS_TEST).toBe(expected);
  });
});
