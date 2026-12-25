/**
 * HYDRA Magnetic Tape Echo — Versioned VST3 State Codec Implementation
 */

#include "HydraStateCodec.h"
#include "HydraPluginIds.h"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <map>
#include <sstream>

namespace hydra::vst3 {
namespace {

constexpr uint8_t kMagicBytes[4] = {'H', 'Y', 'D', '3'};
constexpr int kMaxJsonDepth = 16;

void writeU32LE(std::vector<uint8_t>& buf, uint32_t v) {
  buf.push_back(static_cast<uint8_t>(v & 0xFFu));
  buf.push_back(static_cast<uint8_t>((v >> 8) & 0xFFu));
  buf.push_back(static_cast<uint8_t>((v >> 16) & 0xFFu));
  buf.push_back(static_cast<uint8_t>((v >> 24) & 0xFFu));
}

uint32_t readU32LE(const uint8_t* p) noexcept {
  return static_cast<uint32_t>(p[0]) |
         (static_cast<uint32_t>(p[1]) << 8) |
         (static_cast<uint32_t>(p[2]) << 16) |
         (static_cast<uint32_t>(p[3]) << 24);
}

std::string escapeJsonString(const std::string& s) {
  std::string out;
  out.reserve(s.size() + 8);
  for (unsigned char c : s) {
    switch (c) {
      case '\\': out += "\\\\"; break;
      case '"':  out += "\\\""; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20u) {
          char esc[8];
          std::snprintf(esc, sizeof(esc), "\\u%04x", static_cast<unsigned>(c));
          out += esc;
        } else {
          out.push_back(static_cast<char>(c));
        }
        break;
    }
  }
  return out;
}

std::string formatJsonNumber(double value) {
  if (!std::isfinite(value)) return "0";
  if (std::fabs(value - std::round(value)) < 1e-9 && std::fabs(value) < 1e12) {
    char buf[32];
    std::snprintf(buf, sizeof(buf), "%.0f", std::round(value));
    return std::string(buf);
  }
  char buf[48];
  std::snprintf(buf, sizeof(buf), "%.6f", value);
  std::string s(buf);
  while (s.size() > 1 && s.back() == '0') s.pop_back();
  if (!s.empty() && s.back() == '.') s.pop_back();
  return s;
}

// Minimal, bounded, exception-free JSON DOM for safe untrusted state chunk parsing.
struct JsonValue {
  enum class Type : uint8_t { Null, Bool, Number, String, Array, Object };
  Type type = Type::Null;
  bool boolVal = false;
  double numVal = 0.0;
  std::string strVal;
  std::vector<JsonValue> arrVal;
  std::map<std::string, JsonValue> objVal;

  const JsonValue* find(const std::string& key) const {
    if (type != Type::Object) return nullptr;
    auto it = objVal.find(key);
    return (it == objVal.end()) ? nullptr : &it->second;
  }

  bool asNumber(double& out) const noexcept {
    if (type == Type::Number && std::isfinite(numVal)) {
      out = numVal;
      return true;
    }
    if (type == Type::Bool) {
      out = boolVal ? 1.0 : 0.0;
      return true;
    }
    return false;
  }

  bool asBool(bool& out) const noexcept {
    if (type == Type::Bool) {
      out = boolVal;
      return true;
    }
    if (type == Type::Number && std::isfinite(numVal)) {
      out = (numVal >= 0.5);
      return true;
    }
    return false;
  }
};

class JsonParser {
 public:
  JsonParser(const char* data, size_t size) : data_(data), size_(size) {}

  bool parseRoot(JsonValue& out) {
    skipWs();
    if (!parseValue(out, 0)) return false;
    skipWs();
    return pos_ == size_;
  }

 private:
  void skipWs() noexcept {
    while (pos_ < size_) {
      const unsigned char c = static_cast<unsigned char>(data_[pos_]);
      if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
        ++pos_;
      } else {
        break;
      }
    }
  }

