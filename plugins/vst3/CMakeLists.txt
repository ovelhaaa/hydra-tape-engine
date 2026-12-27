cmake_minimum_required(VERSION 3.22)

# Enforce CMAKE_MSVC_RUNTIME_LIBRARY across all targets including vst3sdk & vstgui (static /MT)
if(POLICY CMP0091)
  cmake_policy(SET CMP0091 NEW)
endif()

option(HYDRA_MSVC_STATIC_RUNTIME "Link static MSVC CRT (/MT) on Windows to avoid DAW DLL conflicts" ON)
if(WIN32 AND HYDRA_MSVC_STATIC_RUNTIME)
  set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
  set(SMTG_USE_STATIC_CRT ON CACHE BOOL "Use static CRT in Steinberg VST3 SDK" FORCE)
endif()

set(HYDRA_PRODUCT_JSON "${CMAKE_CURRENT_SOURCE_DIR}/product.json")
if(NOT EXISTS "${HYDRA_PRODUCT_JSON}")
  message(FATAL_ERROR "Missing centralized product metadata file: ${HYDRA_PRODUCT_JSON}")
endif()
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${HYDRA_PRODUCT_JSON}")
file(READ "${HYDRA_PRODUCT_JSON}" HYDRA_PRODUCT_JSON_TEXT)

string(JSON HYDRA_META_PRODUCT_ID GET "${HYDRA_PRODUCT_JSON_TEXT}" productId)
string(JSON HYDRA_META_PRODUCT_NAME GET "${HYDRA_PRODUCT_JSON_TEXT}" productName)
string(JSON HYDRA_META_PRODUCT_FULL_NAME GET "${HYDRA_PRODUCT_JSON_TEXT}" productFullName)
string(JSON HYDRA_META_SUBTITLE GET "${HYDRA_PRODUCT_JSON_TEXT}" subtitle)
string(JSON HYDRA_META_VENDOR_NAME GET "${HYDRA_PRODUCT_JSON_TEXT}" vendor)
string(JSON HYDRA_META_VENDOR_URL GET "${HYDRA_PRODUCT_JSON_TEXT}" vendorUrl)
string(JSON HYDRA_META_VENDOR_EMAIL GET "${HYDRA_PRODUCT_JSON_TEXT}" vendorEmail)
string(JSON HYDRA_META_COPYRIGHT GET "${HYDRA_PRODUCT_JSON_TEXT}" copyright)
string(JSON HYDRA_META_PRODUCT_VERSION GET "${HYDRA_PRODUCT_JSON_TEXT}" productVersion)
string(JSON HYDRA_META_VERSION_MAJOR GET "${HYDRA_PRODUCT_JSON_TEXT}" versionMajor)
string(JSON HYDRA_META_VERSION_MINOR GET "${HYDRA_PRODUCT_JSON_TEXT}" versionMinor)
string(JSON HYDRA_META_VERSION_PATCH GET "${HYDRA_PRODUCT_JSON_TEXT}" versionPatch)
string(JSON HYDRA_META_RELEASE_CHANNEL GET "${HYDRA_PRODUCT_JSON_TEXT}" releaseChannel)
string(JSON HYDRA_META_BUILD_NUMBER GET "${HYDRA_PRODUCT_JSON_TEXT}" buildNumber)
string(JSON HYDRA_META_IS_PRERELEASE GET "${HYDRA_PRODUCT_JSON_TEXT}" isPrerelease)
string(JSON HYDRA_META_PLUGIN_FORMAT GET "${HYDRA_PRODUCT_JSON_TEXT}" pluginFormat)
string(JSON HYDRA_META_VST3_SUBCATEGORIES GET "${HYDRA_PRODUCT_JSON_TEXT}" vst3SubCategories)
string(JSON HYDRA_META_BUNDLE_NAME GET "${HYDRA_PRODUCT_JSON_TEXT}" bundleName)
string(JSON HYDRA_META_CONTROLLER_NAME GET "${HYDRA_PRODUCT_JSON_TEXT}" controllerName)
string(JSON HYDRA_META_STATE_FORMAT_VERSION GET "${HYDRA_PRODUCT_JSON_TEXT}" stateFormatVersion)
string(JSON HYDRA_META_PRESET_FORMAT_VERSION GET "${HYDRA_PRODUCT_JSON_TEXT}" presetFormatVersion)
string(JSON HYDRA_META_VST3_SDK_TAG GET "${HYDRA_PRODUCT_JSON_TEXT}" vst3SdkTag)

