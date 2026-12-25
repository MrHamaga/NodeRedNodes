# Google TV and Matter button

The optional **Familie** app loads the existing dashboard on Android TV or Google TV. Use the arrows to move the highlight, OK to activate a control and Back to leave a dialog, return to **I dag** or exit. Upload photos from a phone. Each display keeps its own theme. The dashboard heartbeat can reload an updated page without an app release. Rebuild the app for changes to its origin, trust settings or remote adapter.

The app works on its own. An optional Node.js controller pairs with a TV and a Matter switch or bridge. A single press can wake the TV from network standby and open the app. It can interrupt playback. This does not require an open Cast session, debugging after installation, or changes to the Nest Hub flow.

## TV profiles

The Android app starts with **Familie**. Press OK on the highlighted profile name, choose with Left or Right and confirm with OK. Back cancels. The selection is saved as `familie.tvProfile` on this display. It affects the start screen only. It does not sign anyone in or change the dinner planner.

The first configured person gets football. Left and Right change the league, Down advances through the table and Up cycles assignments or refreshes a single assignment. OK opens Se TV. Choose Skift profil to change profiles. The second person opens Birdcam directly. Every Birdcam entry starts wide and muted. The likely singer's cage number appears with the estimate. After 640 ms of consistent identification, the view follows the bird digitally. Pauses and ambiguous sounds leave the current bird in view. If prompted, press OK to activate analysis while staying muted. Back from following returns to the overview. Back from the overview closes Birdcam. Manual navigation takes over until Birdcam is reopened. The Aqara shortcuts leave the saved profile alone.

For football, register `football-route.cjs` for exactly `/familie/fodbold` in the HTTPS listener with the host, TV address and a private snapshot path. Export a DBU dashboard JSON using `football.cjs` and atomically replace the snapshot after successful validation. Only displayed fields are included. The page refreshes the snapshot every 15 minutes while open and shows the DBU generation date. The TV needs a stable address. Run `node tv/test/profiles.cjs` from the dashboard directory with Playwright installed.

## Se TV and football

From the highlighted profile name, press **Left → OK** for **Se TV**, or press **Down** in the profile picker. This leaves the saved profile unchanged. From the first button in Se TV, press **Left → OK** for **Fodbold** (assignments, results and standings). Back or OK returns to Se TV. The original shortcut from the first person's football page still works. **Skift profil** opens the picker. Only the football profile can edit favourites and reminder settings.

- **TV-kanaler · Lige nu** shows the scheduled programme and a progress bar for each channel. Highlight a tile for its times, minutes remaining and next programme. OK opens a configured channel even when its listing is missing. **TV-guide** still opens the tuner guide.
- **Fodbold i TV** combines Campo and TVbolden listings in Danish time. **Mine kanaler inkl. Disney+** lists configured TV channels and Disney+ fixtures in kickoff order. Left and Right cycle through this view, **Kun Disney+**, **Alle kampe** and **Mine hold**. Unavailable shortcuts are dimmed. OK opens the listed channel or app. Pick the stream inside Disney+.
- **Mine hold** stores favourites on this TV. From **Vælg hold**, press Up then OK to switch **Påmindelser** off or on without clearing the list. With at least one favourite and overlay permission, reminders appear across profiles on an awake TV from 15 minutes before kickoff. They close after 75 seconds. The default action dismisses the reminder.
- **Startopstillinger** shows confirmed ESPN starters and the formation when available. Choose a match with Up and Down and switch teams with Left and Right. OK opens the named destination or offers a choice. Hold OK for 0.6 seconds to refresh. Without a shortcut a tap refreshes. Saved lineups and broadcaster names remain available up to 135 minutes after kickoff. Current listings take precedence.

### Configure TV shortcuts

The example build starts without favourites, tuner mappings or a console input. Add an optional `watch` object to the ignored `app.local.json` for `node build.mjs --local`. Keep actual values local. For example, these are synthetic TV provider row IDs for TV3+ and TV3 MAX.

```json
{
  "watch": {
    "channels": { "ch5": 105, "ch11": 111 },
    "favourites": ["Liverpool"],
    "ps5Input": "",
    "tunerPackage": "",
    "inputPackage": ""
  }
}
```

