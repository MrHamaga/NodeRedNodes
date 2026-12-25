# Family dashboard

A Danish touchscreen dashboard for four people. It combines meal planning, attendance, a calendar, photos, weather and optional Sonos controls.

The home date strip starts today and shows the next six days. It advances at midnight in Copenhagen. The strip and weekly planner show the cook’s avatar on assigned days and a chef’s hat with a question mark when someone still needs to volunteer. Takeaway and Spise ude count as planned and have no icon. Tap a date to edit that day's meal. The week number opens the Monday–Sunday meal planner.

## Madhjulet and dinner reminders

The dinner card prompts for unanswered attendance from 08:00, a cook from 12:00 and a missing menu for an assigned cook from 14:00 until 20:00 Copenhagen time. Set the three start times or disable each under **Tema og billeder** on each device. These are on-screen prompts only. Takeaway, Spise ude and four away replies need no reminder.

Open **Madhjulet** on the home screen or in an unassigned day from today onward. **Forslag** proposes a confirmed diner with the fewest weighted turns. The previous seven planned days count once each and yesterday counts two extra times. **Retfærdigt** uses a weight of 1 divided by one plus this count. **Tilfældigt** gives equal chances. Turn on **Lyd** for a short chime.

The initial selection prefers confirmed diners. If none are available, unanswered profiles can participate. Timed personal appointments overlapping 16:30–18:30 start unchecked, including known conflicts in an older snapshot. When a snapshot is at least 30 hours old or does not cover the date, the day editor and wheel warn you and the planner pauses automatic cook suggestions for that date. Shared or all-day events do not exclude anyone. Tap names to adjust the draw. Away profiles cannot be selected until their attendance changes. **Spring over** removes a winner for the current draw. **Vælg** fills in the day editor. Only **Gem** saves a change, with the usual check for edits on another device.

## Recipes and voting

Open a date and choose **Madforslag** for three ideas or **Opskrifter** to search names and ingredients. **Ny opskrift** adds a recipe. **Redigér** lets you change ingredients, steps, cooking time, difficulty, servings, preferred cook, family rating and favourite flag. Fifteen Danish recipes are included. Filter by category, time, price or suitability for leftovers, freezing and advance preparation. Search also covers cuisine and main ingredient. A photo selected on a phone is resized to a JPEG before saving. Each save is shared immediately. Use a phone for long text.

**Fra link** previews a public HTTPS recipe from Arla, Valdemarsro or Madens Verden. The Pi fetches only the requested recipe page and up to three redirects on those sites, omitting query parameters, cookies and images. The importer reads structured recipe data. Check times, portions and ingredients before **Gem opskrift**. An unsupported page can be entered manually.

Suggestions favour dishes with more time since their last appearance, family favourites, highly rated dishes, a matching cook and enough servings for confirmed or undecided diners. Recipes of up to 25 minutes get priority after 16:00 today or when the cook has a dinner-time calendar conflict. Recipe choices and ballot winners keep their recipe ID when saved, so shopping quantities and history survive a rename. Older menus fall back to matching current or unambiguous previous names, ignoring case and extra spaces. **Tre nye forslag** cycles through the ranked list.

On a day without a menu, **Afstemning** lets you select two or three dishes or use the suggested set. **Start afstemning** shares it on the home network. Choose a profile and a dish to vote. The dashboard trusts the selected profile. Each person has one changeable vote per ballot. Opening the dinner card shows today's live vote. When tied, either leading dish can be chosen. **Vælg ret** puts a dish in the editor. **Gem** confirms the menu and ends the vote. **Afbryd afstemning** cancels after confirmation.

Each day stores its active ballot in the meal log. Recipes are saved separately in `familie-opskrifter-v1.jsonl`. Keep both files private and back them up together. The recipe book loads only when opened and uses the existing meal endpoint.

## Next week's dinners and shopping