if(HYDRA_META_IS_PRERELEASE)
  set(HYDRA_RC_PRERELEASE_DEBUG_FLAG " | VS_FF_PRERELEASE")
  set(HYDRA_RC_PRERELEASE_RELEASE_FLAG "VS_FF_PRERELEASE")
else()
  set(HYDRA_RC_PRERELEASE_DEBUG_FLAG "")
  set(HYDRA_RC_PRERELEASE_RELEASE_FLAG "0x0L")
endif()

project(HYDRA_VST3
  VERSION "${HYDRA_META_VERSION_MAJOR}.${HYDRA_META_VERSION_MINOR}.${HYDRA_META_VERSION_PATCH}"
  LANGUAGES C CXX
)

set(HYDRA_GENERATED_METADATA_DIR "${CMAKE_BINARY_DIR}/generated_metadata")
file(MAKE_DIRECTORY "${HYDRA_GENERATED_METADATA_DIR}")
set(HYDRA_PRODUCT_METADATA_H "${HYDRA_GENERATED_METADATA_DIR}/HydraProductMetadata.h")
set(HYDRA_GENERATED_RC "${HYDRA_GENERATED_METADATA_DIR}/HydraVst3.rc")
configure_file(
  "${CMAKE_CURRENT_SOURCE_DIR}/source/HydraProductMetadata.h.in"
  "${HYDRA_PRODUCT_METADATA_H}"
  @ONLY
)
configure_file(
  "${CMAKE_CURRENT_SOURCE_DIR}/resources/HydraVst3.rc.in"
  "${HYDRA_GENERATED_RC}"
  @ONLY
)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

