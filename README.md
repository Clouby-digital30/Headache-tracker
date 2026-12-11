# Clary

A headache and migraine diary for women in perimenopause and menopause (roughly 45 to 55).
It is an installable web app (PWA) that works on iPhone, Android and desktop, with all data
stored on the user's own device.

## What it does

- **Daily check-in** in about 30 seconds: headache, period, stress, sleep and triggers, with an
  optional "more detail" section (duration, location, symptoms, medication and relief,
  menopause symptoms, HRT, mood, notes).
- **Cycle and menopause tracking**: period days and flow, and works without periods too. From
  two logged periods onward, Clary estimates a window for the next one from past cycle lengths,
  shown on Today and marked on the calendar.
- **Trigger library**: about 55 known headache and migraine triggers in six groups, plus your own.
- **Pattern recognition**: compares days with and without each factor on the same day, the next
  day and two days later, for example "The day after high stress, you had a headache 71% of the
  time, compared with 29% otherwise." A "Most logged" list shows what comes up most often, even
  before there is enough data for a pattern.
- **Rewards**: a garden that grows one flower per check-in, new flower species, milestones and a
  daily self-care card.
- **Long-term data**: calendar, charts per month and weekday, a printable doctor report (PDF via
  the print dialog), CSV export, and JSON backup and restore. A rolling three-month view flags
  frequent pain relief, which can itself feed more headaches.
- **Reminders**: a daily notification at a time you choose, plus a repeating calendar alert.
- **Light and dark appearance**, following the device by default or set directly in Settings.
- **Faster logging**: copy yesterday's check-in, or clear a day you logged by mistake.
- **Headache onset**: woke up with it, built up gradually, or came on suddenly, plus a "felt it
  coming beforehand" symptom tag for premonitory warning signs.
- **Backup reminder**: once there is enough to lose and no recent backup, Today shows a gentle
  prompt to save one.
- **English and Dutch**, chosen at first launch and changeable any time in Settings. Covers every
  screen, the notification, the calendar file, the doctor report and the CSV export.
- **14 free check-ins, then a one-time unlock.** Existing check-ins, the calendar, insights and
  garden stay fully visible either way; only adding a new day is gated. See "Selling Clary" below.
- **Install guide shown automatically, not just on request**: right after onboarding, after a
  license activates, and again on any later visit from a phone that still isn't installed (at most
  once every few days), Clary opens its own install screen with no digging through Settings
  required. On Android/Chrome this also fires the browser's native "Install app?" prompt itself, so
  opening the link is the only tap before that dialog appears. iPhone's Safari has no such API at
  all - Apple only allows "Add to Home Screen" as a manual step the person takes themselves - so
  there Clary shows the Share-icon steps immediately instead. Always reachable again from Settings.
- **"Could this be migraine?"**: next to "What kind?", a link opens ID Migraine, a validated
  3-question screener (light sensitivity, disability, nausea). It never diagnoses or auto-fills
  anything; it only suggests, and the user taps to accept a migraine label herself.
- **Quick menopause check**: hot flashes, night sweats, trouble sleeping and mood swings are asked
  in the main check-in (not only under "More detail"), so they get logged often enough to say
  something meaningful; the full symptom list is still there for more detail.
- **A safety note on sudden-onset headaches**: choosing "Came on suddenly" shows a short message
  about mentioning this to a doctor, since a headache reaching its worst within minutes is a
  recognised reason to seek medical advice.
- **A fuller doctor report**: the perimenstrual window now follows ICHD-3 (2 days before to 3 days
  after a period starts, not 2/2), with a "migraine in the window in X of your last 3 cycles" line;
  aura days, HRT days, menopause symptom frequency, and average sleep/stress are included; pain
  medication is split into triptan and simple-analgesic days per month, each checked against its
  own overuse threshold (10 and 15 days/month); and only patterns seen on 8+ days are listed, to
  limit coincidental results from the many factors tracked (the Insights screen in the app still
  shows earlier, clearly-labelled weaker signals). The report also notes how many weeks of
  tracking exist so far, since doctors generally find about 8 weeks most useful.
