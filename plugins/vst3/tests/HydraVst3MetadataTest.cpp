/**
 * HYDRA VST3 — Centralized Product Metadata, Version & Identity Consistency Test
 *
 * Verifies that compiled C++ plugin metadata, immutable VST3 FUIDs, state/preset
 * format versions, parameter report metadata, and plugins/vst3/product.json stay
 * 100% synchronized with zero drift, using structured JSON parsing and exact
 * numeric comparisons (never fragile substring/prefix matches).
 */

#include "HydraParameterMapping.h"
#include "HydraPluginIds.h"
#include "HydraStateCodec.h"

#include <cctype>
#include <charconv>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

using namespace hydra::vst3;

namespace {

int g_failures = 0;

void check(bool cond, const std::string& msg) {
  if (!cond) {
    std::cerr << "[FAIL] " << msg << "\n";
    ++g_failures;
  }
}

struct JsonVal {
  enum class Kind { Null, Bool, Int, Float, String, Array, Object };
  Kind kind = Kind::Null;
  bool boolVal = false;
  int64_t intVal = 0;
  double floatVal = 0.0;
  std::string strVal;
  std::vector<JsonVal> arrVal;
  std::map<std::string, JsonVal> objVal;

  const JsonVal* find(const std::string& key) const {
    if (kind != Kind::Object) return nullptr;
    auto it = objVal.find(key);
    return (it == objVal.end()) ? nullptr : &it->second;
  }
};

class MiniJsonParser {
 public:
  explicit MiniJsonParser(const std::string& s) : s_(s) {}

  bool parse(JsonVal& out) {
    skipWs();
    if (!parseValue(out)) return false;
    skipWs();
    return pos_ == s_.size();
  }

 private:
  void skipWs() {
    while (pos_ < s_.size() &&
           (s_[pos_] == ' ' || s_[pos_] == '\t' || s_[pos_] == '\r' || s_[pos_] == '\n')) {
      ++pos_;
    }
  }

  bool parseValue(JsonVal& out) {
    skipWs();
    if (pos_ >= s_.size()) return false;
    const char c = s_[pos_];
    if (c == '{') return parseObject(out);
    if (c == '[') return parseArray(out);
    if (c == '"') {
      out = JsonVal{};
      out.kind = JsonVal::Kind::String;
      return parseString(out.strVal);
    }
    if (c == 't' && s_.compare(pos_, 4, "true") == 0) {
      pos_ += 4;
      out = JsonVal{};
      out.kind = JsonVal::Kind::Bool;
      out.boolVal = true;
      return true;
    }
    if (c == 'f' && s_.compare(pos_, 5, "false") == 0) {
      pos_ += 5;
      out = JsonVal{};
      out.kind = JsonVal::Kind::Bool;
      out.boolVal = false;
      return true;
    }
    if (c == 'n' && s_.compare(pos_, 4, "null") == 0) {
      pos_ += 4;
      out = JsonVal{};
      out.kind = JsonVal::Kind::Null;
      return true;
    }
    if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
      return parseNumber(out);
    }
    return false;
  }

  bool parseString(std::string& out) {
    if (pos_ >= s_.size() || s_[pos_] != '"') return false;
    ++pos_;
    out.clear();
    while (pos_ < s_.size()) {
      const char c = s_[pos_++];
      if (c == '"') return true;
      if (c == '\\') {
        if (pos_ >= s_.size()) return false;
        const char esc = s_[pos_++];
        switch (esc) {
          case '"': out.push_back('"'); break;
          case '\\': out.push_back('\\'); break;
          case '/': out.push_back('/'); break;
          case 'b': out.push_back('\b'); break;
          case 'f': out.push_back('\f'); break;
          case 'n': out.push_back('\n'); break;
          case 'r': out.push_back('\r'); break;
          case 't': out.push_back('\t'); break;
          case 'u': {
            if (pos_ + 4 > s_.size()) return false;
            pos_ += 4;
            out.push_back('?');
            break;
          }
          default: return false;
        }
      } else {
        out.push_back(c);
      }
    }
    return false;
  }

