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
