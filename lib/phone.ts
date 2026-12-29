/** 05x mobiles, 07x lines, and the landlines of 02, 03, 04, 08 and 09; without the 0 or the country code. */
const NATIONAL = /^(?:5\d{8}|7\d{8}|[23489]\d{7})$/;

/** A number that a carrier in Israel can call: 050-123-4567, +972 50 123 4567, 02 123 4567. */
export function isIsraeliPhone(phone: string): boolean {
  const digits = phone.replace(/[\s().\-\u200e\u200f\u2066-\u2069]/g, "");
  const national = /^(?:(?:\+|00)?9720?|0)(\d+)$/.exec(digits)?.[1];
  return national !== undefined && NATIONAL.test(national);
}
