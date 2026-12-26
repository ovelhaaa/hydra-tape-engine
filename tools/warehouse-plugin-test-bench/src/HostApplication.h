/**
 * Warehouse Plugin Test Bench — Steinberg VST3 HostApplication
 *
 * Minimal, standards-compliant IHostApplication implementation wrapping
 * Steinberg::Vst::HostApplication for dynamic binary VST3 plugin hosting.
 */

#ifndef WAREHOUSE_TEST_BENCH_HOST_APPLICATION_H
#define WAREHOUSE_TEST_BENCH_HOST_APPLICATION_H

#include "public.sdk/source/vst/hosting/hostclasses.h"

namespace warehouse::testbench {

class TestBenchHostApplication : public Steinberg::Vst::HostApplication {
 public:
  TestBenchHostApplication();
  ~TestBenchHostApplication() override = default;

  Steinberg::tresult PLUGIN_API getName(Steinberg::Vst::String128 name) override;
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_HOST_APPLICATION_H */