- **Your chosen menopause symptoms, always answered**: pick up to 3 symptoms that matter most to
  you in Settings; they always get their own card in Insights and the doctor report, even when no
  clear link has been found yet, instead of silently dropping out because they didn't clear the
  general pattern threshold.
- **Severity per menopause symptom**: light, moderate or severe, recorded alongside each symptom
  you log, and averaged in the doctor report (older entries without it default to moderate).
- **Combinations of two factors**: once there are about 8 weeks of data, Clary also checks whether
  pairs of your strongest individual patterns (for example night sweats and poor sleep) go with
  more headaches together than either does alone, shown in Insights and the report.
- **Pattern cards now say more**: when a factor is tied to more headaches, Clary also checks
  whether those headaches were more often migraine specifically, and more intense, using the same
  days already compared (no extra false-positive risk).
- **A more personal garden**: name your garden (onboarding or Settings); the sky shows the real
  current season and a small moon-phase badge; a protea blooms at a year ("blooms most strongly
  after fire" - a symbol of change) alongside butterflies and, at a year, a tree that stays; tap
  any flower to look back on that day's check-in and any note you wrote; and a "Save garden photo"
  button turns it into a PNG to keep or share.
- **A garden that knows the time of day**: day, sunrise, sunset, twilight and night, each with
  their own sky, sun or moon and (at night) stars - based on a timezone you choose yourself in
  Settings ("Automatic" by default), not assumed from the device, location or IP address. This
  uses five fixed clock bands, not real sunrise/sunset astronomy, which would need your precise
  location rather than just a timezone.
- **Medication refill reminders**: optionally tell Clary how many days a refill of a medication
  lasts you, and it lets you know on Today once you've logged that many days with it since your
  last refill - counting logged days, not exact pill counts, since that's what Clary tracks.
- **An optional "Garden & self-care" pack** (a separate, small one-time purchase): three extra
  flower species interleaved into the garden, and twenty self-care cards (ten calming exercises for
  an active headache, ten short notes about hormones, menopause and headaches) that join the daily
  card and are always at hand in a self-care library under the garden, with favorites.
  See "Selling Clary" below.

## Run it

No build step. Serve the folder over HTTP (service workers do not run from `file://`):

```
npm start        # python3 -m http.server 8080
npm test         # tests for the pattern recognition
```

To publish, host the folder on any static host with HTTPS. Clary is hosted on Cloudflare Pages,
which deploys every push to `main` (no build command, output directory `/`).

## Structure

| File | Purpose |
| --- | --- |
| `index.html`, `css/styles.css` | App shell and styling |
| `js/app.js` | Screens and interaction |
| `js/data.js` | Trigger library, symptom lists, milestones, self-care cards - each label as `{ en, nl }` |
| `js/i18n.js` | UI text in both languages, and the `t(lang, key, vars)` lookup |
| `js/store.js` | Storage on the device (localStorage) and date helpers |
| `js/insights.js` | Pattern recognition and statistics |
| `js/garden.js`, `js/charts.js` | Garden and charts (SVG) |
| `js/suntime.js` | Day/night/twilight phase for the garden, from a user-chosen timezone |
| `js/reminders.js`, `sw.js` | Reminders and offline support |
| `js/export.js` | CSV and backup downloads |
| `js/license.js` | Trial limit and Gumroad license checks |

## Selling Clary

Clary is sold through **Gumroad** (store: cloubydigital.gumroad.com) as two products with the
same content, because Gumroad always adds VAT or sales tax on top of the price:

| Product | Checkout | Price | What the buyer pays |
| --- | --- | --- | --- |
| EU / rest of world | `/l/clary` | €14.87 | €17.99 in the Netherlands (21% VAT added by Gumroad) |
| US / Canada / Latin America | `/l/clary-us` | $19.99 | $19.99, plus sales tax in states that charge it |

Both auto-apply a launch discount for the first 100 sales each (`LAUNCH`: €6.62 off, so €9.98 incl.
Dutch VAT; `LAUNCHUS`: $10 off, so $9.99). The euro launch price is €9.98 rather than €9.99 because
of how Gumroad rounds VAT on a discount: a Dutch buyer lands on either €9.98 or €10.00.

There is still no server: the license check calls Gumroad's public `/v2/licenses/verify` endpoint
straight from the browser - no secret key involved, unlike some alternatives (Payhip, for one,
requires a secret key on every license call, which can't be kept safe in client-side code). Clary
asks both products whether they know a key, so a key from either checkout unlocks it, and the "Buy"
button picks the checkout from the device's timezone only (the Americas get the dollar one). A
saved state from before licensing existed is grandfathered in automatically (anyone who already
has check-ins when they first open this version is never asked to pay).

To set up another product the same way:

1. Create it on Gumroad as a one-time digital product.
2. On its **Content** tab, choose **Insert → License key** (this gives every sale its own key).
   The block also shows the product's **id**.
3. Add its checkout URL and product id to `PRODUCTS` in `js/license.js`.
4. Commit and push; the host redeploys.

A buyer pays, gets the license key by email and on the receipt page, and pastes it into Clary
under Settings → License (or on the paywall they land on after their 14th check-in). Gumroad
handles receipts, tax and refunds, and a refunded or charged-back purchase's key simply stops
validating on its own (Clary checks the `purchase` object Gumroad returns, not just whether the key
itself exists).

Gumroad license keys aren't limited to a fixed number of devices the way some other platforms'
are, so there's no "activation slot" to manage - Settings' "Remove license from this device" simply
forgets the key locally (e.g. before handing the device to someone else); the same key can be
pasted in again later, on this or another device, at any time.

### The "Garden & self-care" pack (optional add-on)

A second, separate one-time purchase (**€3.99** incl. Dutch VAT / **$3.99**), unlocking: three extra flower species
(interleaved into the garden at 14/45/120 check-ins) and twenty self-care cards (ten calming
exercises for an active headache, ten short notes about hormones, menopause and headaches, see
`PACK_CARD_LIST` in `js/data.js` for their sources) that join the daily card and are always at hand
in the self-care library (Garden → Open the library), where cards can be starred as favorites. It
has no free trial and no grandfathering - it is new, so nobody already owns it by default. The
pack only shows up in Settings once Clary itself is unlocked (or for early testers), so the first
purchase is always Clary.

Like Clary, it is sold as two Gumroad products, a euro one (cloubydigital.gumroad.com/l/clary-pack,
€3.30 + VAT) and a dollar one (/l/clary-pack-us, $3.99), listed in `PACK_PRODUCTS` in
`js/license.js`. The buy button picks the checkout from the device's timezone and a key from either
product works. A buyer activates it under Settings → Garden & self-care pack, independently of the
main license.

## Good to know

- **Reminders without a server are best effort.** The notification fires while the app is open
  or recently used, and in the background on browsers that support periodic sync (installed
  Chrome on Android). On iPhone the app must first be added to the Home Screen. The "Add to my
  calendar" button in Settings gives a reminder that always fires. Guaranteed push notifications
  would need a small push server.
- **Data stays on the device.** Clearing browser data removes it, so the app offers backups.
- **On iPhone, Safari can clear a site's storage on its own**, after about a week without a direct
  visit to it (it enforces a 7-day cap on script-writable storage for sites not added to the Home
  Screen: see
  [this WebKit thread](https://groups.google.com/g/tiddlywiki/c/-SX3TiRPVaY/m/Bd39oeP7AgAJ)). A
  web app added to the Home Screen is exempt, which is why the install guide (shown automatically,
  see above) leads with this on iPhone, and why the backup nudge on Today uses a shorter, 5-day
  window - instead of the normal 21 - and mentions this directly whenever the phone is an iPhone
  that hasn't been installed yet.
- Clary is a diary, not a medical device. Patterns are associations, not diagnoses.
