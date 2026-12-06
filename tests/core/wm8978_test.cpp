#include "hydra_wm8978.hpp"

#include <cstdio>
#include <vector>

using Codec = hydra::hardware::Wm8978;
#define CHECK(x) do { if (!(x)) { std::fprintf(stderr, "line %d: %s\n", __LINE__, #x); return 1; } } while (0)

struct Event {
  enum Kind { Probe, Write, Wait } kind;
  unsigned address, reg, value;
};

struct Fake {
  std::vector<Event> events;
  int failAt = -1;
  bool failAfter = false;
  bool faultSeen = false;

  Codec codec() {
    return Codec({send, wait, this, [](void* context) { static_cast<Fake*>(context)->faultSeen = true; }});
  }

  static uint8_t send(void* context, uint8_t address, const uint8_t* bytes, std::size_t size) {
    auto& fake = *static_cast<Fake*>(context);
    const int index = static_cast<int>(fake.events.size());
    if (!size) fake.events.push_back({Event::Probe, address, 0, 0});
    else fake.events.push_back({Event::Write, address, unsigned(bytes[0] >> 1),
                                (unsigned(bytes[0] & 1) << 8) | bytes[1]});
    return index == fake.failAt || (fake.failAfter && index >= fake.failAt) ? 2 : 0;
  }

  static void wait(void* context, unsigned ms) {
    static_cast<Fake*>(context)->events.push_back({Event::Wait, 0, 0, ms});
  }
};

int main() {
  uint8_t bytes[2] = {};
  CHECK(Codec::encode(0, 0, bytes) && bytes[0] == 0 && bytes[1] == 0);
  CHECK(Codec::encode(57, 0x1ff, bytes) && bytes[0] == 0x73 && bytes[1] == 0xff);
  CHECK(!Codec::encode(58, 0, bytes) && !Codec::encode(0, 512, bytes));

  Codec noBus({nullptr, nullptr, nullptr});
  CHECK(!noBus.begin() && noBus.error() == Codec::Error::BusUnavailable);

  Fake missing;
  missing.failAt = 0;
  auto absent = missing.codec();
  CHECK(!absent.begin() && !absent.probeAck() && !absent.ready() && absent.muted());
  CHECK(absent.error() == Codec::Error::Probe && absent.wireError() == 2);
  CHECK(!absent.setMute(false) && missing.events.size() == 1);

  Fake bus;
  auto codec = bus.codec();
  CHECK(codec.begin() && codec.ready() && codec.probeAck() && codec.muted());
  CHECK(bus.events.front().kind == Event::Probe);
  CHECK(bus.events[1].kind == Event::Write && bus.events[1].reg == 0 && bus.events[1].value == 0);
  CHECK(bus.events[2].reg == 10 && bus.events[2].value == 0x040);
  CHECK(codec.input() == Codec::Input::Off && !codec.micBias());
  CHECK(codec.shadow(2) == 0x180 && codec.shadow(3) == 0x00f);
  CHECK(codec.shadow(4) == 0x050 && codec.shadow(6) == 0 && codec.shadow(7) == 1);
  CHECK(codec.shadow(14) == 0 && codec.shadow(24) == 0 && codec.shadow(32) == 0 && codec.shadow(35) == 0);
  CHECK(codec.shadow(15) == Codec::unknown && codec.shadow(99) == Codec::unknown);
  CHECK(bus.events.back().kind == Event::Wait && bus.events.back().value >= 500);
  bool vmidSettled = false;
  for (size_t i = 0; i < bus.events.size(); ++i) {
    const auto& event = bus.events[i];
    if (event.kind != Event::Wait) CHECK(event.address == 0x1a);
    if (event.kind != Event::Write) continue;
    if (event.reg == 1 && event.value == 0x007) {
      CHECK(bus.events[i + 1].kind == Event::Wait && bus.events[i + 1].value >= 500);
      vmidSettled = true;
    }
    if (event.reg == 2) CHECK(vmidSettled && event.value == 0x180);
    if (event.reg == 3) CHECK((event.value & 0x1e0) == 0);
    // Inject a NACK at every initialization write, including reset.
    Fake failed;
    failed.failAt = static_cast<int>(i);
    auto broken = failed.codec();
    CHECK(!broken.begin() && broken.probeAck() && !broken.ready() && broken.muted());
    CHECK(broken.error() == Codec::Error::Write && broken.wireError() == 2);
    CHECK(broken.failedRegister() == int(event.reg));
    CHECK(broken.shadow(1) == 0 && broken.shadow(2) == 0 && broken.shadow(3) == 0);
    CHECK(!broken.setMute(false));
  }

  CHECK(codec.setMute(false) && !codec.muted());
  CHECK(codec.shadow(10) == 0 && (codec.shadow(53) & 0x040) == 0);
  const size_t lineStart = bus.events.size();
  CHECK(codec.setInput(Codec::Input::LineAux) && !codec.muted());
  CHECK(bus.events[lineStart].reg == 10 && bus.events[lineStart].value == 0x040);
  CHECK(bus.events.back().reg == 10 && bus.events.back().value == 0);
  CHECK(codec.shadow(2) == 0x1b3 && codec.shadow(44) == 0);
  CHECK(codec.shadow(47) == 2 && codec.shadow(48) == 2);
  CHECK(!codec.micBias());
  CHECK(codec.setInput(Codec::Input::LineL2R2) && codec.shadow(47) == 0x20);
  CHECK(!codec.setInput(Codec::Input::LineAux, true) && codec.error() == Codec::Error::InvalidArgument);
  CHECK(!codec.setInput(static_cast<Codec::Input>(99)));
  CHECK(codec.input() == Codec::Input::LineL2R2);

  CHECK(codec.setMute(true));
  CHECK(codec.setInput(Codec::Input::MicLeft, true) && codec.muted() && codec.micBias());
  CHECK(codec.shadow(44) == 3 && codec.shadow(2) == 0x195 && codec.shadow(1) == 0x1d);
  CHECK(codec.shadow(47) == 0 && (codec.shadow(45) & 0x3f) == 24);
  CHECK(codec.setInput(Codec::Input::MicRight) && codec.shadow(44) == 0x30);
  CHECK(codec.shadow(2) == 0x1aa && codec.shadow(1) == 0x0d);
  CHECK(codec.setInput(Codec::Input::Off) && codec.shadow(2) == 0x180);
  CHECK(codec.shadow(44) == 0 && codec.shadow(10) == 0x040);

  CHECK(codec.setMute(false));
  bus.failAt = static_cast<int>(bus.events.size() + 5);
  bus.failAfter = true;
  CHECK(!codec.setInput(Codec::Input::MicLeft));
  CHECK(codec.input() == Codec::Input::Off && !codec.ready() && codec.muted());
  CHECK(codec.error() == Codec::Error::Write && codec.failedRegister() == 1 && bus.faultSeen);
  CHECK(codec.shadow(1) == Codec::unknown && codec.shadow(2) == Codec::unknown);
  bus.failAt = -1;
  bus.failAfter = false;
  CHECK(codec.begin() && codec.shadow(0) == 0 && codec.muted());
  codec.shutdown();
  CHECK(!codec.ready() && codec.muted() && codec.shadow(2) == 0);
  std::puts("WM8978 I2C writes, reset, shadow, initialization, NACK and profiles PASS");
}
