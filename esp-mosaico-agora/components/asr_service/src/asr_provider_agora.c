/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

#include "asr_provider.h"

#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "cJSON.h"
#include "esp_log.h"
#include "esp_random.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/semphr.h"
#include "freertos/task.h"

#if CONFIG_ASR_SERVICE_ENABLE_AGORA

#include "agora_rtc_api.h"

static const char *TAG = "asr_agora";

#define AGORA_ASR_JOIN_TIMEOUT_MS_DEFAULT 15000
#define AGORA_ASR_APP_ID_LEN              64
#define AGORA_ASR_TOKEN_LEN               512
#define AGORA_ASR_CHANNEL_LEN             (AGORA_RTC_CHANNEL_NAME_MAX_LEN + 1)
#define AGORA_ASR_TRANSCRIPT_MAX          4096

/**
 * Transport contract with the AI peer sharing the Agora channel:
 *
 *   device -> peer : raw mic PCM frames (AUDIO_DATA_TYPE_PCM, 16 kHz mono,
 *                    20 ms), the SDK encodes them with its built-in OPUS.
 *                    On finish: {"type":"asr_finish"} data-stream message.
 *   peer -> device : data-stream or RTM JSON messages
 *                    {"type":"asr_partial","text":"<utterance so far>"}
 *                    {"type":"asr_final","text":"<complete utterance>"}
 *                    {"type":"asr_error","message":"<why>"}
 *
 * Text snapshots are replace-only: each message carries the full utterance
 * seen so far, matching the upper layers' expectations (same contract the
 * Qwen provider satisfies by composing sentence results).
 */
#define AGORA_ASR_MSG_PARTIAL "asr_partial"
#define AGORA_ASR_MSG_FINAL   "asr_final"
#define AGORA_ASR_MSG_ERROR   "asr_error"
#define AGORA_ASR_MSG_FINISH  "asr_finish"

typedef struct {
    /* Configuration (copied at create). */
    char app_id[AGORA_ASR_APP_ID_LEN];
    char token[AGORA_ASR_TOKEN_LEN];
    char channel[AGORA_ASR_CHANNEL_LEN];
    uint32_t uid;
    uint32_t join_timeout_ms;
    asr_provider_result_cb_t result_cb;
    void *result_user_ctx;
    /* Runtime state. */
    connection_id_t conn_id;
    EventGroupHandle_t events;
    SemaphoreHandle_t lock;
    volatile bool sdk_initialized;
    volatile bool connection_created;
    volatile bool joined;
    volatile bool stream_ready;
    volatile bool finish_requested;
    volatile bool connection_lost;
    volatile esp_err_t last_error;
    /* Latest transcript snapshot (replace-only, owned). */
    char *transcript;
    volatile bool have_final;
    volatile bool rtm_ready;
    char rtm_uid[64];
    /* Data stream used for control messages; created once per connection
     * (the SDK allows only five streams per connection lifecycle). */
    volatile int control_stream_id;
} asr_agora_t;

#define AGORA_ASR_EVT_JOINED    BIT0
#define AGORA_ASR_EVT_JOIN_FAIL BIT1
#define AGORA_ASR_EVT_CONN_LOST BIT2

/* Single live instance: asr_service owns at most one provider instance and
 * the Agora IoT SDK callbacks carry no user pointer. */
static asr_agora_t *s_agora_instance = NULL;

static void agora_disconnect(asr_provider_handle_t handle);
static void agora_delete(asr_provider_handle_t handle);

static asr_agora_t *instance(void)
{
    return s_agora_instance;
}

static void agora_result_publish(asr_agora_t *agora, bool final)
{
    if (!agora->result_cb) {
        return;
    }
    xSemaphoreTake(agora->lock, portMAX_DELAY);
    char *copy = NULL;
    if (agora->transcript) {
        copy = strdup(agora->transcript);
    } else {
        copy = strdup("");
    }
    xSemaphoreGive(agora->lock);
    if (!copy) {
        return;
    }
    agora->result_cb(agora, final ? ASR_PROVIDER_RESULT_FINAL
                                  : ASR_PROVIDER_RESULT_PARTIAL,
                     copy, agora->result_user_ctx);
    free(copy);
}

