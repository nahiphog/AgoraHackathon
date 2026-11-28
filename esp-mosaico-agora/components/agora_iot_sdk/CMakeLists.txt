# Vendor component for the Agora IoT (RTC) SDK used by the Agora ASR provider.
#
# The official SDK ships prebuilt static libraries per toolchain. Drop the
# libraries for xtensa-esp32s3 / ESP32-S31 into libs/ (librtsa.a, libahpl.a,
# libagora-cjson.a) alongside the vendored include/agora_rtc_api.h.
# See README.md in this directory.
#
# When CONFIG_ASR_SERVICE_ENABLE_AGORA is disabled this component compiles an
# empty stub and adds zero cost to the build.

set(AGORA_SDK_DIR "${CMAKE_CURRENT_LIST_DIR}")

idf_component_register(
    SRCS "agora_component_stub.c"
    INCLUDE_DIRS "include"
)

if(CONFIG_ASR_SERVICE_ENABLE_AGORA)
    file(GLOB AGORA_SDK_LIBS "${AGORA_SDK_DIR}/libs/*.a")
    if(NOT AGORA_SDK_LIBS)
        message(FATAL_ERROR
            "CONFIG_ASR_SERVICE_ENABLE_AGORA is enabled but no Agora SDK "
            "libraries were found in components/agora_iot_sdk/libs/. "
            "Download the Agora IoT SDK (RTC Service SDK) for ESP32-S3/xtensa "
            "and copy libagora-cjson.a, libahpl.a and librtsa.a into that "
            "directory. See components/agora_iot_sdk/README.md.")
    endif()
    # Prebuilt static libraries are linked through the component target so
    # every component that requires agora_iot_sdk pulls them in (documented
    # ESP-IDF pattern for third-party prebuilt libraries).
    foreach(agora_lib_path ${AGORA_SDK_LIBS})
        target_link_libraries(${component_lib} INTERFACE "${agora_lib_path}")
    endforeach()
endif()
