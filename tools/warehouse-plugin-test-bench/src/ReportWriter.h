/**
 * Warehouse Plugin Test Bench — JSON, Markdown & Self-Contained Offline HTML Report Writer
 */

#ifndef WAREHOUSE_TEST_BENCH_REPORT_WRITER_H
#define WAREHOUSE_TEST_BENCH_REPORT_WRITER_H

#include "TestBenchTypes.h"

#include <filesystem>
#include <string>

namespace warehouse::testbench {

class ReportWriter {
 public:
  /** Writes report.json, report.md, and report.html inside outDir. */
  static bool writeAll(
      const std::filesystem::path& outDir,
      const TestBenchReport& report,
      std::string* outError = nullptr);

  static std::string buildJson(const TestBenchReport& report);
  static std::string buildMarkdown(const TestBenchReport& report);
  static std::string buildHtml(const TestBenchReport& report);
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_REPORT_WRITER_H */
