/**
 * Browser side: keeps the signed order while the buyer is on Hyp's page.
 * Keyed by order id, so a second tab cannot replace the token of the order
 * being paid in the first one.
 */

const STORAGE_KEY = "shabespresso:orders";
const LEGACY_KEY = "shabespresso:pending-order"; // held the full customer details
const KEEP_MS = 24 * 60 * 60 * 1000; // the server refuses older tokens anyway

type Stored = Record<string, { token: string; savedAt: number }>;

function read(storage: Storage, now: number): Stored {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as Stored;
    return Object.fromEntries(
      Object.entries(parsed).filter(([, entry]) => now - entry.savedAt < KEEP_MS),
    );
  } catch {
    return {};
  }
}

/** Throws when the browser refuses storage: the payment could not be confirmed. */
export function saveOrderToken(
  storage: Storage,
  orderId: string,
  token: string,
  now = Date.now(),
): void {
  storage.removeItem(LEGACY_KEY);
  const orders = { ...read(storage, now), [orderId]: { token, savedAt: now } };
  storage.setItem(STORAGE_KEY, JSON.stringify(orders));
}

export function loadOrderToken(
  storage: Storage,
  orderId: string,
  now = Date.now(),
): string | null {
  const orders = read(storage, now);
  return Object.prototype.hasOwnProperty.call(orders, orderId)
    ? orders[orderId].token
    : null;
}
