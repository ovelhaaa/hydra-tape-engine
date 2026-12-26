cmake_minimum_required(VERSION 3.22)

if(POLICY CMP0091)
  cmake_policy(SET CMP0091 NEW)
endif()

option(WAREHOUSE_MSVC_STATIC_RUNTIME "Link static MSVC CRT (/MT) on Windows" ON)
if(WIN32 AND WAREHOUSE_MSVC_STATIC_RUNTIME)
  set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
  set(SMTG_USE_STATIC_CRT ON CACHE BOOL "Use static CRT in Steinberg VST3 SDK" FORCE)
endif()

project(WarehousePluginTestBench VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(WAREHOUSE_VST3_SDK_DIR "" CACHE PATH "Path to local Steinberg VST3 SDK checkout (pinned v3.8.1_build_84)")
set(WAREHOUSE_PINNED_VST3_SDK_TAG "v3.8.1_build_84")
set(WAREHOUSE_TEST_BENCH_SANITIZER "OFF" CACHE STRING "Optional sanitizer mode: OFF | ASAN_UBSAN | TSAN")
option(WAREHOUSE_TEST_BENCH_BUILD_TESTS "Build pure-C++20 Test Bench core self-tests" ON)

# Preserve exact IEEE NaN/Inf detection even in Release builds
if(MSVC)
  add_compile_options(/fp:precise)
  if(CMAKE_CXX_COMPILER_ID STREQUAL "Clang")
    add_compile_options(/clang:-fno-fast-math)
  endif()
else()
  add_compile_options(-fno-fast-math)
endif()

# ---------------------------------------------------------------------------
# Layer 1: Pure C++20 Reusable Core + HYDRA Profile (zero SDK dependency)
# ---------------------------------------------------------------------------
add_library(warehouse_test_bench_core STATIC
  src/TestBenchTypes.h
  src/PluginProfile.h
  src/PngWriter.h
  src/PngWriter.cpp
  src/WavWriter.h
  src/WavWriter.cpp
  src/PerformanceMonitor.h
  src/PerformanceMonitor.cpp
  src/ReportWriter.h
  src/ReportWriter.cpp
  profiles/hydra/HydraProfile.h
  profiles/hydra/HydraProfile.cpp
)
target_include_directories(warehouse_test_bench_core PUBLIC
  "${CMAKE_CURRENT_SOURCE_DIR}/src"
  "${CMAKE_CURRENT_SOURCE_DIR}/profiles"
)
set(WAREHOUSE_HYDRA_PRODUCT_JSON "${CMAKE_CURRENT_SOURCE_DIR}/../../plugins/vst3/product.json")
if(EXISTS "${WAREHOUSE_HYDRA_PRODUCT_JSON}")
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${WAREHOUSE_HYDRA_PRODUCT_JSON}")
  file(READ "${WAREHOUSE_HYDRA_PRODUCT_JSON}" _hydra_meta_json)
  string(JSON HYDRA_BENCH_PRODUCT_NAME GET "${_hydra_meta_json}" productName)
  string(JSON HYDRA_BENCH_PRODUCT_FULL_NAME GET "${_hydra_meta_json}" productFullName)
  string(JSON HYDRA_BENCH_VENDOR GET "${_hydra_meta_json}" vendor)
  string(JSON HYDRA_BENCH_VERSION GET "${_hydra_meta_json}" productVersion)
  string(JSON HYDRA_BENCH_SUBCATEGORIES GET "${_hydra_meta_json}" vst3SubCategories)
  string(JSON HYDRA_BENCH_SDK_TAG GET "${_hydra_meta_json}" vst3SdkTag)
  set(WAREHOUSE_PINNED_VST3_SDK_TAG "${HYDRA_BENCH_SDK_TAG}")
  target_compile_definitions(warehouse_test_bench_core PUBLIC
    HYDRA_PRODUCT_NAME="${HYDRA_BENCH_PRODUCT_NAME}"
    HYDRA_PRODUCT_FULL_NAME="${HYDRA_BENCH_PRODUCT_FULL_NAME}"
    HYDRA_PRODUCT_VENDOR="${HYDRA_BENCH_VENDOR}"
    HYDRA_PRODUCT_VERSION="${HYDRA_BENCH_VERSION}"
    HYDRA_PRODUCT_SUBCATEGORIES="${HYDRA_BENCH_SUBCATEGORIES}"
  )
endif()

if(MSVC)
  target_compile_options(warehouse_test_bench_core PRIVATE /W4 /wd4100)
else()
  target_compile_options(warehouse_test_bench_core PRIVATE -Wall -Wextra -Wpedantic)
endif()
if(WIN32)
  target_link_libraries(warehouse_test_bench_core PRIVATE psapi)
endif()

# ---------------------------------------------------------------------------
# Layer 2: Steinberg VST3 SDK (Hosting Support Only — No Plugin Source Coupling)
# ---------------------------------------------------------------------------
set(SMTG_ENABLE_VST3_PLUGIN_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VST3_HOSTING_EXAMPLES OFF CACHE BOOL "" FORCE)
set(SMTG_ADD_VSTGUI OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VSTGUI_SUPPORT OFF CACHE BOOL "" FORCE)
set(SMTG_CREATE_PLUGIN_LINK OFF CACHE BOOL "" FORCE)
set(SMTG_RUN_VST_VALIDATOR OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_VST3_VALIDATOR OFF CACHE BOOL "" FORCE)
set(SMTG_ENABLE_TARGET_VARS_LOG OFF CACHE BOOL "" FORCE)

if(WAREHOUSE_VST3_SDK_DIR AND EXISTS "${WAREHOUSE_VST3_SDK_DIR}/CMakeLists.txt")
  message(STATUS "Warehouse Test Bench using local VST3 SDK: ${WAREHOUSE_VST3_SDK_DIR}")
  set(VST3_SDK_ROOT "${WAREHOUSE_VST3_SDK_DIR}")
else()
  include(FetchContent)
  message(STATUS "Warehouse Test Bench fetching pinned VST3 SDK (${WAREHOUSE_PINNED_VST3_SDK_TAG})...")
  FetchContent_Declare(
    vst3sdk
    GIT_REPOSITORY https://github.com/steinbergmedia/vst3sdk.git
    GIT_TAG        ${WAREHOUSE_PINNED_VST3_SDK_TAG}
    GIT_SHALLOW    TRUE
  )
  FetchContent_MakeAvailable(vst3sdk)
  set(VST3_SDK_ROOT "${vst3sdk_SOURCE_DIR}")
endif()

if(NOT TARGET sdk_hosting)
  add_subdirectory("${VST3_SDK_ROOT}" "${CMAKE_BINARY_DIR}/vst3sdk" EXCLUDE_FROM_ALL)
endif()

# ---------------------------------------------------------------------------
# Layer 3: Native VST3 Binary Test Bench Executable
# ---------------------------------------------------------------------------
set(TEST_BENCH_HOST_SOURCES
  "${VST3_SDK_ROOT}/public.sdk/source/common/memorystream.cpp"
  src/HostApplication.h
  src/HostApplication.cpp
  src/ComponentHandler.h
  src/ComponentHandler.cpp
  src/PluginModuleLoader.h
  src/PluginModuleLoader.cpp
  src/PluginInstance.h
  src/PluginInstance.cpp
  src/PluginEditorHost.h
  src/PluginEditorHost.cpp
  src/AudioTestRunner.h
  src/AudioTestRunner.cpp
  src/AutomationRunner.h
  src/AutomationRunner.cpp
  src/StateTestRunner.h
  src/StateTestRunner.cpp
  src/main.cpp
)

if(WIN32)
  list(APPEND TEST_BENCH_HOST_SOURCES resources/testbench.manifest
    "${VST3_SDK_ROOT}/public.sdk/source/vst/hosting/module_win32.cpp")
elseif(UNIX AND NOT APPLE)
  list(APPEND TEST_BENCH_HOST_SOURCES "${VST3_SDK_ROOT}/public.sdk/source/vst/hosting/module_linux.cpp")
endif()

add_executable(warehouse-plugin-test-bench ${TEST_BENCH_HOST_SOURCES})

target_link_libraries(warehouse-plugin-test-bench PRIVATE
  warehouse_test_bench_core
  sdk_hosting
  sdk_common
  pluginterfaces
  base
)

if(WIN32)
  target_compile_definitions(warehouse-plugin-test-bench PRIVATE UNICODE _UNICODE NOMINMAX WIN32_LEAN_AND_MEAN)
  target_link_libraries(warehouse-plugin-test-bench PRIVATE user32 gdi32 ole32 psapi shell32 shlwapi uuid)
  target_compile_options(warehouse-plugin-test-bench PRIVATE /W4 /wd4100)
elseif(UNIX AND NOT APPLE)
  find_package(X11 REQUIRED)
  find_package(Threads REQUIRED)
  target_include_directories(warehouse-plugin-test-bench PRIVATE ${X11_INCLUDE_DIR})
  target_link_libraries(warehouse-plugin-test-bench PRIVATE ${X11_LIBRARIES} Threads::Threads dl)
  target_compile_options(warehouse-plugin-test-bench PRIVATE -Wall -Wextra)
endif()

# Optional Sanitizers (Linux/Clang/GCC)
if(NOT MSVC AND WAREHOUSE_TEST_BENCH_SANITIZER STREQUAL "ASAN_UBSAN")
  message(STATUS "Enabling AddressSanitizer + UndefinedBehaviorSanitizer on warehouse-plugin-test-bench")
  target_compile_options(warehouse-plugin-test-bench PRIVATE -fsanitize=address,undefined -fno-omit-frame-pointer)
  target_link_options(warehouse-plugin-test-bench PRIVATE -fsanitize=address,undefined)
  target_compile_definitions(warehouse-plugin-test-bench PRIVATE WAREHOUSE_ASAN_ENABLED=1 WAREHOUSE_UBSAN_ENABLED=1)
elseif(NOT MSVC AND WAREHOUSE_TEST_BENCH_SANITIZER STREQUAL "TSAN")
  message(STATUS "Enabling ThreadSanitizer on warehouse-plugin-test-bench")
  target_compile_options(warehouse-plugin-test-bench PRIVATE -fsanitize=thread -fno-omit-frame-pointer)
  target_link_options(warehouse-plugin-test-bench PRIVATE -fsanitize=thread)
  target_compile_definitions(warehouse-plugin-test-bench PRIVATE WAREHOUSE_TSAN_ENABLED=1)
endif()

# ---------------------------------------------------------------------------
# Layer 4: Pure C++20 Self-Tests (CTest)
# ---------------------------------------------------------------------------
if(WAREHOUSE_TEST_BENCH_BUILD_TESTS)
  enable_testing()
  add_executable(TestBenchCoreSelfTest tests/TestBenchCoreSelfTest.cpp)
  target_link_libraries(TestBenchCoreSelfTest PRIVATE warehouse_test_bench_core)
  add_test(NAME TestBenchCoreSelfTest COMMAND TestBenchCoreSelfTest)
endif()
