/**
 * Warehouse Plugin Test Bench — JSON, Markdown & Self-Contained Offline HTML Report Writer
 *
 * Uses a restrained Warehouse Plugins visual identity (warm off-white canvas,
 * dark graphite panels, orange accents, compact technical typography, inline SVG
 * performance charts & audio waveform envelopes, zero external dependencies).
 */

#include "ReportWriter.h"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <sstream>

namespace warehouse::testbench {
namespace {

std::string jsonEscape(const std::string& s) {
  std::string out;
  out.reserve(s.size() + 8);
  for (unsigned char c : s) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20u) {
          char buf[8];
          std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned>(c));
          out += buf;
        } else {
          out.push_back(static_cast<char>(c));
        }
        break;
    }
  }
  return out;
}

std::string htmlEscape(const std::string& s) {
  std::string out;
  out.reserve(s.size() + 8);
  for (char c : s) {
    switch (c) {
      case '&': out += "&amp;"; break;
      case '<': out += "&lt;"; break;
      case '>': out += "&gt;"; break;
      case '"': out += "&quot;"; break;
      case '\'': out += "&#39;"; break;
      default: out.push_back(c); break;
    }
  }
  return out;
}

std::string fmtNum(double v, int prec = 2) {
  if (!std::isfinite(v)) return "0";
  std::ostringstream oss;
  oss << std::fixed << std::setprecision(prec) << v;
  return oss.str();
}

const char* badgeClass(TestStatus s) noexcept {
  switch (s) {
    case TestStatus::Pass: return "badge-pass";
    case TestStatus::Fail: return "badge-fail";
    case TestStatus::Warning: return "badge-warn";
    case TestStatus::Blocked: return "badge-blocked";
    case TestStatus::NotTested: return "badge-nottest";
  }
  return "badge-fail";
}

std::string buildPerfSvgChart(const std::vector<PerfBenchmarkRecord>& benchmarks) {
  if (benchmarks.empty()) return "";
  std::vector<const PerfBenchmarkRecord*> primary;
  for (const auto& b : benchmarks) {
    if (b.instanceCount == 1 && !b.parallel) primary.push_back(&b);
    if (primary.size() >= 14) break;
  }
  if (primary.empty()) return "";

  double maxPct = 10.0;
  for (const auto* b : primary) {
    maxPct = std::max(maxPct, b->budgetPct);
  }
  maxPct = std::ceil(maxPct / 5.0) * 5.0;

  const int rowH = 26;
  const int svgW = 860;
  const int svgH = static_cast<int>(primary.size()) * rowH + 34;
  const int labelW = 280;
  const int barMaxW = 470;

  std::ostringstream svg;
  svg << "<svg viewBox=\"0 0 " << svgW << " " << svgH
      << "\" width=\"100%\" style=\"max-width:" << svgW << "px;display:block;font-family:monospace;font-size:11px;\">";
  svg << "<rect x=\"0\" y=\"0\" width=\"" << svgW << "\" height=\"" << svgH << "\" fill=\"#1d1e1c\" rx=\"4\"/>";

  int y = 20;
  for (const auto* b : primary) {
    const double ratio = std::clamp(b->budgetPct / maxPct, 0.0, 1.0);
    const int bw = std::max(2, static_cast<int>(std::lround(ratio * barMaxW)));
    const char* barCol = (b->budgetPct > 50.0) ? "#d9534f" : (b->budgetPct > 25.0) ? "#f0a500" : "#e36414";
    std::ostringstream lbl;
    lbl << b->modeName << " (" << static_cast<int>(b->sampleRate / 1000.0) << "k/" << b->blockSize
        << (b->editorOpen ? " GUI" : "") << ")";
    svg << "<text x=\"12\" y=\"" << (y + 13) << "\" fill=\"#e8e4dc\">" << htmlEscape(lbl.str()) << "</text>";
    svg << "<rect x=\"" << labelW << "\" y=\"" << (y + 2) << "\" width=\"" << barMaxW
        << "\" height=\"14\" fill=\"#2d2f2c\" rx=\"2\"/>";
    svg << "<rect x=\"" << labelW << "\" y=\"" << (y + 2) << "\" width=\"" << bw
        << "\" height=\"14\" fill=\"" << barCol << "\" rx=\"2\"/>";
    svg << "<text x=\"" << (labelW + barMaxW + 10) << "\" y=\"" << (y + 13) << "\" fill=\"#f5efe6\">"
        << fmtNum(b->meanUs, 1) << " us (" << fmtNum(b->budgetPct, 2) << "%)</text>";
    y += rowH;
  }
  svg << "</svg>";
  return svg.str();
}