  bool parseNumber(JsonVal& out) {
    const size_t start = pos_;
    if (s_[pos_] == '-') ++pos_;
    if (pos_ >= s_.size() || !std::isdigit(static_cast<unsigned char>(s_[pos_]))) return false;
    if (s_[pos_] == '0') ++pos_;
    else while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    bool isFloat = false;
    if (pos_ < s_.size() && s_[pos_] == '.') {
      isFloat = true;
      ++pos_;
      if (pos_ >= s_.size() || !std::isdigit(static_cast<unsigned char>(s_[pos_]))) return false;
      while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    }
    if (pos_ < s_.size() && (s_[pos_] == 'e' || s_[pos_] == 'E')) {
      isFloat = true;
      ++pos_;
      if (pos_ < s_.size() && (s_[pos_] == '+' || s_[pos_] == '-')) ++pos_;
      if (pos_ >= s_.size() || !std::isdigit(static_cast<unsigned char>(s_[pos_]))) return false;
      while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
    }

    const std::string token = s_.substr(start, pos_ - start);
    out = JsonVal{};
    if (!isFloat) {
      int64_t val = 0;
      const auto res = std::from_chars(token.data(), token.data() + token.size(), val);
      if (res.ec != std::errc{} || res.ptr != token.data() + token.size()) return false;
      out.kind = JsonVal::Kind::Int;
      out.intVal = val;
      return true;
    }
    try {
      out.kind = JsonVal::Kind::Float;
      out.floatVal = std::stod(token);
      return true;
    } catch (...) {
      return false;
    }
  }

  bool parseArray(JsonVal& out) {
    ++pos_; // skip '['
    out = JsonVal{};
    out.kind = JsonVal::Kind::Array;
    skipWs();
    if (pos_ < s_.size() && s_[pos_] == ']') {
      ++pos_;
      return true;
    }
    while (pos_ < s_.size()) {
      JsonVal elem;
      if (!parseValue(elem)) return false;
      out.arrVal.push_back(std::move(elem));
      skipWs();
      if (pos_ >= s_.size()) return false;
      if (s_[pos_] == ']') {
        ++pos_;
        return true;
      }
      if (s_[pos_] != ',') return false;
      ++pos_;
    }
    return false;
  }

  bool parseObject(JsonVal& out) {
    ++pos_; // skip '{'
    out = JsonVal{};
    out.kind = JsonVal::Kind::Object;
    skipWs();
    if (pos_ < s_.size() && s_[pos_] == '}') {
      ++pos_;
      return true;
    }
    while (pos_ < s_.size()) {
      skipWs();
      std::string key;
      if (!parseString(key)) return false;
      skipWs();
      if (pos_ >= s_.size() || s_[pos_] != ':') return false;
      ++pos_;
      JsonVal val;
      if (!parseValue(val)) return false;
      out.objVal[std::move(key)] = std::move(val);
      skipWs();
      if (pos_ >= s_.size()) return false;
      if (s_[pos_] == '}') {
        ++pos_;
        return true;
      }
      if (s_[pos_] != ',') return false;
      ++pos_;
    }
    return false;
  }

  const std::string& s_;
  size_t pos_ = 0;
};

bool parseJsonObject(const std::string& raw, JsonVal& out) {
  MiniJsonParser p(raw);
  return p.parse(out) && out.kind == JsonVal::Kind::Object;
}

bool jsonStringEquals(const JsonVal& obj, const std::string& key, const std::string& expected) {
  const JsonVal* v = obj.find(key);
  return v != nullptr && v->kind == JsonVal::Kind::String && v->strVal == expected;
}

bool jsonIntEquals(const JsonVal& obj, const std::string& key, int64_t expected) {
  const JsonVal* v = obj.find(key);
  return v != nullptr && v->kind == JsonVal::Kind::Int && v->intVal == expected;
}

