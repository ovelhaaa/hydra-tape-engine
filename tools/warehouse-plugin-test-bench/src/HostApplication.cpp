#include "HostApplication.h"

#include "pluginterfaces/base/ustring.h"

namespace warehouse::testbench {

TestBenchHostApplication::TestBenchHostApplication() = default;

Steinberg::tresult PLUGIN_API TestBenchHostApplication::getName(Steinberg::Vst::String128 name) {
  if (!name) return Steinberg::kInvalidArgument;
  Steinberg::UString str(name, 128);
  str.fromAscii("Warehouse Plugin Test Bench");
  return Steinberg::kResultTrue;
}

} // namespace warehouse::testbench
