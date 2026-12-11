import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACK_CARD_LIST, PACK_CARDS } from '../js/data.js';
import { normalize, defaultState } from '../js/store.js';

test('the pack has ten calming exercises and ten notes, each in English and Dutch', () => {
  assert.equal(PACK_CARD_LIST.filter((c) => c.kind === 'calm').length, 10);
  assert.equal(PACK_CARD_LIST.filter((c) => c.kind === 'note').length, 10);
  for (const c of PACK_CARD_LIST) {
    assert.ok(c.en && c.en.length > 20, c.id);
    assert.ok(c.nl && c.nl.length > 20, c.id);
    assert.ok(!c.en.includes('—') && !c.nl.includes('—'), `${c.id} has an em dash`);
  }
});

test('card ids are unique, so starred favorites always point at one card', () => {
  const ids = PACK_CARD_LIST.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('the daily rotation keeps the first ten cards in their original order', () => {
  assert.equal(PACK_CARDS.en.length, PACK_CARD_LIST.length);
  assert.match(PACK_CARDS.en[0], /^In through the nose for four counts/);
  assert.match(PACK_CARDS.nl[9], /^Niets hiervan gaat over wilskracht/);
});

test('favorites start empty and survive a save and reload', () => {
  assert.deepEqual(defaultState().settings.favoriteCards, []);
  const old = { settings: { lang: 'nl' }, entries: {} };
  assert.deepEqual(normalize(old).settings.favoriteCards, []);
  const saved = { settings: { favoriteCards: ['calm-box', 'note-routine'] }, entries: {} };
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(saved))).settings.favoriteCards, ['calm-box', 'note-routine']);
});
