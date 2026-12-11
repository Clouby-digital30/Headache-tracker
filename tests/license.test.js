import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../js/store.js';
import { trialUsed, isLicensed, trialExhausted, TRIAL_LIMIT, purchaseValid } from '../js/license.js';

function withEntries(n) {
  const state = defaultState();
  for (let i = 0; i < n; i++) state.entries[`2026-01-${String(i + 1).padStart(2, '0')}`] = {};
  return state;
}

test('trial is not exhausted below the limit', () => {
  const state = withEntries(TRIAL_LIMIT - 1);
  assert.equal(trialUsed(state), TRIAL_LIMIT - 1);
  assert.equal(isLicensed(state), false);
  assert.equal(trialExhausted(state), false);
});

test('trial is exhausted once the limit is reached', () => {
  const state = withEntries(TRIAL_LIMIT);
  assert.equal(trialExhausted(state), true);
});

test('a valid license lifts the limit regardless of entry count', () => {
  const state = withEntries(TRIAL_LIMIT + 50);
  state.license = { key: 'abc', valid: true };
  assert.equal(isLicensed(state), true);
  assert.equal(trialExhausted(state), false);
});

test('a grandfathered state (saved before licensing existed) is never exhausted', () => {
  const state = withEntries(TRIAL_LIMIT + 50);
  state.license = { key: null, valid: true, grandfathered: true };
  assert.equal(trialExhausted(state), false);
});

// Gumroad's `success: true` alone doesn't mean a license is still good - it
// stays true even for a refunded or chargebacked purchase, which only show
// up on the nested `purchase` object, so purchaseValid() has to check those too.
test('purchaseValid accepts a plain successful, unrefunded purchase', () => {
  assert.equal(purchaseValid({ success: true, purchase: {} }), true);
});

test('purchaseValid rejects an unsuccessful verify', () => {
  assert.equal(purchaseValid({ success: false }), false);
  assert.equal(purchaseValid(null), false);
});

test('purchaseValid rejects a refunded or chargebacked purchase even when success is true', () => {
  assert.equal(purchaseValid({ success: true, purchase: { refunded: true } }), false);
  assert.equal(purchaseValid({ success: true, purchase: { chargebacked: true } }), false);
});

test('purchaseValid rejects a cancelled or failed subscription', () => {
  assert.equal(purchaseValid({ success: true, purchase: { subscription_cancelled_at: '2026-01-01' } }), false);
  assert.equal(purchaseValid({ success: true, purchase: { subscription_failed_at: '2026-01-01' } }), false);
});

// --- Two Gumroad products (EUR and USD checkout) -----------------------------
import { PRODUCTS, buyRegion, buyUrl, applyLicenseKey, revalidate } from '../js/license.js';

test('buyRegion sends the Americas to the dollar checkout and everyone else to the euro one', () => {
  assert.equal(buyRegion('America/New_York'), 'us');
  assert.equal(buyRegion('America/Toronto'), 'us');
  assert.equal(buyRegion('Pacific/Honolulu'), 'us');
  assert.equal(buyRegion('Europe/Amsterdam'), 'eu');
  assert.equal(buyRegion('Europe/London'), 'eu');
  assert.equal(buyRegion('Australia/Sydney'), 'eu');
  assert.equal(buyRegion(''), 'eu');
  assert.equal(buyUrl('America/Chicago'), PRODUCTS.us.url);
  assert.equal(buyUrl('Europe/Berlin'), PRODUCTS.eu.url);
});

// A fake Gumroad that knows one key, for one product.
function fakeGumroad(ownerId, key, purchase = {}) {
  const calls = [];
  globalThis.fetch = async (_url, opts) => {
    const p = Object.fromEntries(opts.body);
    calls.push(p);
    const known = p.product_id === ownerId && p.license_key === key;
    return {
      ok: known,
      json: async () => (known ? { success: true, purchase } : { success: false, message: 'That license does not exist for the provided product.' }),
    };
  };
  return calls;
}

test('a key bought on the dollar checkout unlocks Clary, and only that product counts the use', async () => {
  const calls = fakeGumroad(PRODUCTS.us.id, 'US-KEY');
  const state = defaultState();
  const res = await applyLicenseKey(state, ' US-KEY ');
  assert.equal(res.ok, true);
  assert.deepEqual(state.license, { key: 'US-KEY', valid: true, productId: PRODUCTS.us.id });
  const counted = calls.filter((c) => c.increment_uses_count === 'true' && c.product_id === PRODUCTS.us.id);
  assert.equal(counted.length, 1);
});

test('a key bought on the euro checkout unlocks Clary', async () => {
  fakeGumroad(PRODUCTS.eu.id, 'EU-KEY');
  const state = defaultState();
  assert.equal((await applyLicenseKey(state, 'EU-KEY')).ok, true);
  assert.equal(state.license.productId, PRODUCTS.eu.id);
});

test('an unknown key is rejected with Gumroad\'s message', async () => {
  fakeGumroad(PRODUCTS.eu.id, 'EU-KEY');
  const state = defaultState();
  const res = await applyLicenseKey(state, 'NOPE');
  assert.equal(res.ok, false);
  assert.match(res.error, /does not exist/);
  assert.equal(state.license.valid, false);
});

