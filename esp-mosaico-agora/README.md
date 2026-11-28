# ESP-MOSAICO + Agora — AI Conversation Voice Pipeline

Agora RTC transport for the [ESP-MOSAICO-CLAW](https://github.com/esp-mosaico/esp-mosaico-claw)
hackathon device firmware: the device's **AI Create** voice conversation now
streams over an **Agora RTC channel**, with transcripts flowing back into the
on-device Agent (ESP-Claw `claw_core`) unchanged.

## What this is

ESP-MOSAICO-CLAW (ESP32-S31, 480x480 touchscreen companion) already has a
complete AI conversation pipeline: voice capture → ASR → LLM agent → chat UI.
This integration adds **Agora as a swappable ASR transport provider**, keeping
every existing function intact:

```text
Mic → asr_service → asr_provider_agora → Agora RTC channel (built-in OPUS, 16 kHz)
                                            ↓ PCM                ↑ JSON transcripts
                                      AI peer (agent/ASR worker in the channel)
Transcripts → asr_service callbacks → cap_im_ai_create → claw_core Agent
```

- Device publishes 20 ms mic PCM (`agora_rtc_send_audio_data`), SDK encodes
  OPUS internally.
- On voice-key release the device sends `{"type":"asr_finish"}` over an RTC
  data stream.
- The AI peer returns replace-only JSON transcripts over data stream or RTM:
  `{"type":"asr_partial"|"asr_final"|"asr_error","text":"..."}`.
- Text enters the stock conversation pipeline — session history, memory,
  skills, MCP, IM capabilities all keep working.

The Qwen/DashScope provider remains the default; `asr_provider` is switchable
from the device web settings (new **Agora** preset + credentials block).

## Repository layout

```text
esp-mosaico-agora/
├── agora-changeset-full.patch          # complete git patch (apply to upstream v0.8.1)
├── CMakeLists.txt                      # root build: registers agora_iot_sdk component
├── main/main.c                         # agora branch in ASR config apply + change comparator
├── components/
│   ├── agora_iot_sdk/                  # NEW vendor component
│   │   ├── AGORA_INTEGRATION.md        # ★ start here: architecture + protocol + build
│   │   ├── include/agora_rtc_api.h    # official Agora IoT SDK C API header
│   │   ├── libs/                       # drop SDK .a libraries here (gitignored)
│   │   ├── CMakeLists.txt              # prebuilt-lib linking, stub when disabled
│   │   └── README.md
│   ├── asr_service/                    # modified: provider selection + new Agora provider
│   │   ├── Kconfig                     # CONFIG_ASR_SERVICE_ENABLE_AGORA (default off)
│   │   ├── src/asr_provider_agora.c   # ★ the provider implementation
│   │   └── ...
│   ├── app_config/                     # agora_app_id / agora_token / channel / uid NVS fields
│   └── http_server/                    # web settings: Agora preset, masked token field
```

## Quick start

1. Apply the patch to a fresh clone of esp-mosaico-claw v0.8.1:
   ```bash
   git clone https://github.com/esp-mosaico/esp-mosaico-claw.git
   cd esp-mosaico-claw && git submodule update --init --recursive
   git apply esp-mosaico-agora/agora-changeset-full.patch
   ```
   Or work directly from the full files in this folder (same content).

2. Enable + build:
   ```bash
   idf.py menuconfig        # ASR Service → Enable Agora RTC ASR provider
   # place Agora IoT SDK libs (librtsa.a, libahpl.a, libagora-cjson.a,
   # ESP32-S3/xtensa) into components/agora_iot_sdk/libs/
   idf.py bmgr -c ./boards -b esp_mosaico
   idf.py build
   ```

3. Configure on-device: web settings → Speech Recognition → **Agora** preset →
   App ID + server-minted RTC token + channel → Save. Runtime rebuilds the
   voice adapter automatically.

## Security model

- **App Certificate never touches the device** — only App ID + short-lived
  RTC token (masked in the settings API, same treatment as other secrets).
- Token expiry surfaces via `on_token_privilege_will_expire`.

## Verification done

- `gcc -fsyntax-only` clean for the new provider and for `asr_service.c` in
  both configurations (Agora enabled / disabled).
- Frontend `npx tsc --noEmit` clean.
- Stock Qwen path byte-identical when `CONFIG_ASR_SERVICE_ENABLE_AGORA=n`
  (default): the vendor component compiles an empty stub.

Full details, peer protocol spec, and verification checklist:
[AGORA_INTEGRATION.md](components/agora_iot_sdk/AGORA_INTEGRATION.md)
