# agora_iot_sdk — vendored Agora RTC (IoT) SDK for the Agora ASR provider

This component vendors the **Agora RTC Service SDK (IoT SDK)** C API used by
`asr_service`'s Agora provider.

## Contents

- `include/agora_rtc_api.h` — SDK public header (v4.x API surface:
  `agora_rtc_init`, `agora_rtc_join_channel`, `agora_rtc_send_audio_data`,
  RTM login/send).
- `libs/` — **empty by default**. Place the prebuilt static libraries matching
  your toolchain here:
  - `librtsa.a` — RTC service core
  - `libahpl.a` — audio helper / codec
  - `libagora-cjson.a` — bundled cJSON (avoid double-linking if your app
    already links espressif/cjson; harmless otherwise)

## Where to get the libraries

Download the Agora IoT SDK package from Agora (Developer dashboard → SDK
downloads, or https://docs.agora.io/en/realtime-media/iot/quickstart) and copy
the libraries for **ESP32-S3 / xtensa-esp32s3-elf** (the ESP32-S31 in this
product is an S3 variant) into `libs/`.

Community mirrors of the same libs exist on GitHub (e.g. repositories exposing
`librtsa.a`, `libahpl.a`, `libagora-cjson.a` with `include/agora_rtc_api.h`),
but for production use Agora's official package so licensing and versioning
stay clean.

## App ID / certificate handling

The firmware only needs an **App ID** and a per-join **token**. The **App
Certificate must never be stored on the device** — mint RTC tokens on your own
server (Agora token builder) and enter the short-lived token in the device
web settings (or provision it through your credential provider). With token
auth disabled on the Agora dashboard you may leave the token empty.

## Build behavior

- `CONFIG_ASR_SERVICE_ENABLE_AGORA=n` (default): empty stub component, zero
  cost; `asr_provider_agora.c` is not compiled.
- `CONFIG_ASR_SERVICE_ENABLE_AGORA=y`: requires the `.a` files above; the
  CMake fails with instructions if they are missing.
