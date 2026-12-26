/**
 * Warehouse Plugin Test Bench — Performance & Memory Monitor Implementation
 */

#include "PerformanceMonitor.h"

#include <algorithm>
#include <cmath>
#include <ctime>
#include <fstream>
#include <numeric>
#include <sstream>

#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <psapi.h>
#elif defined(__linux__)
#include <unistd.h>
#endif

namespace warehouse::testbench {
namespace {

double percentileSorted(const std::vector<double>& sorted, double p) noexcept {
  if (sorted.empty()) return 0.0;
  const double pos = std::clamp(p, 0.0, 1.0) * static_cast<double>(sorted.size() - 1);
  const size_t lo = static_cast<size_t>(std::floor(pos));
  const size_t hi = std::min(sorted.size() - 1, lo + 1);
  const double frac = pos - static_cast<double>(lo);
  return sorted[lo] * (1.0 - frac) + sorted[hi] * frac;
}

} // namespace

PerfBenchmarkRecord PerformanceMonitor::summarize(
    const std::string& modeName,
    double sampleRate,
    int32_t blockSize,
    bool editorOpen,
    int32_t instanceCount,
    bool parallel,
    const std::vector<double>& blockTimesUs) {
  PerfBenchmarkRecord rec{};
  rec.modeName = modeName;
  rec.sampleRate = sampleRate;
  rec.blockSize = blockSize;
  rec.editorOpen = editorOpen;
  rec.instanceCount = instanceCount;
  rec.parallel = parallel;
  rec.iterations = static_cast<uint64_t>(blockTimesUs.size());
  rec.deadlineUs = (sampleRate > 1.0 && blockSize > 0)
                       ? (static_cast<double>(blockSize) / sampleRate) * 1e6
                       : 0.0;
  rec.rssMb = queryProcessRssMb();

  if (blockTimesUs.empty()) return rec;

  std::vector<double> sorted = blockTimesUs;
  std::sort(sorted.begin(), sorted.end());

  const double sum = std::accumulate(sorted.begin(), sorted.end(), 0.0);
  rec.meanUs = sum / static_cast<double>(sorted.size());
  rec.medianUs = percentileSorted(sorted, 0.50);
  rec.p95Us = percentileSorted(sorted, 0.95);
  rec.p99Us = percentileSorted(sorted, 0.99);
  rec.p999Us = (sorted.size() >= 1000) ? percentileSorted(sorted, 0.999) : sorted.back();
  rec.maxUs = sorted.back();

  if (rec.deadlineUs > 0.0) {
    rec.budgetPct = (rec.meanUs / rec.deadlineUs) * 100.0;
    rec.offlineRealtimeFactor = (rec.meanUs > 1e-6) ? (rec.deadlineUs / rec.meanUs) : 0.0;
  }
  return rec;
}

double PerformanceMonitor::queryProcessRssMb() noexcept {
#if defined(_WIN32)
  PROCESS_MEMORY_COUNTERS_EX pmc{};
  if (GetProcessMemoryInfo(GetCurrentProcess(), reinterpret_cast<PROCESS_MEMORY_COUNTERS*>(&pmc), sizeof(pmc))) {
    return static_cast<double>(pmc.WorkingSetSize) / (1024.0 * 1024.0);
  }
  return 0.0;
#elif defined(__linux__)
  std::ifstream in("/proc/self/status");
  std::string line;
  while (std::getline(in, line)) {
    if (line.rfind("VmRSS:", 0) == 0) {
      std::istringstream iss(line.substr(6));
      double kb = 0.0;
      if (iss >> kb) {
        return kb / 1024.0;
      }
    }
  }
  return 0.0;
#else
  return 0.0;
#endif
}

double PerformanceMonitor::queryAvailableSystemRamMb() noexcept {
#if defined(_WIN32)
  MEMORYSTATUSEX st{};
  st.dwLength = sizeof(st);
  if (GlobalMemoryStatusEx(&st)) {
    return static_cast<double>(st.ullAvailPhys) / (1024.0 * 1024.0);
  }
  return 0.0;
#elif defined(__linux__)
  std::ifstream in("/proc/meminfo");
  std::string line;
  while (std::getline(in, line)) {
    if (line.rfind("MemAvailable:", 0) == 0) {
      std::istringstream iss(line.substr(13));
      double kb = 0.0;
      if (iss >> kb) {
        return kb / 1024.0;
      }
    }
  }
  return 0.0;
#else
  return 0.0;
#endif
}

std::string PerformanceMonitor::currentUtcTimestamp() {
  std::time_t now = std::time(nullptr);
  std::tm utc{};
#if defined(_WIN32)
  gmtime_s(&utc, &now);
#else
  gmtime_r(&now, &utc);
#endif
  char buf[32]{};
  std::strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &utc);
  return std::string(buf);
}

std::string PerformanceMonitor::detectPlatformString() {
#if defined(_WIN32)
  return "Windows x64";
#elif defined(__linux__)
  return "Linux x64";
#elif defined(__APPLE__)
  return "macOS";
#else
  return "Unknown";
#endif
}

std::string PerformanceMonitor::detectCompilerString() {
  std::ostringstream oss;
#if defined(__clang__) && defined(_MSC_VER)
  oss << "clang-cl " << __clang_major__ << "." << __clang_minor__ << "." << __clang_patchlevel__;
#elif defined(__clang__)
  oss << "Clang " << __clang_major__ << "." << __clang_minor__ << "." << __clang_patchlevel__;
#elif defined(__GNUC__)
  oss << "GCC " << __GNUC__ << "." << __GNUC_MINOR__ << "." << __GNUC_PATCHLEVEL__;
#elif defined(_MSC_VER)
  oss << "MSVC " << _MSC_VER;
#else
  oss << "Unknown C++20";
#endif
  return oss.str();
}

} // namespace warehouse::testbench
