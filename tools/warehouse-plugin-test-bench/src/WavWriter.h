/**
 * Warehouse Plugin Test Bench — Unnormalized WAV Writer & Deterministic Signal Generators
 *
 * Pure C++20 RIFF/WAVE writer (IEEE float32 stereo, zero automatic normalization
 * so gain-related defects are never concealed) + deterministic synthetic signal
 * generators + audio metrics analyzer.
 */

#ifndef WAREHOUSE_TEST_BENCH_WAV_WRITER_H
#define WAREHOUSE_TEST_BENCH_WAV_WRITER_H

#include "TestBenchTypes.h"

#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>

namespace warehouse::testbench {

enum class TestSignalKind : uint8_t {
  Silence = 0,
  StereoImpulse = 1,
  LeftOnlyImpulse = 2,
  RightOnlyImpulse = 3,
  Sine440 = 4,
  WhiteNoise = 5,
  LogSweep = 6,
  TransientBurst = 7,
  LowLevelSignal = 8,
};

/** Generates deterministic stereo synthetic test signals (no external audio assets). */
void generateTestSignal(
    TestSignalKind kind,
    double sampleRate,
    size_t numFrames,
    uint32_t seed,
    std::vector<float>& outL,
    std::vector<float>& outR);

/** Analyzes stereo buffers for numerical integrity, peaks, RMS, DC, correlation & denormals. */
AudioAnalysisMetrics analyzeStereoAudio(
    const float* left,
    const float* right,
    size_t numFrames,
    double processingTimeUs = 0.0,
    uint32_t latencySamples = 0,
    uint32_t tailSamples = 0);

/** Extracts a compact downsampled peak envelope for HTML inline SVG waveform preview. */
std::vector<float> extractWaveformPreview(
    const float* left,
    const float* right,
    size_t numFrames,
    size_t numBins = 96);

/** Writes unnormalized IEEE float32 stereo WAV (never rescales or clips signal). */
bool writeWavFloat32Stereo(
    const std::filesystem::path& path,
    double sampleRate,
    const float* left,
    const float* right,
    size_t numFrames,
    std::string* outError = nullptr);

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_WAV_WRITER_H */