Channel keys ch1 through ch11 follow the TV grid order in `app/assets/watch.js`. Use the Android TV provider row ID for each channel. Omit unverified mappings. For HDMI, set `ps5Input` to the passthrough input ID. Waking a console depends on HDMI-CEC. The optional package fields restrict playback to the appropriate tuner and input apps.

The Android client retrieves the [Danish programme guide](https://www.allente.dk/tv-guide/?d=0) from www.allente.dk and football listings from campo.dk and www.tvbolden.dk. It requests ESPN scoreboards by date and match summaries by event ID from site.api.espn.com. These four domains use system trust anchors. Dashboard requests retain the configured origin and CA. No private feed, team subscription or API key is required.

Keep the public guide IDs in `app/Programmes.java` aligned with the channel grid. TV 2 uses the national listing, which may label local broadcasts “Regionalprogram”. Live broadcasts can overrun their scheduled times. While the menu is visible, the app checks its cache each minute and changes titles at programme boundaries. The guide refreshes after 15 minutes. A failed request leaves unexpired cached slots available for up to six hours. No new Android permission or server route is needed.

Run `node tv/test/watch.cjs` from the dashboard directory with Playwright installed. The Java listing parser test runs with assertions enabled. The separate Android instrumentation tests in `tv/test` use the example channel IDs above and an archived match. The lineup test intercepts playback intents.

To check the programme parser, compile `tv/app/Programmes.java`, `tv/app/MatchListings.java` and `tv/test/ProgrammesTest.java` against Android 34. Run `org.noderednodes.familydashboard.ProgrammesTest` with assertions enabled and JVM org.json (tested with 20250107) ahead of android.jar on the runtime classpath. The optional `live` argument writes `out/programmes.json` in the current directory. Run from `tv/` for ignored output and set `TV_PROGRAMME_TEST=1` when running `node test/watch.cjs` there to use that snapshot.

## Havekamera

Open **Hjem → Havekamera** next to **Fuglekamera** on any home-network device using the HTTPS dashboard. HTTP displays show a locked card. Tap the video or move the pointer to reveal the controls. On TV press OK for the toolbar, then use Left, Right and OK. Back closes a menu first, then returns to Hjem. The Birdcam shortcut and profiles stay unchanged.

Use the arrows to pan digitally and the minus and plus buttons for 1× to 4× zoom. A first pan at 1× zooms in. On a keyboard use the arrow keys, +, − and 0. **Gem position** saves the current framing to one of four slots on this browser or TV. **Positioner** recalls it. Manual positioning stops automatic following. **Følg rotter** resumes from the wide view. The camera itself stays fixed.

The picture opens muted. **Lyd** toggles the live AAC track on this display. Anyone permitted to watch the stream can hear it by unmuting. Hiding or closing the page stops the player and its analysis worker. Playback starts muted again when the page returns.

The garden camera opens only on request. The Pi forwards H.264 and optional AAC without re-encoding. Its five-segment live playlist uses a private temporary directory in RAM. The relay closes after 18 seconds without requests. There is no clip archive, background analysis or scheduled recorder.

Automatic following starts on live playback. A browser worker tests moving regions of the full image with MobileCLIP-S0. Two nearby matches against rat descriptions are required. **Mulig rotte** is an estimate. Small, stationary or briefly visible animals may be missed, and similar animals may be mistaken for rats. The first model load transfers roughly 57 MB from the Pi. Browser support and processing speed vary. A failed detector leaves the live controls available.

To rebuild the detector, run `python /path/to/havekamera/build_detector.py` from an empty private build directory with NumPy, ONNX Runtime and tokenizers 0.22.2 installed. The script verifies the [MobileCLIP model](https://huggingface.co/Xenova/mobileclip_s0/tree/757d59c9c6870a76a4b0306f05f5061bca15c39f) and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/tree/v1.22.0/js/web) downloads. Copy the dashboard’s `dist/detector77` directory, including licenses, alongside the garden proxy. Model and runtime files use a versioned cache. The worker script always loads fresh.

Install `havekamera/camera.py`, `havekamera/proxy.js` and an ARM FFmpeg with RTSP, concat and HLS support in a private directory on the Pi. Keep `live/camera.json` (IP, MAC, rtspPort, rtspPath) and `live/.config/familie-birdcam/account.json` (Username, Password) there with owner-only permissions. Reserve the camera address. Register the handler returned by `require('./proxy.js')(directory,hostWithPort,network)` for `/familie/birdcam/garden/` before the broader Birdcam route. Use the same anchored local network regular expression, HTTPS host and TLS flag as Birdcam.

Run `node tv/test/garden.cjs` from the dashboard directory to test remote navigation with a simulated player. On the Pi run `node check.cjs` from the private camera directory to verify a live segment over loopback. Neither test stores video.

## TV clock

Version 1.8.2 moves the clock closer to the edges. The previous smallest setting becomes **Ekstra lille** (12 dp). Select **Lille** to return to 14 dp.

In **Tema → Skærmur · Vis over andre apps**, grant permission to display over other apps. Use Up and Down to select a row and OK to cycle the setting. Back closes the dialog. The default is a medium 24-hour Copenhagen clock in the bottom right at 80% opacity. The settings are local to the TV.

The optional clock runs as a foreground service while enabled and allowed. It starts when the dashboard resumes, after an update and at boot. It passes remote input through and does not keep the display awake. Apps and TV inputs can suppress overlays. Select **Fra** to stop the service and disable automatic startup.

## Application

Run the following from `family-dashboard/tv`. Use Node.js 20+, a JDK with Java 11 support and Android SDK Platform 34 with Build Tools 34.0.0. Put `java`, `javac` and `jar` on PATH. Set `ANDROID_HOME` to the SDK root. Set `ANDROID_BUILD_TOOLS` only if the build tools are outside the standard SDK location.

```sh
node build.mjs
```

This produces an unsigned example in `../dist/tv/example/` that deliberately points to an invalid example domain. The build generates the launcher art and uses system certificate authorities by default.

1. Provide an HTTPS origin for the dashboard on the trusted LAN. The standalone Node-RED example serves HTTP. If using a reverse proxy, route the page, its API and optional Sonos endpoints to the existing flow and respect its Host, Origin and client network checks. The TV needs a modern WebView and access to this origin. Keep the dashboard off the public Internet.
2. Copy `app.example.json` to `app.local.json`. Set `origin` to the HTTPS origin without a trailing slash. The app always opens `/familie`. The app link cannot supply a different destination.
3. For a private CA, set `caFile` to the path of its public PEM or DER CA certificate, relative to this directory or absolute. This replaces the app's system trust anchors. The server certificate must match the configured host. Never supply a private key.
4. Run `node build.mjs --local`. Keep the resulting APK private. It contains the origin and any custom CA certificate.

### Signing and installation

Keep the signing key outside Git and back it up securely. Use the same key for each update. Increase the manifest version code for releases. The example below uses an interactive shell with the Android build tools and platform tools on PATH. Generate the keystore only once.

```sh
keytool -genkeypair -keystore "$HOME/dashboard.p12" -alias dashboard -keyalg RSA -keysize 3072 -validity 10000
cd ../dist/tv/local
apksigner sign --ks "$HOME/dashboard.p12" --out Familie.apk Familie-unsigned.apk
apksigner verify Familie.apk
adb devices
adb -s TV_SERIAL install -r Familie.apk
```

Use a paired TV in place of `TV_SERIAL`. Disable temporary debugging after installation. Check navigation from the TV launcher first. The app requires Android API 28 or newer. The launch link is `family-dashboard://dashboard/home`.

## Dinner attendance on TV

Choose **Spørg familien** in the top navigation. From Friday through Sunday in Copenhagen, **Næste uge** opens by default if the coming Monday–Sunday has missing replies. Otherwise **I dag** opens. From Sunday at 10:00 the button highlights **Spørg om ugen** while answers are outstanding. It never starts the microphone automatically.

Select **Start spørgerunde**. The TV checks the Pi before each question and skips everyone who already replied. When everyone has replied it shows the summary directly. With the Danish keyboard visible, hold the remote microphone button, say **ja** or **nej**, then select **✓** or **Næste**. The keyboard may process speech online. Typing works too.

For **Næste uge**, each person gets a separate question for every unanswered day with a recurring appointment. Skipping one leaves that day open. The TV then groups only the remaining unanswered days without appointments. **Ja** covers all the listed days. **Nej** starts individual questions, leaving the days open until answered. A single missing day gets a direct question with recurring activities shown on screen. Family meals marked **Ude** are excluded. Skipped replies remain unknown and still count toward portions for the Sunday draft.

**Gentag** repeats the question. **Spring over** preserves the current answer. Use **Se svar** to review early, select a person to ask again or undo a change. Only **Bekræft og gem** writes the reviewed answers. The Pi rejects conflicting replies and expired dates. Weekly saves merge unrelated changes and stop if the target week has rolled over. A person who declines dinner keeps any assigned cooking duty, with a warning on the review screen.

The app loads names, replies and recurring activities from the configured HTTPS dashboard. Daily saves use the date, revision and attendance codes. Weekly saves specify the Monday and the individual unanswered cells being confirmed. It stores no recording or transcript. Install the matching meal function on the Pi before updating the TV.

For offline questions, the app uses a bundled matching prompt or a local Danish Android voice. To bundle private audio, use a local Piper installation and a Danish voice such as [Talesyntese](https://huggingface.co/rhasspy/piper-voices/tree/main/da/da_DK/talesyntese/medium). Run `python make_prompts.py path/to/voice.onnx ../dist/dinner` with a UTF-8 JSON array of four display names in dashboard order on standard input. To speak the appointment names too, supply a JSON object with `names` and `activities` instead. Use seven rows from Monday to Sunday, each containing four activity labels in profile order with empty strings for free days. When the label changes, the TV displays the live appointment and uses the ordinary spoken weekday question until the clips are regenerated. Keep the matching model configuration next to the model. Set `dinnerPrompts` in `app.local.json` to `../dist/dinner` and rebuild locally. Keep generated clips and the signed APK private. Without a usable voice the questions still appear on screen.

## Danish keyboard dictation

Open **Tema og billeder → Diktering · Ja / Nej**. The field requests Danish (da-DK) from the current Android TV keyboard. The keyboard controls voice input and may process audio online. The TV can stay in English.

1. Keep the white Familie field focused. When Gboard shows **Hold fingeren på 🎙 for at tale**, hold the remote microphone button, say **ja** and release it. Check that the word appears in the field. If Assistant opens separately, return to the field and verify that the keyboard is visible.
2. Select **✓** or **Done** on the keyboard. If the keyboard closes first, choose **Tjek svar**. Only a submitted, standalone answer earns a mark. Choose **Nyt forsøg** and repeat with **nej**.
3. If there is no microphone on the keyboard, **Vælg tastatur** opens Android's input method picker. Selecting another keyboard there may affect other apps. Return to your usual keyboard when finished.

The field accepts typed and dictated text alike. Marks show which words reached Familie. The keyboard controls how input is captured. This test keeps both marks in memory until you leave the screen and makes no meal changes.

## Danish microphone test

Open **Tema og billeder → Mikrofontest · Ja / Nej**. The first screen asks **Spiser du hjemme i aften?**. It checks for a microphone on the remote and requests Danish (da-DK). A provider may ignore language hints, choose its own microphone or omit language information. The TV can stay in English.

1. Select **Svar med stemmen** with OK. Review the provider prompt before starting. Online services may send audio to a server. If Android asks for microphone access, select the test again after granting it.
2. When **Lytter** appears, say **ja** near the remote. Check the returned text in Familie. Press OK again for a separate attempt and say **nej**. Each direct test lasts at most 12 seconds. Back stops it.
3. Two checkmarks show that the same provider returned both words during this test. Only a standalone top result counts. A competing opposite answer makes the result ambiguous. Silence and uncertain replies leave the marks unchanged.
4. **Skift tjeneste** switches providers and clears the marks. Entries marked **dialog** open the provider’s own screen. Follow its prompts and check what returns to Familie. The remote’s Assistant button can open a separate app. Words shown only in that overlay do not count.
5. **Prøv en hel sætning** switches to the longer Danish test. **Lydindgang** requests an input for **Mål lyd i 5 sekunder** only. The meter shows the route Android actually used.

The native screen has no web or attendance integration. Familie saves no audio or replies to disk. To revoke access, use Android TV settings under Apps → Familie → Permissions. Turn off wireless debugging after installation.

Run the standalone answer tests from the TV directory with JDK 11 or later.

```sh
javac --release 11 -encoding UTF-8 -d ../dist/tv/answers app/DanishAnswers.java app/DinnerRound.java app/WeeklyRound.java test/DanishAnswersTest.java test/DinnerRoundTest.java test/WeeklyRoundTest.java
java -ea -cp ../dist/tv/answers org.noderednodes.familydashboard.DanishAnswersTest
java -ea -cp ../dist/tv/answers org.noderednodes.familydashboard.DinnerRoundTest
java -ea -cp ../dist/tv/answers org.noderednodes.familydashboard.WeeklyRoundTest
```

## Optional button controller

Use a dedicated local account with a writable home directory outside the checkout. Run all commands as this same account in `tv/button`. These dependencies are separate from both dashboard development and Node-RED. Use Node.js 22.13+ and a network that permits Matter discovery and local IPv6 communication. The TV must support Android TV Remote Service pairing and launching app links.

```sh
npm ci --ignore-scripts
npm test
```

Copy `controller.example.json` to `controller.local.json`. The example addresses are documentation placeholders. Configure a stable TV IPv4 address. Set `wake` to null to disable network wake packets. Otherwise provide the controller's local IPv4 interface, the LAN broadcast address and the TV's active interface MAC. Verify those values before testing.

1. Open a Matter pairing window for the switch or its bridge. Run `node matter.mjs pair` and enter the numeric Matter code at the hidden prompt. For Zigbee buttons, use the bridge's third-party Matter code. The bridge must expose the switch. Pairing grants the controller access to the devices that bridge shares.
2. Run `node matter.mjs list` to inspect switch endpoints. Set `button.endpoint` and `button.event` in the local file. Add `productName` and `uniqueId` to the button object when available to check the device identity. Recheck after replacement or pairing changes.
3. Use `multiPressComplete` for one press to open Familie and two to open Madhjulet. Holding the button opens Birdcam muted on the HTTPS TV dashboard when the switch supports `longPress`. Counts above two are ignored. Configuring `shortRelease` or `initialPress` enables the single action only. Double presses and holds require the controller and Node-RED on the same host. The controller queues a request on the loopback heartbeat at port 1880 before launching the usual app link. The active TV page polls for the latest request, which expires after 30 seconds. No app update is needed.
4. With the TV awake, run `node remote.mjs pair`. Enter the six characters displayed by the TV. This separate pairing allows the controller to operate the TV. Run `node remote.mjs check` to test connectivity and `node remote.mjs show` to open the app.
5. Start `npm start` and press the button after the initial three-second guard. Test from both Home and standby. The optional wake packet is sent once per launch attempt. Success depends on the TV remaining reachable in standby. Android's wake-only key avoids a power toggle. A foreground confirmation is available only when the TV reports it.

For unattended use, run `node matter.mjs listen` with a service manager that restarts on failure. Set the working directory to the absolute path of `tv/button` and use the same home directory as during pairing. Stop the service before running other Matter commands against its storage.

The controller stores its Matter state under `~/.family-dashboard-tv/matter` and its TV remote credentials in `~/.family-dashboard-tv/remote.json`. Keep that directory, private settings, pairing codes, logs, signing material and build output outside version control. The listener uses the installed app link and has no access to the APK signing key.

## Tests

Run `node tv/test/navigation.cjs` from the dashboard directory after installing its Playwright dependencies and browser. It intercepts requests, uses the fictional dashboard, checks the home controls at three sizes, exercises dialogs and verifies navigation after a heartbeat reload. The controller tests simulate button and TV events without contacting devices.
