# Wandee voice and sign APIs

Deployed as `wandee-api` in the existing AgoraHackathon Supabase project. The static GitHub Pages app calls `https://vgptvmgintvwuglszmdw.supabase.co/functions/v1/wandee-api`.

## Activate providers

In [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/vgptvmgintvwuglszmdw/functions/secrets), add:

| Secret | Purpose |
| --- | --- |
| `WANDEE_ACCESS_CODE` | A random private demo access code, at least 32 characters. Share only with demo participants. They enter this code in Companion, never a provider key. |
| `WANDEE_SESSION_SECRET` | A different random secret, at least 32 characters, for signing session capabilities. Never share this with participants. |
| `AGORA_APP_ID` | Agora project App ID with Conversational AI enabled. |
| `AGORA_APP_CERTIFICATE` | Certificate for issuing short-lived RTC tokens. |
| `AGORA_CUSTOMER_ID` | Agora RESTful API customer ID. |
| `AGORA_CUSTOMER_SECRET` | Agora RESTful API customer secret. |
| `AGORA_PIPELINE_ID` | ID of a published Agora Agent Studio agent with working ASR, LLM and TTS configuration. Wandee overrides its system prompt with travel instructions and selected stop context. |
| `OPENAI_API_KEY` | OpenAI project key with billing available, used only for sign OCR/translation. |

Optional: `OPENAI_VISION_MODEL` (default `gpt-4o-mini`), `WANDEE_ALLOWED_ORIGINS` (comma separated; default `https://nahiphog.github.io`). For a local backend preview, explicitly add your localhost origin. Never set a wildcard for production.

Generate the two random demo secrets locally, for example with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, once for each variable. Do not commit or paste generated values into public channels. Provider secrets belong only in the Supabase dashboard. Refresh service status in Companion after configuration; no frontend redeploy is needed.

These are independent capabilities: translation works without Agora configuration and voice works without the OpenAI translation key. Health readiness checks configuration presence, not provider reachability, billing or agent correctness. The first real call can still fail; those errors remain visible.

## Routes and authentication

| Method/path | Payload / result |
| --- | --- |
| `GET /health` | Public configuration readiness and missing variable names; never values. |
| `POST /voice/start` | `{tripId, revision, destination, stop}` → unique channel, numeric UID, RTC token, signed session capability and expiration. |
| `POST /voice/status` | `{session}` → actual agent lifecycle status and recent conversation history, if available. |
| `POST /voice/end` | `{session}` → stops that agent. Expired capabilities permit cleanup for one additional hour, never further use. |
| `POST /translate` | `{image: JPEG data URL, targetLanguage}` → original text, translation, detected language, readability and provider label. |

Every POST requires `X-Wandee-Access`. JWT verification is disabled **because the handler performs its own authentication**; an unconfigured or incorrect access code cannot call paid providers. Session capabilities are HMAC-signed, limited to one server-created agent, and expire after ten minutes. Arbitrary client agent IDs, channels, provider endpoints and model choices are never accepted. End closes the browser microphone immediately even when the server cannot be reached. Agora's 30-second channel idle timeout is the fallback for page crashes; RTC tokens expire after ten minutes and cannot be refreshed by this client.

This is access-controlled hackathon infrastructure, not a public multi-tenant login system. In-memory burst guards (3 starts, 6 translations and 60 status polls per minute per isolate) are not distributed spending limits. Keep the access code private and set provider budgets; replace it with user authentication and durable quotas before opening paid services broadly. CORS is not authentication. Secret rotation invalidates session signatures or participant access as appropriate.

## Data handling

Starting Live sends the selected stop, notes and saved fact/source to Agora and the agent's configured AI providers. Microphone audio goes directly through Agora RTC, not this HTTP backend. The API retrieves conversation history only for the active session. The page keeps it in memory; no app database stores transcripts or photos. Provider retention policies still apply. The UI labels AI output separately from saved, attributed facts and does not invent listening/thinking/speaking states from a timer.

Camera preview and capture remain local. Only pressing **Translate captured sign** uploads a deliberately captured JPEG, resized to at most 1600 pixels on its longest side. The API bounds streamed bodies and accepts at most 2 MB of decoded JPEG. Retake/navigation cancels the client request and prevents stale results from appearing; cancellation cannot retract an image already sent to the provider. Unreadable signs return an explicit empty result. No arbitrary URL fetching, continuous video upload, or photo persistence occurs.

## Deployment and verification

Deploy `index.ts` and `handler.mjs` together as `wandee-api`, with `verify_jwt: false`. `index.ts` pins the official Agora token builder to `2.0.7`; the browser vendors the official `agora-rtc-sdk-ng` ESM bundle `4.24.10` and loads it only on Start. Root `package-lock.json` pins test/build dependencies. No changes to `repo-responses` or database schemas are required.

Run `npm ci` then `npm test`. Tests cover auth, configuration failures, signed capabilities, TTL, context handoff, translation validation, redacted errors, cancellation, mute/end and the existing Bluetooth receipts/planning flows. Provider interactions in automated tests are mocked; they are not evidence of real provider success.

After secrets are added, verify on HTTPS with a real microphone: start on a selected stop, ask a question, hear the response, confirm transcript, mute/unmute, end, then navigate away during connection. Capture a known sign and compare original text and translation; test an unreadable frame and provider failure. Verify the device's Bluetooth sync separately; voice does not use BLE audio.

References: [Agora start/stop](https://docs.agora.io/en/ai/build/start-stop-agent), [agent history](https://docs.agora.io/en/api-reference/api-ref/conversational-ai/history), [Agora join contract](https://docs-md.agora.io/en/conversational-ai/rest-api/agent/join.md), [OpenAI vision](https://developers.openai.com/api/docs/guides/images-vision), [Supabase secrets](https://supabase.com/docs/guides/functions/secrets).
