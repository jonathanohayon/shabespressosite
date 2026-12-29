import { expect, it } from "vitest";
import { isIsraeliPhone } from "@/lib/phone";

it.each(["050-123-4567", "0501234567", "+972 50 123 4567", "+972 (0)50-123-4567", "00972501234567", "972501234567", "02 123 4567", "077-123-4567"])(
  "accepts %s", (phone) => expect(isIsraeliPhone(phone)).toBe(true),
);
it.each(["", "050-123-456", "050-123-45678", "501234567", "+33 6 12 34 56 78", "06 12 34 56 78", "+1 212 555 0100", "01 123 4567", "050 123 456a", "1-800-123-456"])(
  "refuses %s", (phone) => expect(isIsraeliPhone(phone)).toBe(false),
);
