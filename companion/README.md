# Wandee Bluetooth frontend

Mobile-first trip planning and Web Bluetooth itinerary transport, with no build step. The current browser app no longer calls the Wi-Fi relay API or uses its pairing tokens. The relay remains in the repository for legacy tests and local static serving.

## Bluetooth connection and APIs

Open the HTTPS GitHub Pages site in Chrome on Android or a supported desktop Chrome/Edge browser. Select Companion, then Connect Bluetooth. The chooser filters for the custom Wandee BLE service. Compatible firmware is required; factory Mosaico firmware and the Agora ASR integration are not assumed to implement this service. See [BLUETOOTH.md](BLUETOOTH.md) for service IDs, framing, acknowledgements, limits, and the real-board validation checklist.

The client checks the device protocol, sends chunked itinerary data, and confirms receipt only on a matching acknowledgement. Cancel, timeout, unsupported-browser and disconnect states preserve local trip data. Standard iPhone Safari cannot use this Web Bluetooth flow. No automatic device access occurs on page load. Live location sharing and voice/audio over BLE are not implemented.

The Companion screen links to the handbook, official firmware tools, Mosaico IDEA development, the MyBot sample, Agora docs/console, and the existing Agora integration. These are external resources, not embedded or automatically configured services. Agora voice uses the companion-api backend and a separate internet connection; the BLE client does not supply it. Provider secrets stay on the server. The private demo access code is entered in Companion and kept only in page memory.

Run client and regression checks with:

`node --test companion/bluetooth.test.mjs companion/planning.test.mjs companion/relay.test.mjs`

## Legacy relay reference

The following Wi-Fi contract describes the retained relay and simulator only; it is no longer the browser connection flow.

## Run

Requires Node.js 22 or later:

```powershell
node companion/server.mjs
```

Open `http://localhost:8787` on the computer, or the LAN address printed by the server on an iPhone on the same Wi-Fi. The relay serves the frontend at its root. Allow inbound TCP 8787 on the local private network if your firewall asks. Guest Wi-Fi client isolation can prevent a phone from reaching the laptop; use a network that allows peer access.

The relay prints a six-digit phone pairing code and a separate device token. In the app, select **Connect companion**, enter the relay address and pairing code, and sync the itinerary. The initial Shanghai itinerary is labelled as a sample. Create a new trip or edit it; plans persist in this browser's local storage. Export before replacing a trip if you want a copy. The relay has one active trip and keeps data only in memory; restart it, pair again, and resend the phone's saved trip.

This is a local hackathon relay. LAN HTTP is unencrypted: use only on a trusted demo network. For deployment, put the relay behind HTTPS and add persistent per-user/per-device storage and device provisioning. `ALLOWED_ORIGIN` optionally allows one separately hosted frontend origin. Browser API keys are not needed. Tokens are scoped: a phone cannot acknowledge a device receipt, and a device cannot edit an itinerary. Phone sessions last 12 hours and are retained in session storage; no credentials are committed.

The public assets can also be served at `/companion/` by the existing static site, but that does **not** deploy the relay. A public HTTPS frontend must use an HTTPS relay. A plain private LAN HTTP relay is not reachable from an HTTPS frontend through this setup.

## Trip planning display

My trip shows overall visited-stop progress, a daily itinerary with per-day counts, and the selected day's first unvisited stop in time order. Next action offers directions and Mark visited; Undo visit remains available in the itinerary. Empty days invite a new stop, and completed days show a completion message. Selection uses planned order rather than the phone clock or live routing estimates.

Visit changes use the existing local-save and revision flow. Sync remains manual, and trip progress is independent of device receipt. No API or device payload fields have changed.

Run planning and relay checks with `node --test companion/planning.test.mjs companion/relay.test.mjs`.

## Maps and location

The Explore screen embeds an OpenStreetMap map for the selected stop's WGS84 coordinates. Stops without coordinates open their place name/address in Apple Maps. Walking directions are provided by Apple Maps, not calculated by this frontend. Map loading requires internet. The app still provides the directions link if the embedded map is unavailable. Sample coordinates are approximate demonstration pins, not verified entrances.

Live phone location requires a secure context: HTTPS on iPhone, or localhost for desktop development. LAN HTTP still supports itinerary sync but cannot provide location on iPhone. Location sharing is opt-in, throttled to once per ten seconds, and stops when the page is hidden. This is not background navigation. The relay expires location fixes after 60 seconds. Mainland China map providers may use different coordinate systems; do not feed GCJ-02 coordinates into the WGS84 pin fields without conversion.

## Firmware contract

All payloads are JSON. Phone requests use `Authorization: Bearer <phone token>`; device requests use `Authorization: Bearer <device token>`.

