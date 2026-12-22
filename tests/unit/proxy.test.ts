import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

/** What Next hands over behind a TLS proxy that sends no x-forwarded-port. */
const PROXIED = {
  "x-forwarded-host": "shop.example",
  "x-forwarded-proto": "https",
  "x-forwarded-port": "8080",
};

/** What Next hands over for plain `next dev`. */
const LOCAL = {
  "x-forwarded-host": "localhost:3000",
  "x-forwarded-proto": "http",
  "x-forwarded-port": "3000",
};

function run(
  path: string,
  headers: Record<string, string>,
  { port = 8080, method = "GET" } = {},
) {
  return proxy(
    new NextRequest(`http://localhost:${port}${path}`, { method, headers }),
  );
}

describe("locale redirect behind a TLS proxy", () => {
  it.each([
    ["/", "https://shop.example/fr"],
    ["/cart?coupon=A%20B&qty=2", "https://shop.example/fr/cart?coupon=A%20B&qty=2"],
  ])("redirects %s without the internal port", (path, location) => {
    const res = run(path, PROXIED);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(location);
  });

  it("uses the first value of a comma-separated x-forwarded-proto", () => {
    const res = run("/", { ...PROXIED, "x-forwarded-proto": "https, http" });
    expect(res.headers.get("location")).toBe("https://shop.example/fr");
  });

  it("does not treat a list that starts with http as https", () => {
    const res = run("/", { ...PROXIED, "x-forwarded-proto": "http, https" });
    expect(res.headers.get("location")).toBe("http://shop.example:8080/fr");
  });

  it("picks the locale from Accept-Language", () => {
    const res = run("/", { ...PROXIED, "accept-language": "he,en;q=0.5" });
    expect(res.headers.get("location")).toBe("https://shop.example/he");
  });

  it("lets the locale cookie win over Accept-Language", () => {
    const res = run("/cart", {
      ...PROXIED,
      "accept-language": "he",
      cookie: "NEXT_LOCALE=en",
    });
    expect(res.headers.get("location")).toBe("https://shop.example/en/cart");
  });

  it("does not redirect /he, and forwards the other headers", () => {
    const res = run(
      "/he",
      { ...PROXIED, cookie: "cart=abc", "x-custom": "kept" },
      { method: "POST" },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("x-middleware-request-x-next-intl-locale")).toBe("he");
    expect(res.headers.get("x-middleware-request-cookie")).toBe("cart=abc");
    expect(res.headers.get("x-middleware-request-x-custom")).toBe("kept");
    // Alternate links are built from the same headers as the redirect.
    expect(res.headers.get("link")).toContain("<https://shop.example/he>");
    expect(res.headers.get("link")).not.toContain("8080");
  });
});

describe("locale redirect without a TLS proxy", () => {
  it("keeps the port of the local http server", () => {
    const res = run("/", LOCAL, { port: 3000 });
    expect(res.headers.get("location")).toBe("http://localhost:3000/fr");
  });

  it("keeps x-forwarded-port when the host carries no port", () => {
    const res = run(
      "/",
      { ...LOCAL, "x-forwarded-host": "localhost" },
      { port: 3000 },
    );
    expect(res.headers.get("location")).toBe("http://localhost:3000/fr");
  });

  it("keeps the port when there are no forwarded headers", () => {
    const res = run("/", {}, { port: 3000 });
    expect(res.headers.get("location")).toBe("http://localhost:3000/fr");
  });

  it("keeps the port of a local https server", () => {
    const res = run(
      "/",
      { ...LOCAL, "x-forwarded-proto": "https" },
      { port: 3000 },
    );
    expect(res.headers.get("location")).toBe("https://localhost:3000/fr");
  });
});

it("leaves the address without a language to the pages that find it themselves", () => {
  const [matcher] = config.matcher.map((source) => new RegExp(`^${source}$`));
  for (const path of ["/success", "/admin", "/admin/login", "/api/catalog"]) expect(matcher.test(path)).toBe(false);
  for (const path of ["/", "/cart", "/fr/success", "/successful", "/administration"]) expect(matcher.test(path)).toBe(true);
});
