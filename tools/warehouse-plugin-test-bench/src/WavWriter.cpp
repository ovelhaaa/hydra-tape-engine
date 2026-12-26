/**
 * Warehouse Plugin Test Bench — Unnormalized WAV Writer & Deterministic Signal Generators
 */

#include "WavWriter.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <fstream>

namespace warehouse::testbench {
namespace {

constexpr double kPi = 3.14159265358979323846;

uint32_t xorshift32(uint32_t& state) noexcept {
  uint32_t x = state ? state : 0x6D2B79F5u;
  x ^= x << 13;
  x ^= x >> 17;
  x ^= x << 5;
  state = x;
  return x;
}

void writeLe16(std::ofstream& f, uint16_t v) {
  const uint8_t b[2] = {static_cast<uint8_t>(v & 0xFFu), static_cast<uint8_t>((v >> 8) & 0xFFu)};
  f.write(reinterpret_cast<const char*>(b), 2);
}

void writeLe32(std::ofstream& f, uint32_t v) {
  const uint8_t b[4] = {
      static_cast<uint8_t>(v & 0xFFu),
      static_cast<uint8_t>((v >> 8) & 0xFFu),
      static_cast<uint8_t>((v >> 16) & 0xFFu),
      static_cast<uint8_t>((v >> 24) & 0xFFu),
  };
  f.write(reinterpret_cast<const char*>(b), 4);
}

} // namespace

void generateTestSignal(
    TestSignalKind kind,
    double sampleRate,
    size_t numFrames,
    uint32_t seed,
    std::vector<float>& outL,
    std::vector<float>& outR) {
  outL.assign(numFrames, 0.0f);
  outR.assign(numFrames, 0.0f);
  if (numFrames == 0) return;

  const double sr = (sampleRate > 1.0) ? sampleRate : 48000.0;
  uint32_t rng = seed ? seed : 0x5748504Cu;

  switch (kind) {
    case TestSignalKind::Silence:
      break;
    case TestSignalKind::StereoImpulse:
      outL[0] = 0.8f;
      outR[0] = 0.8f;
      break;
    case TestSignalKind::LeftOnlyImpulse:
      outL[0] = 0.8f;
      break;
    case TestSignalKind::RightOnlyImpulse:
      outR[0] = 0.8f;
      break;
    case TestSignalKind::Sine440:
      for (size_t i = 0; i < numFrames; ++i) {
        const double t = static_cast<double>(i) / sr;
        outL[i] = static_cast<float>(0.5 * std::sin(2.0 * kPi * 440.0 * t));
        outR[i] = static_cast<float>(0.5 * std::sin(2.0 * kPi * 554.365 * t));
      }
      break;
    case TestSignalKind::WhiteNoise:
      for (size_t i = 0; i < numFrames; ++i) {
        const double uL = (static_cast<double>(xorshift32(rng)) / 4294967295.0) * 2.0 - 1.0;
        const double uR = (static_cast<double>(xorshift32(rng)) / 4294967295.0) * 2.0 - 1.0;
        outL[i] = static_cast<float>(0.35 * uL);
        outR[i] = static_cast<float>(0.35 * uR);
      }
      break;
    case TestSignalKind::LogSweep: {
      const double f0 = 60.0;
      const double f1 = std::min(16000.0, sr * 0.42);
      const double T = static_cast<double>(numFrames) / sr;
      const double k = std::log(f1 / f0);
      for (size_t i = 0; i < numFrames; ++i) {
        const double t = static_cast<double>(i) / sr;
        const double phase = 2.0 * kPi * f0 * T / k * (std::exp(k * t / T) - 1.0);
        const float s = static_cast<float>(0.45 * std::sin(phase));
        outL[i] = s;
        outR[i] = s;
      }
      break;
    }
    case TestSignalKind::TransientBurst: {
      // Periodic percussive clicks + damped resonant ping every 0.35 s
      const size_t period = std::max<size_t>(1, static_cast<size_t>(sr * 0.35));
      for (size_t i = 0; i < numFrames; ++i) {
        const size_t local = i % period;
        const double dt = static_cast<double>(local) / sr;
        if (dt < 0.06) {
          const double env = std::exp(-dt * 65.0);
          const double body = std::sin(2.0 * kPi * 220.0 * dt) + 0.5 * std::sin(2.0 * kPi * 660.0 * dt);
          const double click = (local < 8) ? (1.0 - static_cast<double>(local) / 8.0) * 0.7 : 0.0;
          outL[i] = static_cast<float>(0.45 * (env * body + click));
          outR[i] = static_cast<float>(0.42 * (env * std::sin(2.0 * kPi * 221.5 * dt) + click));
        }
      }
      break;
    }
    case TestSignalKind::LowLevelSignal:
      for (size_t i = 0; i < numFrames; ++i) {
        const double t = static_cast<double>(i) / sr;
        const float s = static_cast<float>(1e-5 * std::sin(2.0 * kPi * 1000.0 * t));
        outL[i] = s;
        outR[i] = s;
      }
      break;
  }
}

AudioAnalysisMetrics analyzeStereoAudio(
    const float* left,
    const float* right,
    size_t numFrames,
    double processingTimeUs,
    uint32_t latencySamples,
    uint32_t tailSamples) {
  AudioAnalysisMetrics m{};
  m.totalFrames = static_cast<uint64_t>(numFrames);
  m.processingTimeUs = processingTimeUs;
  m.latencySamples = latencySamples;
  m.tailSamples = tailSamples;
  if (!left || !right || numFrames == 0) {
    m.silent = true;
    return m;
  }

  double sumL = 0.0;
  double sumR = 0.0;
  double sumSqL = 0.0;
  double sumSqR = 0.0;
  double sumLR = 0.0;
  float prevL = 0.0f;
  float prevR = 0.0f;

  for (size_t i = 0; i < numFrames; ++i) {
    const float l = left[i];
    const float r = right[i];
    if (std::isnan(l)) ++m.nanCount;
    if (std::isnan(r)) ++m.nanCount;
    if (std::isinf(l)) ++m.infCount;
    if (std::isinf(r)) ++m.infCount;
    if (std::fpclassify(l) == FP_SUBNORMAL) ++m.denormalCount;
    if (std::fpclassify(r) == FP_SUBNORMAL) ++m.denormalCount;

    if (std::isfinite(l) && std::isfinite(r)) {
      const double al = std::fabs(static_cast<double>(l));
      const double ar = std::fabs(static_cast<double>(r));
      if (al > m.maxAbsL) m.maxAbsL = al;
      if (ar > m.maxAbsR) m.maxAbsR = ar;
      sumL += l;
      sumR += r;
      sumSqL += static_cast<double>(l) * static_cast<double>(l);
      sumSqR += static_cast<double>(r) * static_cast<double>(r);
      sumLR += static_cast<double>(l) * static_cast<double>(r);
      if (i > 0) {
        const double dl = std::fabs(static_cast<double>(l) - static_cast<double>(prevL));
        const double dr = std::fabs(static_cast<double>(r) - static_cast<double>(prevR));
        m.maxSampleDelta = std::max(m.maxSampleDelta, std::max(dl, dr));
      }
      prevL = l;
      prevR = r;
    }
  }

  const double n = static_cast<double>(numFrames);
  m.maxAbs = std::max(m.maxAbsL, m.maxAbsR);
  m.rmsL = std::sqrt(sumSqL / n);
  m.rmsR = std::sqrt(sumSqR / n);
  m.dcOffsetL = sumL / n;
  m.dcOffsetR = sumR / n;
  const double denom = std::sqrt(sumSqL * sumSqR);
  m.lrCorrelation = (denom > 1e-18) ? std::clamp(sumLR / denom, -1.0, 1.0) : 0.0;
  m.silent = (m.maxAbs < 1e-7);
  return m;
}

std::vector<float> extractWaveformPreview(
    const float* left,
    const float* right,
    size_t numFrames,
    size_t numBins) {
  std::vector<float> bins(numBins, 0.0f);
  if (!left || !right || numFrames == 0 || numBins == 0) return bins;
  for (size_t b = 0; b < numBins; ++b) {
    const size_t s0 = (b * numFrames) / numBins;
    const size_t s1 = std::max(s0 + 1, ((b + 1) * numFrames) / numBins);
    float peak = 0.0f;
    for (size_t i = s0; i < s1 && i < numFrames; ++i) {
      if (std::isfinite(left[i])) peak = std::max(peak, std::fabs(left[i]));
      if (std::isfinite(right[i])) peak = std::max(peak, std::fabs(right[i]));
    }
    bins[b] = std::clamp(peak, 0.0f, 1.0f);
  }
  return bins;
}

bool writeWavFloat32Stereo(
    const std::filesystem::path& path,
    double sampleRate,
    const float* left,
    const float* right,
    size_t numFrames,
    std::string* outError) {
  if (!left || !right) {
    if (outError) *outError = "Null audio buffer pointer";
    return false;
  }
  std::error_code ec;
  if (path.has_parent_path()) {
    std::filesystem::create_directories(path.parent_path(), ec);
  }
  std::ofstream out(path, std::ios::binary | std::ios::trunc);
  if (!out.is_open()) {
    if (outError) *outError = "Failed to open WAV path: " + path.string();
    return false;
  }

  const uint32_t sr = static_cast<uint32_t>(std::lround(sampleRate > 1.0 ? sampleRate : 48000.0));
  const uint16_t numChannels = 2;
  const uint16_t bitsPerSample = 32;
  const uint16_t blockAlign = numChannels * (bitsPerSample / 8);
  const uint32_t byteRate = sr * blockAlign;
  const uint32_t dataBytes = static_cast<uint32_t>(numFrames * blockAlign);
  const uint32_t riffSize = 4u + (8u + 16u) + (8u + dataBytes);

  out.write("RIFF", 4);
  writeLe32(out, riffSize);
  out.write("WAVE", 4);

  out.write("fmt ", 4);
  writeLe32(out, 16u);
  writeLe16(out, 3u); // WAVE_FORMAT_IEEE_FLOAT (unnormalized float32)
  writeLe16(out, numChannels);
  writeLe32(out, sr);
  writeLe32(out, byteRate);
  writeLe16(out, blockAlign);
  writeLe16(out, bitsPerSample);

  out.write("data", 4);
  writeLe32(out, dataBytes);
  for (size_t i = 0; i < numFrames; ++i) {
    float lr[2] = {left[i], right[i]};
    out.write(reinterpret_cast<const char*>(lr), sizeof(lr));
  }
  if (!out.good()) {
    if (outError) *outError = "Error writing WAV samples to: " + path.string();
    return false;
  }
  return true;
}

} // namespace warehouse::testbench