  bool parseValue(JsonValue& out, int depth) {
    if (depth > kMaxJsonDepth || pos_ >= size_) return false;
    skipWs();
    if (pos_ >= size_) return false;
    const char c = data_[pos_];
    if (c == '{') return parseObject(out, depth + 1);
    if (c == '[') return parseArray(out, depth + 1);
    if (c == '"') {
      out.type = JsonValue::Type::String;
      return parseString(out.strVal);
    }
    if (c == 't') return parseLiteral("true", true, out);
    if (c == 'f') return parseLiteral("false", false, out);
    if (c == 'n') return parseNull(out);
    if (c == '-' || (c >= '0' && c <= '9')) return parseNumber(out);
    return false;
  }

  bool parseNull(JsonValue& out) {
    if (pos_ + 4 > size_ || std::memcmp(data_ + pos_, "null", 4) != 0) return false;
    pos_ += 4;
    out.type = JsonValue::Type::Null;
    return true;
  }

  bool parseLiteral(const char* lit, bool val, JsonValue& out) {
    const size_t len = std::strlen(lit);
    if (pos_ + len > size_ || std::memcmp(data_ + pos_, lit, len) != 0) return false;
    pos_ += len;
    out.type = JsonValue::Type::Bool;
    out.boolVal = val;
    return true;
  }

  bool parseNumber(JsonValue& out) {
    const size_t start = pos_;
    if (pos_ < size_ && data_[pos_] == '-') ++pos_;
    if (pos_ >= size_ || !std::isdigit(static_cast<unsigned char>(data_[pos_]))) return false;
    if (data_[pos_] == '0') {
      ++pos_;
    } else {
      while (pos_ < size_ && std::isdigit(static_cast<unsigned char>(data_[pos_]))) ++pos_;
    }
    if (pos_ < size_ && data_[pos_] == '.') {
      ++pos_;
      if (pos_ >= size_ || !std::isdigit(static_cast<unsigned char>(data_[pos_]))) return false;
      while (pos_ < size_ && std::isdigit(static_cast<unsigned char>(data_[pos_]))) ++pos_;
    }
    if (pos_ < size_ && (data_[pos_] == 'e' || data_[pos_] == 'E')) {
      ++pos_;
      if (pos_ < size_ && (data_[pos_] == '+' || data_[pos_] == '-')) ++pos_;
      if (pos_ >= size_ || !std::isdigit(static_cast<unsigned char>(data_[pos_]))) return false;
      while (pos_ < size_ && std::isdigit(static_cast<unsigned char>(data_[pos_]))) ++pos_;
    }
    const std::string token(data_ + start, pos_ - start);
    char* endPtr = nullptr;
    const double val = std::strtod(token.c_str(), &endPtr);
    if (endPtr != token.c_str() + token.size() || !std::isfinite(val)) return false;
    out.type = JsonValue::Type::Number;
    out.numVal = val;
    return true;
  }

  bool parseString(std::string& out) {
    if (pos_ >= size_ || data_[pos_] != '"') return false;
    ++pos_;
    out.clear();
    while (pos_ < size_) {
      const unsigned char c = static_cast<unsigned char>(data_[pos_++]);
      if (c == '"') return true;
      if (c < 0x20u) return false;
      if (c == '\\') {
        if (pos_ >= size_) return false;
        const char esc = data_[pos_++];
        switch (esc) {
          case '"':  out.push_back('"'); break;
          case '\\': out.push_back('\\'); break;
          case '/':  out.push_back('/'); break;
          case 'b':  out.push_back('\b'); break;
          case 'f':  out.push_back('\f'); break;
          case 'n':  out.push_back('\n'); break;
          case 'r':  out.push_back('\r'); break;
          case 't':  out.push_back('\t'); break;
          case 'u': {
            if (pos_ + 4 > size_) return false;
            unsigned code = 0;
            for (int i = 0; i < 4; ++i) {
              const char h = data_[pos_++];
              code <<= 4;
              if (h >= '0' && h <= '9') code |= static_cast<unsigned>(h - '0');
              else if (h >= 'a' && h <= 'f') code |= static_cast<unsigned>(h - 'a' + 10);
              else if (h >= 'A' && h <= 'F') code |= static_cast<unsigned>(h - 'A' + 10);
              else return false;
            }
            if (code < 0x80u) {
              out.push_back(static_cast<char>(code));
            } else if (code < 0x800u) {
              out.push_back(static_cast<char>(0xC0u | (code >> 6)));
              out.push_back(static_cast<char>(0x80u | (code & 0x3Fu)));
            } else {
              out.push_back(static_cast<char>(0xE0u | (code >> 12)));
              out.push_back(static_cast<char>(0x80u | ((code >> 6) & 0x3Fu)));
              out.push_back(static_cast<char>(0x80u | (code & 0x3Fu)));
            }
            break;
          }
          default:
            return false;
        }
      } else {
        out.push_back(static_cast<char>(c));
      }
      if (out.size() > 4096u) return false;
    }
    return false;
  }