test('a refunded purchase on either product is rejected', async () => {
  fakeGumroad(PRODUCTS.us.id, 'US-KEY', { refunded: true });
  const state = defaultState();
  assert.equal((await applyLicenseKey(state, 'US-KEY')).ok, false);
});

test('revalidate checks the owning product without counting a use, and turns off a refunded key', async () => {
  const state = defaultState();
  state.license = { key: 'EU-KEY', valid: true, productId: PRODUCTS.eu.id };
  const calls = fakeGumroad(PRODUCTS.eu.id, 'EU-KEY', { refunded: true });
  await revalidate(state);
  assert.equal(state.license.valid, false);
  assert.ok(calls.every((c) => c.increment_uses_count === 'false'));
  assert.equal(calls[0].product_id, PRODUCTS.eu.id);
});

test('revalidate keeps the last status when offline', async () => {
  const state = defaultState();
  state.license = { key: 'EU-KEY', valid: true, productId: PRODUCTS.eu.id };
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await revalidate(state);
  assert.equal(state.license.valid, true);
});

// --- Heads-up before the trial ends, and prices per checkout -----------------
import { trialLeft, trialWarning, TRIAL_WARN_AT, productFor } from '../js/license.js';

test('the trial heads-up starts at TRIAL_WARN_AT check-ins and counts down to zero', () => {
  assert.equal(trialWarning(withEntries(TRIAL_WARN_AT - 1)), false);
  assert.equal(trialWarning(withEntries(TRIAL_WARN_AT)), true);
  assert.equal(trialLeft(withEntries(TRIAL_WARN_AT)), TRIAL_LIMIT - TRIAL_WARN_AT);
  assert.equal(trialLeft(withEntries(TRIAL_LIMIT + 3)), 0);
});

test('no trial heads-up once Clary is unlocked or grandfathered', () => {
  const state = withEntries(TRIAL_LIMIT - 1);
  state.license = { key: 'abc', valid: true };
  assert.equal(trialWarning(state), false);
  state.license = { key: null, valid: true, grandfathered: true };
  assert.equal(trialWarning(state), false);
});

test('each checkout shows its own prices', () => {
  assert.equal(productFor('Europe/Amsterdam').price, '€17.99');
  assert.equal(productFor('America/New_York').price, '$19.99');
  assert.equal(productFor('America/New_York').launchPrice, '$9.99');
  assert.equal(productFor('Europe/Amsterdam').launchPrice, '€9.98');
});

// --- The "Garden & self-care" pack, also a euro and a dollar product ---------
import { PACK_PRODUCTS, packFor, applyPackKey, revalidatePack, isPackUnlocked } from '../js/license.js';

test('the pack has its own checkout and price per region', () => {
  assert.equal(packFor('Europe/Amsterdam').url, 'https://cloubydigital.gumroad.com/l/clary-pack');
  assert.equal(packFor('America/Denver').url, 'https://cloubydigital.gumroad.com/l/clary-pack-us');
  assert.equal(packFor('Europe/Amsterdam').price, '€3.99');
  assert.equal(packFor('America/Denver').price, '$3.99');
  assert.notEqual(PACK_PRODUCTS.eu.id, PRODUCTS.eu.id);
});

test('a pack key from the dollar checkout unlocks the pack, and only that product counts the use', async () => {
  const calls = fakeGumroad(PACK_PRODUCTS.us.id, 'PACK-US');
  const state = defaultState();
  const res = await applyPackKey(state, 'gardenCare', ' PACK-US ');
  assert.equal(res.ok, true);
  assert.equal(isPackUnlocked(state, 'gardenCare'), true);
  assert.equal(state.packs.gardenCare.productId, PACK_PRODUCTS.us.id);
  assert.equal(calls.filter((c) => c.increment_uses_count === 'true' && c.product_id === PACK_PRODUCTS.us.id).length, 1);
});

test('a Clary key does not unlock the pack', async () => {
  fakeGumroad(PRODUCTS.eu.id, 'CLARY-KEY');
  const state = defaultState();
  const res = await applyPackKey(state, 'gardenCare', 'CLARY-KEY');
  assert.equal(res.ok, false);
  assert.equal(isPackUnlocked(state, 'gardenCare'), false);
});

test('revalidatePack turns off a refunded pack key without counting a use, and keeps it when offline', async () => {
  const state = defaultState();
  state.packs = { gardenCare: { key: 'PACK-EU', valid: true, productId: PACK_PRODUCTS.eu.id } };
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await revalidatePack(state, 'gardenCare');
  assert.equal(state.packs.gardenCare.valid, true);
  const calls = fakeGumroad(PACK_PRODUCTS.eu.id, 'PACK-EU', { refunded: true });
  await revalidatePack(state, 'gardenCare');
  assert.equal(state.packs.gardenCare.valid, false);
  assert.ok(calls.every((c) => c.increment_uses_count === 'false'));
});
