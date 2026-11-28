# Agora ASR Provider — Integration Guide

This branch adds an **Agora RTC transport provider** to `asr_service`,
alongside the stock Qwen/DashScope provider. Selecting `agora` in the web
settings routes the AI Create voice pipeline through an Agora RTC channel
instead of the DashScope WebSocket. Every other function of the firmware is
untouched: text chat, session history, memory, IM capabilities, camera,
Bluetooth audio, settings, OTA.

## Architecture

```text
Voice press (ai_create UI)
  -> ai_create_voice_port (unchanged)
  -> ai_create_voice_session (unchanged)
  -> asr_service (unchanged: PCM queue, capture fence, loudness)
  -> asr_provider_agora (NEW: agora_rtc_send_audio_data per 80ms chunk)
  -> Agora RTC channel (SDK built-in OPUS, 16 kHz mono)
        |                       ^
        v                       | {"type":"asr_partial|asr_final|asr_error", ...}
  Your AI peer (agent/ASR worker sharing the channel)
        |
        v JSON transcripts via data-stream or RTM
  -> asr_service result callbacks (unchanged)
  -> cap_im_ai_create -> claw_core agent (unchanged conversation brain)
```

### Peer protocol

The device publishes raw mic PCM (`AUDIO_DATA_TYPE_PCM`, 16 kHz, mono, 20 ms
frames; the SDK encodes to OPUS internally). Your peer process — a server or
another client joined to the same channel — sends JSON messages back:

| Message | Meaning |
|---|---|
| `{"type":"asr_partial","text":"..."}` | utterance so far (replace-only) |
| `{"type":"asr_final","text":"..."}` | complete utterance; triggers submit |
| `{"type":"asr_error","message":"..."}` | peer-side failure |

Transport for peer->device messages: RTC data stream (`on_stream_message`) or
RTM (`on_rtm_data`) — both are parsed with the same handler.

Device->peer control: `{"type":"asr_finish"}` on a cached data stream when the
user releases the voice key (created once per connection; the SDK allows only
five data streams per connection lifecycle).

## Files added / changed

| File | Change |
|---|---|
| `components/agora_iot_sdk/` | **NEW** vendored SDK: header included; prebuilt libs go in `libs/` |
| `components/asr_service/src/asr_provider_agora.c` | **NEW** provider implementing `asr_provider_ops_t` |
| `components/asr_service/Kconfig` | **NEW** `CONFIG_ASR_SERVICE_ENABLE_AGORA` (default off) |
| `components/asr_service/src/asr_provider.h` | additive: `agora_*` fields in `asr_provider_config_t` |
| `components/asr_service/include/asr_service.h` | additive: `ASR_SERVICE_PROVIDER_AGORA`, `agora_channel`/`agora_uid` |
| `components/asr_service/src/asr_service.c` | provider selection; Agora skips credential exchange |
| `main/main.c` | `agora` branch in `main_apply_asr_config`; config-change comparator |
| `components/app_config/` | `agora_app_id` / `agora_token` / `agora_channel` / `agora_uid` NVS fields |
| `components/http_server/` | settings API group `agora`; token masked; AsrPage.tsx Agora block + preset |
| frontend `i18n/en.ts`, `zh-cn.ts` | Agora settings labels |

## Build steps

1. **Stock build (no Agora)** — unchanged, the option is off:
   ```bash
   idf.py bmgr -c ./boards -b esp_mosaico
   idf.py build
   ```

2. **Enable the Agora provider**:
   ```bash
   idf.py menuconfig   # ASR Service -> Enable Agora RTC ASR provider
   ```
   Place the Agora IoT SDK static libraries (`librtsa.a`, `libahpl.a`,
   `libagora-cjson.a` for ESP32-S3/xtensa) into
   `components/agora_iot_sdk/libs/`. CMake fails with instructions if they
   are missing.

3. **Flash and configure**: open the device web settings → Speech
   Recognition → press the **Agora** preset → fill in:
   - **Agora App ID** (from the Agora console)
   - **Agora RTC Token** (minted by *your server*; leave empty only if token
     auth is disabled on the Agora project)
   - **Channel** (default `mosaico-voice`) and **UID** (`0` = auto)
   - Save; the runtime rebuilds the voice adapter automatically (the config
     comparator now watches the Agora fields too).

## Security model

- **App Certificate never touches the device.** Only App ID + short-lived
  RTC token. `agora_token` is in the masked-secret list (never returned by
  the config GET API once set).
- The token expires → `on_token_privilege_will_expire` warns in the log;
  update the token in settings (or integrate a token provider via
  `claw_endpoint_register_provider` for fully automatic renewal).

## Verification checklist

1. Stock build with the option off → firmware behavior identical to upstream.
2. `npx tsc --noEmit` in `components/http_server/frontend_source` → clean.
3. Provider = `qwen` + hold-to-talk → unchanged (Qwen path untouched).
4. Provider = `agora`, peer joined to the channel → speak; `asr_partial`
   snapshots appear live in the voice overlay; releasing submits
   `asr_final` into the Agent conversation (`cap_im_ai_create`).
5. Session history, memory, skills, IM, camera, BT audio → unchanged.
6. PCM summary log still reports `queue_dropped=0` (the lossless prebuffer
   is upstream of the provider swap and untouched).

## Known design notes

- One Agora provider instance at a time (matches the SDK's single global
  callback registration without a user pointer).
- Qwen remains the default provider; `asr_model` is not required for Agora
  and is skipped by the service for that provider.
- The peer protocol is intentionally minimal JSON so the server side can be
  any Agora-capable agent host (Python `agora-token` + RTC server SDK, or
  Agora Conversational AI Engine bridged into the same channel).
