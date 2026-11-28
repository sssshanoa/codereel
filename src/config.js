export const PRO_PRICE_USD = "1.49";
export const PRO_PRICE_LABEL = `$${PRO_PRICE_USD}`;
export const PRO_REGULAR_LABEL = "$9";

// Set to your live Payhip / Ko-fi product URL once published.
export const CHECKOUT_URL = "";

export const STORAGE_KEY = "codereel_studio_v2";
export const LEGACY_STORAGE_KEY = "codereel_studio_v1";
export const LICENSE_KEY_STORAGE = "codereel_pro_license";

/**
 * Deterministic FNV-1a checksum verification for CRPRO-XXXX-XXXX-CCCC keys.
 * @param {string} key
 * @returns {boolean}
 */
export function verifyLicenseKey(key) {
  if (typeof key !== "string") return false;
  const normalized = key.trim().toUpperCase();
  const m = normalized.match(/^CRPRO-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/);
  if (!m) return false;
  const payload = `${m[1]}${m[2]}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const expected = (hash >>> 0).toString(36).toUpperCase().padStart(4, "0").slice(0, 4);
  return m[3] === expected;
}
