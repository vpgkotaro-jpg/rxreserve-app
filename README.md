# RxReserve

**Your disaster backup for daily medicines.**

RxReserve is a small, offline-first web app for people who take regular prescription medicines, including people with chronic or rare diseases. Count a backup supply at home, see what is missing, rotate it before expiry, and print an English/Japanese card for shelter staff.

No account, build step, backend, package installation, CDN, analytics, or external network requests are needed by the app.

**Try it:** https://vpgkotaro-jpg.github.io/rxreserve-app/ (press **Try with sample data**; nothing to sign up for).

**How it differs from medicine-notebook and pill-reminder apps:** those record what was prescribed or remind you to take today's dose. RxReserve answers a different question, the one disaster guidance asks: *of the spare supply set aside at home, how many days does it cover, which medicine runs out first, and when must it be swapped before it expires?* It then puts that kit on one printable English/Japanese card for people who have never met you.

## Inspiration

After earthquakes in Japan, local clinics and pharmacies can be damaged or unavailable, including those people would normally rely on near evacuation shelters. Access to care and medicine supplies can be disrupted for days. [Minato City's disaster medicine guidance](https://www.city.minato.tokyo.jp/imuyakuji/saigaijiokusuri.html) specifically warns that a regular clinic or pharmacy may be affected and recommends keeping three days of regular medicines, preferably about seven, while rotating older stock. [Tokyo's pharmacy disaster continuity guide](https://www.hokeniryo.metro.tokyo.lg.jp/documents/d/hokeniryo/yakkyoku-bcp) describes disruption to the normal medicine supply chain after a disaster.

Japanese preparedness guidance commonly points toward about a week's supply: [Mizunami City's medicine preparedness advice](https://www.city.mizunami.lg.jp/kenkou_fukushi/otonakenkou/1011938/1011939.html) lists seven days of regular medicines, recommends consulting the usual doctor or pharmacist, and highlights carrying medication information. Recommendations vary; seven days is a planning default here, not a universal medical rule or a guarantee of adequate supply.

For someone taking daily medicine for epilepsy, Parkinson's disease, diabetes, or another ongoing condition, a useful backup needs to be counted, rotated, stored correctly, and explainable to people helping them. RxReserve brings those practical tasks together. It does not prescribe, recommend a dose, or replace a medicine notebook, clinician, or pharmacist.

## What it does

- Add, edit, and delete medicine names, strengths, doses, daily intake frequency, backup quantities, earliest expiry dates, storage notes, and critical flags.
- Choose a three-, seven-, or fourteen-day target; see complete days covered and additional units needed.
- Prioritize the least-covered critical medicine in the overall status. See individual shortages for every medicine.
- Sort swap dates by urgency, distinguish expired and within-margin stock, and download all-day calendar reminders.
- Save optional personal details and print a one-page, side-by-side English/Japanese shelter card or copy it as text.
- Try three clearly labeled fictional prescriptions without entering personal data.
- Save only in the current browser and remove all RxReserve data with **Clear all data**.

## How to use

1. Open `index.html` in a modern browser. Direct `file://` opening supports the main interface where the browser permits localStorage, but file-origin storage behavior varies and service workers cannot run there.
2. For reliable storage and offline caching, serve this folder using any static file server. For example, with Python installed:

   ```sh
   python3 -m http.server 8765 --bind 127.0.0.1
   ```

   Visit `http://localhost:8765/`. This server only serves files; there is no application backend. The public copy above is served over HTTPS by GitHub Pages from the `main` branch.
3. Select **Try with sample data**, or add the medicines actually set aside in your backup kit. Sample loading asks before replacing an existing kit.
4. Copy your prescribed dose accurately. Use the same quantity unit for dose and stock: for example, tablets with tablets, or mL with mL. Include the unit in the free-text strength label. Record zero if the kit has no units left. Do not enter the strength in mg as the tablet count.
5. Choose the target and a rotation margin (30 days by default). Arrange a suitable backup and storage plan with your clinician or pharmacist. The app cannot model variable schedules, temperature damage, or multiple expiry batches; use the earliest expiry for the entire entered supply.
6. Add any optional personal details and press **Save card details**. Print or copy the bilingual shelter card. Labels and schedule wording are bilingual; your entered medicine names and notes are repeated as written, not automatically translated. Add both languages yourself if needed.
7. Download the `.ics` file and import it into a calendar. The app does not send notifications itself. The file includes medicine names and storage notes; importing it into a cloud calendar may share those details with that provider.
8. Wait for **Ready for offline use** before disconnecting. Reopen the same address in the same browser. Do a trial offline reload before relying on it in an emergency.

Printing uses A4 portrait, one page, with the card scaled to fit. Turn off browser headers/footers in print settings. Very large lists or long notes produce smaller text; inspect the preview and keep a separate readable medication record as needed. Printing or copying with unsaved personal details prompts you to save them first.

## How it works

- `index.html`: accessible forms, native keyboard-friendly dialogs, overview, rotation list, and bilingual card.
- `styles.css`: responsive layout, high-contrast controls, visible focus indicators, and dedicated print layout. All fonts are system fonts.
- `app.js`: DOM rendering, form validation, confirmations, localStorage persistence, sample data, Blob downloads, clipboard fallback, and service worker registration. User-entered text is rendered with `textContent`, never HTML interpolation.
- `logic.js`: pure functions shared between the browser and Node through a UMD-style export. Dates are strict `YYYY-MM-DD` calendar dates; calculations use UTC date arithmetic to avoid daylight-saving shifts. The UI determines today's date in the user's local timezone.
- `manifest.json`, `icon.svg`, and `sw.js`: install metadata and a scope-specific cache of static app files. Every path is relative, so a GitHub Pages subpath such as `/rxreserve/` works. Installation support varies by browser. Bump the service worker cache version when changing shell assets; existing tabs finish on the prior worker before the new worker activates.

### Calculations and boundaries

```text
daily units = dose per intake × intakes per day
days covered = floor(units in kit / daily units)
shortfall units = max(0, ceil(target days × daily units − units in kit))
next swap date = earliest expiry date − margin in calendar days
```

Small floating-point rounding errors at whole-number boundaries are corrected. Dose and intake frequency must be positive finite numbers. Stock may be zero; blank, negative, nonfinite, and excessively large inputs are rejected with inline reasons. Input numbers are limited to one billion and derived counts must remain within JavaScript's safe range. Margin is a whole number from 0 to 3,650 days. Real dates from years 0001–9999 are supported if the calculated swap date also stays in that range.

Overall coverage is the minimum across critical medicines, or across all medicines if none is flagged critical. An empty kit has no coverage value. Expired supplies count as zero in the overall status; their individual quantity arithmetic remains visible but is explicitly labeled expired. Expiry is considered past when it is earlier than today. An item expiring today is due for replacement. Within-margin includes the exact swap day.

The app reports physical quantity coverage; it does **not** guarantee the supply will remain usable for the entire target period. Check expiry and storage separately. When a supply is expired, replace it rather than treating its arithmetic shortfall as a refill recommendation. A critical flag is entered by the user, not inferred from the drug name.

ICS events have deterministic identifiers, date-only starts, exclusive next-day ends, CRLF line endings, escaped text, UTF-8-safe 75-octet line folding, and a display alarm nine hours after the all-day event starts. Calendar apps may interpret or ignore alarms according to their settings. Past swap dates are exported as past dates, not silently moved to today.

## Privacy and data durability

Medicine and personal data are stored only in `localStorage` under `rxreserve.v1`. The service worker Cache Storage contains static app files only. There are no uploads, tracking scripts, remote fonts, cookies, or remote APIs. README source links are documentation, not app requests.

Local storage is **not encrypted**. Someone with access to the device/browser, or another script on the same origin, may read it. Use a trusted device and a dedicated origin where possible. Clipboard content, downloaded calendars, and printed cards leave browser storage only when you explicitly choose those actions. Printed or exported copies are not erased by clearing the app.

Storage is tied to the browser and origin (scheme, host, port), not to an account. Other subpaths on the same origin use the same kit key; separate installations on that origin are not separate profiles. Private browsing, browser data clearing, eviction, or changing address can make data unavailable. Keep a paper copy. **Clear all data** removes the app's localStorage key, personal details, medicines, and settings and does not immediately recreate it. It leaves unrelated applications' localStorage and the data-free offline app shell intact.

If storage is unreadable or has an unsupported format, the original value is preserved and editing is blocked rather than silently dropping records. A failed save leaves the previous kit and form input intact. Changes made by another tab block stale writes and request a reload. localStorage has no transactional cross-tab lock, so avoid simultaneous editing in multiple tabs.

## Tests

Use a current Node.js release (Node 18 or later):

```sh
node --test tests/
```

There are no test dependencies. `tests/index.js` supplies directory-entry compatibility for newer Node versions. The logic tests cover stock and shortfall arithmetic, zero doses, fractional doses, strict dates, leap years, expired items, critical priority, sorting, card text, and calendar formatting/escaping.

Manual browser checklist:

- Load at `/` and a subpath; check the browser console and verify all requests remain on the app's own origin.
- Load the sample, add/edit/delete a medicine, reload, and confirm persistence.
- Submit dose `0`, blank stock, and `2026-02-30`; confirm inline errors and preserved inputs. Accept `2028-02-29` and zero stock.
- Change target and margin; check shortages, swap dates, and the downloaded ICS file.
- Save personal details, copy the bilingual text, and inspect the one-page print preview.
- Check narrow mobile widths and keyboard-only dialog use.
- After the offline-ready indicator appears, disconnect and reload the same address.
- Clear all app data, reload, and confirm that the kit stays empty and `rxreserve.v1` is absent.

## Built with

HTML5, CSS, vanilla JavaScript, browser localStorage, Service Worker and Cache APIs, Web App Manifest, Blob downloads, Clipboard API with a manual copy fallback, and Node's built-in `node:test`. No frameworks or runtime dependencies.

## AI tools used

The project was started on **2026-12-08 during GenHacks** by **Kotaro Kurosaki**. The code was written with help from AI coding assistants: OpenAI Codex wrote the first version and its tests, and Anthropic Claude planned the features, checked the results and edited the text. Each change is checked with the automated tests and the manual browser checklist above before it is published.
