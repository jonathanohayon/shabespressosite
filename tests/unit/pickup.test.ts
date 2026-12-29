import { describe, expect, it } from "vitest";
import { baseShop, NO_PICKUP_DETAILS, toPublicCatalog } from "@/lib/catalog/base";
import { parseSettings } from "@/lib/catalog/parse";
import { settingsErrors } from "@/lib/admin/rules";
import { hasDetails, hasPartialText, pointById } from "@/lib/pickup";

const [first, second] = toPublicCatalog(baseShop()).pickupPoints;

describe("pickup points", () => {
  it("count as empty until something is filled in", () => {
    expect(hasDetails(first)).toBe(false);
    expect(hasDetails({ ...first, phone: " " })).toBe(false);
    expect(hasDetails({ ...first, contact: "Test" })).toBe(true);
    expect(hasDetails({ ...first, hours: { fr: "9 h", en: "9", he: "9" } })).toBe(true);
  });

  it("spot a text missing in one language", () => {
    const point = { ...first, ...NO_PICKUP_DETAILS, active: true };
    expect(hasPartialText(point)).toBe(false);
    expect(hasPartialText({ ...point, address: { fr: "1 rue Test", en: "", he: "" } })).toBe(true);
    expect(hasPartialText({ ...point, address: { fr: "a", en: "b", he: "c" } })).toBe(false);
  });

  it("keep every detail typed in the admin, line breaks included", () => {
    const { settings } = baseShop();
    const typed = {
      address: { fr: "1 rue Test", en: "1 Test St", he: "רחוב 1" },
      hours: { fr: "9 h\n18 h", en: "9\n18", he: "9\n18" },
      instructions: { fr: "a", en: "b", he: "c" },
      phone: "+972 50-000-0000",
      contact: "Test Contact",
    };
    // The form also sends its own list key, which must not matter.
    const sent = { ...settings, pickupPoints: settings.pickupPoints.map((p) => ({ ...p, ...typed, key: p.id })) };
    const parsed = parseSettings(JSON.parse(JSON.stringify(sent)), []);
    expect(parsed?.pickupPoints[0]).toMatchObject(typed);
    expect(settingsErrors(parsed!, settings)).toEqual([]);
  });

  it("are found by id, never by a name another point could share", () => {
    const twin = { ...second, name: first.name };
    expect(pointById([first, twin], twin.id)).toBe(twin);
    expect(pointById([first], twin.id)).toBeUndefined();
    expect(pointById([first, twin], undefined)).toBeUndefined();
  });
});
