/**
 * Warehouse UI — Cross-Platform VSTGUI Runtime & Unicode Path Helpers
 */

#ifndef WAREHOUSE_VSTGUI_PLATFORM_H
#define WAREHOUSE_VSTGUI_PLATFORM_H

#include "vstgui/lib/vstguiinit.h"

#include <cstdlib>
#include <filesystem>
#include <string>
#include <vector>

#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <objbase.h>
#include <stdexcept>
#elif defined(__linux__) || defined(__APPLE__)
#include <dlfcn.h>
#if defined(__linux__)
#include <limits.h>
#include <unistd.h>
#endif
#endif

namespace warehouse::vstgui_backend {

#if defined(_WIN32)
inline thread_local bool releaseVstguiCom = false;
#endif

inline void initVstguiRuntime() {
#if defined(_WIN32)
  // Console renderers have no standalone event loop to initialize COM for WIC.
  const HRESULT hr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  if (FAILED(hr) && hr != RPC_E_CHANGED_MODE) {
    throw std::runtime_error("Could not initialize COM for VSTGUI offscreen rendering");
  }
  releaseVstguiCom = SUCCEEDED(hr);
  VSTGUI::init(GetModuleHandleW(nullptr));
#else
  VSTGUI::init(nullptr);
#endif
}

inline void exitVstguiRuntime() {
  VSTGUI::exit();
#if defined(_WIN32)
  if (releaseVstguiCom) {
    CoUninitialize();
    releaseVstguiCom = false;
  }
#endif
}

inline std::filesystem::path utf8ToPath(const std::string& utf8) {
  if (utf8.empty()) return {};
#if defined(_WIN32)
  const int wlen = MultiByteToWideChar(
      CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), nullptr, 0);
  if (wlen <= 0) return std::filesystem::path(utf8);
  std::wstring wide(static_cast<size_t>(wlen), L'\0');
  MultiByteToWideChar(
      CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), wide.data(), wlen);
  return std::filesystem::path(std::move(wide));
#else
  return std::filesystem::path(utf8);
#endif
}

inline std::string pathToUtf8(const std::filesystem::path& p) {
  if (p.empty()) return {};
#if defined(_WIN32)
  const std::wstring& wide = p.native();
  if (wide.empty()) return {};
  const int u8len = WideCharToMultiByte(
      CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()), nullptr, 0, nullptr, nullptr);
  if (u8len <= 0) return p.string();
  std::string utf8(static_cast<size_t>(u8len), '\0');
  WideCharToMultiByte(
      CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()), utf8.data(), u8len, nullptr, nullptr);
  return utf8;
#else
  return p.string();
#endif
}

inline std::filesystem::path currentExecutablePath(const char* argv0 = nullptr) {
#if defined(_WIN32)
  std::vector<wchar_t> buf(1024, L'\0');
  for (;;) {
    const DWORD len = GetModuleFileNameW(nullptr, buf.data(), static_cast<DWORD>(buf.size()));
    if (len == 0) break;
    if (len < buf.size() - 1) {
      return std::filesystem::path(std::wstring(buf.data(), len));
    }
    if (buf.size() >= 32768) break;
    buf.resize(buf.size() * 2, L'\0');
  }
#elif defined(__linux__)
  std::vector<char> buf(4096, '\0');
  const ssize_t len = ::readlink("/proc/self/exe", buf.data(), buf.size() - 1);
  if (len > 0) {
    return std::filesystem::path(std::string(buf.data(), static_cast<size_t>(len)));
  }
#endif
  if (argv0 && argv0[0] != '\0') {
    std::error_code ec;
    const auto p = std::filesystem::absolute(utf8ToPath(argv0), ec);
    if (!ec && !p.empty()) return p;
  }
  return {};
}

inline std::filesystem::path currentExecutableDir(const char* argv0 = nullptr) {
  const auto exe = currentExecutablePath(argv0);
  if (!exe.empty()) return exe.parent_path();
  std::error_code ec;
  return std::filesystem::current_path(ec);
}

inline std::filesystem::path currentModulePath(const void* symbolInModule) {
  if (!symbolInModule) return {};
#if defined(_WIN32)
  HMODULE hModule = nullptr;
  if (!GetModuleHandleExW(
          GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
          reinterpret_cast<LPCWSTR>(symbolInModule),
          &hModule) ||
      !hModule) {
    return {};
  }
  std::vector<wchar_t> buf(1024, L'\0');
  for (;;) {
    const DWORD len = GetModuleFileNameW(hModule, buf.data(), static_cast<DWORD>(buf.size()));
    if (len == 0) break;
    if (len < buf.size() - 1) {
      return std::filesystem::path(std::wstring(buf.data(), len));
    }
    if (buf.size() >= 32768) break;
    buf.resize(buf.size() * 2, L'\0');
  }
  return {};
#elif defined(__linux__) || defined(__APPLE__)
  Dl_info info{};
  if (::dladdr(symbolInModule, &info) != 0 && info.dli_fname && info.dli_fname[0] != '\0') {
    std::error_code ec;
    const auto p = std::filesystem::absolute(std::filesystem::path(info.dli_fname), ec);
    return ec ? std::filesystem::path(info.dli_fname) : p;
  }
  return {};
#else
  return {};
#endif
}

inline std::filesystem::path currentModuleDir(const void* symbolInModule) {
  const auto mod = currentModulePath(symbolInModule);
  if (!mod.empty()) return mod.parent_path();
  return {};
}

inline std::string findBundledFontDirectory(const char* argv0 = nullptr) {
  std::error_code ec;
  const auto exeDir = currentExecutableDir(argv0);
  const auto cwd = std::filesystem::current_path(ec);

  const std::filesystem::path candidates[] = {
      exeDir / "Resources" / "Fonts",
      exeDir / ".." / "Resources" / "Fonts",
      exeDir / ".." / ".." / "Resources" / "Fonts",
      exeDir / ".." / "ui" / "native" / "resources" / "fonts",
      cwd / "Resources" / "Fonts",
      cwd / "ui" / "native" / "resources" / "fonts",
  };

  for (const auto& candidate : candidates) {
    if (candidate.empty()) continue;
    if (std::filesystem::exists(candidate, ec) && std::filesystem::is_directory(candidate, ec)) {
      const auto canon = std::filesystem::weakly_canonical(candidate, ec);
      return pathToUtf8(ec ? candidate : canon);
    }
  }
  return {};
}

inline std::string findBundledFontDirectoryForModule(const void* symbolInModule) {
  std::error_code ec;
  const auto modDir = currentModuleDir(symbolInModule);
  if (!modDir.empty()) {
    const std::filesystem::path moduleCandidates[] = {
        // Standard VST3 bundle layout:
        // HYDRA.vst3/Contents/{x86_64-win|x86_64-linux}/HYDRA.{vst3|so} -> ../Resources/Fonts
        modDir / ".." / "Resources" / "Fonts",
        modDir / "Resources" / "Fonts",
        modDir / ".." / ".." / "Resources" / "Fonts",
    };
    for (const auto& candidate : moduleCandidates) {
      if (candidate.empty()) continue;
      if (std::filesystem::exists(candidate, ec) && std::filesystem::is_directory(candidate, ec)) {
        const auto canon = std::filesystem::weakly_canonical(candidate, ec);
        return pathToUtf8(ec ? candidate : canon);
      }
    }
  }
  return findBundledFontDirectory(nullptr);
}

} // namespace warehouse::vstgui_backend

#endif /* WAREHOUSE_VSTGUI_PLATFORM_H */
