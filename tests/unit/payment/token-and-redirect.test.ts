import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { buildOrderDraft } from "@/lib/payment/order";
import { ORDER_TOKEN_TTL_MS, newOrder, readOrderToken, signOrder } from "@/lib/payment/order-token";
import { parseAgorot, parseRedirect } from "@/lib/payment/redirect";
import { checkout, useFakeEnv } from "./helpers";

const NOW = Date.UTC(2030, 0, 1);
function order() {
  const result = buildOrderDraft(checkout());
  if (!result.ok) throw new Error(result.error);
  return newOrder(result.draft, NOW);
}

describe("order token", () => {
  beforeEach(useFakeEnv);
  afterEach(() => vi.unstubAllEnvs());

  it("returns the same order until it expires", () => {
    const o = order();
    const token = signOrder(o);
    expect(readOrderToken(token, NOW)).toEqual(o);
    expect(readOrderToken(token, NOW + ORDER_TOKEN_TTL_MS - 1)).toEqual(o);
    expect(readOrderToken(token, NOW + ORDER_TOKEN_TTL_MS)).toBeNull();
  });

  it("refuses an altered payload or signature", () => {
    const o = order();
    const [payload, signature] = signOrder(o).split(".");
    const cheaper = Buffer.from(JSON.stringify({ ...o, total: 1 })).toString("base64url");
    const flipped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    for (const bad of [`${cheaper}.${signature}`, `${payload}.${flipped}`, `${payload}.`, payload, `${payload}.${signature}.x`, "", null, {}]) {
      expect(readOrderToken(bad, NOW)).toBeNull();
    }
  });

  it("refuses a token signed with another key", () => {
    const token = signOrder(order());
    expect(readOrderToken(token, NOW)).not.toBeNull();
    vi.stubEnv("HYP_KEY", "another-fake-key");
    expect(readOrderToken(token, NOW)).toBeNull();
  });

  it("issues short, different order ids", () => {
    const ids = new Set(Array.from({ length: 500 }, () => order().id));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^SB[0-9A-HJKMNP-TV-Z]{14}$/);
  });
});

describe("redirect parsing", () => {
  const base = "Id=1&CCode=0&Amount=10&Order=X&Sign=s";

  it("keeps order, encoding and repeated harmless names", () => {
    const raw = "Sign=s&Fild1=a%20b+c&Order=X&Fild1=%F9&Amount=10&CCode=0&Id=1&Empty=";
    expect(parseRedirect(raw)?.forwarded).toBe(raw);
    expect(parseRedirect(`?${raw}`)?.forwarded).toBe(raw);
  });

  it.each([
    "What=SIGN", "what=SIGN", "WHAT=SIGN", "wHaT=SIGN", "action=pay", "ACTION=pay",
    "KEY=k", "Key=k", "PassP=p", "passp=p", "PASSP=p", "Masof=m", "masof=m", "MASOF=m",
    "%57hat=SIGN", "What%20=SIGN", "+What=SIGN", "What%00=SIGN", "What[]=SIGN",
  ])("drops the reserved parameter %s", (extra) => {
    expect(parseRedirect(`${extra}&${base}`)?.forwarded).toBe(base);
    expect(parseRedirect(`${base}&${extra}`)?.forwarded).toBe(base);
  });

  it("cannot be used to smuggle or cut off parameters", () => {
    const forwarded = parseRedirect(`${base}&Fild1=x;What=SIGN#cut`)?.forwarded;
    expect(forwarded).toBe(`${base}&Fild1=x%3BWhat%3DSIGN%23cut`);
  });

  it.each(["CCode", "Amount", "Order", "Id", "Sign", "ccode", "%43Code"])(
    "refuses a second %s",
    (name) => expect(parseRedirect(`${base}&${name}=0`)).toBeNull(),
  );

  it.each(["Id", "CCode", "Amount", "Order", "Sign"])("refuses a missing %s", (name) => {
    const without = base.split("&").filter((p) => !p.startsWith(`${name}=`)).join("&");
    expect(parseRedirect(without)).toBeNull();
  });

  it("parses amounts strictly", () => {
    expect(["10", "10.0", "10.00", "21.1", "0.05"].map(parseAgorot)).toEqual([1000, 1000, 1000, 2110, 5]);
    for (const bad of ["", "10.001", "1e3", "-10", "+10", " 10", "10,00", "0x10", ".5", "10."]) {
      expect(parseAgorot(bad)).toBeNull();
    }
  });
});
