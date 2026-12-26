/**
 * Warehouse Plugin Test Bench — Realistic VST3 IComponentHandler / IComponentHandler2
 *
 * Records all edit gestures, validates balanced beginEdit/endEdit lifecycles,
 * tracks restartComponent notifications, and queues performEdit parameter changes
 * for delivery into IAudioProcessor::process() on the next audio block (matching
 * real DAW host semantics rather than assuming controller edits touch DSP directly).
 */

#ifndef WAREHOUSE_TEST_BENCH_COMPONENT_HANDLER_H
#define WAREHOUSE_TEST_BENCH_COMPONENT_HANDLER_H

#include "pluginterfaces/base/funknown.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"

#include <atomic>
#include <cstdint>
#include <map>
#include <mutex>
#include <utility>
#include <vector>

namespace warehouse::testbench {

enum class HandlerEventKind : uint8_t {
  BeginEdit = 0,
  PerformEdit = 1,
  EndEdit = 2,
  RestartComponent = 3,
  SetDirty = 4,
  StartGroupEdit = 5,
  FinishGroupEdit = 6,
};

struct HandlerEvent {
  HandlerEventKind kind = HandlerEventKind::PerformEdit;
  Steinberg::Vst::ParamID paramId = 0;
  double valueNormalized = 0.0;
  int32_t flags = 0;
};

struct GestureAuditSummary {
  size_t beginCount = 0;
  size_t performCount = 0;
  size_t endCount = 0;
  size_t restartCount = 0;
  size_t openGestureCount = 0;
  size_t endWithoutBeginCount = 0;
  size_t duplicateBeginCount = 0;
  int32_t openGroupEditDepth = 0;
  bool clean() const noexcept {
    return openGestureCount == 0 && endWithoutBeginCount == 0 &&
           duplicateBeginCount == 0 && openGroupEditDepth == 0;
  }
};

class TestBenchComponentHandler final
    : public Steinberg::Vst::IComponentHandler,
      public Steinberg::Vst::IComponentHandler2 {
 public:
  TestBenchComponentHandler();
  ~TestBenchComponentHandler();

  // FUnknown
  Steinberg::tresult PLUGIN_API queryInterface(const Steinberg::TUID iid, void** obj) override;
  Steinberg::uint32 PLUGIN_API addRef() override;
  Steinberg::uint32 PLUGIN_API release() override;

  // IComponentHandler
  Steinberg::tresult PLUGIN_API beginEdit(Steinberg::Vst::ParamID id) override;
  Steinberg::tresult PLUGIN_API performEdit(
      Steinberg::Vst::ParamID id,
      Steinberg::Vst::ParamValue valueNormalized) override;
  Steinberg::tresult PLUGIN_API endEdit(Steinberg::Vst::ParamID id) override;
  Steinberg::tresult PLUGIN_API restartComponent(Steinberg::int32 flags) override;

  // IComponentHandler2
  Steinberg::tresult PLUGIN_API setDirty(Steinberg::TBool state) override;
  Steinberg::tresult PLUGIN_API requestOpenEditor(Steinberg::FIDString name) override;
  Steinberg::tresult PLUGIN_API startGroupEdit() override;
  Steinberg::tresult PLUGIN_API finishGroupEdit() override;

  // Host inspection & queue management
  void resetLog();
  std::vector<HandlerEvent> snapshotEvents() const;
  std::vector<std::pair<Steinberg::Vst::ParamID, double>> drainPendingProcessorEdits();
  GestureAuditSummary auditGestures() const;
  bool hasRecordedParamEdit(Steinberg::Vst::ParamID id) const;
  bool lastPerformedValue(Steinberg::Vst::ParamID id, double& outValue) const;
  bool dirtyState() const noexcept;

 private:
  std::atomic<Steinberg::uint32> refCount_{1};
  mutable std::mutex mutex_;
  std::vector<HandlerEvent> events_;
  std::vector<std::pair<Steinberg::Vst::ParamID, double>> pendingProcessorEdits_;
  std::map<Steinberg::Vst::ParamID, int32_t> openGestures_;
  size_t beginCount_ = 0;
  size_t performCount_ = 0;
  size_t endCount_ = 0;
  size_t restartCount_ = 0;
  size_t endWithoutBeginCount_ = 0;
  size_t duplicateBeginCount_ = 0;
  int32_t openGroupEditDepth_ = 0;
  bool dirty_ = false;
};

} // namespace warehouse::testbench

#endif /* WAREHOUSE_TEST_BENCH_COMPONENT_HANDLER_H */