std::string buildWaveformSvg(const std::vector<float>& peaks) {
  if (peaks.empty()) return "";
  const int w = 320;
  const int h = 44;
  std::ostringstream svg;
  svg << "<svg viewBox=\"0 0 " << w << " " << h << "\" width=\"" << w << "\" height=\"" << h
      << "\" style=\"background:#1a1b19;border-radius:3px;border:1px solid #383a36;\">";
  svg << "<line x1=\"0\" y1=\"" << (h / 2) << "\" x2=\"" << w << "\" y2=\"" << (h / 2)
      << "\" stroke=\"#383a36\" stroke-width=\"1\"/>";
  const double step = static_cast<double>(w) / static_cast<double>(peaks.size());
  for (size_t i = 0; i < peaks.size(); ++i) {
    const double amp = std::clamp(static_cast<double>(peaks[i]), 0.0, 1.0);
    const double bh = std::max(1.0, amp * (h - 6));
    const double x = static_cast<double>(i) * step;
    const double y = (h - bh) * 0.5;
    svg << "<rect x=\"" << fmtNum(x, 1) << "\" y=\"" << fmtNum(y, 1) << "\" width=\""
        << fmtNum(std::max(1.2, step - 0.8), 1) << "\" height=\"" << fmtNum(bh, 1)
        << "\" fill=\"#e36414\"/>";
  }
  svg << "</svg>";
  return svg.str();
}

bool writeTextFile(const std::filesystem::path& path, const std::string& content, std::string* outError) {
  std::ofstream out(path, std::ios::binary | std::ios::trunc);
  if (!out.is_open()) {
    if (outError) *outError = "Failed to open report file: " + path.string();
    return false;
  }
  out.write(content.data(), static_cast<std::streamsize>(content.size()));
  if (!out.good()) {
    if (outError) *outError = "Failed writing report file: " + path.string();
    return false;
  }
  return true;
}

} // namespace

