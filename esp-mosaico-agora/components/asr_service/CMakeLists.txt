idf_component_register(
    SRCS
        "src/asr_service.c"
        "src/asr_provider_qwen.c"
    INCLUDE_DIRS
        "include"
    PRIV_INCLUDE_DIRS
        "src"
    REQUIRES
        audio_hub
        claw_endpoint
    PRIV_REQUIRES
        esp_websocket_client
        cjson
)

if(CONFIG_ASR_SERVICE_ENABLE_AGORA)
    # Agora provider sources + vendored SDK. The agora_iot_sdk component
    # registers the prebuilt libraries on its own target INTERFACE side, so
    # a plain requires-link is sufficient here.
    target_sources(${component_lib} PRIVATE "src/asr_provider_agora.c")
    idf_component_get_property(agora_dir agora_iot_sdk COMPONENT_DIR)
    if(agora_dir)
        target_include_directories(${component_lib} PRIVATE "${agora_dir}/include")
    endif()
    idf_component_get_property(agora_lib agora_iot_sdk COMPONENT_LIB)
    if(agora_lib)
        target_link_libraries(${component_lib} PRIVATE ${agora_lib})
    endif()
endif()
