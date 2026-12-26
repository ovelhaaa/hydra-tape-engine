#include "ComponentHandler.h"

namespace warehouse::testbench {

TestBenchComponentHandler::TestBenchComponentHandler() = default;
TestBenchComponentHandler::~TestBenchComponentHandler() = default;

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::queryInterface(
    const Steinberg::TUID iid, void** obj) {
  if (!obj) return Steinberg::kInvalidArgument;
  if (Steinberg::FUnknownPrivate::iidEqual(iid, Steinberg::FUnknown::iid) ||
      Steinberg::FUnknownPrivate::iidEqual(iid, Steinberg::Vst::IComponentHandler::iid)) {
    addRef();
    *obj = static_cast<Steinberg::Vst::IComponentHandler*>(this);
    return Steinberg::kResultOk;
  }
  if (Steinberg::FUnknownPrivate::iidEqual(iid, Steinberg::Vst::IComponentHandler2::iid)) {
    addRef();
    *obj = static_cast<Steinberg::Vst::IComponentHandler2*>(this);
    return Steinberg::kResultOk;
  }
  *obj = nullptr;
  return Steinberg::kNoInterface;
}

Steinberg::uint32 PLUGIN_API TestBenchComponentHandler::addRef() {
  return refCount_.fetch_add(1, std::memory_order_relaxed) + 1;
}

Steinberg::uint32 PLUGIN_API TestBenchComponentHandler::release() {
  const auto prev = refCount_.fetch_sub(1, std::memory_order_acq_rel);
  if (prev <= 1) {
    delete this;
    return 0;
  }
  return prev - 1;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::beginEdit(Steinberg::Vst::ParamID id) {
  std::lock_guard<std::mutex> lock(mutex_);
  ++beginCount_;
  auto& count = openGestures_[id];
  if (count > 0) {
    ++duplicateBeginCount_;
  }
  ++count;
  events_.push_back({HandlerEventKind::BeginEdit, id, 0.0, 0});
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::performEdit(
    Steinberg::Vst::ParamID id,
    Steinberg::Vst::ParamValue valueNormalized) {
  std::lock_guard<std::mutex> lock(mutex_);
  ++performCount_;
  events_.push_back({HandlerEventKind::PerformEdit, id, valueNormalized, 0});
  pendingProcessorEdits_.emplace_back(id, valueNormalized);
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::endEdit(Steinberg::Vst::ParamID id) {
  std::lock_guard<std::mutex> lock(mutex_);
  ++endCount_;
  auto it = openGestures_.find(id);
  if (it == openGestures_.end() || it->second <= 0) {
    ++endWithoutBeginCount_;
  } else {
    --it->second;
    if (it->second == 0) {
      openGestures_.erase(it);
    }
  }
  events_.push_back({HandlerEventKind::EndEdit, id, 0.0, 0});
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::restartComponent(Steinberg::int32 flags) {
  std::lock_guard<std::mutex> lock(mutex_);
  ++restartCount_;
  events_.push_back({HandlerEventKind::RestartComponent, 0, 0.0, flags});
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::setDirty(Steinberg::TBool state) {
  std::lock_guard<std::mutex> lock(mutex_);
  dirty_ = (state != 0);
  events_.push_back({HandlerEventKind::SetDirty, 0, dirty_ ? 1.0 : 0.0, 0});
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::requestOpenEditor(
    Steinberg::FIDString /*name*/) {
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::startGroupEdit() {
  std::lock_guard<std::mutex> lock(mutex_);
  ++openGroupEditDepth_;
  events_.push_back({HandlerEventKind::StartGroupEdit, 0, 0.0, openGroupEditDepth_});
  return Steinberg::kResultOk;
}

Steinberg::tresult PLUGIN_API TestBenchComponentHandler::finishGroupEdit() {
  std::lock_guard<std::mutex> lock(mutex_);
  --openGroupEditDepth_;
  events_.push_back({HandlerEventKind::FinishGroupEdit, 0, 0.0, openGroupEditDepth_});
  return Steinberg::kResultOk;
}

void TestBenchComponentHandler::resetLog() {
  std::lock_guard<std::mutex> lock(mutex_);
  events_.clear();
  openGestures_.clear();
  beginCount_ = 0;
  performCount_ = 0;
  endCount_ = 0;
  restartCount_ = 0;
  endWithoutBeginCount_ = 0;
  duplicateBeginCount_ = 0;
  openGroupEditDepth_ = 0;
}

std::vector<HandlerEvent> TestBenchComponentHandler::snapshotEvents() const {
  std::lock_guard<std::mutex> lock(mutex_);
  return events_;
}

std::vector<std::pair<Steinberg::Vst::ParamID, double>>
TestBenchComponentHandler::drainPendingProcessorEdits() {
  std::lock_guard<std::mutex> lock(mutex_);
  std::vector<std::pair<Steinberg::Vst::ParamID, double>> drained;
  drained.swap(pendingProcessorEdits_);
  return drained;
}

GestureAuditSummary TestBenchComponentHandler::auditGestures() const {
  std::lock_guard<std::mutex> lock(mutex_);
  GestureAuditSummary summary;
  summary.beginCount = beginCount_;
  summary.performCount = performCount_;
  summary.endCount = endCount_;
  summary.restartCount = restartCount_;
  summary.openGestureCount = openGestures_.size();
  summary.endWithoutBeginCount = endWithoutBeginCount_;
  summary.duplicateBeginCount = duplicateBeginCount_;
  summary.openGroupEditDepth = openGroupEditDepth_;
  return summary;
}

bool TestBenchComponentHandler::hasRecordedParamEdit(Steinberg::Vst::ParamID id) const {
  std::lock_guard<std::mutex> lock(mutex_);
  for (const auto& ev : events_) {
    if (ev.kind == HandlerEventKind::PerformEdit && ev.paramId == id) {
      return true;
    }
  }
  return false;
}

bool TestBenchComponentHandler::lastPerformedValue(
    Steinberg::Vst::ParamID id, double& outValue) const {
  std::lock_guard<std::mutex> lock(mutex_);
  for (auto it = events_.rbegin(); it != events_.rend(); ++it) {
    if (it->kind == HandlerEventKind::PerformEdit && it->paramId == id) {
      outValue = it->valueNormalized;
      return true;
    }
  }
  return false;
}

bool TestBenchComponentHandler::dirtyState() const noexcept {
  std::lock_guard<std::mutex> lock(mutex_);
  return dirty_;
}

} // namespace warehouse::testbench
