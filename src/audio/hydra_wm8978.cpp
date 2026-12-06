#include "hydra_audio_backend.hpp"

#if HYDRA_AUDIO_HAS_WM8978 || !defined(ARDUINO)
#include "hydra_wm8978.hpp"

namespace hydra { namespace hardware {
namespace {
constexpr unsigned reset = 0;
constexpr unsigned power1 = 1, power2 = 2, power3 = 3;
constexpr unsigned dacControl = 10;
constexpr unsigned inputControl = 44, pgaL = 45, pgaR = 46;
constexpr unsigned boostL = 47, boostR = 48, outputL = 52, outputR = 53;
constexpr unsigned bufferEnable = 0x004, biasEnable = 0x008, micBiasEnable = 0x010;
constexpr unsigned vmidFast = 0x003, vmidRun = 0x001; // 5 kΩ startup, 50 kΩ run
constexpr unsigned reference = bufferEnable | biasEnable | vmidRun;
constexpr unsigned headphonePower = 0x180, dacAndMixers = 0x00f;
constexpr unsigned softMute = 0x040, analogMute = 0x040;
constexpr unsigned pairUpdate = 0x100, zeroCross = 0x080;
constexpr unsigned outputVolume = 57 - 18; // 0 dB at code 57
constexpr unsigned micGain = 16 + 8; // +6 dB, 0.75 dB steps
constexpr unsigned adcL = 0x001, adcR = 0x002;
constexpr unsigned pgaPowerL = 0x004, pgaPowerR = 0x008;
constexpr unsigned boostPowerL = 0x010, boostPowerR = 0x020;
}

Wm8978::Wm8978(Transport transport) : bus_(transport) {
  shadow_.fill(unknown);
}

bool Wm8978::encode(unsigned reg, unsigned value, uint8_t (&bytes)[2]) {
  if (reg >= 58 || value > 0x1ff) return false;
  bytes[0] = static_cast<uint8_t>((reg << 1) | (value >> 8));
  bytes[1] = static_cast<uint8_t>(value);
  return true;
}

int Wm8978::shadow(unsigned reg) const {
  return reg < shadow_.size() ? shadow_[reg] : unknown;
}

void Wm8978::clearError() {
  error_ = Error::None;
  wireError_ = 0;
  failedRegister_ = unknown;
}

bool Wm8978::write(unsigned reg, unsigned value) {
  uint8_t bytes[2];
  if (!encode(reg, value, bytes)) {
    error_ = Error::InvalidArgument;
    return false;
  }
  const uint8_t result = bus_.send(bus_.context, address, bytes, sizeof(bytes));
  if (reg == reset) shadow_.fill(unknown);
  if (result) {
    shadow_[reg] = unknown;
    error_ = Error::Write;
    wireError_ = result;
    failedRegister_ = reg;
    if (bus_.onWriteFailure) bus_.onWriteFailure(bus_.context);
    return false;
  }
  // Store ACKed commands, including write-only update strobes. Untouched reset
  // defaults stay unknown in this map, which is never read back from the chip.
  shadow_[reg] = static_cast<int16_t>(value);
  return true;
}

bool Wm8978::begin() {
  clearError();
  ready_ = false;
  muted_ = true;
  probeAck_ = false;
  input_ = Input::Off;
  micBias_ = false;
  shadow_.fill(unknown);
  if (!bus_.send || !bus_.waitMs) {
    error_ = Error::BusUnavailable;
    return false;
  }
  wireError_ = bus_.send(bus_.context, address, nullptr, 0);
  if (wireError_) {
    error_ = Error::Probe;
    return false;
  }
  probeAck_ = true;
  if (!write(reset, 0)) return failSafe();

  // Wolfson Rev 4.5, Tables 19/20 and non-boost power-up sequence.
  if (!outputMute(true) ||
      !write(54, analogMute) || !write(55, analogMute | pairUpdate) ||
      !write(56, 0x040) || !write(57, 0x040) ||
      !write(4, 0x050) || // I2S Philips, 24-bit, default polarity
      !write(6, 0) ||     // External MCLK /1, clock slave, PLL unused
      !write(7, 1) ||     // 44.1/48 kHz coefficients; zero-cross timeout enabled
      !write(14, 0) ||    // ADC HPF off, default 64x oversampling
      !write(24, 0) || !write(32, 0) || !write(35, 0) || // Limiter, ALC, gate
      !write(41, 0) ||    // 3D enhancement off; EQ flat at reset
      !write(49, 0x002) || // Thermal shutdown on, output boost off
      !write(50, 1) || !write(51, 1) || // DAC only, no analogue bypass
      !write(inputControl, 0) || !write(pgaL, analogMute) ||
      !write(pgaR, analogMute | pairUpdate) ||
      !write(boostL, 0) || !write(boostR, 0) ||
      !write(power3, dacAndMixers) || !write(power1, bufferEnable | vmidFast)) {
    return failSafe();
  }
  bus_.waitMs(bus_.context, 600); // Nominal 500 ms; verify module VMID on hardware.
  if (!write(power1, reference) || !write(power2, headphonePower)) return failSafe();
  bus_.waitMs(bus_.context, 600); // Let the headphone output midrail settle while muted.
  ready_ = true;
  return true;
}

bool Wm8978::outputMute(bool mute) {
  const unsigned volume = outputVolume | zeroCross | (mute ? analogMute : 0);
  if (mute) {
    if (!write(dacControl, softMute)) return false;
    if (!muted_) bus_.waitMs(bus_.context, 20);
  }
  if (!write(outputL, volume) || !write(outputR, volume | pairUpdate)) return false;
  if (!mute && !write(dacControl, 0)) return false;
  muted_ = mute;
  return true;
}

bool Wm8978::setMute(bool mute) {
  if (!ready_) return false;
  clearError();
  return outputMute(mute) || failSafe();
}

bool Wm8978::setInput(Input input, bool micBias) {
  if (!ready_) return false;
  clearError();
  const bool leftMic = input == Input::MicLeft;
  const bool rightMic = input == Input::MicRight;
  const bool mic = leftMic || rightMic;
  const bool line = input == Input::LineAux || input == Input::LineL2R2;
  if ((!line && !mic && input != Input::Off) || (micBias && !mic)) {
    error_ = Error::InvalidArgument;
    return false;
  }
  if (input == input_ && micBias == micBias_) return true;

  const bool restoreOutput = !muted_;
  const unsigned inputPower = line ? adcL | adcR | boostPowerL | boostPowerR
                                    : leftMic ? adcL | pgaPowerL | boostPowerL
                                    : rightMic ? adcR | pgaPowerR | boostPowerR : 0;
  const unsigned lineGain = input == Input::LineAux ? 0x002
                          : input == Input::LineL2R2 ? 0x020 : 0; // -9 dB
  if (!outputMute(true)) return failSafe();
  if (!write(power2, headphonePower) ||
      !write(power1, reference | (micBias ? micBiasEnable : 0)) ||
      !write(inputControl, leftMic ? 0x003 : rightMic ? 0x030 : 0) ||
      !write(pgaL, leftMic ? micGain | zeroCross : analogMute) ||
      !write(pgaR, pairUpdate | (rightMic ? micGain | zeroCross : analogMute)) ||
      !write(boostL, lineGain) || !write(boostR, lineGain) ||
      !write(power2, headphonePower | inputPower)) return failSafe();
  bus_.waitMs(bus_.context, 100); // ADC/bias and DMA queue settling; measure module pops.
  if (restoreOutput && !outputMute(false)) return failSafe();
  input_ = input;
  micBias_ = micBias;
  return true;
}

void Wm8978::shutdown() {
  if (!probeAck_) return;
  // Continue after NACK so later power-down writes still get a chance.
  clearError();
  Error firstError = Error::None;
  uint8_t firstWireError = 0;
  int firstFailedRegister = unknown;
  const auto silence = [&](unsigned reg, unsigned value) {
    if (!write(reg, value) && firstError == Error::None) {
      firstError = error_;
      firstWireError = wireError_;
      firstFailedRegister = failedRegister_;
    }
  };
  silence(dacControl, softMute);
  bus_.waitMs(bus_.context, 20);
  silence(outputL, outputVolume | analogMute);
  silence(outputR, outputVolume | analogMute | pairUpdate);
  silence(power1, 0);
  silence(power2, 0);
  silence(power3, 0);
  error_ = firstError;
  wireError_ = firstWireError;
  failedRegister_ = firstFailedRegister;
  ready_ = false;
  muted_ = true;
  input_ = Input::Off;
  micBias_ = false;
}

bool Wm8978::failSafe() {
  const Error error = error_;
  const uint8_t wireError = wireError_;
  const int failedRegister = failedRegister_;
  shutdown();
  error_ = error;
  wireError_ = wireError;
  failedRegister_ = failedRegister;
  return false;
}

}} // namespace hydra::hardware
#endif