std::string ReportWriter::buildJson(const TestBenchReport& r) {
  std::ostringstream j;
  j << "{\n";
  j << "  \"schema\": \"warehouse.plugin.testbench.report\",\n";
  j << "  \"version\": 1,\n";
  j << "  \"overallStatus\": \"" << statusToString(r.overallStatus()) << "\",\n";
  j << "  \"counts\": {\n";
  j << "    \"pass\": " << r.countByStatus(TestStatus::Pass) << ",\n";
  j << "    \"fail\": " << r.countByStatus(TestStatus::Fail) << ",\n";
  j << "    \"warning\": " << r.countByStatus(TestStatus::Warning) << ",\n";
  j << "    \"blocked\": " << r.countByStatus(TestStatus::Blocked) << ",\n";
  j << "    \"notTested\": " << r.countByStatus(TestStatus::NotTested) << "\n";
  j << "  },\n";
  j << "  \"environment\": {\n";
  j << "    \"manufacturer\": \"" << jsonEscape(r.env.manufacturer) << "\",\n";
  j << "    \"pluginName\": \"" << jsonEscape(r.env.pluginName) << "\",\n";
  j << "    \"pluginVersion\": \"" << jsonEscape(r.env.pluginVersion) << "\",\n";
  j << "    \"pluginCategory\": \"" << jsonEscape(r.env.pluginCategory) << "\",\n";
  j << "    \"pluginPath\": \"" << jsonEscape(r.env.pluginPath) << "\",\n";
  j << "    \"platform\": \"" << jsonEscape(r.env.platform) << "\",\n";
  j << "    \"compiler\": \"" << jsonEscape(r.env.compiler) << "\",\n";
  j << "    \"sdkVersion\": \"" << jsonEscape(r.env.sdkVersion) << "\",\n";
  j << "    \"gitCommit\": \"" << jsonEscape(r.env.gitCommit) << "\",\n";
  j << "    \"runProfile\": \"" << jsonEscape(r.env.runProfile) << "\",\n";
  j << "    \"timestampUtc\": \"" << jsonEscape(r.env.timestampUtc) << "\",\n";
  j << "    \"workingDir\": \"" << jsonEscape(r.env.workingDir) << "\",\n";
  j << "    \"guiSupported\": " << (r.env.guiSupported ? "true" : "false") << ",\n";
  j << "    \"sanitizers\": {\"asan\": " << (r.env.sanitizerAsan ? "true" : "false")
    << ", \"ubsan\": " << (r.env.sanitizerUbsan ? "true" : "false")
    << ", \"tsan\": " << (r.env.sanitizerTsan ? "true" : "false") << "}\n";
  j << "  },\n";

  j << "  \"results\": [\n";
  for (size_t i = 0; i < r.results.size(); ++i) {
    const auto& t = r.results[i];
    j << "    {\n";
    j << "      \"id\": \"" << jsonEscape(t.id) << "\",\n";
    j << "      \"category\": \"" << jsonEscape(t.category) << "\",\n";
    j << "      \"title\": \"" << jsonEscape(t.title) << "\",\n";
    j << "      \"status\": \"" << statusToString(t.status) << "\",\n";
    j << "      \"durationMs\": " << fmtNum(t.durationMs, 3) << ",\n";
    j << "      \"summary\": \"" << jsonEscape(t.summary) << "\",\n";
    j << "      \"details\": [";
    for (size_t d = 0; d < t.details.size(); ++d) {
      if (d > 0) j << ", ";
      j << "\"" << jsonEscape(t.details[d]) << "\"";
    }
    j << "],\n";
    j << "      \"metrics\": {";
    size_t mc = 0;
    for (const auto& [k, v] : t.metrics) {
      if (mc++ > 0) j << ", ";
      j << "\"" << jsonEscape(k) << "\": " << fmtNum(v, 6);
    }
    j << "}\n";
    j << "    }" << (i + 1 < r.results.size() ? "," : "") << "\n";
  }
  j << "  ],\n";

  j << "  \"screenshots\": [\n";
  for (size_t i = 0; i < r.screenshots.size(); ++i) {
    const auto& s = r.screenshots[i];
    j << "    {\"id\": \"" << jsonEscape(s.id) << "\", \"filename\": \"" << jsonEscape(s.filename)
      << "\", \"title\": \"" << jsonEscape(s.title) << "\", \"width\": " << s.width
      << ", \"height\": " << s.height << ", \"status\": \"" << statusToString(s.status)
      << "\", \"nonBlank\": " << (s.nonBlank ? "true" : "false")
      << ", \"hasExpectedPalette\": " << (s.hasExpectedPalette ? "true" : "false")
      << ", \"diffFromDefaultPct\": " << fmtNum(s.diffFromDefaultPct, 3)
      << ", \"notes\": \"" << jsonEscape(s.notes) << "\"}"
      << (i + 1 < r.screenshots.size() ? "," : "") << "\n";
  }
  j << "  ],\n";

  j << "  \"benchmarks\": [\n";
  for (size_t i = 0; i < r.benchmarks.size(); ++i) {
    const auto& b = r.benchmarks[i];
    j << "    {\"modeName\": \"" << jsonEscape(b.modeName) << "\", \"sampleRate\": " << fmtNum(b.sampleRate, 1)
      << ", \"blockSize\": " << b.blockSize << ", \"editorOpen\": " << (b.editorOpen ? "true" : "false")
      << ", \"instanceCount\": " << b.instanceCount << ", \"parallel\": " << (b.parallel ? "true" : "false")
      << ", \"iterations\": " << b.iterations << ", \"meanUs\": " << fmtNum(b.meanUs, 3)
      << ", \"medianUs\": " << fmtNum(b.medianUs, 3) << ", \"p95Us\": " << fmtNum(b.p95Us, 3)
      << ", \"p99Us\": " << fmtNum(b.p99Us, 3) << ", \"p999Us\": " << fmtNum(b.p999Us, 3)
      << ", \"maxUs\": " << fmtNum(b.maxUs, 3) << ", \"deadlineUs\": " << fmtNum(b.deadlineUs, 3)
      << ", \"budgetPct\": " << fmtNum(b.budgetPct, 3)
      << ", \"offlineRealtimeFactor\": " << fmtNum(b.offlineRealtimeFactor, 2)
      << ", \"rssMb\": " << fmtNum(b.rssMb, 2) << "}"
      << (i + 1 < r.benchmarks.size() ? "," : "") << "\n";
  }
  j << "  ],\n";

  j << "  \"memorySamples\": [\n";
  for (size_t i = 0; i < r.memorySamples.size(); ++i) {
    const auto& m = r.memorySamples[i];
    j << "    {\"phase\": \"" << jsonEscape(m.phase) << "\", \"rssMb\": " << fmtNum(m.rssMb, 3)
      << ", \"deltaKb\": " << m.deltaKb << ", \"rtAllocsObserved\": " << m.rtAllocsObserved
      << ", \"measurementKind\": \"" << jsonEscape(m.measurementKind) << "\"}"
      << (i + 1 < r.memorySamples.size() ? "," : "") << "\n";
  }
  j << "  ],\n";

  j << "  \"wavArtifacts\": [\n";
  for (size_t i = 0; i < r.wavArtifacts.size(); ++i) {
    const auto& w = r.wavArtifacts[i];
    j << "    {\"id\": \"" << jsonEscape(w.id) << "\", \"filename\": \"" << jsonEscape(w.filename)
      << "\", \"title\": \"" << jsonEscape(w.title) << "\", \"sampleRate\": " << fmtNum(w.sampleRate, 1)
      << ", \"frames\": " << w.frames << ", \"peakAbs\": " << fmtNum(w.peakAbs, 6)
      << ", \"rmsDb\": " << fmtNum(w.rmsDb, 2) << "}"
      << (i + 1 < r.wavArtifacts.size() ? "," : "") << "\n";
  }
  j << "  ],\n";

  j << "  \"warnings\": [";
  for (size_t i = 0; i < r.warnings.size(); ++i) {
    if (i > 0) j << ", ";
    j << "\"" << jsonEscape(r.warnings[i]) << "\"";
  }
  j << "],\n";

  j << "  \"limitations\": [";
  for (size_t i = 0; i < r.limitations.size(); ++i) {
    if (i > 0) j << ", ";
    j << "\"" << jsonEscape(r.limitations[i]) << "\"";
  }
  j << "]\n";
  j << "}\n";
  return j.str();
}

