// Local-only persistence. Everything lives in localStorage on this device.
import { DEFAULT_TRIGGERS, DEFAULT_MEDS, TRIGGER_UPDATES } from './data.js';

const KEY = 'clary.v1';

export function toDateStr(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids daylight-saving edge cases
}

export function addDays(str, n) {
  const d = parseDate(str);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export const today = () => toDateStr(new Date());

export function defaultState() {
  return {
    version: 1,
    profile: { name: '', gardenName: '', stage: 'irregular', onboarded: false },
    settings: {
      lang: 'en', // 'en' | 'nl'
      theme: 'auto', // 'auto' | 'light' | 'dark'
      reminderOn: false,
      reminderTime: '20:00',
      trackedTriggers: [...DEFAULT_TRIGGERS],
      appliedTriggerUpdates: [], // ids of TRIGGER_UPDATES already merged in, so they aren't repeated
      customTriggers: [], // [{id, label}]
      meds: [...DEFAULT_MEDS.en],
      usesHrt: false,
      trackMeno: true,
      favoriteMeno: [], // up to 3 menopause-symptom ids: always get their own Insights/report card
      medRefill: {}, // { [medication name]: days' worth per refill, e.g. 30 } - only set for meds the user opted into
      timezone: '', // IANA name the user chose for the garden's day/night sky; '' = use the device's own
      favoriteCards: [], // ids of self-care library cards the user starred (see PACK_CARD_LIST in js/data.js)
    },
    entries: {}, // 'YYYY-MM-DD' -> entry
    seenMilestones: [],
    lastBackupAt: null, // timestamp (ms) of the last "Save backup", or null
    backupSnoozedUntil: null, // timestamp (ms): don't remind before this
    installSnoozedUntil: null, // timestamp (ms): don't auto-show the install screen before this
    medRefillResetAt: {}, // { [medication name]: 'YYYY-MM-DD' of the last "I've refilled" tap }
    license: { key: null, valid: false }, // see js/license.js
    packs: { // optional paid add-ons, each its own license key; see js/license.js
      gardenCare: { key: null, valid: false }, // extra flower species + self-care cards
    },
  };
}

// Adds any trigger introduced since a saved state was last written, once,
// without undoing a user's own choice to remove it afterwards.
function applyTriggerUpdates(settings) {
  const applied = Array.isArray(settings.appliedTriggerUpdates) ? [...settings.appliedTriggerUpdates] : [];
  const tracked = [...settings.trackedTriggers];
  for (const update of TRIGGER_UPDATES) {
    if (applied.includes(update.id)) continue;
    for (const t of update.add) if (!tracked.includes(t)) tracked.push(t);
    applied.push(update.id);
  }
  return { ...settings, trackedTriggers: tracked, appliedTriggerUpdates: applied };
}

// Fixes entries saved before 'none' was split into its own id per list (it
// used to mean three different things - no period, no impact, no relief -
// which collided in a single id-to-label lookup), and before the headache
// symptom "light sensitivity" was renamed off plain 'light' (it collided
// with the period-flow level of the same id, so a light period could show
// up mislabelled as "light sensitivity").
function migrateEntries(entries) {
  for (const e of Object.values(entries)) {
    const h = e && e.headache;
    if (!h) continue;
    if (h.impact === 'none') h.impact = 'carried_on';
    if (h.relief === 'none') h.relief = 'no_relief';
    if (Array.isArray(h.symptoms) && h.symptoms.includes('light')) {
      h.symptoms = h.symptoms.map((s) => (s === 'light' ? 'light_sensitivity' : s));
    }
  }
  return entries;
}

export function normalize(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const settings = applyTriggerUpdates({ ...base.settings, ...(raw.settings || {}) });
  // A saved state with no license field predates the paywall entirely, so
  // it is grandfathered in rather than suddenly locked out of a feature it
  // never had to pay for.
  const license = raw.license
    ? { ...base.license, ...raw.license }
    : { key: null, valid: true, grandfathered: true };
  // Add-on packs (e.g. "Garden & self-care") are new and never free, so -
  // unlike the main license above - there is no grandfathering: an absent
  // pack is simply not owned.
  const packs = { ...base.packs };
  for (const id of Object.keys(base.packs)) packs[id] = { ...base.packs[id], ...((raw.packs || {})[id] || {}) };
  return {
    ...base,
    ...raw,
    profile: { ...base.profile, ...(raw.profile || {}) },
    settings,
    entries: migrateEntries(raw.entries && typeof raw.entries === 'object' ? raw.entries : {}),
    seenMilestones: Array.isArray(raw.seenMilestones) ? raw.seenMilestones : [],
    license,
    packs,
  };
}

export function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaultState();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function emptyEntry() {
  return {
    headache: { had: false, intensity: 5, type: '', onset: '', duration: '', locations: [], symptoms: [], meds: [], relief: '', impact: '' },
    period: 'none',
    stress: 0, // 1-5, 0 = not answered
    sleep: 0, // 1-5 quality
    sleepHours: '',
    mood: 0,
    triggers: [],
    meno: [],
    menoSeverity: {}, // { [menoSymptomId]: 1 (light) | 2 (moderate) | 3 (severe) }
    hrt: false,
    notes: '',
  };
}

const BACKUP_NUDGE_MIN_ENTRIES = 7; // not worth nagging before there's much to lose
const BACKUP_NUDGE_DAYS = 21;
// Safari enforces a 7-day cap on a site's script-writable storage (localStorage
// included) when it hasn't been opened directly in Safari itself - a web app
// added to the Home Screen is exempt, but one that hasn't been installed yet
// is not, so it gets a noticeably shorter nudge window to stay well clear of
// that cliff: https://groups.google.com/g/tiddlywiki/c/-SX3TiRPVaY/m/Bd39oeP7AgAJ
const BACKUP_NUDGE_DAYS_AT_RISK = 5;

// Whether it's time to gently remind the user to save a backup: there's
// something worth keeping, it's been a while (or never), and they haven't
// just asked to be left alone about it. `atRisk` shortens the window for a
// phone where data could otherwise be cleared automatically (see above).
export function backupDue(state, atRisk = false) {
  if (Object.keys(state.entries).length < BACKUP_NUDGE_MIN_ENTRIES) return false;
  if (state.backupSnoozedUntil && Date.now() < state.backupSnoozedUntil) return false;
  if (!state.lastBackupAt) return true;
  const days = atRisk ? BACKUP_NUDGE_DAYS_AT_RISK : BACKUP_NUDGE_DAYS;
  return Date.now() - state.lastBackupAt >= days * 86400000;
}

const arraysEqual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// If the medication list is still exactly one language's unmodified default
// set (nothing added or removed), swap it to the other language's defaults.
// Leaves a list the user has customised alone.
export function swapDefaultMeds(settings, lang) {
  const other = lang === 'nl' ? 'en' : 'nl';
  if (arraysEqual(settings.meds, DEFAULT_MEDS[other]) || arraysEqual(settings.meds, DEFAULT_MEDS[lang])) {
    return { ...settings, meds: [...DEFAULT_MEDS[lang]] };
  }
  return settings;
}

// Streak = consecutive checked-in days ending today or yesterday.
export function streaks(entries) {
  const dates = Object.keys(entries).sort();
  let best = 0, run = 0, prev = null;
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  let current = 0;
  let cursor = entries[today()] ? today() : addDays(today(), -1);
  while (entries[cursor]) { current++; cursor = addDays(cursor, -1); }
  return { current, best, total: dates.length };
}
