import { describe, expect, it } from "vitest";
import { parseAgorot, parseRedirect } from "@/lib/payment/redirect";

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