bool semverMatchesNumericComponents(const std::string& versionStr, int major, int minor, int patch) {
  const size_t dashPos = versionStr.find('-');
  const std::string core = (dashPos == std::string::npos) ? versionStr : versionStr.substr(0, dashPos);
  const std::string expectedCore =
      std::to_string(major) + "." + std::to_string(minor) + "." + std::to_string(patch);
  return core == expectedCore;
}

void runParserAndNumericRegressionChecks() {
  // Formatting resilience: tabs, extra spaces, newlines, arbitrary key order
  const std::string formattedJson =
      "{\n\t\"buildNumber\"\t:\n  1 ,\n  \"versionPatch\"  :   1,\n"
      "  \"productName\" :   \"HYDRA\"\n}";
  JsonVal parsed{};
  check(parseJsonObject(formattedJson, parsed), "Structured JSON parser must accept tabs/spaces/newlines/reordered fields");
  check(jsonStringEquals(parsed, "productName", "HYDRA"), "Structured JSON string match failed on multi-space JSON");
  check(jsonIntEquals(parsed, "buildNumber", 1), "Structured JSON int match failed for buildNumber=1");
  check(!jsonIntEquals(parsed, "buildNumber", 10), "Exact int check must reject 1 vs 10");

  // Prefix-bug regression: buildNumber=10 must NOT match 1; versionPatch=10 must NOT match 1
  const std::string tenJson = "{\"buildNumber\": 10, \"versionPatch\": 10}";
  JsonVal parsedTen{};
  check(parseJsonObject(tenJson, parsedTen), "Failed parsing regression JSON");
  check(!jsonIntEquals(parsedTen, "buildNumber", 1), "Regression: buildNumber=10 must NOT match expected 1");
  check(!jsonIntEquals(parsedTen, "versionPatch", 1), "Regression: versionPatch=10 must NOT match expected 1");
  check(jsonIntEquals(parsedTen, "buildNumber", 10), "buildNumber=10 must match expected 10");

  // SemVer prefix-bug regression: 0.3.10-beta.1 must NOT match numeric 0.3.1
  check(semverMatchesNumericComponents("0.3.0-beta.1", 0, 3, 0), "0.3.0-beta.1 must match (0,3,0)");
  check(semverMatchesNumericComponents("0.3.1", 0, 3, 1), "0.3.1 must match (0,3,1)");
  check(!semverMatchesNumericComponents("0.3.10-beta.1", 0, 3, 1), "Regression: 0.3.10-beta.1 must NOT match (0,3,1)");
  check(!semverMatchesNumericComponents("0.3.10", 0, 3, 1), "Regression: 0.3.10 must NOT match (0,3,1)");
}

} // namespace

