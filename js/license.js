// Checks a Gumroad license key straight from the browser - no backend
// needed. Gumroad's /v2/licenses/verify endpoint is public and meant for
// this (unlike some alternatives - e.g. Payhip - whose license API always
// requires a secret key, which can't be kept safe in client-side code).
//
// Setup (see README "Selling Clary"):
// 1. On gumroad.com, create the product and turn on "Generate a unique
//    license key per sale" (Product -> Content tab).
// 2. Copy the product's checkout URL into BUY_URL below.
// 3. Copy the product's id (Product -> Share -> the long id in the URL, or
//    via the Gumroad API) into PRODUCT_ID below - this is NOT the checkout
//    slug, and is required on every verify call.
// 4. Repeat for the optional "Garden & self-care" pack with PACK_BUY_URL /
//    PACK_PRODUCT_ID.
const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';
export const BUY_URL = 'https://REPLACE-ME.gumroad.com/l/REPLACE-WITH-PRODUCT-SLUG';
export const PACK_BUY_URL = 'https://REPLACE-ME.gumroad.com/l/REPLACE-WITH-PACK-SLUG';
const PRODUCT_ID = 'REPLACE-WITH-GUMROAD-PRODUCT-ID';
const PACK_PRODUCT_ID = 'REPLACE-WITH-GUMROAD-PACK-PRODUCT-ID';

// Free check-ins before a license is required. Matches the point at which
// pattern recognition itself switches on, so the trial ends right after the
// app has shown what it can do.
export const TRIAL_LIMIT = 14;

export const trialUsed = (state) => Object.keys(state.entries).length;
export const isLicensed = (state) => !!(state.license && state.license.valid);
export const trialExhausted = (state) => !isLicensed(state) && trialUsed(state) >= TRIAL_LIMIT;

async function verify(productId, licenseKey, incrementUsesCount) {
  const res = await fetch(GUMROAD_VERIFY_URL, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      product_id: productId,
      license_key: licenseKey,
      increment_uses_count: incrementUsesCount ? 'true' : 'false',
    }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

// Gumroad's `success: true` only means "this is a real license key for this
// product" - it stays true even after a refund or chargeback, which show up
// instead as fields on the nested `purchase` object.
function purchaseValid(data) {
  if (!data || !data.success) return false;
  const p = data.purchase || {};
  return !p.refunded && !p.chargebacked && !p.subscription_cancelled_at && !p.subscription_failed_at;
}

// Activates a key on this device and stores the result on state.license.
// Returns { ok: true } or { ok: false, error }.
export async function applyLicenseKey(state, rawKey) {
  const key = rawKey.trim();
  if (!key) return { ok: false, error: 'empty' };
  try {
    const { ok, data } = await verify(PRODUCT_ID, key, true);
    if (!ok || !purchaseValid(data)) {
      state.license = { key, valid: false };
      return { ok: false, error: data.message || null };
    }
    state.license = { key, valid: true };
    return { ok: true };
  } catch {
    return { ok: false, error: null, network: true };
  }
}

// Re-confirms a stored license without counting as a new use. Fails open on
// a network error, so a paying user offline isn't locked out.
export async function revalidate(state) {
  const lic = state.license;
  if (!lic || !lic.key || lic.grandfathered) return;
  try {
    const { ok, data } = await verify(PRODUCT_ID, lic.key, false);
    state.license.valid = ok && purchaseValid(data);
  } catch {
    // offline or the API is down: keep the last known status
  }
}

// --- Optional paid add-on packs (e.g. "Garden & self-care"), each its own
// product/license key, independent of the main trial/unlock above. ---------

export const isPackUnlocked = (state, packId) => !!(state.packs && state.packs[packId] && state.packs[packId].valid);

export async function applyPackKey(state, packId, rawKey) {
  const key = rawKey.trim();
  if (!key) return { ok: false, error: 'empty' };
  state.packs = state.packs || {};
  try {
    const { ok, data } = await verify(PACK_PRODUCT_ID, key, true);
    if (!ok || !purchaseValid(data)) {
      state.packs[packId] = { key, valid: false };
      return { ok: false, error: data.message || null };
    }
    state.packs[packId] = { key, valid: true };
    return { ok: true };
  } catch {
    return { ok: false, error: null, network: true };
  }
}

export async function revalidatePack(state, packId) {
  const lic = state.packs && state.packs[packId];
  if (!lic || !lic.key) return;
  try {
    const { ok, data } = await verify(PACK_PRODUCT_ID, lic.key, false);
    lic.valid = ok && purchaseValid(data);
  } catch {
    // offline or the API is down: keep the last known status
  }
}

export { purchaseValid };
