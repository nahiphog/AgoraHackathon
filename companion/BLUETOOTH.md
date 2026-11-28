# Wandee BLE itinerary contract v1

This is a **new Wandee application protocol**, not an official ESP-MOSAICO API. The web client is implemented; a matching device-side BLE service and real-board validation are still required. The repository's Agora ASR provider does not implement this service. Stock MyBot and Mosaico IDEAs are not assumed compatible.

## GATT service

Advertise service `8e7c0001-6c5d-4b33-9d9c-a1f2d3e4b501` so the browser chooser can find it.

| Characteristic | UUID suffix (same base as service) | Properties and format |
| --- | --- | --- |
| Profile | `0002` instead of `0001` | Read UTF-8 JSON: `{"protocol":"wandee-trip-v1","chunkBytes":20}` |
| Incoming itinerary | `0003` | Write with response; chunks of a UTF-8 JSON line |
| Device receipt | `0004` | Notify; UTF-8 JSON lines, possibly split across notifications |

`chunkBytes` must match the maximum write size supported by the firmware and negotiated connection (20–512). The default is 20. Do not advertise 512 without supporting that write size. GATT operations are serialized; the frontend enables receipts before sending data.

## Transfer and receipt

The client sends one newline-terminated JSON envelope, split into byte chunks:

```json
{"type":"trip","protocol":"wandee-trip-v1","transferId":"unique-uuid","trip":{"id":"...","revision":"...","destination":"...","country":"...","startDate":"2026-11-28","days":3,"sample":false,"stops":[]}}
```

Reassemble bytes before UTF-8 decoding: chunks can split multibyte characters. Enforce a 200,000-byte envelope limit, clear partial buffers on disconnect, validate the trip using the rules in `model.mjs`, and replace the active itinerary atomically only after successful storage. Escape embedded newlines as JSON requires. After storing, notify:

```json
{"type":"ack","transferId":"same-uuid","revision":"same-revision","destination":"same-destination"}
```

Or reject with `{"type":"error","transferId":"same-uuid","revision":"same-revision"}`. Each notification message ends in a newline. Receipt messages must be at most 8 KB. The client ignores malformed, unsolicited, stale, or mismatched acknowledgements. A successful GATT write alone does not confirm itinerary storage. Receipt time is the browser's observation time, not the device clock.

One transfer runs at a time, with a 120-second deadline. On interruption/timeout the UI does not claim receipt. Retry sends the complete itinerary with a fresh transfer ID. Firmware should safely accept identical revisions without duplicating stops and reject the same revision with different content. Do not append partially received stops. On a new connection, the browser clears receipt history and requires a new send.

Only the itinerary and saved pins are sent. Live location, microphone audio, Agora credentials, and voice sessions are not transported. No Wi-Fi relay requests or old relay credentials are used by this frontend. BLE link security/bonding and device-side authorization must be implemented and validated by the firmware team; browser permission alone is not device authentication.

## Browser and hardware validation

Use HTTPS or localhost and a browser exposing Web Bluetooth (Chrome Android or supported desktop Chrome/Edge). Standard iPhone Safari does not expose it. Device selection is user initiated, filtered to this service, and requires browser permission. The app never auto-selects hardware. Cancel/denial/disconnect/unsupported browser states must leave local trip editing available.

Mocks test the client only. Before claiming hardware support, test discovery, profile negotiation, multibyte payloads, multi-chunk writes, complete storage, stale receipts, disconnect mid-transfer, retries, and large itineraries on the actual board. Do not replace factory firmware with an unvalidated binary.

## Verified sources (reviewed 2026-11-28)

- [Participant handbook, pages 3 and 7–9](https://www.canva.com/design/DAHaZPA1tVw/9AQni-Er5oBlhfzI521caQ/view): Mosaico guide, MyBot demo, Agora docs/console, voice samples and Agents SDK.
- [Espressif hardware guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s31/esp-mosaico/user_guide.html): V1.2 hardware supports Bluetooth 5.4. Confirm the physical board revision.
- [Web Bluetooth API](https://developer.chrome.com/docs/capabilities/bluetooth): secure contexts, user gesture, GATT and platform support.
- [Mosaico IDEA installation](https://mosaico.ai/en/guide/install) and [development](https://mosaico.ai/en/guide/develop): factory IDEA installation uses Wi-Fi and `.irisfw` packages; that is separate from this proposed BLE service.
- [MyBot demo source](https://github.com/qiuyanli1990/mosaico-BotStation): its documented cloud voice flow uses Wi-Fi. Bluetooth itinerary transport does not remove that requirement or implement an Agora phone bridge.