  bool parseArray(JsonValue& out, int depth) {
    if (pos_ >= size_ || data_[pos_] != '[') return false;
    ++pos_;
    out.type = JsonValue::Type::Array;
    skipWs();
    if (pos_ < size_ && data_[pos_] == ']') {
      ++pos_;
      return true;
    }
    while (pos_ < size_) {
      JsonValue elem;
      if (!parseValue(elem, depth)) return false;
      out.arrVal.push_back(std::move(elem));
      if (out.arrVal.size() > 1024u) return false;
      skipWs();
      if (pos_ >= size_) return false;
      if (data_[pos_] == ']') {
        ++pos_;
        return true;
      }
      if (data_[pos_] != ',') return false;
      ++pos_;
    }
    return false;
  }

  bool parseObject(JsonValue& out, int depth) {
    if (pos_ >= size_ || data_[pos_] != '{') return false;
    ++pos_;
    out.type = JsonValue::Type::Object;
    skipWs();
    if (pos_ < size_ && data_[pos_] == '}') {
      ++pos_;
      return true;
    }
    while (pos_ < size_) {
      skipWs();
      std::string key;
      if (!parseString(key)) return false;
      skipWs();
      if (pos_ >= size_ || data_[pos_] != ':') return false;
      ++pos_;
      JsonValue val;
      if (!parseValue(val, depth)) return false;
      out.objVal[std::move(key)] = std::move(val);
      if (out.objVal.size() > 512u) return false;
      skipWs();
      if (pos_ >= size_) return false;
      if (data_[pos_] == '}') {
        ++pos_;
        return true;
      }
      if (data_[pos_] != ',') return false;
      ++pos_;
    }
    return false;
  }

  const char* data_;
  size_t size_;
  size_t pos_ = 0;
};

