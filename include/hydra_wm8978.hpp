#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

namespace hydra { namespace hardware {

class Wm8978 {
public:
  static constexpr uint8_t address = 0x1a;
  static constexpr int unknown = -1;
  // Routes describe chip pins. The operator selects one after tracing the module.
  enum class Input { Off, LineAux, LineL2R2, MicLeft, MicRight };
  enum class Error { None, InvalidArgument, BusUnavailable, Probe, Write };

  struct Transport {
    uint8_t (*send)(void*, uint8_t, const uint8_t*, std::size_t);
    void (*waitMs)(void*, unsigned);
    void* context;
    void (*onWriteFailure)(void*) = nullptr;
  };

  explicit Wm8978(Transport transport);
  bool begin();
  bool setInput(Input input, bool micBias = false);
  bool setMute(bool mute);
  void shutdown();

  bool ready() const { return ready_; }
  bool probeAck() const { return probeAck_; }
  bool muted() const { return muted_; } // Requested safety state; see error and shadow for ACKs.
  Input input() const { return input_; }
  bool micBias() const { return micBias_; }
  Error error() const { return error_; }
  uint8_t wireError() const { return wireError_; }
  int failedRegister() const { return failedRegister_; }
  int shadow(unsigned reg) const;
  static bool encode(unsigned reg, unsigned value, uint8_t (&bytes)[2]);

private:
  bool write(unsigned reg, unsigned value);
  bool outputMute(bool mute);
  bool failSafe();
  void clearError();

  Transport bus_;
  std::array<int16_t, 58> shadow_;
  Input input_ = Input::Off;
  Error error_ = Error::None;
  int failedRegister_ = unknown;
  uint8_t wireError_ = 0;
  bool probeAck_ = false;
  bool ready_ = false;
  bool muted_ = true;
  bool micBias_ = false;
};

}} // namespace hydra::hardware
