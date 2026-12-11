// Checks a Gumroad license key straight from the browser - no backend
// needed. Gumroad's /v2/licenses/verify endpoint is public and meant for
// this (unlike some alternatives - e.g. Payhip - whose license API always
// requires a secret key, which can't be kept safe in client-side code).
//
// Setup (see README "Selling Clary"):
// 1. On gumroad.com, create the product and add a License key block to it
//    (Product -> Content tab -> Insert -> License key). The block also shows
//    the product id.
// 2. Put each product's checkout URL and product id in PRODUCTS below (the
//    id is NOT the checkout slug, and is required on every verify call).
// 3. Do the same for the optional "Garden & self-care" pack in PACK_PRODUCTS.
const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

// Clary is sold as two Gumroad products with the same content: one priced in
// euros (EU/rest of world) and one in dollars (US/Canada/Latin America). A
// key from either unlocks the app, so verification tries both.
// Prices are only shown in the app; Gumroad sets the real amount. The euro
// prices include Dutch VAT (Gumroad adds VAT on top of the €14.87 base). The
// euro launch price is €9.98, not €9.99: with Gumroad's VAT rounding on a
// discount, a Dutch buyer lands on either €9.98 or €10.00 (LAUNCH is €6.62 off).
export const PRODUCTS = {
  eu: { id: 'PVLw1E9S04no61P4lHmWig==', url: 'https://cloubydigital.gumroad.com/l/clary', price: '€17.99', launchPrice: '€9.98' },
  us: { id: 'twZrlWTTckaN7HUFe3mcXw==', url: 'https://cloubydigital.gumroad.com/l/clary-us', price: '$19.99', launchPrice: '$9.99' },
};
// Set to false once the launch discount codes (first 100 sales each) are used up.
export const LAUNCH_OFFER = true;
// The optional "Garden & self-care" pack, also sold as a euro and a dollar
// product. The euro price includes Dutch VAT (€3.30 base in Gumroad).
export const PACK_PRODUCTS = {
  eu: { id: 't1cIxXcA4AG7yqbvIYcCYQ==', url: 'https://cloubydigital.gumroad.com/l/clary-pack', price: '€3.99' },
  us: { id: 'Jwhxnq0DHt0cYeCeR9mB-w==', url: 'https://cloubydigital.gumroad.com/l/clary-pack-us', price: '$3.99' },
};

function deviceTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
}

// Which checkout to send a buyer to. Only the device's timezone is used (no
// location or IP lookup): the Americas get the dollar checkout, everyone
// else the euro one.
export function buyRegion(timezone = deviceTimezone()) {
  return /^America\//.test(timezone) || /^(US|Canada)\//.test(timezone) || timezone === 'Pacific/Honolulu' ? 'us' : 'eu';
}

export const buyUrl = (timezone) => PRODUCTS[buyRegion(timezone)].url;
export const productFor = (timezone) => PRODUCTS[buyRegion(timezone)];
export const packFor = (timezone) => PACK_PRODUCTS[buyRegion(timezone)];

// Product ids to try for a key, the buyer's likely checkout first.
function productOrder(products, preferred) {
  const ids = [products.eu.id, products.us.id];
  return preferred && ids.includes(preferred) ? [preferred, ...ids.filter((id) => id !== preferred)] : ids;
}

// Free check-ins before a license is required. Matches the point at which
// pattern recognition itself switches on, so the trial ends right after the
// app has shown what it can do.
export const TRIAL_LIMIT = 14;
// From this many check-ins on, Today gives a heads-up before the trial ends.
export const TRIAL_WARN_AT = 10;

export const trialUsed = (state) => Object.keys(state.entries).length;
export const isLicensed = (state) => !!(state.license && state.license.valid);
export const trialExhausted = (state) => !isLicensed(state) && trialUsed(state) >= TRIAL_LIMIT;
export const trialLeft = (state) => Math.max(0, TRIAL_LIMIT - trialUsed(state));
export const trialWarning = (state) => !isLicensed(state) && trialUsed(state) >= TRIAL_WARN_AT;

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

// Asks each product (euro, dollar) in turn whether it knows this key.
// Gumroad answers 404 for a key that belongs to a different product, and only
// the product that owns the key counts the use.
async function verifyAny(products, key, incrementUsesCount, preferredId) {
  let last = { ok: false, data: {} };
  for (const id of productOrder(products, preferredId)) {
    const res = await verify(id, key, incrementUsesCount);
    if (res.ok && res.data && res.data.success) return { ...res, productId: id };
    last = res;
  }
  return last;
}

// Activates a key on this device and stores the result on state.license.
// Returns { ok: true } or { ok: false, error }.
export async function applyLicenseKey(state, rawKey) {
  const key = rawKey.trim();
  if (!key) return { ok: false, error: 'empty' };
  try {
    const { ok, data, productId } = await verifyAny(PRODUCTS, key, true, productFor().id);
    if (!ok || !purchaseValid(data)) {
      state.license = { key, valid: false };
      return { ok: false, error: (data && data.message) || null };
    }
    state.license = { key, valid: true, productId };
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
    const { ok, data, productId } = await verifyAny(PRODUCTS, lic.key, false, lic.productId);
    lic.valid = ok && purchaseValid(data);
    if (productId) lic.productId = productId;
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
    const { ok, data, productId } = await verifyAny(PACK_PRODUCTS, key, true, packFor().id);
    if (!ok || !purchaseValid(data)) {
      state.packs[packId] = { key, valid: false };
      return { ok: false, error: (data && data.message) || null };
    }
    state.packs[packId] = { key, valid: true, productId };
    return { ok: true };
  } catch {
    return { ok: false, error: null, network: true };
  }
}

export async function revalidatePack(state, packId) {
  const lic = state.packs && state.packs[packId];
  if (!lic || !lic.key) return;
  try {
    const { ok, data, productId } = await verifyAny(PACK_PRODUCTS, lic.key, false, lic.productId);
    lic.valid = ok && purchaseValid(data);
    if (productId) lic.productId = productId;
  } catch {
    // offline or the API is down: keep the last known status
  }
}

export { purchaseValid };