get_filename_component(HYDRA_REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../.." ABSOLUTE)
set(HYDRA_NATIVE_UI_DIR "${HYDRA_REPO_ROOT}/ui/native")
set(HYDRA_FONTS_SRC_DIR "${HYDRA_NATIVE_UI_DIR}/resources/fonts")

option(HYDRA_GENERATE_GEASTACK_UI "Generate GeaStack C++20 UI sources during build" ON)
option(HYDRA_BUILD_VST3_TESTS "Build native VST3 CTest verification suites" ON)
option(HYDRA_RUN_VST_VALIDATOR_POST_BUILD "Run Steinberg validator automatically after building HYDRA.vst3" OFF)
option(HYDRA_EMIT_SEPARATE_DEBUG_SYMBOLS "Emit separate diagnostic debug symbols outside the public VST3 bundle" OFF)
set(HYDRA_VST3_SDK_DIR "" CACHE PATH "Path to local Steinberg VST3 SDK checkout (pinned tag ${HYDRA_META_VST3_SDK_TAG})")

# Pinned official Steinberg VST3 SDK release (from product.json)
set(HYDRA_PINNED_VST3_SDK_TAG "${HYDRA_META_VST3_SDK_TAG}")

# Disable SDK examples & host-machine symlinking so CI/builds remain hermetically isolated
set(SMTG_ENABLE_VST3_PLUGIN_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VST3_HOSTING_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SMTG_ADD_VSTGUI ON CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VSTGUI_SUPPORT ON CACHE BOOL "" FORCE)
set(SMTG_CREATE_PLUGIN_LINK OFF CACHE BOOL "" FORCE)
set(SMTG_RUN_VST_VALIDATOR ${HYDRA_RUN_VST_VALIDATOR_POST_BUILD} CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VST3_VALIDATOR ON CACHE BOOL "" FORCE)
set(SMTG_ENABLE_TARGET_VARS_LOG OFF CACHE BOOL "" FORCE)
set(VSTGUI_STANDALONE OFF CACHE BOOL "" FORCE)
set(VSTGUI_TOOLS OFF CACHE BOOL "" FORCE)

if(HYDRA_VST3_SDK_DIR AND EXISTS "${HYDRA_VST3_SDK_DIR}/CMakeLists.txt")
  message(STATUS "Using local Steinberg VST3 SDK at: ${HYDRA_VST3_SDK_DIR}")
  set(VST3_SDK_ROOT "${HYDRA_VST3_SDK_DIR}")
else()
  include(FetchContent)
  message(STATUS "Fetching pinned official Steinberg VST3 SDK (${HYDRA_PINNED_VST3_SDK_TAG})...")
  FetchContent_Declare(
    vst3sdk
    GIT_REPOSITORY https://github.com/steinbergmedia/vst3sdk.git
    GIT_TAG        ${HYDRA_PINNED_VST3_SDK_TAG}
    GIT_SHALLOW    TRUE
  )
  FetchContent_MakeAvailable(vst3sdk)
  set(VST3_SDK_ROOT "${vst3sdk_SOURCE_DIR}")
endif()

if(NOT TARGET sdk)
  add_subdirectory("${VST3_SDK_ROOT}" "${CMAKE_BINARY_DIR}/vst3sdk" EXCLUDE_FROM_ALL)
endif()
smtg_enable_vst3_sdk()

if(WIN32 AND TARGET validator)
  # SDK 3.8.1 constructs filesystem::path from narrow UTF-8 in module_win32.cpp.
  # Match Windows' conversion to the validator's UTF-8 command line. This manifest
  # belongs to the test executable only, never to the DAW or the plugin.
  target_sources(validator PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/resources/validator.manifest")
endif()

# ---------------------------------------------------------------------------
# Keep host NaN/Inf checks valid even when the SDK requests fast FP in Release.
if(MSVC)
  add_compile_options(/fp:precise)
  if(CMAKE_CXX_COMPILER_ID STREQUAL "Clang")
    add_compile_options(/clang:-fno-fast-math)
  endif()
else()
  add_compile_options(-fno-fast-math)
endif()

# Layer 1: Canonical C++ DSP Engine (unmodified dsp/core, frozen C ABI v1.7)
# ---------------------------------------------------------------------------
add_library(hydra_vst3_dsp_core STATIC
  "${HYDRA_REPO_ROOT}/dsp/core/tape_core.cpp"
  "${HYDRA_REPO_ROOT}/dsp/core/hydra_dsp_c_api.cpp"
)
target_include_directories(hydra_vst3_dsp_core PUBLIC
  "${HYDRA_REPO_ROOT}/include"
  "${HYDRA_REPO_ROOT}/dsp/core"
)
target_compile_features(hydra_vst3_dsp_core PUBLIC cxx_std_17)
if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang" AND NOT MSVC)
  target_compile_options(hydra_vst3_dsp_core PRIVATE -ffp-contract=off)
elseif(MSVC)
  target_compile_options(hydra_vst3_dsp_core PRIVATE /fp:precise)
endif()

# ---------------------------------------------------------------------------
# Layer 2: Pure C++20 VST3 Domain Core (Parameter Contract, State Codec, RT DSP Adapter)
# ---------------------------------------------------------------------------
add_library(hydra_vst3_core STATIC
  source/HydraParameterMapping.cpp
  source/HydraStateCodec.cpp
  source/HydraDspAdapter.cpp
  source/HydraUserPresetStore.cpp
  source/HydraPreferencesStore.cpp
)
target_include_directories(hydra_vst3_core PUBLIC
  "${CMAKE_CURRENT_SOURCE_DIR}/source"
  "${HYDRA_GENERATED_METADATA_DIR}"
)
target_link_libraries(hydra_vst3_core PUBLIC hydra_vst3_dsp_core)
if(MSVC)
  target_compile_options(hydra_vst3_core PRIVATE /W4 /wd4100)
else()
  target_compile_options(hydra_vst3_core PRIVATE -Wall -Wextra -Wpedantic)
endif()

# ---------------------------------------------------------------------------
# Layer 3: Build-time GeaStack Native UI Codegen (reuses PR #75/#76 pipeline)
# ---------------------------------------------------------------------------
set(HYDRA_GENERATED_UI_DIR "${CMAKE_BINARY_DIR}/generated_ui")
set(HYDRA_GEASTACK_CPP "${HYDRA_GENERATED_UI_DIR}/hydra_geastack_entry.cpp")
set(HYDRA_GEASTACK_RUNTIME_H "${HYDRA_GENERATED_UI_DIR}/gea_runtime.h")
set(HYDRA_GEASTACK_BINDING_H "${HYDRA_GENERATED_UI_DIR}/hydra_ui_generated_binding.hpp")
set(HYDRA_GEASTACK_MANIFEST "${HYDRA_GENERATED_UI_DIR}/hydra_native_ui_manifest.json")

file(GLOB_RECURSE HYDRA_UI_TS_SOURCES CONFIGURE_DEPENDS
  "${HYDRA_REPO_ROOT}/ui/hydra/*.ts"
  "${HYDRA_REPO_ROOT}/ui/warehouse/*.ts"
)
set(HYDRA_CODEGEN_SCRIPT "${HYDRA_REPO_ROOT}/scripts/generate_hydra_native_ui.mjs")

if(HYDRA_GENERATE_GEASTACK_UI)
  find_program(NODE_EXECUTABLE NAMES node node.exe REQUIRED)
  add_custom_command(
    OUTPUT
      "${HYDRA_GEASTACK_CPP}"
      "${HYDRA_GEASTACK_RUNTIME_H}"
      "${HYDRA_GEASTACK_BINDING_H}"
      "${HYDRA_GEASTACK_MANIFEST}"
    COMMAND "${CMAKE_COMMAND}" -E make_directory "${HYDRA_GENERATED_UI_DIR}"
    COMMAND "${NODE_EXECUTABLE}" "${HYDRA_CODEGEN_SCRIPT}" --out-dir "${HYDRA_GENERATED_UI_DIR}"
    DEPENDS
      "${HYDRA_CODEGEN_SCRIPT}"
      ${HYDRA_UI_TS_SOURCES}
    WORKING_DIRECTORY "${HYDRA_REPO_ROOT}"
    COMMENT "Generating HYDRA GeaStack C++20 native UI for VST3 plugin"
    VERBATIM
  )
  set_source_files_properties(
    "${HYDRA_GEASTACK_CPP}"
    "${HYDRA_GEASTACK_RUNTIME_H}"
    "${HYDRA_GEASTACK_BINDING_H}"
    "${HYDRA_GEASTACK_MANIFEST}"
    PROPERTIES GENERATED TRUE
  )
  add_custom_target(hydra_vst3_geastack_codegen
    DEPENDS
      "${HYDRA_GEASTACK_CPP}"
      "${HYDRA_GEASTACK_RUNTIME_H}"
      "${HYDRA_GEASTACK_BINDING_H}"
      "${HYDRA_GEASTACK_MANIFEST}"
  )
else()
  foreach(_req_file "${HYDRA_GEASTACK_CPP}" "${HYDRA_GEASTACK_RUNTIME_H}" "${HYDRA_GEASTACK_BINDING_H}")
    if(NOT EXISTS "${_req_file}")
      message(FATAL_ERROR "HYDRA_GENERATE_GEASTACK_UI=OFF but missing pre-generated file: ${_req_file}")
    endif()
  endforeach()
  add_custom_target(hydra_vst3_geastack_codegen)
endif()

# ---------------------------------------------------------------------------
# Layer 4: Shared Native UI Libraries (reused directly from ui/native/)
# ---------------------------------------------------------------------------
add_library(hydra_vst3_render_common STATIC
  "${HYDRA_NATIVE_UI_DIR}/common/WarehouseRenderCommandReader.cpp"
)
target_include_directories(hydra_vst3_render_common PUBLIC
  "${HYDRA_NATIVE_UI_DIR}/common"
)

add_library(hydra_vst3_native_editor STATIC
  "${HYDRA_NATIVE_UI_DIR}/common/HydraNativeEditor.cpp"
)
target_include_directories(hydra_vst3_native_editor PUBLIC
  "${HYDRA_NATIVE_UI_DIR}/common"
)
target_include_directories(hydra_vst3_native_editor PRIVATE
  "${HYDRA_GENERATED_UI_DIR}"
)
target_link_libraries(hydra_vst3_native_editor PUBLIC hydra_vst3_render_common)
add_dependencies(hydra_vst3_native_editor hydra_vst3_geastack_codegen)
set_source_files_properties(
  "${HYDRA_NATIVE_UI_DIR}/common/HydraNativeEditor.cpp"
  PROPERTIES OBJECT_DEPENDS
    "${HYDRA_GEASTACK_CPP};${HYDRA_GEASTACK_RUNTIME_H};${HYDRA_GEASTACK_BINDING_H}"
)

if(MSVC)
  target_compile_options(hydra_vst3_native_editor PRIVATE
    /bigobj
    /wd4100 /wd4101 /wd4189 /wd4244 /wd4267 /wd4456 /wd4458
  )
  if(CMAKE_CXX_COMPILER_ID MATCHES "Clang")
    target_compile_options(hydra_vst3_native_editor PRIVATE
      -Wno-unused-parameter -Wno-unused-variable -Wno-sign-compare
      -Wno-shadow -Wno-missing-field-initializers -Wno-unused-but-set-variable
    )
  endif()
else()
  target_compile_options(hydra_vst3_native_editor PRIVATE
    -Wno-unused-parameter -Wno-unused-variable -Wno-sign-compare
    -Wno-shadow -Wno-missing-field-initializers -Wno-unused-but-set-variable
  )
  if(CMAKE_CXX_COMPILER_ID MATCHES "Clang")
    # PR #76 fix: Clang on Linux requires -fsized-deallocation for GeaStack C++20 output
    target_compile_options(hydra_vst3_native_editor PRIVATE -fsized-deallocation)
  endif()
endif()

add_library(hydra_vst3_renderer STATIC
  "${HYDRA_NATIVE_UI_DIR}/vstgui/WarehouseFontCache.cpp"
  "${HYDRA_NATIVE_UI_DIR}/vstgui/WarehouseVstguiRenderer.cpp"
)
target_include_directories(hydra_vst3_renderer PUBLIC
  "${VST3_SDK_ROOT}/vstgui4"
  "${HYDRA_NATIVE_UI_DIR}/vstgui"
)
target_link_libraries(hydra_vst3_renderer PUBLIC
  hydra_vst3_render_common
  vstgui
)
if(UNIX AND NOT APPLE)
  find_package(PkgConfig REQUIRED)
  pkg_check_modules(HYDRA_FONTCONFIG REQUIRED IMPORTED_TARGET fontconfig)
  target_link_libraries(hydra_vst3_renderer PRIVATE PkgConfig::HYDRA_FONTCONFIG dl)
elseif(WIN32)
  target_link_libraries(hydra_vst3_renderer PRIVATE gdi32 ole32)
endif()

add_library(hydra_vst3_view STATIC
  "${HYDRA_NATIVE_UI_DIR}/vstgui/HydraNativeView.cpp"
)
target_include_directories(hydra_vst3_view PUBLIC
  "${HYDRA_NATIVE_UI_DIR}/vstgui"
)
target_link_libraries(hydra_vst3_view PUBLIC
  hydra_vst3_native_editor
  hydra_vst3_renderer
)

# ---------------------------------------------------------------------------
# Layer 5: HYDRA VST3 Plugin Module (`HYDRA.vst3`)
# ---------------------------------------------------------------------------
set(HYDRA_VST3_SOURCES
  source/HydraPluginIds.h
  source/HydraProcessor.h
  source/HydraProcessor.cpp
  source/HydraController.h
  source/HydraController.cpp
  source/HydraVst3Editor.h
  source/HydraVst3Editor.cpp
  source/HydraPluginFactory.cpp
)
if(WIN32)
  list(APPEND HYDRA_VST3_SOURCES "${HYDRA_GENERATED_RC}")
endif()

smtg_add_vst3plugin(HYDRA ${HYDRA_VST3_SOURCES})

target_include_directories(HYDRA PRIVATE
  "${CMAKE_CURRENT_SOURCE_DIR}/source"
  "${HYDRA_GENERATED_METADATA_DIR}"
)
target_link_libraries(HYDRA PRIVATE
  sdk
  vstgui_support
  hydra_vst3_core
  hydra_vst3_view
)

if(WIN32)
  target_compile_definitions(HYDRA PRIVATE UNICODE _UNICODE NOMINMAX WIN32_LEAN_AND_MEAN)
  target_compile_options(HYDRA PRIVATE /W4 /wd4100)
  if(HYDRA_EMIT_SEPARATE_DEBUG_SYMBOLS)
    file(MAKE_DIRECTORY "${CMAKE_BINARY_DIR}/debug_symbols")
    target_compile_options(HYDRA PRIVATE /Zi)
    target_link_options(HYDRA PRIVATE /DEBUG "/PDB:${CMAKE_BINARY_DIR}/debug_symbols/HYDRA.pdb")
  endif()
else()
  target_compile_options(HYDRA PRIVATE -Wall -Wextra)
  if(HYDRA_EMIT_SEPARATE_DEBUG_SYMBOLS)
    target_compile_options(HYDRA PRIVATE -g)
    if(CMAKE_SYSTEM_NAME STREQUAL "Linux")
      # The SDK strips Release modules in POST_BUILD. Save DWARF immediately
      # after the real link, before any of the SDK's post-build commands.
      set_property(TARGET HYDRA PROPERTY CXX_LINKER_LAUNCHER
        "bash;${CMAKE_CURRENT_SOURCE_DIR}/../../scripts/link_linux_with_symbols.sh;${CMAKE_OBJCOPY};${CMAKE_BINARY_DIR}/debug_symbols/HYDRA.so.debug")
    endif()
  endif()
endif()

# Stage bundled OFL fonts & license notices inside HYDRA.vst3/Contents/Resources/
set(HYDRA_BUNDLE_FONT_FILES
  "${HYDRA_FONTS_SRC_DIR}/Barlow-Medium.ttf"
  "${HYDRA_FONTS_SRC_DIR}/Barlow-Bold.ttf"
  "${HYDRA_FONTS_SRC_DIR}/IBMPlexMono-Medium.ttf"
  "${HYDRA_FONTS_SRC_DIR}/IBMPlexMono-Bold.ttf"
)
set(HYDRA_BUNDLE_LICENSE_FILES
  "${HYDRA_FONTS_SRC_DIR}/OFL-Barlow.txt"
  "${HYDRA_FONTS_SRC_DIR}/OFL-IBMPlex.txt"
  "${HYDRA_NATIVE_UI_DIR}/resources/licenses/VSTGUI-LICENSE.txt"
  "${HYDRA_NATIVE_UI_DIR}/resources/licenses/VST3-SDK-MIT-LICENSE.txt"
  "${HYDRA_NATIVE_UI_DIR}/resources/licenses/GEASTACK-APACHE-2.0.txt"
)

add_custom_command(TARGET HYDRA POST_BUILD
  COMMAND "${CMAKE_COMMAND}" -E make_directory
    "$<TARGET_FILE_DIR:HYDRA>/../Resources/Fonts"
  COMMAND "${CMAKE_COMMAND}" -E make_directory
    "$<TARGET_FILE_DIR:HYDRA>/../Resources/licenses"
  COMMAND "${CMAKE_COMMAND}" -E copy_if_different
    ${HYDRA_BUNDLE_FONT_FILES}
    "$<TARGET_FILE_DIR:HYDRA>/../Resources/Fonts/"
  COMMAND "${CMAKE_COMMAND}" -E copy_if_different
    ${HYDRA_BUNDLE_LICENSE_FILES}
    "$<TARGET_FILE_DIR:HYDRA>/../Resources/licenses/"
  COMMENT "Staging bundled OFL fonts and licenses into HYDRA.vst3/Contents/Resources"
)

# ---------------------------------------------------------------------------
# Layer 6: Automated Native VST3 Verification Suites (CTest)
# ---------------------------------------------------------------------------
if(HYDRA_BUILD_VST3_TESTS)
  enable_testing()

  add_executable(HydraVst3MetadataTest
    tests/HydraVst3MetadataTest.cpp
  )
  target_link_libraries(HydraVst3MetadataTest PRIVATE hydra_vst3_core)
  target_compile_definitions(HydraVst3MetadataTest PRIVATE
    HYDRA_PRODUCT_JSON_PATH="${HYDRA_PRODUCT_JSON}"
  )
  add_test(NAME HydraVst3MetadataTest COMMAND HydraVst3MetadataTest)

  add_executable(HydraVst3CompatibilityTest
    tests/HydraVst3CompatibilityTest.cpp
  )
  target_link_libraries(HydraVst3CompatibilityTest PRIVATE hydra_vst3_core)
  target_compile_definitions(HydraVst3CompatibilityTest PRIVATE
    HYDRA_COMPAT_FIXTURES_DIR="${CMAKE_CURRENT_SOURCE_DIR}/tests/fixtures"
  )
  add_test(NAME HydraVst3CompatibilityTest COMMAND HydraVst3CompatibilityTest)

  add_executable(HydraVst3ParamContractTest
    tests/HydraVst3ParamContractTest.cpp
  )
  target_link_libraries(HydraVst3ParamContractTest PRIVATE hydra_vst3_core)
  add_test(NAME HydraVst3ParamContractTest COMMAND HydraVst3ParamContractTest)

  add_executable(HydraVst3StateCodecTest
    tests/HydraVst3StateCodecTest.cpp
  )
  target_link_libraries(HydraVst3StateCodecTest PRIVATE hydra_vst3_core)
  add_test(NAME HydraVst3StateCodecTest COMMAND HydraVst3StateCodecTest)

  add_executable(HydraVst3DspEquivalenceTest
    tests/HydraVst3DspEquivalenceTest.cpp
  )
  target_link_libraries(HydraVst3DspEquivalenceTest PRIVATE hydra_vst3_core)
  add_test(NAME HydraVst3DspEquivalenceTest COMMAND HydraVst3DspEquivalenceTest)

  add_executable(HydraVst3TempoSyncTest
    tests/HydraVst3TempoSyncTest.cpp
  )
  target_link_libraries(HydraVst3TempoSyncTest PRIVATE hydra_vst3_core)
  add_test(NAME HydraVst3TempoSyncTest COMMAND HydraVst3TempoSyncTest)

  add_executable(HydraVst3UserPresetStoreTest
    tests/HydraVst3UserPresetStoreTest.cpp
  )
  target_link_libraries(HydraVst3UserPresetStoreTest PRIVATE hydra_vst3_core)
  add_test(NAME HydraVst3UserPresetStoreTest COMMAND HydraVst3UserPresetStoreTest)

  add_executable(HydraVst3HostLifecycleTest
    tests/HydraVst3HostLifecycleTest.cpp
    source/HydraPluginFactory.cpp
    "${VST3_SDK_ROOT}/public.sdk/source/common/memorystream.cpp"
    source/HydraProcessor.cpp
    source/HydraController.cpp
    source/HydraVst3Editor.cpp
  )
  target_include_directories(HydraVst3HostLifecycleTest PRIVATE
    "${CMAKE_CURRENT_SOURCE_DIR}/source"
    "${HYDRA_GENERATED_METADATA_DIR}"
  )
  target_link_libraries(HydraVst3HostLifecycleTest PRIVATE
    vstgui_support
    sdk
    sdk_hosting
    hydra_vst3_core
    hydra_vst3_view
  )
  if(WIN32)
    target_compile_definitions(HydraVst3HostLifecycleTest PRIVATE UNICODE _UNICODE NOMINMAX WIN32_LEAN_AND_MEAN)
  endif()
  add_test(NAME HydraVst3HostLifecycleTest COMMAND HydraVst3HostLifecycleTest)
endif()