static void agora_apply_message(asr_agora_t *agora, const char *type,
                                const char *text, const char *message)
{
    if (!type) {
        return;
    }
    if (strcmp(type, AGORA_ASR_MSG_PARTIAL) == 0 && text) {
        xSemaphoreTake(agora->lock, portMAX_DELAY);
        free(agora->transcript);
        agora->transcript = strdup(text);
        xSemaphoreGive(agora->lock);
        agora_result_publish(agora, false);
    } else if (strcmp(type, AGORA_ASR_MSG_FINAL) == 0 && text) {
        xSemaphoreTake(agora->lock, portMAX_DELAY);
        free(agora->transcript);
        agora->transcript = strdup(text);
        agora->have_final = true;
        xSemaphoreGive(agora->lock);
        agora_result_publish(agora, true);
    } else if (strcmp(type, AGORA_ASR_MSG_ERROR) == 0) {
        ESP_LOGW(TAG, "peer ASR error: %s", message ? message : "unknown");
        agora->last_error = ESP_FAIL;
    }
}

/* ------------------------- Agora SDK event handlers ------------------------ */

static void on_join_channel_success(connection_id_t conn_id, uint32_t uid, int elapsed_ms)
{
    (void)conn_id;
    (void)uid;
    asr_agora_t *agora = instance();
    if (!agora) {
        return;
    }
    ESP_LOGI(TAG, "joined Agora channel in %d ms", elapsed_ms);
    agora->joined = true;
    agora->stream_ready = true;
    agora->last_error = ESP_OK;
    xEventGroupSetBits(agora->events, AGORA_ASR_EVT_JOINED);
}

static void on_connection_lost(connection_id_t conn_id)
{
    (void)conn_id;
    asr_agora_t *agora = instance();
    if (!agora) {
        return;
    }
    ESP_LOGW(TAG, "Agora connection lost");
    agora->joined = false;
    agora->stream_ready = false;
    agora->connection_lost = true;
    agora->last_error = ESP_ERR_INVALID_STATE;
    xEventGroupSetBits(agora->events, AGORA_ASR_EVT_CONN_LOST);
}

static void on_reconnecting(connection_id_t conn_id)
{
    (void)conn_id;
    asr_agora_t *agora = instance();
    if (!agora) {
        return;
    }
    ESP_LOGW(TAG, "Agora reconnecting");
    agora->stream_ready = false;
}

static void on_rejoin_channel_success(connection_id_t conn_id, uint32_t uid, int elapsed_ms)
{
    (void)conn_id;
    (void)uid;
    (void)elapsed_ms;
    asr_agora_t *agora = instance();
    if (agora) {
        agora->stream_ready = true;
        agora->connection_lost = false;
    }
}

static void on_error(connection_id_t conn_id, int code, const char *msg)
{
    (void)conn_id;
    asr_agora_t *agora = instance();
    if (!agora) {
        return;
    }
    ESP_LOGE(TAG, "Agora error %d (%s): %s", code, agora_rtc_err_2_str(code),
             msg ? msg : "");
    /* Auth-class errors fail the pending join immediately. */
    if (code == ERR_INVALID_APP_ID || code == ERR_INVALID_TOKEN ||
        code == ERR_TOKEN_EXPIRED ||
        code == ERR_DYNAMIC_TOKEN_BUT_USE_STATIC_KEY) {
        agora->last_error = ESP_ERR_INVALID_STATE;
        xEventGroupSetBits(agora->events, AGORA_ASR_EVT_JOIN_FAIL);
    } else if (!agora->joined) {
        agora->last_error = ESP_FAIL;
        xEventGroupSetBits(agora->events, AGORA_ASR_EVT_JOIN_FAIL);
    }
}

static void on_license_validation_failure(connection_id_t conn_id, int error)
{
    (void)conn_id;
    ESP_LOGE(TAG, "Agora license validation failure: %d", error);
    asr_agora_t *agora = instance();
    if (agora) {
        agora->last_error = ESP_ERR_NOT_SUPPORTED;
        xEventGroupSetBits(agora->events, AGORA_ASR_EVT_JOIN_FAIL);
    }
}

static void on_stream_message(connection_id_t conn_id, uint32_t uid, int stream_id,
                              const char *data, size_t length, uint64_t sent_ts)
{
    (void)conn_id;
    (void)stream_id;
    (void)sent_ts;
    asr_agora_t *agora = instance();
    if (!agora || !data || length == 0) {
        return;
    }

    char *json = malloc(length + 1);
    if (!json) {
        return;
    }
    memcpy(json, data, length);
    json[length] = '\0';

    cJSON *root = cJSON_Parse(json);
    free(json);
    if (!root) {
        ESP_LOGW(TAG, "invalid transcript json from uid %u", (unsigned)uid);
        return;
    }
    const char *type = cJSON_GetStringValue(cJSON_GetObjectItem(root, "type"));
    const char *text = cJSON_GetStringValue(cJSON_GetObjectItem(root, "text"));
    const char *message = cJSON_GetStringValue(cJSON_GetObjectItem(root, "message"));
    agora_apply_message(agora, type, text, message);
    cJSON_Delete(root);
}