bool decodeJsonDocument(
    const char* jsonBytes,
    size_t jsonSize,
    HydraPluginState& outState,
    StateDecodeResult& result,
    StateDecodeStatus successStatus) {
  outState = HydraPluginState::makeDefaults();

  if (!jsonBytes || jsonSize == 0) {
    result.status = StateDecodeStatus::ErrorEmpty;
    result.message = "Empty JSON payload";
    return false;
  }
  if (jsonSize > kMaxStatePayloadBytes) {
    result.status = StateDecodeStatus::ErrorOversized;
    result.message = "State JSON payload exceeds maximum allowed size";
    return false;
  }

  JsonValue root;
  JsonParser parser(jsonBytes, jsonSize);
  if (!parser.parseRoot(root) || root.type != JsonValue::Type::Object) {
    result.status = StateDecodeStatus::ErrorInvalidJson;
    result.message = "Malformed JSON state payload";
    return false;
  }

  if (const auto* ver = root.find("version")) {
    double v = 0.0;
    if (ver->asNumber(v)) {
      result.presetSchemaVersion = static_cast<int32_t>(std::lround(v));
    }
  }

  if (const auto* nameNode = root.find("name");
      nameNode && nameNode->type == JsonValue::Type::String && !nameNode->strVal.empty()) {
    outState.presetName = nameNode->strVal.substr(0, 64);
  }

  // Locate parameter dictionary: v2 uses "engineParams", v1 legacy presets may use "params" or root.
  const JsonValue* paramsObj = root.find("engineParams");
  if (!paramsObj || paramsObj->type != JsonValue::Type::Object) {
    paramsObj = root.find("params");
  }
  if (!paramsObj || paramsObj->type != JsonValue::Type::Object) {
    paramsObj = &root;
  }

  // Legacy v1 head1/head2/head3 migration support (matches presetSerialization.js)
  bool hasLegacyHeads = false;
  int legacyHeadMask = 0;
  for (const auto& kv : paramsObj->objVal) {
    const std::string& key = kv.first;
    const JsonValue& val = kv.second;

    if (key == "reset") {
      // Explicit contract: momentary reset is NEVER restored from persisted state.
      continue;
    }
    if (key == "head1" || key == "head2" || key == "head3") {
      bool enabled = false;
      if (val.asBool(enabled)) {
        hasLegacyHeads = true;
        if (enabled) {
          if (key == "head1") legacyHeadMask |= 1;
          else if (key == "head2") legacyHeadMask |= 2;
          else if (key == "head3") legacyHeadMask |= 4;
        }
      }
      continue;
    }

    const HydraParamSpec* spec = findParamSpecByKey(key);
    if (!spec) {
      ++result.ignoredUnknownKeys;
      continue;
    }
    if (!spec->persistInState) {
      continue;
    }

    double num = 0.0;
    if (!val.asNumber(num)) {
      continue;
    }

    if (spec->id < kCanonicalDspParamCount) {
      outState.dspParams[spec->id] = sanitizePlainValue(*spec, num);
      ++result.appliedParamCount;
    } else if (spec->id == kParamIdBypass) {
      outState.bypass = (sanitizePlainValue(*spec, num) >= 0.5);
      ++result.appliedParamCount;
    } else if (spec->id == kParamIdTempoSource) {
      outState.tempoSource = static_cast<int32_t>(std::lround(sanitizePlainValue(*spec, num)));
      ++result.appliedParamCount;
    }
  }

  if (hasLegacyHeads && !paramsObj->find("activeHeads")) {
    const auto* headSpec = findParamSpec(HYDRA_DSP_PARAM_ACTIVE_HEADS);
    if (headSpec) {
      outState.dspParams[HYDRA_DSP_PARAM_ACTIVE_HEADS] =
          sanitizePlainValue(*headSpec, static_cast<double>(legacyHeadMask == 0 ? 4 : legacyHeadMask));
      ++result.appliedParamCount;
    }
  }

  // Optional VST3-specific metadata block (bypass, tempoSource, presetIndex, presetModified)
  if (const auto* vst3Obj = root.find("vst3"); vst3Obj && vst3Obj->type == JsonValue::Type::Object) {
    if (const auto* bNode = vst3Obj->find("bypass")) {
      bool b = false;
      if (bNode->asBool(b)) {
        outState.bypass = b;
      }
    }
    if (const auto* tsNode = vst3Obj->find("tempoSource")) {
      double ts = 0.0;
      if (tsNode->asNumber(ts)) {
        if (const auto* tsSpec = findParamSpec(kParamIdTempoSource)) {
          outState.tempoSource =
              static_cast<int32_t>(std::lround(sanitizePlainValue(*tsSpec, ts)));
        }
      }
    }
    if (const auto* piNode = vst3Obj->find("presetIndex")) {
      double pi = 0.0;
      if (piNode->asNumber(pi)) {
        outState.presetIndex = std::clamp<int32_t>(
            static_cast<int32_t>(std::lround(pi)),
            0,
            static_cast<int32_t>(kFactoryPresetCount - 1));
      }
    }
    if (const auto* pmNode = vst3Obj->find("presetModified")) {
      bool pm = false;
      if (pmNode->asBool(pm)) {
        outState.presetModified = pm;
      }
    }
  }

  // Enforce momentary reset = 0.0 unconditionally
  outState.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;

  result.status = successStatus;
  result.message = "OK";
  return true;
}

} // namespace