For missing replies today or next week on the TV, open **Spørg familien**. The [Danish dinner conversation](tv/README.md#dinner-attendance-on-tv) defaults to next week Friday through Sunday when replies are missing, includes a review step and uses the same shared attendance as the weekly planner.

The home screen keeps a shortcut to unapproved meals from today through Sunday, including after the Monday rollover. If none are waiting, it shows the following week's shortcut from Friday through Sunday. Open **Madplan → Ugeplan og indkøb** any time, then use **Næste uge** to look ahead. On **Deltagelse**, tap each reply or use **Resten hjemme** under one name to fill only their unanswered days without recurring appointments. Respond individually on appointment days. **Gem svar** shares the changes. Replies are due Sunday at 12:00 Copenhagen time. Late changes are welcome. Marking the assigned cook away clears their assignment. If another device changes a reply, the weekly grid marks that answer and keeps your other edits. Check the highlighted answers and tap **Gem svar** again to save any remaining changes.

The Pi checks every minute and drafts missing meals from Sunday at 14:00, with a catch-up window until Monday at 08:00. No screen needs to stay open. **Lav ugeforslag** lets you plan earlier. The planner preserves confirmed menus, cooks, open polls, meals out, takeaway and nights when everyone is away. It favours variety, recent cooking history and quick meals on busy days. Only confirmed diners without cooking conflicts are suggested as cooks. Review the proposed cooks and dishes on **Ugeforslag**, use **Skift ret** where needed and approve the proposals together. A day without an eligible cook stays unassigned.

Select a person's name and open **Faste aftaler** to add, edit or remove weekly activities. Times are optional. **Spring over som kok** excludes that person from automatic suggestions on that weekday. Attendance remains a separate choice. Activities are stored on the Pi and displayed in the weekly planner.

Choose a person → **Madpræferencer** to set **Spiser gerne**, **Helst ikke** and **Undgå i forslag**. Use comma-separated Danish terms. Case-insensitive substring matching checks the name, ingredients, category, main ingredient and cuisine. Confirmed diners influence ranking. Exclusions also apply to unknown diners, so a restricted dish can leave a gap. These are text matches and cannot verify allergens. Agreed meals remain visible with a warning if they conflict.

Under **Ugeforslag → Indstillinger**, choose variety, lower cost or more vegetarian and fish meals. The default favours variety, a 25-minute target on busy evenings and up to one planned leftover dinner. Recipe prices are relative labels. Dated offers can also influence the ranking. The planner compares partial weeks, looks for shared ingredients and accounts for fixed dishes, history and likely diners. It can suggest extra servings the day before a busy evening. The first day shows the combined portion count and the list adds each dinner's portions once.

**Foretrukne retter** uses estimated kcal and grams of protein per serving for day suggestions, the weekly draft, leftovers and offer ideas. The recipe tags remain collection filters. Each diner who wants protein rewards higher grams and each diner who wants lighter meals rewards lower energy. The two bonuses taper off as the numbers improve, with a maximum of 24 points per person. They are ranking weights, independent of dietary intake targets. Unconfirmed diners count half. Absent diners do not count.

### Nutrition per serving

Open the nutrition summary in **Opskrifter** to see how each line contributes to the whole dish. The calculator multiplies edible grams by the value per 100 g, sums all lines, divides by the recipe servings and rounds once. The estimate assumes equal portions. Changing attendance scales ingredients for shopping without changing the serving size. A corn tortilla substitution is recalculated, and a separate figure is shown for an optional bread side when its weight is known.

In **Redigér**, expand the nutrition summary to correct the total grams for a line and kcal and protein per 100 g from the package. Changes are saved privately with the recipe. A correction applies to each identical line and follows the exact ingredient and quantity. Changing a line or substituting a different ingredient invalidates that match. **Nulstil** removes the correction. An unknown food or missing quantity leaves the recipe without a total or nutrition bonus until resolved.

The offline extract in `web/nutrition.js` uses food IDs and per-100 g values from [Matvaretabellen 2026](https://www.matvaretabellen.no), Norwegian Food Safety Authority, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [public API](https://www.matvaretabellen.no/en/api/) supplies the source data. The extract adds Danish aliases, approximate food matches, unit weights and estimates for unmeasured garnishes in the starter recipes. Examples include 240 g of drained beans per can, 60 g per wheat tortilla and 42 g per corn tortilla. The starter bread side assumes 50 g per serving. Products, cooking losses, actual package sizes and portions vary. No recipes or family data are sent to the source.

**Mindre hvede** lowers the ranking of common bread and wheat dishes while leaving brioche eligible without a bread penalty. Mark optional bread with **Brød kun som tilbehør** to keep a dish and show a reminder. Generic or wheat tortillas change to corn tortillas in the dinner view and shopping list when a diner prefers less wheat. Saved ingredients and household staples stay unchanged. These are text heuristics. Use **Undgå i forslag** for explicit terms to exclude.

**Lås** protects a proposal and its paired leftover day. **Nye forslag** asks before replacing unlocked drafts. Change the leftover dinner first to split a pair. Changes to preferences do not rewrite existing meals. Review conflicts and regenerate or swap individual proposals before approval.

**Indkøb** includes the draft and confirmed meals. Unknown diners count as one portion each and are listed by name. Takeaway, meals out and all-away days need no groceries. Missing recipes, empty ingredient lists and open votes are flagged for review. Use one ingredient per line, for example `300 g ris` or `2 dl mælk`. Compatible quantities combine before whole items are rounded up. Free text needs a manual check. Tick items to share progress on the home network. The list is grouped by supermarket section. Choose **Kun mangler** for a compact view and **Vis alle** to restore bought and in-stock items. **Kopiér liste** copies the visible purchases by section, excluding items at home.

### Household staples and weekly budget

Use **Indkøb → + Vare** for staples such as milk or toilet paper. Enter the amount to buy in addition to the meals, an optional price for that whole amount and a section or **Automatisk**. Matching quantities combine with dinner ingredients before rounding. **Hver uge** repeats a staple from the selected week. Other staples stay in **Basisvarer** for reuse with **Mangler**. Editing or removing a shared staple changes the list wherever it appears.

Tap a row to mark it bought. The price button lets you correct the section, enter the total price for that quantity, or choose **Har hjemme**. In-stock items cost nothing on the list and stay out of the copied purchases. Bought items remain in the weekly total. These states belong to the selected week and quantity.

**Budget** starts empty. Set the household default or override just the selected week. Clear the override to fall back to the default. Amounts are stored in øre. A line price takes precedence over an estimate based on saved staple pack prices or the last bought price entered for the same quantity in an earlier week. A matching supermarket estimate takes priority over staple and purchase history. The actual line price still wins. The list and basket report missing prices separately. The remaining balance is shown only when all listed purchases have prices.

### Lidl and Netto

Open **Priser og tilbud** from **Ugeforslag** or **Indkøb**. The default trip is Sunday before the week. For an ongoing week it moves to today unless a date was saved. Choose a day in the planned week or the preceding week, select either store or both, and decide whether to favour deals. Settings apply to this week. Save, then use **Nye forslag** to regenerate unlocked suggestions. The Sunday draft uses the same rules.

Only a matching, dated flyer offer valid on the trip day can boost a recipe. The planner uses the recipe's portions and caps the bonus at two matches, with extra weight in saving mode. It still checks exclusions, quick evenings, variety and protected meals. The basket compares whole packs after consolidating quantities, so its best store can differ. Tap the price to compare available stores, dates and pack sizes. A checked estimate is frozen for this basket. Enter the receipt total to record a real purchase price.

**Madidéer fra tilbudsavisen** under **Priser og tilbud** shows recipes from the family collection, scaled to the expected diners. It also suggests two different meals when a shared offer needs fewer packs and costs less than the cheapest separate purchases. The planner gives these combinations extra weight. The ingredient saving is separate from the store comparison. Do not add them together.

Use **Tilføj forslag** or **Skift forslag** to add the displayed meals to the draft. The server rechecks the offer, prices, portions, availability and preferences before applying the changes. Existing meals, locks, polls and leftover pairs are protected. The family still approves the draft.

With both stores selected, **Indkøb** groups the cheapest whole-pack purchases by supermarket, then by section. A tie goes to the store with more assigned items, or Lidl if the counts match. A single quote gets a store and a **Kun én pris** label. Items without a quote or with an entered price appear under **Vælg selv butik**. Use **Vis efter afdeling** to switch back. Copying follows the current grouping.

The comparison uses only purchases with a price at both stores. It shows the cost of splitting those purchases, the two single-store totals and the difference from the cheaper one. The count shows how much of the basket is covered. Estimates exclude transport. Checking an item preserves both quotes for the week. **Kun mangler** compares the remaining items. Entering a receipt price removes that line from the comparison.

The hourly timer runs a fixed Node 22 helper through a POSIX shell. It refreshes each source at most every six hours and saves only public data in `familie-priser-v1.json` in the data directory. On older Node-RED hosts point this exec node at a Node 22 binary. The example uses [Tjek](https://etilbudsavis.dk/) public Danish catalogues and [Madpris](https://madpris.gratis.dk/api-dokumentation) with a fixed set of generic queries. No family, location, recipe or shopping data is sent. Disable the price timer to stop lookups.

Coverage is partial. Catalogue periods and individual validity dates are intersected in Copenhagen time. Short catalogues (up to 15 days) supply promotions. Longer and fixed-price catalogues supply estimates. Variable sizes, recognised membership conditions, mismatched units and pack limits are filtered. Madpris observations up to three calendar days old are estimates, with identified price drops limited to today. Sources older than 30 hours drop out. Regular pricing and availability can differ by branch. Missing prices remain visible.

The three logs use one record per line. After an interrupted append, the loader keeps valid records and flags an unfinished final JSON object in Node-RED. The next write seals the fragment with an ASCII record separator and a newline, leaving the original bytes intact. Invalid records, revision gaps and unmarked damage inside the log still stop loading. Inspect the warning and check the last change before repeating it.

For an existing installation, back up the flow and all three logs. Install the weekly timer, file nodes, matching heartbeat and all five outputs of the meal function. The fifth output runs the fixed recipe importer command through a POSIX shell and passes a validated base64 link as its only variable argument. Use a current Node runtime with HTTPS support. Day drafts stay in the meal log. Preferences, planner settings, recurring activities and shopping checkmarks are private to `familie-uge-v1.jsonl`. Create this file empty on first installation.

## Appearance

**Auto** is the default on all devices. At midnight in Copenhagen the dashboard switches to **Jul** on December 1 and **Grå** on January 1, even if the page stays open. Under **Tema og billeder**, choose **Winamp Classic**, **Winamp Modern**, **Blå**, **Grå**, **Jul** or **Sund** to keep a fixed theme on this device. Choose **Auto** to resume seasonal switching. When local storage is disabled the selection lasts until reload.

Blå adapts a 2013 website stylesheet with a light blue title, navy navigation, gray side columns and the original tiled background. Set the optional `blueTitle` in your private site settings to replace the Familie heading. On phones the side columns move below the calendar and meal plan.

Devices that previously selected the retired Familie theme switch to Grå. Grå has a single navigation bar and no heading. It uses gray dividers and a waterfront illustration when no family photo is selected. In December, lights appear on the tree along the waterfront.

Sund uses Grå’s layout and switches between a sea-blue daytime harbour and Nat’s illuminated waterfront at sunset. At sunrise it returns to daylight. The display checks the sun’s position locally at startup and once a minute using the weather location rounded to one decimal degree. It works without a weather connection or device location permission. Photos and **Pynt** remain independent.

Jul shares Grå’s layout with a burgundy header and a harbour at dusk. **Pynt** controls the decorations separately on every theme. Set it to **Ingen** to hide decorations, choose a fixed season or leave it on **Auto**. Automatic decorations use Copenhagen dates.

| Decoration | Dates |
| --- | --- |
| Jul | December 1–30 |
| Nytår | December 31 and January 1 |
| Vinter | January 2 through the end of February |
| Påske | Palm Sunday through Easter Monday |
| Sommer | June 1 through August 31 |
| Ingen | All other days |

With both settings on Auto, the fireworks continue when the layout changes to Grå on January 1. Snow drifts slowly down the edges during Jul and Vinter. Nytår alternates small fireworks about 11 seconds apart. Winamp uses only the right edge to leave the clock clear. Decorations stay above the Sonos player, pause behind dialogs and remain still when the device requests reduced motion. The full-screen viewer shows the original photo without decorations.

Select the home photo to start a full-screen slideshow immediately. On the TV, highlight the photo and press OK. Photos advance every minute and loop. Use the arrows to change photos or tap the picture, press Escape or use the TV Back button to return. Photos opened from **Tema og billeder** remain individual previews.

The Familie TV app and the configured Nest Hub switch to a full-screen photo frame after two idle minutes on the home screen. Tap anywhere or press a direction, OK or Back to return. The first press only wakes the dashboard. Under **Tema og billeder → Fotoramme**, choose 1, 2, 5 or 10 minutes, or **Fra**. The choice is local to the display and lasts until reload if storage is unavailable. The dashboard detects the TV app through its remote controls. The heartbeat identifies the Hub by the configured display address. Other devices keep their normal layout.

The frame uses the existing local background rotation, clock, weather and next upcoming calendar event. It respects calendar privacy, hides stale appointments and leaves open dialogs alone. With no background photos the dashboard stays visible. Google Photos albums are not synced. Winter and Christmas each use six distinct snow crystals that change between falls, with static crystals for reduced motion.

Winamp Classic keeps existing Winamp selections and uses a green pixel clock, square keys and a black playlist. Winamp Modern uses a graphite frame, a pale blue clock, amber indicators and silver playback controls. Both support touch, TV navigation, photos and Sonos. The idle spectrum gives way to photos or playback controls. Both spectra are decorative. The adjacent meter follows the displayed Sonos group's average volume. All artwork, styles and theme logic are embedded by the existing build. No new routes or external assets are needed.

## Build and test

Use Node.js 20 or newer. Run these commands from this directory. The default build uses fictional profiles and loopback addresses. The build and core tests use only Node.js.

```sh
npm run build
npm test
npm ci
npx playwright install chromium
npm run test:ui
```

The browser tests intercept all network requests. Set `PREVIEW=1` to save synthetic screenshots under `dist/`. The Sonos tests simulate speakers, including queue replacement, shuffle, changed groups and failed requests.

For an optional import test, run the following from the same directory. It starts Node-RED on a random loopback port with the editor disabled, substitutes temporary data paths and a weather fixture, and tests all eight dashboard routes. The photo listing and recipe import commands run from files for Windows compatibility. Recipe pages use a local test fixture. The test stops its server on exit.

```sh
npm install --prefix dist/runtime --ignore-scripts --no-audit --no-fund node-red@4.1.20
node test/import.cjs
```

## Source and generated files

| Path | Role |
| --- | --- |
| `web/` | Page template, styles, meal, calendar, photos, weather and music UI |
| `flow.json` | Wiring with references to source files |
| `functions/` | Node-RED function bodies and the local photo directory listing script |
| `sonos/` | Function bodies for a separate, existing SmartSettings integration |
| `site.example.json` | Public example settings |
| `dist/example/flows.json` | Importable dashboard tab with 56 nodes |
| `dist/example/sonos-functions.json` | Named function bodies for manual integration |
| `dist/example/dashboard.html` | Assembled template for inspection. Live data requires the dashboard routes. |

## Local setup

1. Copy `site.example.json` to `site.local.json`. Set the labels, stable profile IDs, weather location, seven room names and an absolute Linux data directory. The first two rooms share their morning schedule. Calendar source 0 is shared. Sources 1 through 5 belong to profiles 3, 4, 3, 1 and 1 respectively. Keep profile order and IDs stable once data exists.
2. Set `server` to the internal HTTP IPv4 address and port and `display` to an address on the same /24. The functions check the request address, Host, Origin when present and dashboard header. The example uses loopback. Keep the service on a trusted network behind appropriate access controls. The page and heartbeat have no login check.
3. Run `node build.cjs --local`. Review the generated files in `dist/local/`. Values are embedded in the output, including the HTML. Never publish that directory.
4. Use an isolated Node-RED instance for the first import. Create the data directory with write access for the service and empty `familie-madplan-v1.jsonl`, `familie-opskrifter-v1.jsonl` and `familie-uge-v1.jsonl` files. Import the generated `flows.json` via the editor and open `/familie`. The photo listing node expects a POSIX shell and Node.js. The weather node contacts Open-Meteo with the configured coordinates every 15 minutes.
5. The optional calendar input is `familie-kalender-v1.json`. The flow reads it at startup and once a minute. A separate local process supplies the file. The dashboard uses Europe/Copenhagen time. This example hides event titles.

```json
{
  "version": 1, "mode": "time",
  "from": "2030-01-01", "until": "2030-01-08", "at": "2030-01-01T08:00:00Z",
  "events": [[0, "2030-01-02", "2030-01-03", ""]]
}
```

## tado° heating

Open the weather tile to see **Indeklima**. Each radiator has its own row. The highlighted Aqara row sits directly below the matching radiator when they share a room. The HomeKit reader shows each radiator’s measured temperature, target, humidity and heating state. **Hviler** means no current call for heat. **Slukket** means off mode. Match the last four serial digits to **Rooms & Devices** in the tado° app. Set optional `tadoRooms` in the private build configuration to an ordered array of pairs such as `[["0123","Stue"]]`. Unknown thermostats still appear by suffix. The panel has no heating controls.

The Pi runs `familie-tado.service` separately from the dashboard. The reader discovers the paired bridge by its HomeKit ID, reads every 30 seconds and refreshes the thermostat list every five minutes. It posts only selected fields to the existing loopback-only `/familie/aqara` input with `source: "tado"`. The weather detail response includes the latest readings. They expire after 90 seconds. No tado° account login or cloud API is involved.

The deployed reader lives in `~/.local/share/familie-tado` and uses the existing `familie-stue/node-private` runtime. Keep that directory private (0700), especially `pairing.local.json` (0600). HomeKit pairing keys can authorize control even though this reader only requests data. Preserve them on updates and never put them in the dashboard, Git or logs. For a fresh, unpaired bridge only, `pair.cjs <bridge IPv4>` reads eight digits from standard input. Run it with the Pi's private runtime and a protected input source. Do not pair again for updates.

Run `npm ci --ignore-scripts --omit=optional` in `tado` and `node test.cjs` to check the reader separately. The main dashboard tests use synthetic data. Check `systemctl is-active familie-tado nodered` and confirm that the timestamp advances in the weather details. To pause readings without changing the heating system or removing the pairing, stop `familie-tado.service`.

## Hjem

Open **Hjem** in the top navigation. **Indeklima** shows the Aqara reading and the number of radiators heating. Tap for the room table, graphs and ranges. The weather tile still opens the combined forecast and climate view. **Lys** shows how many lamps are on in each room and opens the existing Hue controls. **Bevægelse** shows the motion sensor's current state and battery. **Enheder** groups the devices used by the dashboard under Hubs, Kameraer, Sensorer, Varme, Lys, Kontakter, Sonos and Skærme. **Alle** counts listed entries, including offline devices. A dot on **Hjem** flags Aqara connection, battery and climate warnings. The smoke detector reports connectivity and battery only.

The list uses the existing Aqara, tado° and Sonos readings. Sonos entries represent rooms. The two cameras, displays and server are configured entries, without a connectivity probe. Opening the directory never starts the garden stream. Camera actions require HTTPS. The Hue reader requests one row per bridge device on demand via GET /familie/lys?devices=1. It omits raw network and bridge identifiers, credentials and occupancy readings. When unavailable, previously listed Hue entries keep their names with unknown status. On initial failure the list explicitly reports that it may be incomplete.

### Device details and discovery

Open any row in **Hjem → Enheder**. **Favoritter** and saved lamp colours are local to this display. **Rum** groups rows by room. **Batterier** shows reported levels from lowest to highest. Back closes a confirmation first, then the detail and finally the device list. On TV, use Up and Down to choose a category, OK to filter, Right to browse the list and Left to return. Press OK on a row for details. Use Left and Right on a slider.

Pair new hardware in its manufacturer's app. Select **Søg igen** to refresh the connected integrations. A tado° accessory may take five minutes to appear. The M100 listener reports new bridged parent devices and suppresses child measurement endpoints. New Matter accessories have read-only details. Full history and shared thresholds remain attached to the two configured T1 sensors. Hue discovery uses opaque keys derived from bridge device IDs. Set the private build's `knownHue` array to the initial keys from the inventory for a consistent baseline. With no baseline configured, the first successful list in that session is used. Sonos rooms use their original names and tado° uses the existing thermostat labels. Renames at source can therefore appear as new entries.

New rows show **Ny** and can be opened from the discovery area. On supported lamps, **Identificér · blink** requests identification. Confirm name and room with **Gem**. **+ Tilføj enhed** can also register equipment without an integration. Manual entries are informational and removable. The display name, room and manual entries are shared via the revision-checked directory in `familie-aqara-rum-v1.json`. Changes affect Enheder only. Physical pairing, lamp membership, command targets and heating setup remain unchanged. Preserve this file across upgrades.

Individual lamps support power, identification, dimming, white temperature, colour and countdowns according to their capabilities. Applying brightness, white temperature or colour also turns on the lamp. The separate room shortcuts affect all eligible lamps in Spisestue or Stue. An unclassified on/off outlet cannot receive a lamp command. Plugs are read-only by default. To enable one, verify the connected load and add the exact v2 device ID to `allowedPlugs` in the Pi's private `familie-hue.json`. Never include the router. A device named Router stays blocked. Keep all dashboard routes on a trusted LAN. A power confirmation guards against accidental taps and is not an authentication mechanism.

The Pi saves countdowns and daily plug schedules in `familie-device-timers.json` in the private data directory. The timer inject runs every 15 seconds. Daily times use Europe/Copenhagen. A missed time older than 90 seconds is reported as failed, without replay. A simultaneous switch-off takes precedence. Closing the dashboard does not cancel a schedule. These controls are intended for noncritical equipment.

Sonos volume and mute target one room. Playback and transport target the displayed group. The Sonos shortcut opens the full player with the group selected for favourites. Sensor details show available readings and battery warnings. The two configured T1s and radiator rows expose one-hour and 24-hour graphs. The T1 limits editor uses the same server-side validation as **Rum og advarsler**. The smoke detector continues to report connectivity and battery only.

To extend details, supply a stable row identity in `web/devices.js` and mount controls in `web/devicecontrols.js`. Implement update and teardown without discarding in-progress input. Validate the real target and capabilities on the server at execution time. Never use a display label or an inventory-supplied path to construct a command.

## Birdcam

### Canaries and double cages

On a phone, open **Hjem → Fuglekamera → Bure**. Tap a cage, edit **Bur nr.** and tap **Gem** when finished. You can label several cages before saving. Use up to six digits, including leading zeroes. Clear the field to restore automatic numbering. The shared plan shows custom numbers in the live view and on the TV. Select each half separately when a divider is in place.

Select **Bure** beside the close button in Birdcam. On TV press **↑** when **↑ Bure** appears in the overview or during automatic following. If the detector is still looking for cages, the editor opens once the layout is stable. **Back** cancels the wait. Select a numbered opening, choose **Markér han** or **Fjern han**, then **Gem**. The blue ♂ means a male lives in this cage. Use **Left / Right** to select a cage, **OK** to toggle its marker and **Down / Up** to switch between the cages and the action buttons. **Back** discards edits.

* If two openings form one cage, select the left opening and **Saml med højre**. **Del igen** restores the two openings.
* If one wide opening has a divider, choose **Indsæt skillevæg** for equal halves. **Fjern skillevæg** rejoins them. After splitting, mark the side or sides containing a male again. Joining keeps a marker if either side had one.
* The Pi stores one shared layout in the private relay directory as `cages.json`. The updated proxy and dashboard must be installed together. Full-screen viewers refresh the plan every 30 seconds. A conflicting save asks the viewer to reopen the editor. A different camera angle or missing openings can hide the plan. Return to the original view or use **Erstat gemt burplan** to replace it. The editor only changes the dashboard.

Every profile and device starts muted in the wide view. On browsers with video stream capture and Web Audio, Birdcam compares changing high tones with small movements in the upper part of every visible bird. **Markér han** is an optional note. All birds are considered equally, even with no saved plan, and detection never changes a sex marker. A yellow ring and a label such as **♪ Bur 004 · Mulig sanger** show the estimate using the cage's custom or automatic number. **Bur ukendt** means there is no matching cage. **Mulig sang · Kan ikke se hvilken fugl** means no bird stood out. Tap the label to see the cage. **Følg** prefers the highlighted bird. After 640 ms with the same likely singer, the viewer digitally follows it and holds its view through pauses. Manual navigation takes priority until Birdcam is reopened or automatic following is selected again on TV. No microphone, recordings, saved voices or external services are used.

The estimate can miss birds obscured by bars, mistake another bird in the same cage for the male or react to unrelated sounds. It cannot determine sex or direction from the mono feed. Run `node test/canary.cjs` for the shared plan, divider and synthetic audio/video tests.

### Viewing and installation

On the home HTTPS dashboard, **Hjem** starts a muted live preview of the shared H.264 feed. Open **Fuglekamera** for the full-screen video and controls. Use ×, Escape or TV Back to return to the overview. Leaving the overview or hiding the tab stops the preview. Returning to a visible tab reconnects. Allow a few seconds for the first picture. If the camera is offline, **Prøv igen** retries in full screen. HTTP displays show a notice and never request video.

Tap the speaker beside **Bure** to listen. On TV press **↓** in the overview or while following a singer in automatic or close-up mode. Press it again to mute. From the toolbar, **Right → OK** also toggles sound. The shortcut leaves automatic tracking enabled. Use the device volume controls as usual. Each viewer starts muted, including after closing, hiding or reconnecting the view. Everyone with dashboard viewing access can receive the camera's audio track. Muting controls local playback only. The dashboard does not use a viewer's microphone.

Open **Sanghistorik** (the clock icon on narrow phones) or press **↑** in the TV toolbar. Cages with possible singers on the most distinct days appear first. Select a cage for daily counts, then a day for times in Denmark. **Vis bur** opens the current matching cage. An ♂ reflects a family marker. The estimate alone cannot establish sex or distinguish individuals across days, especially after birds move.

The shared log covers periods when at least one full-screen viewer has working song analysis, including muted playback. Only estimates that stay on one bird in an identified cage for at least 1.2 seconds are reported. If a saved layout exists, it must match the view. The Pi combines repeat reports for a cage within two minutes, including reports from other screens. It stores times, cage numbers and cage coordinates in the private relay directory as `songs.json`. The most recent 5,000 episodes within 30 days are retained, with pruning on read or write. Renumbering keeps a cage's history by position. Moving a divider may start separate histories. No images, audio or viewer identifiers are stored. No continuous background camera session is started.

In the wide view, green outlines show cages where a bird was detected within the last eight seconds. **Left / Right** cycles through those cages, once per cage regardless of bird count. With no recent detections the arrows cycle through all cages. Tap any cage on a touch screen. The selected cage stays in view even if a bird moves or disappears. On TV use **Up / Down** from a selected cage to step through all cages. With no singer ring, **OK → OK** or **Følg** follows a visible bird in that cage. Press **OK → OK** again or **Vis bur** to return to the cage. **Back** or **Oversigt** returns to the wide view.

The viewer finds rows of bright cage interiors separated by dark shelf rails, then looks for upright or sloping dividers and refines each ceiling and floor. Two matching samples establish a new layout. The viewer applies the saved plan only when the detected openings match, allowing for configured dividers. When the camera moves, the viewer returns to the overview and clears occupancy from the previous view. Rows need at least two visible compartments. Narrow fragments, obstructions and dim lighting can prevent detection. If no layout is visible for four samples, the arrows pan locally or select individual birds. **Up / Down** adjust zoom on a selected bird. Select **Betjening** for the toolbar on touch screens.

The worker combines general bird detection with a 960 × 540 search for small patches of red and orange plumage between cage bars. Weak colour matches need a nearby match in the previous sample. Counts are estimates. Similar objects can be marked, birds behind feeders or with paler feathers may be missed, and overlapping birds may share a box. **Søger efter fugle…** means no current match. Set `BIRDCAM_PAIR=1` during the live check below to require switching between two occupied cages.

On TV, press **OK** once while the yellow ring is visible to zoom in and follow that individual bird, even when the controls are hidden. The close-up stays with the selected bird until you navigate away or tracking loses it. Press **Back** with controls visible for the overview. **OK** opens the toolbar when the controls are visible and there is no ring, or when that bird is already in close-up. **Følg næste mulige sanger** resumes automatic following when no bird stands out. **Følger mulig sanger** means the viewer is already following. In the toolbar, **Left / Right** selects controls and **OK** activates them. Select **Drej kamera** (three presses left from **+**) to move the shared camera with the arrows. Back or **Digital visning** returns to local navigation. Saved positions store direction and magnification, with a centered crop on recall.

On TV, the live picture hides the controls after five seconds without remote input. Press **OK**, **Back** or an arrow to bring the controls back. The first press only reveals the controls unless you press **OK** on a visible singer ring. Open menus, history and cage editing stay visible. To hide everything immediately, press **↓** in the toolbar. On a touch screen, tap **Skjul alt** (four corners) to hide overlays and tap the picture to restore them. The current view, tracking, song analysis and sound continue.

With controls hidden, a likely singer gets a yellow ring and a short cage label for up to three seconds after the estimate stabilizes. A different singer can trigger a new alert. Ambiguous sound alone shows nothing. Manual framing stays in place, so only the cage label may be visible for a bird outside the picture.

Run `npm ci` and `npm run build:detector` on the build machine. Copy `dist/detector/` next to the installed `proxy.js`, including the worker, TensorFlow.js, WebAssembly and checksummed COCO-SSD Lite model. Serve the updated page and its matching worker policy together. The full-screen viewer samples the decoded video in memory, one inference at a time. The model runs on the viewing device and loads only from the home dashboard. No remote inference, recordings or motor commands are involved. Manual navigation remains available if the detector fails to load.

To check a trusted home stream, set `BIRDCAM_ORIGIN` to the HTTPS origin and `BIRDCAM_CA` to the local CA certificate. Run `node test/birdcam-live.cjs` for the candidate or append `--deployed` for installed assets. The test blocks controls and reports sample counts. Optionally set `BIRDCAM_REFERENCE` to a local JPEG of a single bird, e.g. [House sparrow04 by Fir0002](https://commons.wikimedia.org/wiki/File:House_sparrow04.jpg). After the live check a separate test moves two copies of this image through the detector to verify selection and following.

**Gem position** saves the current camera direction and zoom in one of eight numbered places. A name is optional. **Positioner** lets you recall, replace or delete a saved view. The camera moves for everyone. Digital zoom only affects this display. Singer close-ups can reach 6×, and shared presets remain limited to 4×. Wait for the delayed live picture to catch up before saving. Dashboard views are shared in the Pi's private `~/.config/familie-birdcam/positions.json` and do not change Tapo app presets.

Copy [camera.example.json](birdcam/camera.example.json) to `camera.json` in the private relay directory. Set `IP` to the reserved IPv4 address and `MAC` to the colon-separated hardware address. These are the only required fields. Existing two-field files keep the Tapo C210 defaults.

| Optional camera setting | Default | Use |
| --- | --- | --- |
| `rtspPort`, `rtspPath` | `554`, `/stream1` | H.264 stream path, optionally with a query string. Omit the host and credentials. |
| `audioEnabled` | `true` | Set to `false` to exclude audio for every viewer when the relay next starts. |
| `onvifPort`, `onvifPath` | `2020`, `/onvif/ptz_service` | HTTP endpoint for ONVIF GetStatus and AbsoluteMove on the same camera. |
| `profileToken` | `profile_1` | ONVIF media profile token. |
| `panStep`, `tiltStep` | `0.036`, `0.08` | Signed increments for Left and Up. Reverse the sign to invert an axis. Use a nonzero magnitude up to 1. Coordinates stay within −1 to 1. |

Set `birdcamHttpsPort` in `site.local.json` to match the dashboard's HTTPS listener (default `8444`). This updates the page's content security policy at build time. Configure the listener and proxy host separately. Use integer ports from 1 to 65535. Keep camera credentials, addresses and saved positions out of the site configuration.

From `birdcam/`, run `go test .` and `python3 -B test_control.py` to check the configuration without connecting to a camera.

Install `birdcam/control.py` next to `proxy.js` with Python 3 available at `/usr/bin/python3`. The proxy handles same-origin JSON POSTs at `/familie/birdcam/control` with the dashboard header. The helper reads the current position and sends bounded absolute moves. The proxy serializes commands, rejects stale position edits and imposes a short pause between movements. No extra network listener is needed.

The local HTTPS listener routes GET requests under `/familie/birdcam/` to `birdcam/proxy.js` before handing other requests to Node-RED. Pass the private relay directory, exact HTTPS host including port and an anchored home-subnet pattern to its factory. Call the returned handler with the request, response and the listener's TLS flag. All devices on that subnet can view the feed over the HTTPS dashboard without a separate sign-in. Keep the camera and dashboard private. The camera-to-Pi RTSP connection runs on the trusted LAN. The browser only receives HTTPS video and the local player. The HTTP display has no camera button or stream access.

Build the relay from `birdcam/` with the Go version in go.mod. For a Pi 3 with 32-bit Linux use `CGO_ENABLED=0 GOOS=linux GOARCH=arm GOARM=7 go build -trimpath -o relay .`. Keep the executable outside Git. Stage it in a private directory (0700) alongside `audio.py`, `proxy.js`, `camera.json` with the camera's reserved IPv4 address and MAC in fields `IP` and `MAC`, and `player.js` from the pinned hls.js distribution (dist/hls.min.js with its license). The full player supports separate audio playlists. The proxy must run as the owner. An IP or MAC change requires updating the private mapping. The relay checks Linux's ARP table before sending camera credentials.

Use the local camera account (on Tapo, the Camera Account). Provision `~/.config/familie-birdcam/account.json` on the Pi via a masked prompt over verified SSH (fields `username` and `password`, directory 0700, file 0600). Keep credentials out of URLs, deployment bundles, logs and flow exports. The relay reads this file on demand, serves HLS over a private Unix socket, and exits after 18 seconds without requests. It keeps recent video and audio segments in memory only. The Pi's GStreamer 1.0 pipeline uses audioparse, mulawdec or alawdec, audioresample and voaacenc to convert mono 8 kHz G.711 to 16 kHz AAC-LC.

## Aqara sensors

The weather tile shows the Aqara room, temperature and relative humidity rounded to the nearest percent. Open the tile for humidity to one decimal place, motion, connectivity and battery estimates from the M100. The time is the last controller update. Individual sensor reports can be older. The smoke detector entry covers battery and connectivity only. There are no alarm notifications or device controls here.

The optional [Matter button controller](tv/README.md#optional-button-controller) can share its existing subscription. Add `"aqara": {"climate": 2, "smoke": 5, "motion": 6}` to its private `controller.local.json`, replacing the example numbers with the bridge's parent endpoint numbers. The switch uses the configured button endpoint. The T1's temperature and humidity come from its child endpoints. The listener checks the product names in `tv/button/aqara.mjs`.

Choose **Hjem → Indeklima → Rum og advarsler**, choose a sensor and room, then **Gem**. The first T1 defaults to Spisestue. Configure a second T1 with the optional `climate2` parent endpoint (8 here) in the controller's Aqara mapping. Include Fuglerum in the room list. The second T1 defaults to Fuglerum. Both sensors get separate graphs, ranges, battery and connectivity. Older three-column history rows belong to the first sensor. New rows append the second temperature and humidity pair when configured.

Each sensor supports optional low and high limits for temperature and humidity. Clear a field to turn its warning off. Limits start empty. A live reading strictly outside a limit flags **Hjem** and shows the reason under **Indeklima**. Birdcam shows the current Fuglerum readings with a warning symbol when out of range. Moving that sensor to another room removes its Birdcam reading. Warnings are on-screen only. No external notifications or heating commands are sent.

Changing the room applies to all displays. It changes the row order and default comparison. The Aqara history follows the physical sensor across moves. Set `sensorRooms` to an ordered array of additional names in the private build configuration. The picker lists the tado° rooms first. This installation reads the private mappings from `tado/rooms.local.json` and `tado/sensor-rooms.local.json` during deployment.

The motion sensor has its own optional `motionRoom` label in the private build configuration. This installation reads it from `tado/motion-room.local.json`. **Rum og advarsler** affects only the selected climate sensor. **Aqara · Enheder** shows the motion sensor's current reading and battery. The dashboard does not store motion history.

Allow same-origin `POST /familie/indeklima` for the room preference. Keep sensor publishing restricted to loopback. Initialize `familie-aqara-rum-v1.json` in the private data directory with `{"room":"Spisestue"}` or the sensor's actual room. Preserve the file across upgrades. Updates check the previous room and are acknowledged after a successful disk write.

The comparison graphs show temperature and humidity on a shared timeline in Copenhagen time. By default both Aqara sensors and any matching radiators are visible. If there is no match, all sources start visible. Select source names to toggle lines on this screen. At least one stays visible. Tap **24 t** for the past hour and **1 t** to switch back. Tap or drag across either graph to compare readings at the same time. The first day fills in from the first recorded sample. Missing intervals stay blank. The most recent live reading extends the plot between saved samples.

The listener sends the latest snapshot to `POST /familie/aqara` every ten seconds over loopback on port 1880. Keep this route off the public proxy. The page reads `GET /familie/vejr?aqara=1` with the same home-network checks as the forecast and adds `&history=1` while the weather view is open. Live readings expire after 35 seconds without a controller update. Sites without a publisher retain the original weather tile.

**Sidste 24 t** shows the lowest and highest available temperature and humidity for each selected source, including the latest reading. This window stays at 24 hours when you zoom or move the cursor. A dash means no reading was available. With a partial day of data, only the recorded period contributes.

Node-RED saves the first available temperature and humidity reading in each five-minute interval to `familie-indeklima-v1.json` in the private data directory. Each row contains the Pi timestamp in milliseconds, °C and relative humidity in percent. A missing value is null. Each write removes readings over 24 hours old. The dashboard filters the time window even during outages. Motion, battery and device status are excluded from this file. Create it with `[]` for a new installation and preserve it on updates. The startup flow reloads the history automatically.

The Pi saves tado° measurements separately in `familie-tado-historik-v1.json` on the same cadence and retention window. Each entry holds the Pi timestamp and a list of radiator suffix, temperature and humidity triples. There are no targets, heating states, serial numbers beyond the suffix or room names in this file. Initialize it with `[]` and preserve it on updates. Only the detailed weather request returns both histories.

## Hue lighting

**Lys** opens with **Begge rum** selected every time. Choose **Spisestue** or **Stue** to control just that room. **Tænd** recalls the switch scene for the current Copenhagen time. The five scene buttons recall those scenes at any time. **−** and **+** send relative changes of 10 percentage points. **Sluk** turns off the selected room or rooms.

**Farvescener** appears under **Begge rum** and **Spisestue**. Choose Danmark, Rød/gul, Blå/hvid, Grøn/hvid, Lilla, Varm or Solnedgang. In both-room mode, Stue’s colour lamps complement the dining room and its tunable white lamps use warm tones within their supported range. Varm recalls each room’s Relax scene. Solnedgang combines Spisestue’s Savanna sunset with orange and warm white in Stue. The dashboard checks room membership before sending commands. Unreachable lamps are skipped for custom colours. No dimmer assignments change.

To enable Farvescener, set two additional fields on the first room in the private Hue configuration. Use the Hue v2 light ID of the contrasting colour bulb for `accent` and the dining room’s Savanna sunset scene ID for `sunset`. The remaining colour lamps provide the base colour. Tunable white lamps provide a warm accent and dimmable lamps provide softer background light.

The panel refreshes every 12 seconds while visible and after commands. Counts exclude disconnected lamps from the on count and average brightness. The wall dimmer can be offline while the bridge still controls the lights. A bridge acknowledgment does not confirm that every bulb responded.

The flow uses GET and POST on `/familie/lys`. Allow both on any local dashboard proxy with the same host and origin checks as the meal endpoint. The Hue exec node needs Node 20 or newer. Keep the following files in the private data directory, readable only by the service account.

- `hue.config` maps the bridge ID to an existing Hue application key.
- `familie-hue.json` contains `host` (bridge IP), `bridge` (key in hue.config), `fingerprint` (verified TLS certificate fingerprint256), `dimmer` (Hue v2 device ID) and `rooms` (dining room first, living room second). Each room has `id` (room ID), `group` (grouped_light ID) and `scenes` (five room-specific scene IDs in the order below).

| Start | Scene |
| --- | --- |
| 07:00 | Energize |
| 10:00 | Concentrate |
| 17:00 | Read |
| 20:00 | Relax |
| 23:00 | Nightlight |

The mapping is a snapshot. Recheck it if you edit the switch, replace the bridge or recreate a scene. Missing configuration or a changed certificate makes the panel unavailable. The dashboard never writes the switch configuration.

## Sonos integration

The music panel calls GET and POST on `/SmartSettings?radio=1` and `/SmartSettings?sonos=1`. The standalone tab does not register these shared routes. The page's other features work without them.

For an existing integration, `get` and `set` read and validate settings, `save` acknowledges a successful persistent write, and `restore` reads the last saved record at startup. The `handler` uses the Sonos library in global context and a recently refreshed `sonosMonitorRoster`. Its second output hands off morning radio to the local automation. Discovery, scheduling, persistence wiring, display casting and account setup stay in the local installation.

Each person can save up to 20 playlists. Starting a playlist replaces the selected group's queue after Sonos accepts the new tracks. The controller picks a random first track and checks shuffle without repeat. It never writes to the Spotify library.

The first two configured rooms are the default playback target when they form an exact group. If they are split or grouped with other speakers, choose a room manually. The home screen checks Sonos every 12 seconds while visible. It shows the preferred pair when playing, otherwise the first playing group. Pausing from the strip keeps that group available to resume. Tap the track for individual room controls or the home photo to start the slideshow.

The strip uses the displayed group's transport controls. Unsupported commands are disabled. The volume buttons adjust each member by two points and show the rounded average where space allows. Use the full Sonos panel to raise levels above 40. Changing group membership or volume outside the dashboard can invalidate a pending adjustment.

On the TV, open **Sonos → Rum** and use Up and Down to move between room sliders. Press Left or Right for one point or hold to keep adjusting. After half a second without another adjustment, the dashboard sends the final level. It asks once if the increase exceeds 10 points or crosses from 40 or below to above 40. Reductions never prompt on the remote. Back cancels an unsubmitted change. Touch sliders still apply on release and ask for any target above 40 or an increase of more than 10 points.

For album covers, connect a third output on the Sonos handler to an HTTP request node set to GET, URL from `msg.url`, binary buffer response. Connect it to the `cover` function and then the existing HTTP response node. The handler resolves short-lived cover IDs to the coordinator's local artwork path and disables redirects. The browser requests the displayed cover through SmartSettings and keeps the image while the cover ID stays the same. Missing artwork leaves the track controls available.

### Sangtekst

Tap **Sangtekst** on the home player or select the microphone with the TV remote and press OK. The full-screen view stays with that Sonos group, including when another group starts playing. Use the player controls as usual. The highlighted line follows playback and recenters after a seek. Use the arrows or swipe to scroll untimed lyrics. Close with ✕, Escape or TV Back. The photo frame stays off while the view is open.

The display requests Sonos status every three seconds while the view is open. The browser advances the playback clock between samples and accounts for time spent in the server cache. Sonos reports whole seconds, so the highlight is approximate. Lyrics change when the player detects a new track. Streams without usable timing show plain text when available.

Only opening Sangtekst enables song lookups. The Pi sends the artist and track title over HTTPS to [LRCLIB](https://lrclib.net/docs) and matches the recording locally by title, artist and duration when available (within two seconds). The lookup uses a short-lived ID tied to recent Sonos metadata. No lyrics account or API key is needed. Some tracks have no matching lyrics.

Update the page template, heartbeat, Sonos `handler` and `cover` functions together. The existing binary artwork request node also handles LRCLIB requests and needs outbound HTTPS access to `lrclib.net`. Both displays stay on their own dashboard origin. No new routes, TV app update or changes to the speaker setup are needed.

If a legacy Node-RED runtime reports `EPROTO` with `tls12_check_peer_sigalg:wrong curve` for LRCLIB, use the optional transport in `sonos/lyrics-transport.cjs`. Its `transport(nodeExecutable, tabId, artworkRequestId, coverFunctionId)` returns three Node-RED nodes for the existing SmartSettings tab. Supply an absolute path to Node.js 20 or newer. Check for ID collisions and redirect the handler’s third output to the first returned node. The router leaves artwork on the existing HTTP request node. Only lyrics use the newer runtime, with certificate validation, no redirects, a nine-second request timeout and a 2 MiB response limit. Both paths still end at the same `cover` function. To revert, reconnect the third output directly to the artwork request and remove the three added nodes.

## Updating an existing installation

Keep credentials, private settings, calendar feeds, meal records, photos, playlist choices, server backups and generated files outside Git. Review the staged diff and test with the example site before publishing. Build private output on a trusted machine. Back up the current flow and settings together. Compare the changed functions and wiring before applying an update. The generated tab has independent IDs, so importing it alongside an existing dashboard would duplicate routes. Keep production deployment separate from Git pushes.