static void on_rtm_data(const char *rtm_uid, const void *msg, size_t msg_len)
{
    (void)rtm_uid;
    asr_agora_t *agora = instance();
    if (!agora || !msg || msg_len == 0) {
        return;
    }

    char *json = malloc(msg_len + 1);
    if (!json) {
        return;
    }
    memcpy(json, msg, msg_len);
    json[msg_len] = '\0';

    cJSON *root = cJSON_Parse(json);
    free(json);
    if (!root) {
        return;
    }
    const char *type = cJSON_GetStringValue(cJSON_GetObjectItem(root, "type"));
    const char *text = cJSON_GetStringValue(cJSON_GetObjectItem(root, "text"));
    const char *message = cJSON_GetStringValue(cJSON_GetObjectItem(root, "message"));
    agora_apply_message(agora, type, text, message);
    cJSON_Delete(root);
}

static void on_rtm_event(const char *rtm_uid, rtm_event_type_e event_type,
                         rtm_err_code_e err_code)
{
    (void)rtm_uid;
    if (event_type == RTM_EVENT_TYPE_LOGIN) {
        ESP_LOGI(TAG, "RTM login result: %d", (int)err_code);
        /* RTM is a convenience path; data stream works without it. */
    }
}

/* Unused callbacks; the handler struct requires them. */
static void on_user_joined(connection_id_t conn_id, uint32_t uid, int elapsed_ms)
{
    (void)conn_id; (void)uid; (void)elapsed_ms;
}
static void on_user_offline(connection_id_t conn_id, uint32_t uid, int reason)
{
    (void)conn_id; (void)uid; (void)reason;
}
static void on_user_mute_audio(connection_id_t conn_id, uint32_t uid, bool muted)
{
    (void)conn_id; (void)uid; (void)muted;
}
static void on_user_mute_video(connection_id_t conn_id, uint32_t uid, bool muted)
{
    (void)conn_id; (void)uid; (void)muted;
}
static void on_audio_data(connection_id_t conn_id, uint32_t uid, uint16_t sent_ts,
                          const void *data_ptr, size_t data_len,
                          const audio_frame_info_t *info_ptr)
{
    (void)conn_id; (void)uid; (void)sent_ts; (void)data_ptr; (void)data_len; (void)info_ptr;
}
static void on_mixed_audio_data(connection_id_t conn_id, const void *data_ptr,
                                size_t data_len, const audio_frame_info_t *info_ptr)
{
    (void)conn_id; (void)data_ptr; (void)data_len; (void)info_ptr;
}
static void on_video_data(connection_id_t conn_id, uint32_t uid, uint16_t sent_ts,
                          const void *data_ptr, size_t data_len,
                          const video_frame_info_t *info_ptr)
{
    (void)conn_id; (void)uid; (void)sent_ts; (void)data_ptr; (void)data_len; (void)info_ptr;
}
static void on_target_bitrate_changed(connection_id_t conn_id, uint32_t target_bps)
{
    (void)conn_id; (void)target_bps;
}
static void on_key_frame_gen_req(connection_id_t conn_id, uint32_t uid,
                                 video_stream_type_e stream_type)
{
    (void)conn_id; (void)uid; (void)stream_type;
}
static void on_rtc_stats(connection_id_t conn_id, rtc_stats_t stats)
{
    (void)conn_id; (void)stats;
}
static void on_token_privilege_will_expire(connection_id_t conn_id, const char *token)
{
    (void)conn_id; (void)token;
    ESP_LOGW(TAG, "Agora token is about to expire; update the token in settings");
}
static void on_packet_incoming(packet_type_e packet_type, packet_info_t *pkt_info)
{
    (void)packet_type; (void)pkt_info;
}
static void on_packet_outgoing(packet_type_e packet_type, packet_info_t *pkt_info)
{
    (void)packet_type; (void)pkt_info;
}