std::string ReportWriter::buildMarkdown(const TestBenchReport& r) {
  std::ostringstream md;
  md << "# Warehouse Plugins — Plugin Test Bench Report\n\n";
  md << "**Product:** " << r.env.pluginName << " (`" << r.env.pluginVersion << "`)  \n";
  md << "**Manufacturer:** " << r.env.manufacturer << "  \n";
  md << "**Overall Status:** **" << statusToString(r.overallStatus()) << "**  \n";
  md << "**Platform / Compiler:** " << r.env.platform << " / " << r.env.compiler << "  \n";
  md << "**VST3 SDK:** `" << r.env.sdkVersion << "` | **Git Commit:** `" << r.env.gitCommit << "` | **Profile:** `"
     << r.env.runProfile << "`  \n";
  md << "**Timestamp (UTC):** `" << r.env.timestampUtc << "`\n\n";

  md << "## Summary Counts\n\n";
  md << "| PASS | FAIL | WARNING | BLOCKED | NOT TESTED |\n";
  md << "|---:|---:|---:|---:|---:|\n";
  md << "| " << r.countByStatus(TestStatus::Pass)
     << " | " << r.countByStatus(TestStatus::Fail)
     << " | " << r.countByStatus(TestStatus::Warning)
     << " | " << r.countByStatus(TestStatus::Blocked)
     << " | " << r.countByStatus(TestStatus::NotTested) << " |\n\n";

  md << "## Test Results\n\n";
  md << "| ID | Category | Test | Status | Time (ms) | Summary |\n";
  md << "|---|---|---|---|---:|---|\n";
  for (const auto& t : r.results) {
    md << "| `" << t.id << "` | " << t.category << " | " << t.title << " | **" << statusToString(t.status)
       << "** | " << fmtNum(t.durationMs, 1) << " | " << t.summary << " |\n";
  }
  md << "\n";

  if (!r.screenshots.empty()) {
    md << "## Hosted Editor Screenshots\n\n";
    md << "| File | Size | Status | Diff vs Default | Notes |\n";
    md << "|---|---|---|---:|---|\n";
    for (const auto& s : r.screenshots) {
      md << "| `screenshots/" << s.filename << "` | " << s.width << "x" << s.height << " | **"
         << statusToString(s.status) << "** | " << fmtNum(s.diffFromDefaultPct, 2) << "% | " << s.notes << " |\n";
    }
    md << "\n";
  }

  if (!r.benchmarks.empty()) {
    md << "## Performance Benchmarks\n\n";
    md << "| Mode | SR / BS | GUI | Inst | Mean (us) | Median | P95 | P99 | Max | Budget % | Offline xRT | RSS (MB) |\n";
    md << "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n";
    for (const auto& b : r.benchmarks) {
      md << "| " << b.modeName << " | " << static_cast<int>(b.sampleRate) << " / " << b.blockSize
         << " | " << (b.editorOpen ? "Open" : "Closed")
         << " | " << b.instanceCount << (b.parallel ? "p" : "")
         << " | " << fmtNum(b.meanUs, 2) << " | " << fmtNum(b.medianUs, 2)
         << " | " << fmtNum(b.p95Us, 2) << " | " << fmtNum(b.p99Us, 2)
         << " | " << fmtNum(b.maxUs, 2) << " | " << fmtNum(b.budgetPct, 2) << "%"
         << " | " << fmtNum(b.offlineRealtimeFactor, 1) << "x | " << fmtNum(b.rssMb, 1) << " |\n";
    }
    md << "\n";
  }

  if (!r.memorySamples.empty()) {
    md << "## Memory & Real-Time Safety Samples\n\n";
    md << "| Phase | RSS (MB) | Delta (KB) | RT Allocs | Method |\n";
    md << "|---|---:|---:|---:|---|\n";
    for (const auto& m : r.memorySamples) {
      md << "| " << m.phase << " | " << fmtNum(m.rssMb, 2) << " | " << m.deltaKb
         << " | " << m.rtAllocsObserved << " | " << m.measurementKind << " |\n";
    }
    md << "\n";
  }

  if (!r.warnings.empty() || !r.limitations.empty()) {
    md << "## Warnings & Unresolved Limitations\n\n";
    for (const auto& w : r.warnings) md << "- **WARNING:** " << w << "\n";
    for (const auto& l : r.limitations) md << "- **LIMITATION:** " << l << "\n";
    md << "\n";
  }

  return md.str();
}