int main() {
  runParserAndNumericRegressionChecks();

  // 1. Immutable VST3 Class FUIDs (must NEVER change across releases)
  check(kHydraProcessorUID_0 == 0x5748504Cu &&
            kHydraProcessorUID_1 == 0x48594452u &&
            kHydraProcessorUID_2 == 0x4150524Fu &&
            kHydraProcessorUID_3 == 0x43303330u,
        "Processor FUID drifted from frozen HYDRA identity");
  check(kHydraControllerUID_0 == 0x5748504Cu &&
            kHydraControllerUID_1 == 0x48594452u &&
            kHydraControllerUID_2 == 0x41435452u &&
            kHydraControllerUID_3 == 0x4C303330u,
        "Controller FUID drifted from frozen HYDRA identity");

  // 2. Immutable commercial identity and state/preset format versions
  check(std::string(kVendorName) == "Warehouse Plugins", "Vendor string mismatch");
  check(std::string(kProductName) == "HYDRA", "Product name mismatch");
  check(std::string(kProductSubtitle) == "Magnetic Tape Echo", "Subtitle mismatch");
  check(std::string(kProductFullName) == "HYDRA Magnetic Tape Echo", "Full product name mismatch");
  check(std::string(kProductSubCategories) == "Fx|Delay", "VST3 SubCategories mismatch");
  check(kStateContainerVersion == HYDRA_META_STATE_FORMAT_VERSION,
        "HYD3 state container version mismatch with product.json");
  check(kStatePresetSchemaVersion == HYDRA_META_PRESET_FORMAT_VERSION,
        "Preset schema version mismatch with product.json");

  // 3. Exact SemVer core consistency (never prefix match)
  const std::string versionStr(kProductVersion);
  check(semverMatchesNumericComponents(versionStr, kVersionMajor, kVersionMinor, kVersionPatch),
        "productVersion '" + versionStr + "' numeric core does not exactly match " +
            std::to_string(kVersionMajor) + "." + std::to_string(kVersionMinor) + "." +
            std::to_string(kVersionPatch));
  check(kVersionBuild >= 0, "buildNumber must be non-negative");

  // 4. Parameter mapping report JSON must parse cleanly and emit exact centralized metadata
  const std::string paramReport = buildParameterMappingReportJson();
  JsonVal reportObj{};
  check(parseJsonObject(paramReport, reportObj), "Parameter mapping report is not valid JSON");
  if (reportObj.kind == JsonVal::Kind::Object) {
    check(jsonStringEquals(reportObj, "product", kProductName),
          "Parameter mapping report product mismatch");
    check(jsonStringEquals(reportObj, "manufacturer", kVendorName),
          "Parameter mapping report manufacturer mismatch");
    check(jsonStringEquals(reportObj, "pluginVersion", kProductVersion),
          "Parameter mapping report pluginVersion mismatch");
  }

  // 5. Cross-check compiled constants against on-disk plugins/vst3/product.json via structured JSON parsing
#ifdef HYDRA_PRODUCT_JSON_PATH
  std::ifstream in(HYDRA_PRODUCT_JSON_PATH);
  check(in.is_open(), std::string("Unable to open product.json at ") + HYDRA_PRODUCT_JSON_PATH);
  if (in.is_open()) {
    std::ostringstream ss;
    ss << in.rdbuf();
    JsonVal metaObj{};
    check(parseJsonObject(ss.str(), metaObj), "product.json is not a valid JSON object");
    if (metaObj.kind == JsonVal::Kind::Object) {
      check(jsonStringEquals(metaObj, "productName", kProductName), "product.json productName mismatch");
      check(jsonStringEquals(metaObj, "vendor", kVendorName), "product.json vendor mismatch");
      check(jsonStringEquals(metaObj, "productVersion", kProductVersion), "product.json productVersion mismatch");
      check(jsonStringEquals(metaObj, "releaseChannel", kReleaseChannel), "product.json releaseChannel mismatch");
      check(jsonIntEquals(metaObj, "versionMajor", kVersionMajor), "product.json versionMajor mismatch");
      check(jsonIntEquals(metaObj, "versionMinor", kVersionMinor), "product.json versionMinor mismatch");
      check(jsonIntEquals(metaObj, "versionPatch", kVersionPatch), "product.json versionPatch mismatch");
      check(jsonIntEquals(metaObj, "buildNumber", kVersionBuild), "product.json buildNumber mismatch");
      check(jsonIntEquals(metaObj, "stateFormatVersion", static_cast<int64_t>(kStateContainerVersion)),
            "product.json stateFormatVersion mismatch");
      check(jsonIntEquals(metaObj, "presetFormatVersion", static_cast<int64_t>(kStatePresetSchemaVersion)),
            "product.json presetFormatVersion mismatch");
    }
  }
#endif

  if (g_failures > 0) {
    std::cerr << "HydraVst3MetadataTest FAILED (" << g_failures << " failure(s)).\n";
    return 1;
  }
  std::cout << "HydraVst3MetadataTest PASSED (" << kVendorName << " " << kProductName
            << " v" << kProductVersion << " [" << kReleaseChannel << "]).\n";
  return 0;
}