static const agora_rtc_event_handler_t s_agora_handler = {
    .on_join_channel_success = on_join_channel_success,
    .on_reconnecting = on_reconnecting,
    .on_connection_lost = on_connection_lost,
    .on_rejoin_channel_success = on_rejoin_channel_success,
    .on_license_validation_failure = on_license_validation_failure,
    .on_error = on_error,
    .on_user_joined = on_user_joined,
    .on_user_offline = on_user_offline,
    .on_user_mute_audio = on_user_mute_audio,
    .on_user_mute_video = on_user_mute_video,
    .on_audio_data = on_audio_data,
    .on_mixed_audio_data = on_mixed_audio_data,
    .on_video_data = on_video_data,
    .on_target_bitrate_changed = on_target_bitrate_changed,
    .on_key_frame_gen_req = on_key_frame_gen_req,
    .on_rtc_stats = on_rtc_stats,
    .on_token_privilege_will_expire = on_token_privilege_will_expire,
    .on_stream_message = on_stream_message,
    .on_packet_incoming = on_packet_incoming,
    .on_packet_outgoing = on_packet_outgoing,
};

static const agora_rtm_handler_t s_agora_rtm_handler = {
    .on_rtm_data = on_rtm_data,
    .on_rtm_event = on_rtm_event,
    .on_send_rtm_data_result = NULL,
};

/* ------------------------------ ops implementation ------------------------ */

static esp_err_t agora_create(const asr_provider_config_t *config,
                              asr_provider_handle_t *ret_handle)
{
    if (!config || !ret_handle) {
        ESP_LOGE(TAG, "provider create args are invalid");
        return ESP_ERR_INVALID_ARG;
    }
    *ret_handle = NULL;
    if (s_agora_instance) {
        ESP_LOGE(TAG, "only one Agora ASR provider instance is supported");
        return ESP_ERR_INVALID_STATE;
    }
    if (!config->agora_app_id || !config->agora_app_id[0]) {
        ESP_LOGE(TAG, "Agora app id is not configured");
        return ESP_ERR_INVALID_STATE;
    }
    if (!config->agora_channel || !config->agora_channel[0]) {
        ESP_LOGE(TAG, "Agora channel is not configured");
        return ESP_ERR_INVALID_STATE;
    }

    asr_agora_t *agora = calloc(1, sizeof(*agora));
    if (!agora) {
        ESP_LOGE(TAG, "provider alloc failed");
        return ESP_ERR_NO_MEM;
    }

    strlcpy(agora->app_id, config->agora_app_id, sizeof(agora->app_id));
    strlcpy(agora->token, config->agora_token ? config->agora_token : "",
            sizeof(agora->token));
    strlcpy(agora->channel, config->agora_channel, sizeof(agora->channel));
    /* uid 0 lets the SDK assign one; a configured uid must be stable per device. */
    agora->uid = config->agora_uid;
    agora->join_timeout_ms = config->connect_timeout_ms
                                 ? config->connect_timeout_ms
                                 : AGORA_ASR_JOIN_TIMEOUT_MS_DEFAULT;
    agora->result_cb = config->result_cb;
    agora->result_user_ctx = config->result_user_ctx;
    agora->conn_id = CONNECTION_ID_INVALID;
    agora->control_stream_id = -1;
    agora->last_error = ESP_OK;

    agora->events = xEventGroupCreate();
    agora->lock = xSemaphoreCreateMutex();
    if (!agora->events || !agora->lock) {
        ESP_LOGE(TAG, "provider runtime alloc failed");
        agora_delete(agora);
        return ESP_ERR_NO_MEM;
    }

    s_agora_instance = agora;
    *ret_handle = agora;
    return ESP_OK;
}

