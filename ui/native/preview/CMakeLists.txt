cmake_minimum_required(VERSION 3.25)

# Apply CMAKE_MSVC_RUNTIME_LIBRARY cleanly across all targets (including VSTGUI)
if(POLICY CMP0091)
  cmake_policy(SET CMP0091 NEW)
endif()

# ============================================================================
# Windows Runtime Selection (must be set before project() for CMP0091)
# ============================================================================
option(HYDRA_MSVC_STATIC_RUNTIME
  "Link MSVC C/C++ runtime statically (/MT) on Windows for a self-contained portable ZIP" ON)
if(WIN32)
  if(HYDRA_MSVC_STATIC_RUNTIME)
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>" CACHE STRING "" FORCE)
  else()
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>DLL" CACHE STRING "" FORCE)
  endif()
endif()

project(hydra_native_vstgui VERSION 0.2.1 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin")

# ============================================================================
# Windows x64 Toolchain Guard (clang-cl + Ninja, proven in Warehouse MORSE)
# ============================================================================
if(WIN32)
  message(STATUS "[HYDRA Native UI] Windows compiler: ${CMAKE_CXX_COMPILER_ID} "
                 "${CMAKE_CXX_COMPILER_FRONTEND_VARIANT}, MSVC=${MSVC}, ptr=${CMAKE_SIZEOF_VOID_P}B, "
                 "CRT=${CMAKE_MSVC_RUNTIME_LIBRARY}")
  if(NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
    message(FATAL_ERROR
      "HYDRA Native Preview on Windows requires a 64-bit (x64) build environment.")
  endif()
  if(NOT CMAKE_CXX_COMPILER_ID STREQUAL "Clang")
    message(FATAL_ERROR
      "HYDRA Native Preview on Windows requires clang-cl (LLVM Clang with MSVC frontend) because "
      "GeaStack's generated C++20 runtime (gea_runtime.h) uses Clang/GCC intrinsics unsupported by raw cl.exe. "
      "Configure with -G Ninja -DCMAKE_C_COMPILER=clang-cl -DCMAKE_CXX_COMPILER=clang-cl "
      "or run scripts/windows/build_native_preview.ps1.")
  endif()
  add_compile_options(
    "$<$<COMPILE_LANGUAGE:CXX>:/EHsc;/bigobj;/fp:precise;/clang:-ffp-contract=off;/utf-8>"
    "$<$<COMPILE_LANGUAGE:C>:/utf-8>"
  )
  add_compile_definitions(
    NOMINMAX
    WIN32_LEAN_AND_MEAN
    _CRT_SECURE_NO_WARNINGS
    UNICODE
    _UNICODE
  )
endif()

# ============================================================================
# Build Options (strictly isolated from DSP / WASM / ESP32 / Web builds)
# ============================================================================
set(HYDRA_VSTGUI_TAG "vstgui4_15_1" CACHE STRING
    "Pinned official steinbergmedia/vstgui tag (commit 5db272256172557818b6158cf0bb2c4410bddb25, matches vst3sdk v3.8.1_build_84)")
set(HYDRA_VSTGUI_DIR "" CACHE PATH
    "Optional path to an existing local steinbergmedia/vstgui checkout (or vst3sdk/vstgui4)")
option(HYDRA_BUILD_NATIVE_PREVIEW "Build standalone desktop HydraNativePreview executable (requires vstgui_standalone)" ON)
option(HYDRA_BUILD_NATIVE_HEADLESS "Build headless/offscreen HydraNativeHeadless renderer executable" ON)
option(HYDRA_BUILD_NATIVE_TESTS "Build native VSTGUI unit, smoke, interaction, and visual parity tests" ON)
option(HYDRA_GENERATE_GEASTACK_UI "Generate GeaStack C++20 UI sources at build time via add_custom_command" ON)
set(HYDRA_GEN_UI_DIR "${CMAKE_BINARY_DIR}/generated-geastack-ui" CACHE PATH
    "Directory for GeaStack-generated HYDRA C++20 UI files (or pre-generated files when HYDRA_GENERATE_GEASTACK_UI=OFF)")

get_filename_component(HYDRA_REPO_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../.." ABSOLUTE)
get_filename_component(HYDRA_UI_NATIVE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/.." ABSOLUTE)
set(HYDRA_FONTS_SRC_DIR "${HYDRA_UI_NATIVE_DIR}/resources/fonts")

# ============================================================================
# 1. Build-Time GeaStack C++20 UI Generation (Strict, NO --dynamic-fallback)
#    No configure-time execute_process(): incremental TypeScript edits trigger
#    regeneration + recompilation during build without re-running CMake.
# ============================================================================
set(HYDRA_GEN_ENTRY_CPP "${HYDRA_GEN_UI_DIR}/hydra_geastack_entry.cpp")
set(HYDRA_GEN_BUILTINS_CPP "${HYDRA_GEN_UI_DIR}/gea_runtime_builtins.cpp")
set(HYDRA_GEN_BINDING_HPP "${HYDRA_GEN_UI_DIR}/hydra_ui_generated_binding.hpp")
set(HYDRA_GEN_STAMP "${HYDRA_GEN_UI_DIR}/.hydra_ui_gen.stamp")

if(HYDRA_GENERATE_GEASTACK_UI)
  find_program(NODE_EXECUTABLE NAMES node REQUIRED)

  file(GLOB_RECURSE HYDRA_UI_CANONICAL_TS CONFIGURE_DEPENDS
    "${HYDRA_REPO_ROOT}/ui/hydra/*.ts"
    "${HYDRA_REPO_ROOT}/ui/warehouse/*.ts"
  )
  set(HYDRA_UI_GEN_DEPENDS
    ${HYDRA_UI_CANONICAL_TS}
    "${HYDRA_REPO_ROOT}/scripts/generate_hydra_native_ui.mjs"
    "${HYDRA_REPO_ROOT}/tsconfig.geastack-hydra.json"
    "${HYDRA_REPO_ROOT}/package.json"
  )
  if(EXISTS "${HYDRA_REPO_ROOT}/node_modules/@geastack/compiler/package.json")
    list(APPEND HYDRA_UI_GEN_DEPENDS
      "${HYDRA_REPO_ROOT}/node_modules/@geastack/compiler/package.json")
  endif()

  add_custom_command(
    OUTPUT
      "${HYDRA_GEN_ENTRY_CPP}"
      "${HYDRA_GEN_BUILTINS_CPP}"
      "${HYDRA_GEN_BINDING_HPP}"
      "${HYDRA_GEN_STAMP}"
    COMMAND "${NODE_EXECUTABLE}" "${HYDRA_REPO_ROOT}/scripts/generate_hydra_native_ui.mjs"
            --out-dir "${HYDRA_GEN_UI_DIR}"
    DEPENDS ${HYDRA_UI_GEN_DEPENDS}
    WORKING_DIRECTORY "${HYDRA_REPO_ROOT}"
    COMMENT "[HYDRA Native UI] Generating GeaStack C++20 editor into ${HYDRA_GEN_UI_DIR}"
    VERBATIM
  )

  set_source_files_properties(
    "${HYDRA_GEN_ENTRY_CPP}"
    "${HYDRA_GEN_BUILTINS_CPP}"
    "${HYDRA_GEN_BINDING_HPP}"
    PROPERTIES GENERATED TRUE
  )

  add_custom_target(hydra_geastack_ui_codegen
    DEPENDS
      "${HYDRA_GEN_ENTRY_CPP}"
      "${HYDRA_GEN_BUILTINS_CPP}"
      "${HYDRA_GEN_BINDING_HPP}"
      "${HYDRA_GEN_STAMP}"
  )
else()
  if(NOT EXISTS "${HYDRA_GEN_ENTRY_CPP}" OR
     NOT EXISTS "${HYDRA_GEN_BUILTINS_CPP}" OR
     NOT EXISTS "${HYDRA_GEN_BINDING_HPP}")
    message(FATAL_ERROR
      "HYDRA_GENERATE_GEASTACK_UI=OFF but pre-generated C++20 files are missing in ${HYDRA_GEN_UI_DIR}. "
      "Run `node scripts/generate_hydra_native_ui.mjs --out-dir ${HYDRA_GEN_UI_DIR}` first.")
  endif()
endif()

# ============================================================================
# 2. Reproducible Pinned Official VSTGUI 4.15.1 Dependency (BSD 3-Clause)
# ============================================================================
set(VSTGUI_STANDALONE ${HYDRA_BUILD_NATIVE_PREVIEW} CACHE BOOL "" FORCE)
set(VSTGUI_STANDALONE_EXAMPLES OFF CACHE BOOL "" FORCE)
set(VSTGUI_TOOLS OFF CACHE BOOL "" FORCE)
set(VSTGUI_UISCRIPTING OFF CACHE BOOL "" FORCE)
set(VSTGUI_DISABLE_UNITTESTS 1 CACHE INTERNAL "" FORCE)

if(HYDRA_VSTGUI_DIR AND EXISTS "${HYDRA_VSTGUI_DIR}/vstgui/CMakeLists.txt")
  set(HYDRA_VSTGUI_ROOT "${HYDRA_VSTGUI_DIR}")
  message(STATUS "[HYDRA Native UI] Using local VSTGUI checkout: ${HYDRA_VSTGUI_ROOT}")
else()
  include(FetchContent)
  message(STATUS "[HYDRA Native UI] Fetching pinned steinbergmedia/vstgui (${HYDRA_VSTGUI_TAG})")
  FetchContent_Declare(
    vstgui
    GIT_REPOSITORY https://github.com/steinbergmedia/vstgui.git
    GIT_TAG "${HYDRA_VSTGUI_TAG}"
    GIT_SHALLOW TRUE
  )
  FetchContent_MakeAvailable(vstgui)
  set(HYDRA_VSTGUI_ROOT "${vstgui_SOURCE_DIR}")
endif()

if(NOT TARGET vstgui)
  add_subdirectory("${HYDRA_VSTGUI_ROOT}/vstgui" "${CMAKE_BINARY_DIR}/vstgui" EXCLUDE_FROM_ALL)
endif()

# Helper to copy bundled OFL fonts next to any built executable under Resources/Fonts
function(hydra_copy_bundled_fonts target_name)
  if(EXISTS "${HYDRA_FONTS_SRC_DIR}")
    # Console tools and tests share bin/. Only the standalone app has its own directory.
    if(NOT "${target_name}" STREQUAL "HydraNativePreview")
      if(NOT TARGET hydra_shared_fonts)
        set(font_dest "${CMAKE_RUNTIME_OUTPUT_DIRECTORY}")
        if(CMAKE_CONFIGURATION_TYPES)
          string(APPEND font_dest "/$<CONFIG>")
        endif()
        add_custom_target(hydra_shared_fonts
          COMMAND ${CMAKE_COMMAND} -E copy_directory
            "${HYDRA_FONTS_SRC_DIR}" "${font_dest}/Resources/Fonts"
          COMMENT "Staging shared HYDRA fonts once for console tools and tests"
          VERBATIM
        )
      endif()
      add_dependencies(${target_name} hydra_shared_fonts)
      return()
    endif()
    add_custom_command(TARGET ${target_name} POST_BUILD
      COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_FILE_DIR:${target_name}>/Resources/Fonts"
      COMMAND ${CMAKE_COMMAND} -E copy_directory
        "${HYDRA_FONTS_SRC_DIR}"
        "$<TARGET_FILE_DIR:${target_name}>/Resources/Fonts"
      COMMENT "Staging bundled OFL fonts (Barlow + IBM Plex Mono) for ${target_name}"
    )
  endif()
endfunction()

# ============================================================================
# 3. Core Reusable Native UI Libraries (Strict Architectural Separation)
# ============================================================================

# 3A. Generic Warehouse Render Command Reader (zero HYDRA / GeaStack / VSTGUI deps)
add_library(warehouse_render_common STATIC
  "${HYDRA_UI_NATIVE_DIR}/common/WarehouseRenderCommandReader.cpp"
)
target_include_directories(warehouse_render_common PUBLIC
  "${HYDRA_UI_NATIVE_DIR}/common"
)

# 3B. Handwritten HYDRA GeaStack Editor Adapter (isolates generated C++20 symbols)
set(HYDRA_NATIVE_EDITOR_CPP "${HYDRA_UI_NATIVE_DIR}/common/HydraNativeEditor.cpp")
if(HYDRA_GENERATE_GEASTACK_UI)
  # HydraNativeEditor.cpp #includes hydra_geastack_entry.cpp and hydra_ui_generated_binding.hpp;
  # explicit OBJECT_DEPENDS guarantees recompilation whenever codegen regenerates those files.
  set_source_files_properties("${HYDRA_NATIVE_EDITOR_CPP}" PROPERTIES
    OBJECT_DEPENDS "${HYDRA_GEN_ENTRY_CPP};${HYDRA_GEN_BINDING_HPP}"
  )
endif()

add_library(hydra_native_editor STATIC
  "${HYDRA_NATIVE_EDITOR_CPP}"
  "${HYDRA_GEN_BUILTINS_CPP}"
)
if(TARGET hydra_geastack_ui_codegen)
  add_dependencies(hydra_native_editor hydra_geastack_ui_codegen)
endif()
target_include_directories(hydra_native_editor
  PUBLIC
    "${HYDRA_UI_NATIVE_DIR}/common"
  PRIVATE
    "${HYDRA_GEN_UI_DIR}"
)
target_compile_definitions(hydra_native_editor PRIVATE
  GEA_CPP_SHARED_RUNTIME_BUILTINS
  GEA_RUNTIME_COMPACT_ALLOCATION=1
)
target_link_libraries(hydra_native_editor PUBLIC warehouse_render_common)
# GeaStack uses the sized aligned operator delete overload from <new>.
if(CMAKE_SYSTEM_NAME STREQUAL "Linux" AND CMAKE_CXX_COMPILER_ID STREQUAL "Clang")
  target_compile_options(hydra_native_editor PRIVATE -fsized-deallocation)
endif()
if(UNIX AND NOT APPLE)
  target_link_libraries(hydra_native_editor PUBLIC pthread)
endif()
if(MSVC)
  target_compile_options(hydra_native_editor PRIVATE
    $<$<NOT:$<CONFIG:Debug>>:/O2>
    /fp:precise
    /W3
    /wd4100 /wd4189 /wd4244 /wd4267 /wd4996
    /clang:-Wno-unused-parameter
    /clang:-Wno-unused-variable
    /clang:-Wno-sign-compare
  )
else()
  target_compile_options(hydra_native_editor PRIVATE
    $<$<NOT:$<CONFIG:Debug>>:-O2>
    -fno-fast-math
    -Wno-unused-parameter
    -Wno-unused-variable
    -Wno-sign-compare
  )
endif()

# 3C. Generic Warehouse VSTGUI Renderer + Font Cache (zero HYDRA / GeaStack deps)
add_library(warehouse_vstgui_renderer STATIC
  "${HYDRA_UI_NATIVE_DIR}/vstgui/WarehouseFontCache.cpp"
  "${HYDRA_UI_NATIVE_DIR}/vstgui/WarehouseVstguiRenderer.cpp"
)
target_include_directories(warehouse_vstgui_renderer PUBLIC
  "${HYDRA_UI_NATIVE_DIR}/vstgui"
  "${HYDRA_VSTGUI_ROOT}"
)
target_link_libraries(warehouse_vstgui_renderer PUBLIC
  warehouse_render_common
  vstgui
)
if(UNIX AND NOT APPLE)
  find_package(PkgConfig REQUIRED)
  pkg_check_modules(HYDRA_FONTCONFIG REQUIRED fontconfig)
  target_include_directories(warehouse_vstgui_renderer PRIVATE ${HYDRA_FONTCONFIG_INCLUDE_DIRS})
  target_link_libraries(warehouse_vstgui_renderer PUBLIC ${HYDRA_FONTCONFIG_LIBRARIES})
endif()

# 3D. HYDRA VSTGUI View Binding (HydraNativeEditor + WarehouseVstguiRenderer)
add_library(hydra_vstgui_view STATIC
  "${HYDRA_UI_NATIVE_DIR}/vstgui/HydraNativeView.cpp"
)
target_include_directories(hydra_vstgui_view PUBLIC
  "${HYDRA_UI_NATIVE_DIR}/vstgui"
  "${HYDRA_VSTGUI_ROOT}"
)
target_link_libraries(hydra_vstgui_view PUBLIC
  hydra_native_editor
  warehouse_vstgui_renderer
)

# ============================================================================
# 4. Standalone Native Desktop Preview Application (HydraNativePreview)
# ============================================================================
if(HYDRA_BUILD_NATIVE_PREVIEW)
  list(APPEND CMAKE_MODULE_PATH "${HYDRA_VSTGUI_ROOT}/vstgui/standalone/cmake/modules")
  include(vstgui_add_executable)

  set(HYDRA_PREVIEW_SOURCES
    "${CMAKE_CURRENT_SOURCE_DIR}/NativePreviewMain.cpp"
    "${CMAKE_CURRENT_SOURCE_DIR}/NativePreviewHost.cpp"
  )
  vstgui_add_executable(HydraNativePreview "${HYDRA_PREVIEW_SOURCES}")
  target_link_libraries(HydraNativePreview PRIVATE hydra_vstgui_view)

  if(WIN32)
    vstgui_set_target_rcfile(HydraNativePreview "${CMAKE_CURRENT_SOURCE_DIR}/HydraNativePreview.rc")
    target_sources(HydraNativePreview PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}/HydraNativePreview.manifest")
    target_link_libraries(HydraNativePreview PRIVATE user32 gdi32 shell32)
  elseif(UNIX AND NOT APPLE)
    pkg_check_modules(HYDRA_CAIRO REQUIRED cairo)
    target_include_directories(HydraNativePreview PRIVATE ${HYDRA_CAIRO_INCLUDE_DIRS})
    target_link_libraries(HydraNativePreview PRIVATE ${HYDRA_CAIRO_LIBRARIES})
  endif()
  hydra_copy_bundled_fonts(HydraNativePreview)
endif()

# ============================================================================
# 5. Headless / Offscreen Native VSTGUI Renderer (HydraNativeHeadless)
# ============================================================================
if(HYDRA_BUILD_NATIVE_HEADLESS)
  add_executable(HydraNativeHeadless
    "${CMAKE_CURRENT_SOURCE_DIR}/NativeHeadlessRendererMain.cpp"
  )
  target_link_libraries(HydraNativeHeadless PRIVATE
    hydra_native_editor
    warehouse_vstgui_renderer
  )
  if(WIN32)
    target_link_libraries(HydraNativeHeadless PRIVATE user32 gdi32)
  endif()
  hydra_copy_bundled_fonts(HydraNativeHeadless)
endif()

# ============================================================================
# 6. Native Unit, Smoke, Interaction, and Visual Parity Tests
# ============================================================================
if(HYDRA_BUILD_NATIVE_TESTS)
  enable_testing()

  add_executable(NativeEditorLifecycleTest
    "${HYDRA_UI_NATIVE_DIR}/tests/NativeEditorLifecycleTest.cpp"
  )
  target_link_libraries(NativeEditorLifecycleTest PRIVATE hydra_native_editor)
  add_test(NAME NativeEditorLifecycleTest COMMAND NativeEditorLifecycleTest)

  add_executable(NativeRendererCommandTest
    "${HYDRA_UI_NATIVE_DIR}/tests/NativeRendererCommandTest.cpp"
  )
  target_link_libraries(NativeRendererCommandTest PRIVATE warehouse_vstgui_renderer)
  hydra_copy_bundled_fonts(NativeRendererCommandTest)
  add_test(NAME NativeRendererCommandTest COMMAND NativeRendererCommandTest)

  add_executable(NativeRenderingSmokeTest
    "${HYDRA_UI_NATIVE_DIR}/tests/NativeRenderingSmokeTest.cpp"
  )
  target_link_libraries(NativeRenderingSmokeTest PRIVATE hydra_vstgui_view)
  hydra_copy_bundled_fonts(NativeRenderingSmokeTest)
  add_test(NAME NativeRenderingSmokeTest COMMAND NativeRenderingSmokeTest)

  add_executable(NativeVisualParityTest
    "${HYDRA_UI_NATIVE_DIR}/tests/NativeVisualParityTest.cpp"
  )
  target_link_libraries(NativeVisualParityTest PRIVATE hydra_vstgui_view)
  hydra_copy_bundled_fonts(NativeVisualParityTest)
  add_test(NAME NativeVisualParityTest COMMAND NativeVisualParityTest)

  add_executable(NativeViewInteractionTest
    "${HYDRA_UI_NATIVE_DIR}/tests/NativeViewInteractionTest.cpp"
  )
  target_link_libraries(NativeViewInteractionTest PRIVATE hydra_vstgui_view)
  hydra_copy_bundled_fonts(NativeViewInteractionTest)
  add_test(NAME NativeViewInteractionTest COMMAND NativeViewInteractionTest)
endif()