| Endpoint | Caller | Purpose |
| --- | --- | --- |
| `POST /api/pair` with `{ "code": "123456" }` | Phone | Returns `{ "token": "..." }`. Code is printed by relay. |
| `PUT /api/trip` with the trip object | Phone | Returns HTTP 202 `{ "status": "queued", "revision": "..." }`. This is not device receipt. |
| `GET /api/status` | Phone | Returns `online`, `deviceName`, `queuedRevision`, `ackRevision`, `ackDestination`, `ackAt`, `lastSeen`. |
| `PUT /api/location` with `{ "lat": 31.24, "lng": 121.49, "accuracy": 20, "timestamp": 1795824000000 }` | Phone | Latest location in WGS84; timestamp must be current Unix milliseconds. |
| `GET /api/device/trip` | Device | Poll every 3–5 seconds. Returns `{ "trip": {...} or null, "location": {...} or null }`. Optional `X-Device-Name` header identifies hardware. |
| `POST /api/device/ack` with `{ "revision": "..." }` | Device | Acknowledge only after validating and storing the new trip. Returns 409 if superseded. |

Trip fields: `id`, `revision` (new unique identifier on every edit), `destination`, `country`, `startDate` (`YYYY-MM-DD`), `days` (1–30), `sample` (boolean), `stops` (up to 150). Stop fields: `id`, `day`, `time` (`HH:mm`), `name`, `address`, `category`, `notes`, `lat`, `lng` (both null or both finite), `done`. Categories are in `model.mjs`. Downloaded content is itinerary data and pins, not map tiles or navigation instructions. Replace the device's one active trip atomically only after successful validation/storage, then acknowledge that revision. Reject stale receipts. Device is considered offline after 15 seconds without polling.

## Test without hardware

In another terminal, set the device credential printed by the relay (do not put it in source):

```powershell
$env:DEVICE_TOKEN = '<device token from server terminal>'
node companion/device-simulator.mjs
```

The interface explicitly identifies it as **Demo simulator (not hardware)**. The simulator tests transport and acknowledgements only. It does not establish ESP-Mosaico firmware compatibility.

```powershell
node --test companion/relay.test.mjs
```

Checks cover authorization, queue vs. device receipt, stale acknowledgements, trip validation, and one-destination replacement.

## Five-screen web experience

Home opens the selected day's next stop. Trip holds the timeline and stop details with optional saved_fact and source text. Live carries the selected stop into an Agora voice session with Start, Mute, End and a periodically refreshed transcript. Camera supports local single-photo capture, download and retake; Translate sends only the captured image when explicitly requested. Both services remain disabled until their server secrets are configured. Companion separates BLE status, local save time, device receipts and unavailable Agora voice. Old #device, #talk and #map links remain usable.

The service worker caches only the application shell after the first successful visit. Trips and facts remain in localStorage; map tiles and external fonts are not cached. Browser storage may be cleared; export important trips. Bluetooth receipts remain page-session scoped and are never inferred from local saves or internet connectivity.

### Online API integration

See [companion-api setup](../companion-api/README.md) for deployed routes, required secrets, authentication, privacy, limits and real-provider verification. Run all tests with `npm test` from the repository root. Unit tests use provider mocks; an installed API with missing credentials is labelled Setup required, never Connected.

Reverse BLE edits are not supported by wandee-trip-v1. A future negotiated protocol must carry tripId, baseRevision, newRevision and stop patches; accept only matching baseRevision, otherwise ask the user to resolve conflicts without overwriting either plan. Keep send-and-ack until firmware supports that extension. Optional saved_fact (2000 characters) and source (500 characters) travel in itinerary JSON.

This web adaptation does not implement device-only IMU poses, battery telemetry, GSP scenes, FatFS or firmware camera buffers. Real board pairing and receipts require matching firmware.

## Phone-first Wandee release

Open https://nahiphog.github.io/AgoraHackathon/companion/ on your phone. GitHub Pages publishes this static app from `main` at `/companion/`; existing voice and translation API configuration remains separate.

The supplied transparent Wandee poses are in `assets/poses/`. Home rests, Trip walks, editing/connecting/translating thinks, taps/saves/visits/confirmed Bluetooth transfers celebrate, errors react briefly, and inactivity sleeps after 30 seconds. An active unmuted voice session uses the attentive pose; muted sessions rest. No microphone or sensor access is started by a mascot interaction. Happy reuses jumping, right lean mirrors left lean, and inversion rotates idle.

Phone layouts use safe-area insets, 44px or larger action targets, 16px form text, bottom-sheet editing, stacked fields on narrow phones, and five persistent navigation tabs. Pose artwork is cached on demand; the offline shell is versioned so returning visitors receive the new app. Checked at 320px and 390px widths with no horizontal page overflow, including the trip editor, camera, live and companion screens. The full 24-test suite passed; physical-phone camera/Bluetooth/voice permissions still require testing on actual hardware. Standard iPhone Safari does not provide Web Bluetooth; trip planning remains available.

Background cutouts were made with built-in imagegen using the prompt: remove only the white/light-gray background to transparent alpha, preserve the character, pose, expression, bag, highlights, decorations and thought bubbles, and retain the uncropped composition without adding objects or text.