static esp_err_t agora_connect(asr_provider_handle_t handle)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora) {
        ESP_LOGE(TAG, "connect handle is invalid");
        return ESP_ERR_INVALID_ARG;
    }
    if (agora->joined) {
        return ESP_OK;
    }

    xEventGroupClearBits(agora->events,
                         AGORA_ASR_EVT_JOINED | AGORA_ASR_EVT_JOIN_FAIL |
                         AGORA_ASR_EVT_CONN_LOST);
    agora->connection_lost = false;
    agora->last_error = ESP_OK;

    /* 1. SDK init is once-per-process. */
    if (!agora->sdk_initialized) {
        rtc_service_option_t option = {0};
        option.area_code = AREA_CODE_GLOB;
        option.log_cfg.log_disable = false;
        option.log_cfg.log_level = RTC_LOG_WARNING;
        strlcpy(option.product_id, "mosaico-claw", sizeof(option.product_id));
        int rc = agora_rtc_init(agora->app_id, &s_agora_handler, &option);
        if (rc != 0) {
            ESP_LOGE(TAG, "agora_rtc_init failed: %d (%s)", rc,
                     agora_rtc_err_2_str(rc));
            agora->last_error = ESP_FAIL;
            return ESP_FAIL;
        }
        agora->sdk_initialized = true;
    }

    /* 2. Connection object per provider instance. */
    if (!agora->connection_created) {
        int rc = agora_rtc_create_connection(&agora->conn_id);
        if (rc != 0) {
            ESP_LOGE(TAG, "create_connection failed: %d", rc);
            agora->last_error = ESP_FAIL;
            return ESP_FAIL;
        }
        agora->connection_created = true;
    }

    /* 3. Join; token may be NULL when the Agora project has token auth off. */
    rtc_channel_options_t channel_options = {0};
    channel_options.auto_subscribe_audio = true;
    channel_options.auto_subscribe_video = false;
    channel_options.enable_audio_jitter_buffer = true;
    channel_options.audio_codec_opt.audio_codec_type = AUDIO_CODEC_TYPE_OPUS;
    channel_options.audio_codec_opt.pcm_sample_rate = ASR_PROVIDER_SAMPLE_RATE;
    channel_options.audio_codec_opt.pcm_channel_num = ASR_PROVIDER_CHANNELS;
    channel_options.audio_codec_opt.pcm_duration = 20;
    channel_options.audio_process_opt.enable_audio_process = false;

    const char *token = agora->token[0] ? agora->token : NULL;
    int rc = agora_rtc_join_channel(agora->conn_id, agora->channel, agora->uid,
                                    token, &channel_options);
    if (rc != 0) {
        ESP_LOGE(TAG, "join_channel failed: %d (%s)", rc, agora_rtc_err_2_str(rc));
        agora->last_error = ESP_FAIL;
        return ESP_FAIL;
    }

    EventBits_t bits = xEventGroupWaitBits(
        agora->events,
        AGORA_ASR_EVT_JOINED | AGORA_ASR_EVT_JOIN_FAIL | AGORA_ASR_EVT_CONN_LOST,
        pdTRUE, pdFALSE, pdMS_TO_TICKS(agora->join_timeout_ms));
    if (bits & AGORA_ASR_EVT_JOIN_FAIL) {
        return agora->last_error != ESP_OK ? agora->last_error : ESP_FAIL;
    }
    if (bits & AGORA_ASR_EVT_CONN_LOST) {
        return agora->last_error != ESP_OK ? agora->last_error : ESP_ERR_INVALID_STATE;
    }
    if (!(bits & AGORA_ASR_EVT_JOINED)) {
        ESP_LOGE(TAG, "channel join timed out after %u ms",
                 (unsigned)agora->join_timeout_ms);
        return ESP_ERR_TIMEOUT;
    }

    /* 4. RTM login so the AI peer can address the device by uid. Best effort:
     * the peer may deliver transcripts via data streams instead. */
    snprintf(agora->rtm_uid, sizeof(agora->rtm_uid), "dev%u",
             (unsigned)(agora->uid ? agora->uid : 1));
    rc = agora_rtc_login_rtm(agora->rtm_uid, token, &s_agora_rtm_handler);
    if (rc != 0) {
        ESP_LOGW(TAG, "RTM login rejected (%d); transcripts may use data stream", rc);
    }

    ESP_LOGI(TAG, "Agora ASR transport ready (channel=%s)", agora->channel);
    return ESP_OK;
}

static esp_err_t agora_start_stream(asr_provider_handle_t handle)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora) {
        return ESP_ERR_INVALID_ARG;
    }
    if (!agora->joined || !agora->stream_ready) {
        ESP_LOGE(TAG, "start stream before channel is ready");
        return ESP_ERR_INVALID_STATE;
    }
    xSemaphoreTake(agora->lock, portMAX_DELAY);
    free(agora->transcript);
    agora->transcript = NULL;
    agora->have_final = false;
    xSemaphoreGive(agora->lock);
    agora->finish_requested = false;
    agora->last_error = ESP_OK;
    return ESP_OK;
}

static esp_err_t agora_send_audio(asr_provider_handle_t handle,
                                  const uint8_t *data, size_t len)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora || !data) {
        return ESP_ERR_INVALID_ARG;
    }
    if (len == 0) {
        return ESP_OK;
    }
    if (!agora->stream_ready) {
        ESP_LOGE(TAG, "audio send before stream is ready");
        return ESP_ERR_INVALID_STATE;
    }
    /* 16 kHz mono s16le PCM; the SDK encodes with its built-in OPUS codec. */
    audio_frame_info_t info = {
        .data_type = AUDIO_DATA_TYPE_PCM,
    };
    int rc = agora_rtc_send_audio_data(agora->conn_id, data, len, &info);
    if (rc != 0) {
        ESP_LOGE(TAG, "send_audio_data failed: %d (%s)", rc,
                 agora_rtc_err_2_str(rc));
        return ESP_FAIL;
    }
    return ESP_OK;
}