HydraPluginState HydraPluginState::makeDefaults() {
  HydraPluginState s{};
  const auto& specs = getAllParamSpecs();
  for (uint32_t i = 0; i < kCanonicalDspParamCount; ++i) {
    s.dspParams[i] = specs[i].defaultValue;
  }
  s.dspParams[HYDRA_DSP_PARAM_RESET] = 0.0;
  s.bypass = false;
  s.tempoSource = 0;
  s.presetIndex = 0;
  s.presetModified = false;
  s.presetName = getFactoryPresets()[0].name;
  return s;
}

bool HydraPluginState::equals(const HydraPluginState& other, double epsilon) const noexcept {
  for (uint32_t i = 0; i < kCanonicalDspParamCount; ++i) {
    if (i == HYDRA_DSP_PARAM_RESET) continue;
    if (std::fabs(dspParams[i] - other.dspParams[i]) > epsilon) return false;
  }
  return bypass == other.bypass &&
         tempoSource == other.tempoSource &&
         presetIndex == other.presetIndex &&
         presetModified == other.presetModified &&
         presetName == other.presetName;
}

uint32_t computeCrc32(const uint8_t* data, size_t size) noexcept {
  uint32_t crc = 0xFFFFFFFFu;
  if (!data) return 0u;
  for (size_t i = 0; i < size; ++i) {
    crc ^= static_cast<uint32_t>(data[i]);
    for (int bit = 0; bit < 8; ++bit) {
      const uint32_t mask = (crc & 1u) ? 0xEDB88320u : 0u;
      crc = (crc >> 1) ^ mask;
    }
  }
  return ~crc;
}

std::string serializeStateJson(const HydraPluginState& state) {
  const auto& specs = getAllParamSpecs();
  std::ostringstream os;
  os << "{\n";
  os << "  \"version\": " << kStatePresetSchemaVersion << ",\n";
  os << "  \"name\": \"" << escapeJsonString(state.presetName) << "\",\n";
  os << "  \"engineParams\": {\n";

  bool first = true;
  for (uint32_t i = 0; i < kCanonicalDspParamCount; ++i) {
    const auto& spec = specs[i];
    if (!spec.persistInState) continue; // Skips ID 29 (reset)
    if (!first) os << ",\n";
    first = false;
    const double sanitized = sanitizePlainValue(spec, state.dspParams[i]);
    os << "    \"" << spec.jsonKey << "\": " << formatJsonNumber(sanitized);
  }
  os << "\n  },\n";
  os << "  \"vst3\": {\n";
  os << "    \"bypass\": " << (state.bypass ? "true" : "false") << ",\n";
  os << "    \"tempoSource\": " << std::clamp<int32_t>(state.tempoSource, 0, 1) << ",\n";
  os << "    \"presetIndex\": "
     << std::clamp<int32_t>(state.presetIndex, 0, static_cast<int32_t>(kFactoryPresetCount - 1))
     << ",\n";
  os << "    \"presetModified\": " << (state.presetModified ? "true" : "false") << "\n";
  os << "  },\n";
  os << "  \"metadata\": {\n";
  os << "    \"manufacturer\": \"" << kVendorName << "\",\n";
  os << "    \"product\": \"" << kProductName << "\",\n";
  os << "    \"pluginVersion\": \"" << kProductVersion << "\"\n";
  os << "  }\n";
  os << "}\n";
  return os.str();
}