std::string ReportWriter::buildHtml(const TestBenchReport& r) {
  std::ostringstream h;
  h << "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n";
  h << "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n";
  h << "<title>Warehouse Plugins — Plugin Test Bench | " << htmlEscape(r.env.pluginName) << "</title>\n";
  h << "<style>\n"
    << ":root{--bg:#f2eee6;--panel:#1e201d;--panel-sub:#282a26;--card:#fbf9f4;--ink:#1b1c1a;--muted:#5c5b55;"
    << "--light:#f2eee6;--accent:#e36414;--amber:#f0a500;--border:#cfc9bc;--pass:#2e7d32;--fail:#c62828;"
    << "--warn:#c97b00;--blocked:#6d4c41;--nottest:#607d8b;}\n"
    << "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);"
    << "font-family:'Segoe UI',system-ui,-apple-system,sans-serif;font-size:13px;line-height:1.45;}\n"
    << "header{background:var(--panel);color:var(--light);padding:20px 28px;border-bottom:3px solid var(--accent);}\n"
    << ".brand{font-family:monospace;font-size:11px;letter-spacing:2px;color:var(--accent);text-transform:uppercase;}\n"
    << "h1{margin:4px 0 2px;font-size:22px;font-weight:700;letter-spacing:0.4px;}\n"
    << ".sub{color:#bdb8ad;font-size:12px;}\n"
    << "main{max-width:1240px;margin:0 auto;padding:22px 24px 48px;}\n"
    << "h2{margin:26px 0 10px;font-size:14px;text-transform:uppercase;letter-spacing:1.2px;"
    << "border-bottom:2px solid var(--panel);padding-bottom:4px;}\n"
    << ".meta-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:14px;}\n"
    << ".meta-box{background:var(--panel-sub);border:1px solid #3c3e39;border-radius:4px;padding:8px 10px;}\n"
    << ".meta-k{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#9e998e;}\n"
    << ".meta-v{font-family:monospace;font-size:12px;color:var(--light);word-break:break-all;}\n"
    << ".summary-strip{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0;}\n"
    << ".kpi{background:var(--card);border:1px solid var(--border);border-radius:4px;padding:10px 16px;min-width:120px;}\n"
    << ".kpi-num{font-family:monospace;font-size:22px;font-weight:700;}\n"
    << ".kpi-lbl{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:var(--muted);}\n"
    << "table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--border);margin:8px 0 18px;}\n"
    << "th{background:var(--panel);color:var(--light);text-align:left;font-size:11px;text-transform:uppercase;"
    << "letter-spacing:0.8px;padding:8px 10px;}td{padding:7px 10px;border-top:1px solid var(--border);vertical-align:top;}\n"
    << "tr:nth-child(even) td{background:#f7f4ec;}code{font-family:monospace;font-size:11.5px;}\n"
    << ".badge{display:inline-block;padding:2px 7px;border-radius:2px;font-family:monospace;font-size:10.5px;"
    << "font-weight:700;color:#fff;letter-spacing:0.6px;}\n"
    << ".badge-pass{background:var(--pass);}.badge-fail{background:var(--fail);}.badge-warn{background:var(--warn);}"
    << ".badge-blocked{background:var(--blocked);}.badge-nottest{background:var(--nottest);}\n"
    << ".shot-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px;}\n"
    << ".shot-card{background:var(--card);border:1px solid var(--border);border-radius:4px;overflow:hidden;}\n"
    << ".shot-card img{width:100%;height:auto;display:block;background:#161614;border-bottom:1px solid var(--border);}\n"
    << ".shot-body{padding:10px 12px;}.shot-title{font-weight:700;margin-bottom:4px;}\n"
    << ".warn-box{background:#fff8eb;border-left:4px solid var(--amber);padding:10px 14px;margin:8px 0;}\n"
    << "footer{text-align:center;color:var(--muted);font-size:11px;margin-top:32px;padding-top:14px;"
    << "border-top:1px solid var(--border);}\n"
    << "</style>\n</head>\n<body>\n";

  h << "<header>\n";
  h << "<div class=\"brand\">Warehouse Plugins — Plugin Test Bench</div>\n";
  h << "<h1>" << htmlEscape(r.env.pluginName) << " — Native VST3 Validation Report</h1>\n";
  h << "<div class=\"sub\">Overall Result: <span class=\"badge " << badgeClass(r.overallStatus()) << "\">"
    << statusToString(r.overallStatus()) << "</span> &nbsp;|&nbsp; Generated " << htmlEscape(r.env.timestampUtc)
    << "</div>\n";
  h << "<div class=\"meta-grid\">\n";
  auto metaBox = [&](const char* k, const std::string& v) {
    h << "<div class=\"meta-box\"><div class=\"meta-k\">" << k << "</div><div class=\"meta-v\">"
      << htmlEscape(v) << "</div></div>\n";
  };
  metaBox("Plugin Version", r.env.pluginVersion);
  metaBox("Git Commit", r.env.gitCommit);
  metaBox("Platform", r.env.platform);
  metaBox("Compiler", r.env.compiler);
  metaBox("VST3 SDK", r.env.sdkVersion);
  metaBox("Run Profile", r.env.runProfile);
  metaBox("Binary Path", r.env.pluginPath);
  std::string sanStr = (r.env.sanitizerAsan || r.env.sanitizerUbsan || r.env.sanitizerTsan)
                           ? std::string(r.env.sanitizerAsan ? "ASan " : "") +
                                 (r.env.sanitizerUbsan ? "UBSan " : "") +
                                 (r.env.sanitizerTsan ? "TSan" : "")
                           : "Release / None";
  metaBox("Sanitizers", sanStr);
  h << "</div>\n</header>\n<main>\n";

  // KPI strip
  h << "<div class=\"summary-strip\">\n";
  auto kpi = [&](const char* lbl, int count, const char* col) {
    h << "<div class=\"kpi\"><div class=\"kpi-num\" style=\"color:" << col << "\">" << count
      << "</div><div class=\"kpi-lbl\">" << lbl << "</div></div>\n";
  };
  kpi("PASS", r.countByStatus(TestStatus::Pass), "var(--pass)");
  kpi("FAIL", r.countByStatus(TestStatus::Fail), "var(--fail)");
  kpi("WARNING", r.countByStatus(TestStatus::Warning), "var(--warn)");
  kpi("BLOCKED", r.countByStatus(TestStatus::Blocked), "var(--blocked)");
  kpi("NOT TESTED", r.countByStatus(TestStatus::NotTested), "var(--nottest)");
  h << "</div>\n";

  // Individual test results table
  h << "<h2>1. Verification Suite Results</h2>\n<table><thead><tr>"
    << "<th>ID</th><th>Category</th><th>Test Case</th><th>Status</th><th>Time</th><th>Summary</th>"
    << "</tr></thead><tbody>\n";
  for (const auto& t : r.results) {
    h << "<tr><td><code>" << htmlEscape(t.id) << "</code></td><td>" << htmlEscape(t.category) << "</td><td><strong>"
      << htmlEscape(t.title) << "</strong>";
    if (!t.details.empty()) {
      h << "<div style=\"color:var(--muted);font-size:11px;margin-top:3px;\">";
      for (size_t d = 0; d < std::min<size_t>(4, t.details.size()); ++d) {
        if (d > 0) h << "<br>";
        h << htmlEscape(t.details[d]);
      }
      h << "</div>";
    }
    h << "</td><td><span class=\"badge " << badgeClass(t.status) << "\">" << statusToString(t.status)
      << "</span></td><td><code>" << fmtNum(t.durationMs, 1) << " ms</code></td><td>" << htmlEscape(t.summary)
      << "</td></tr>\n";
  }
  h << "</tbody></table>\n";

  // Hosted Editor Screenshots
  h << "<h2>2. Hosted Native VST3 Editor Screenshots</h2>\n";
  if (r.screenshots.empty()) {
    h << "<div class=\"warn-box\">No hosted editor screenshots were captured in this run.</div>\n";
  } else {
    h << "<div class=\"shot-grid\">\n";
    for (const auto& s : r.screenshots) {
      h << "<div class=\"shot-card\">";
      if (!s.filename.empty() && s.status != TestStatus::Blocked && s.status != TestStatus::NotTested) {
        h << "<a href=\"screenshots/" << htmlEscape(s.filename) << "\"><img src=\"screenshots/"
          << htmlEscape(s.filename) << "\" alt=\"" << htmlEscape(s.title) << "\" loading=\"lazy\"></a>";
      }
      h << "<div class=\"shot-body\"><div class=\"shot-title\">" << htmlEscape(s.title)
        << " <span class=\"badge " << badgeClass(s.status) << "\">" << statusToString(s.status) << "</span></div>"
        << "<div style=\"font-size:11px;color:var(--muted);\"><code>" << htmlEscape(s.filename) << "</code> &bull; "
        << s.width << "x" << s.height << " &bull; Diff vs default: " << fmtNum(s.diffFromDefaultPct, 2) << "%</div>"
        << "<div style=\"font-size:11.5px;margin-top:4px;\">" << htmlEscape(s.notes) << "</div></div></div>\n";
    }
    h << "</div>\n";
  }

  // Performance Charts & Tables
  if (!r.benchmarks.empty()) {
    h << "<h2>3. Performance &amp; Multi-Instance Benchmarks</h2>\n";
    h << buildPerfSvgChart(r.benchmarks) << "\n";
    h << "<table><thead><tr><th>Mode</th><th>SR / BS</th><th>Editor</th><th>Inst</th><th>Mean (us)</th>"
      << "<th>Median</th><th>P95</th><th>P99</th><th>P99.9</th><th>Max</th><th>Budget %</th><th>Offline xRT</th><th>RSS</th></tr></thead><tbody>\n";
    for (const auto& b : r.benchmarks) {
      h << "<tr><td><strong>" << htmlEscape(b.modeName) << "</strong></td><td><code>"
        << static_cast<int>(b.sampleRate) << "/" << b.blockSize << "</code></td><td>"
        << (b.editorOpen ? "Open" : "Closed") << "</td><td>" << b.instanceCount << (b.parallel ? " (par)" : "")
        << "</td><td><code>" << fmtNum(b.meanUs, 2) << "</code></td><td><code>" << fmtNum(b.medianUs, 2)
        << "</code></td><td><code>" << fmtNum(b.p95Us, 2) << "</code></td><td><code>" << fmtNum(b.p99Us, 2)
        << "</code></td><td><code>" << fmtNum(b.p999Us, 2) << "</code></td><td><code>" << fmtNum(b.maxUs, 2)
        << "</code></td><td><code>" << fmtNum(b.budgetPct, 2) << "%</code></td><td><code>"
        << fmtNum(b.offlineRealtimeFactor, 1) << "x</code></td><td><code>" << fmtNum(b.rssMb, 1) << " MB</code></td></tr>\n";
    }
    h << "</tbody></table>\n";
  }

  // Memory & RT Safety
  if (!r.memorySamples.empty()) {
    h << "<h2>4. Memory &amp; Real-Time Safety Analysis</h2>\n";
    h << "<table><thead><tr><th>Lifecycle Phase</th><th>RSS (MB)</th><th>Delta (KB)</th>"
      << "<th>RT Allocs Observed</th><th>Measurement Kind</th></tr></thead><tbody>\n";
    for (const auto& m : r.memorySamples) {
      h << "<tr><td>" << htmlEscape(m.phase) << "</td><td><code>" << fmtNum(m.rssMb, 2)
        << "</code></td><td><code>" << m.deltaKb << "</code></td><td><code>" << m.rtAllocsObserved
        << "</code></td><td><code>" << htmlEscape(m.measurementKind) << "</code></td></tr>\n";
    }
    h << "</tbody></table>\n";
  }

  // Audio Waveform Previews & WAV Artifacts
  if (!r.wavArtifacts.empty()) {
    h << "<h2>5. Offline Audio Captures &amp; Impulse Responses (Unnormalized Float32 WAV)</h2>\n";
    h << "<table><thead><tr><th>Capture</th><th>Waveform Envelope</th><th>Specs</th><th>WAV Link</th></tr></thead><tbody>\n";
    for (const auto& w : r.wavArtifacts) {
      h << "<tr><td><strong>" << htmlEscape(w.title) << "</strong><br><code>" << htmlEscape(w.id)
        << "</code></td><td>" << buildWaveformSvg(w.waveformPeaks) << "</td><td><code>"
        << static_cast<int>(w.sampleRate) << " Hz &bull; " << w.frames << " frames<br>Peak: "
        << fmtNum(w.peakAbs, 4) << " &bull; RMS: " << fmtNum(w.rmsDb, 1) << " dBFS</code></td><td>"
        << "<a href=\"audio/" << htmlEscape(w.filename) << "\">audio/" << htmlEscape(w.filename) << "</a></td></tr>\n";
    }
    h << "</tbody></table>\n";
  }

  // Warnings & Limitations
  if (!r.warnings.empty() || !r.limitations.empty()) {
    h << "<h2>6. Warnings &amp; Explicit Scope Limitations</h2>\n";
    for (const auto& w : r.warnings) {
      h << "<div class=\"warn-box\"><strong>WARNING:</strong> " << htmlEscape(w) << "</div>\n";
    }
    for (const auto& l : r.limitations) {
      h << "<div class=\"warn-box\"><strong>LIMITATION:</strong> " << htmlEscape(l) << "</div>\n";
    }
  }

  h << "<footer>Warehouse Plugins — Reusable Native VST3 Plugin Test Bench (Automated Verification — Distinct From Manual Commercial DAW Sign-Off)</footer>\n";
  h << "</main>\n</body>\n</html>\n";
  return h.str();
}

bool ReportWriter::writeAll(
    const std::filesystem::path& outDir,
    const TestBenchReport& report,
    std::string* outError) {
  std::error_code ec;
  std::filesystem::create_directories(outDir, ec);
  if (ec) {
    if (outError) *outError = "Failed to create report directory: " + outDir.string();
    return false;
  }
  if (!writeTextFile(outDir / "report.json", buildJson(report), outError)) return false;
  if (!writeTextFile(outDir / "report.md", buildMarkdown(report), outError)) return false;
  if (!writeTextFile(outDir / "report.html", buildHtml(report), outError)) return false;
  return true;
}

} // namespace warehouse::testbench