static bool agora_has_final_result(asr_provider_handle_t handle)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora) {
        return false;
    }
    xSemaphoreTake(agora->lock, portMAX_DELAY);
    const bool have_final = agora->have_final;
    xSemaphoreGive(agora->lock);
    return have_final;
}

static esp_err_t agora_finish_stream(asr_provider_handle_t handle)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora) {
        return ESP_ERR_INVALID_ARG;
    }
    if (!agora->joined) {
        return ESP_ERR_INVALID_STATE;
    }
    /* Tell the AI peer the utterance is complete; it answers with asr_final. */
    agora->finish_requested = true;
    const char *json = "{\"type\":\"" AGORA_ASR_MSG_FINISH "\"}";
    if (agora->control_stream_id < 0) {
        int stream_id = 0;
        if (agora_rtc_create_data_stream(agora->conn_id, &stream_id, true, true) == 0) {
            agora->control_stream_id = stream_id;
        } else {
            ESP_LOGW(TAG, "control data stream creation failed");
        }
    }
    if (agora->control_stream_id >= 0 &&
        agora_rtc_send_stream_message(agora->conn_id, agora->control_stream_id,
                                      json, strlen(json)) != 0) {
        ESP_LOGW(TAG, "finish signal via data stream failed");
        return ESP_FAIL;
    }
    return ESP_OK;
}

static esp_err_t agora_get_final_text(asr_provider_handle_t handle, char *text,
                                      size_t text_size)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora || !text || text_size == 0) {
        return ESP_ERR_INVALID_ARG;
    }
    text[0] = '\0';
    xSemaphoreTake(agora->lock, portMAX_DELAY);
    if (!agora->transcript || !agora->transcript[0]) {
        xSemaphoreGive(agora->lock);
        return ESP_ERR_NOT_FOUND;
    }
    const size_t len = strlen(agora->transcript);
    if (len >= text_size) {
        memcpy(text, agora->transcript, text_size - 1);
        text[text_size - 1] = '\0';
        xSemaphoreGive(agora->lock);
        return ESP_ERR_INVALID_SIZE;
    }
    memcpy(text, agora->transcript, len + 1);
    xSemaphoreGive(agora->lock);
    return ESP_OK;
}

static void agora_disconnect(asr_provider_handle_t handle)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora) {
        return;
    }
    if (agora->joined) {
        (void)agora_rtc_leave_channel(agora->conn_id);
        agora->joined = false;
        agora->stream_ready = false;
    }
    if (agora->rtm_ready) {
        (void)agora_rtc_logout_rtm();
        agora->rtm_ready = false;
    }
    xEventGroupClearBits(agora->events,
                         AGORA_ASR_EVT_JOINED | AGORA_ASR_EVT_JOIN_FAIL |
                         AGORA_ASR_EVT_CONN_LOST);
}

static void agora_delete(asr_provider_handle_t handle)
{
    asr_agora_t *agora = (asr_agora_t *)handle;
    if (!agora) {
        return;
    }
    agora_disconnect(agora);
    if (agora->connection_created) {
        (void)agora_rtc_destroy_connection(agora->conn_id);
        agora->connection_created = false;
        agora->control_stream_id = -1;
    }
    if (s_agora_instance == agora) {
        s_agora_instance = NULL;
    }
    free(agora->transcript);
    if (agora->lock) {
        vSemaphoreDelete(agora->lock);
    }
    if (agora->events) {
        vEventGroupDelete(agora->events);
    }
    free(agora);
}

static const asr_provider_ops_t s_agora_ops = {
    .create = agora_create,
    .connect = agora_connect,
    .start_stream = agora_start_stream,
    .send_audio = agora_send_audio,
    .has_final_result = agora_has_final_result,
    .finish_stream = agora_finish_stream,
    .get_final_text = agora_get_final_text,
    .disconnect = agora_disconnect,
    .delete = agora_delete,
};

const asr_provider_ops_t *asr_provider_agora_ops(void)
{
    return &s_agora_ops;
}

#endif /* CONFIG_ASR_SERVICE_ENABLE_AGORA */