std::vector<uint8_t> serializeStateBinary(const HydraPluginState& state) {
  const std::string json = serializeStateJson(state);
  const uint32_t payloadSize = static_cast<uint32_t>(json.size());
  const uint32_t crc = computeCrc32(reinterpret_cast<const uint8_t*>(json.data()), json.size());

  std::vector<uint8_t> out;
  out.reserve(kStateHeaderBytes + json.size());
  out.push_back(kMagicBytes[0]);
  out.push_back(kMagicBytes[1]);
  out.push_back(kMagicBytes[2]);
  out.push_back(kMagicBytes[3]);
  writeU32LE(out, kStateContainerVersion);
  writeU32LE(out, payloadSize);
  writeU32LE(out, crc);
  for (char ch : json) {
    out.push_back(static_cast<uint8_t>(ch));
  }
  return out;
}

bool deserializeState(
    const uint8_t* data,
    size_t size,
    HydraPluginState& outState,
    StateDecodeResult* outResult) {
  StateDecodeResult res{};
  outState = HydraPluginState::makeDefaults();

  if (!data || size == 0) {
    res.status = StateDecodeStatus::ErrorEmpty;
    res.message = "Empty state stream";
    if (outResult) *outResult = res;
    return false;
  }

  // Check if stream starts with HYD3 binary envelope
  if (size >= 4 && std::memcmp(data, kMagicBytes, 4) == 0) {
    if (size < kStateHeaderBytes) {
      res.status = StateDecodeStatus::ErrorTruncated;
      res.message = "Truncated HYD3 header";
      if (outResult) *outResult = res;
      return false;
    }

    const uint32_t version = readU32LE(data + 4);
    const uint32_t payloadLen = readU32LE(data + 8);
    const uint32_t expectedCrc = readU32LE(data + 12);
    res.containerVersion = version;

    if (version == 0u || version > kStateContainerVersion) {
      res.status = StateDecodeStatus::ErrorUnsupportedVersion;
      res.message = "Unsupported HYD3 state container version";
      if (outResult) *outResult = res;
      return false;
    }
    if (payloadLen == 0u || payloadLen > kMaxStatePayloadBytes) {
      res.status = StateDecodeStatus::ErrorOversized;
      res.message = "Invalid or oversized HYD3 payload length";
      if (outResult) *outResult = res;
      return false;
    }
    if (size < kStateHeaderBytes + static_cast<size_t>(payloadLen)) {
      res.status = StateDecodeStatus::ErrorTruncated;
      res.message = "Truncated HYD3 state payload";
      if (outResult) *outResult = res;
      return false;
    }

    const uint8_t* payload = data + kStateHeaderBytes;
    const uint32_t actualCrc = computeCrc32(payload, payloadLen);
    if (actualCrc != expectedCrc) {
      res.status = StateDecodeStatus::ErrorCrcMismatch;
      res.message = "HYD3 state CRC-32 mismatch (corrupted data)";
      if (outResult) *outResult = res;
      return false;
    }

    const bool ok = decodeJsonDocument(
        reinterpret_cast<const char*>(payload),
        payloadLen,
        outState,
        res,
        StateDecodeStatus::OkBinary);
    if (outResult) *outResult = res;
    return ok;
  }

  // Allow direct raw UTF-8 Web JSON preset import (leading whitespace + '{')
  size_t idx = 0;
  while (idx < size && std::isspace(static_cast<unsigned char>(data[idx]))) ++idx;
  if (idx < size && data[idx] == '{') {
    const bool ok = decodeJsonDocument(
        reinterpret_cast<const char*>(data),
        size,
        outState,
        res,
        StateDecodeStatus::OkRawJson);
    if (outResult) *outResult = res;
    return ok;
  }

  res.status = StateDecodeStatus::ErrorBadMagic;
  res.message = "Unrecognized state magic bytes";
  if (outResult) *outResult = res;
  return false;
}

bool deserializeStateJson(
    const std::string& jsonText,
    HydraPluginState& outState,
    StateDecodeResult* outResult) {
  return deserializeState(
      reinterpret_cast<const uint8_t*>(jsonText.data()),
      jsonText.size(),
      outState,
      outResult);
}

} // namespace hydra::vst3
