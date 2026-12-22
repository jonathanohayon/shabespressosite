/**
 * Reads the raw query string Hyp appends to the success URL.
 * VERIFY needs every parameter "in the exact same order", so values are carried
 * through as received instead of being parsed into an object and rebuilt.
 */

const RESERVED = new Set(["action", "what", "key", "passp", "masof"]);
const SINGLE = new Set(["ccode", "amount", "order", "id", "sign"]);
const MAX_QUERY_LENGTH = 8_192;

export type HypRedirect = {
  ccode: string;
  amountAgorot: number | null;
  order: string;
  /** Hyp's own number for the transaction. */
  id: string;
  /** Redirect parameters to append after ours, original order and encoding. */
  forwarded: string;
};

/** Tolerant decoding: Hebrew values may not be UTF-8, and must not throw. */
function decode(raw: string): string {
  return new URLSearchParams(`v=${raw}`).get("v") ?? "";
}

/** Escapes anything that could end the value or the URL; leaves %XX and + alone. */
function escapeRaw(raw: string): string {
  return raw.replace(/[^A-Za-z0-9\-._~%+*]+/g, (s) =>
    new URLSearchParams({ v: s }).toString().slice(2),
  );
}

/** "10", "10.0" and "10.00" are the same amount; anything else is refused. */
export function parseAgorot(amount: string): number | null {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(amount);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function parseRedirect(query: unknown): HypRedirect | null {
  if (typeof query !== "string" || query.length > MAX_QUERY_LENGTH) return null;

  const values = new Map<string, string>();
  const seen = new Set<string>();
  const forwarded: string[] = [];

  for (const part of query.replace(/^\?/, "").split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const rawName = eq === -1 ? part : part.slice(0, eq);
    const rawValue = eq === -1 ? "" : part.slice(eq + 1);
    const name = decode(rawName);
    // Letters and digits only, so "What ", "what[]" or "What%00" is still "what".
    const canonical = name.toLowerCase().replace(/[^a-z0-9]/g, "");

    if (RESERVED.has(canonical)) continue;
    if (SINGLE.has(canonical)) {
      if (seen.has(canonical)) return null;
      seen.add(canonical);
      values.set(name, decode(rawValue));
    }
    forwarded.push(`${escapeRaw(rawName)}=${escapeRaw(rawValue)}`);
  }

  const ccode = values.get("CCode");
  const amount = values.get("Amount");
  const order = values.get("Order");
  const id = values.get("Id");
  if (!ccode || !amount || !order || !id || !values.get("Sign")) {
    return null;
  }
  return {
    ccode,
    amountAgorot: parseAgorot(amount),
    order,
    id,
    forwarded: forwarded.join("&"),
  };
}
