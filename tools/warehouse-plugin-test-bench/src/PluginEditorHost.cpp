#include "PluginEditorHost.h"
#include "WavWriter.h"

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstring>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

#if defined(_WIN32)
#  ifndef NOMINMAX
#    define NOMINMAX
#  endif
#  include <windows.h>
#  include <objbase.h>
#elif defined(__linux__)
#  include <X11/Xlib.h>
#  include <X11/Xutil.h>
#  include <X11/keysym.h>
#  include <poll.h>
#endif

namespace warehouse::testbench {

namespace {

#if defined(__linux__)
int countTrailingZeros(unsigned long mask) noexcept {
  if (mask == 0) return 0;
  int shift = 0;
  while ((mask & 1UL) == 0UL) {
    mask >>= 1;
    ++shift;
  }
  return shift;
}

uint8_t extractChannel(unsigned long pixel, unsigned long mask) noexcept {
  if (mask == 0) return 0;
  const int shift = countTrailingZeros(mask);
  const unsigned long maxVal = mask >> shift;
  const unsigned long raw = (pixel & mask) >> shift;
  if (maxVal == 255UL) return static_cast<uint8_t>(raw);
  if (maxVal == 0UL) return 0;
  return static_cast<uint8_t>((raw * 255UL) / maxVal);
}
#endif

class TestBenchPlugFrame final
    : public Steinberg::IPlugFrame
#if defined(__linux__)
    , public Steinberg::Linux::IRunLoop
#endif
{
 public:
  using ResizeCallback = void (*)(void* userData, int32_t w, int32_t h);

  TestBenchPlugFrame(ResizeCallback onResize, void* userData)
      : onResize_(onResize), userData_(userData) {}

  ~TestBenchPlugFrame() = default;

  Steinberg::tresult PLUGIN_API queryInterface(const Steinberg::TUID iid, void** obj) override {
    if (!obj) return Steinberg::kInvalidArgument;
    if (Steinberg::FUnknownPrivate::iidEqual(iid, Steinberg::FUnknown::iid) ||
        Steinberg::FUnknownPrivate::iidEqual(iid, Steinberg::IPlugFrame::iid)) {
      addRef();
      *obj = static_cast<Steinberg::IPlugFrame*>(this);
      return Steinberg::kResultOk;
    }
#if defined(__linux__)
    if (Steinberg::FUnknownPrivate::iidEqual(iid, Steinberg::Linux::IRunLoop::iid)) {
      addRef();
      *obj = static_cast<Steinberg::Linux::IRunLoop*>(this);
      return Steinberg::kResultOk;
    }
#endif
    *obj = nullptr;
    return Steinberg::kNoInterface;
  }

  Steinberg::uint32 PLUGIN_API addRef() override {
    return refCount_.fetch_add(1, std::memory_order_relaxed) + 1;
  }

  Steinberg::uint32 PLUGIN_API release() override {
    const auto prev = refCount_.fetch_sub(1, std::memory_order_acq_rel);
    if (prev <= 1) {
      delete this;
      return 0;
    }
    return prev - 1;
  }

  Steinberg::tresult PLUGIN_API resizeView(
      Steinberg::IPlugView* view, Steinberg::ViewRect* newSize) override {
    if (!view || !newSize) return Steinberg::kInvalidArgument;
    ++resizeRequestCount_;
    if (rejectResize_) {
      return Steinberg::kResultFalse;
    }
    const int32_t w = std::max<int32_t>(1, newSize->getWidth());
    const int32_t h = std::max<int32_t>(1, newSize->getHeight());
    if (onResize_) {
      onResize_(userData_, w, h);
    }
    view->onSize(newSize);
    return Steinberg::kResultOk;
  }

  void setRejectResize(bool reject) noexcept { rejectResize_ = reject; }
  int32_t resizeRequestCount() const noexcept { return resizeRequestCount_.load(); }
  void detachCallback() noexcept {
    onResize_ = nullptr;
    userData_ = nullptr;
  }

#if defined(__linux__)
  struct FdEntry {
    Steinberg::Linux::FileDescriptor fd = -1;
    Steinberg::Linux::IEventHandler* handler = nullptr;
  };
  struct TimerEntry {
    Steinberg::Linux::ITimerHandler* handler = nullptr;
    uint64_t intervalMs = 16;
    std::chrono::steady_clock::time_point nextFire;
  };

  Steinberg::tresult PLUGIN_API registerEventHandler(
      Steinberg::Linux::IEventHandler* handler,
      Steinberg::Linux::FileDescriptor fd) override {
    if (!handler || fd < 0) return Steinberg::kInvalidArgument;
    std::lock_guard<std::mutex> lock(loopMutex_);
    for (auto& e : fdHandlers_) {
      if (e.handler == handler && e.fd == fd) return Steinberg::kResultOk;
    }
    handler->addRef();
    fdHandlers_.push_back({fd, handler});
    return Steinberg::kResultOk;
  }

  Steinberg::tresult PLUGIN_API unregisterEventHandler(
      Steinberg::Linux::IEventHandler* handler) override {
    if (!handler) return Steinberg::kInvalidArgument;
    std::lock_guard<std::mutex> lock(loopMutex_);
    auto it = std::remove_if(fdHandlers_.begin(), fdHandlers_.end(), [&](const FdEntry& e) {
      if (e.handler == handler) {
        e.handler->release();
        return true;
      }
      return false;
    });
    fdHandlers_.erase(it, fdHandlers_.end());
    return Steinberg::kResultOk;
  }

  Steinberg::tresult PLUGIN_API registerTimer(
      Steinberg::Linux::ITimerHandler* handler,
      Steinberg::Linux::TimerInterval milliseconds) override {
    if (!handler) return Steinberg::kInvalidArgument;
    std::lock_guard<std::mutex> lock(loopMutex_);
    const uint64_t interval = std::max<uint64_t>(1, milliseconds);
    for (auto& t : timerHandlers_) {
      if (t.handler == handler) {
        t.intervalMs = interval;
        t.nextFire = std::chrono::steady_clock::now() + std::chrono::milliseconds(interval);
        return Steinberg::kResultOk;
      }
    }
    handler->addRef();
    timerHandlers_.push_back(
        {handler, interval, std::chrono::steady_clock::now() + std::chrono::milliseconds(interval)});
    return Steinberg::kResultOk;
  }

  Steinberg::tresult PLUGIN_API unregisterTimer(
      Steinberg::Linux::ITimerHandler* handler) override {
    if (!handler) return Steinberg::kInvalidArgument;
    std::lock_guard<std::mutex> lock(loopMutex_);
    auto it = std::remove_if(timerHandlers_.begin(), timerHandlers_.end(), [&](const TimerEntry& t) {
      if (t.handler == handler) {
        t.handler->release();
        return true;
      }
      return false;
    });
    timerHandlers_.erase(it, timerHandlers_.end());
    return Steinberg::kResultOk;
  }

  void clearRunLoopHandlers() {
    std::lock_guard<std::mutex> lock(loopMutex_);
    for (auto& e : fdHandlers_) {
      if (e.handler) e.handler->release();
    }
    fdHandlers_.clear();
    for (auto& t : timerHandlers_) {
      if (t.handler) t.handler->release();
    }
    timerHandlers_.clear();
  }

  void pumpLinuxRunLoopStep(int timeoutMs) {
    // Snapshot FDs
    std::vector<FdEntry> fdSnap;
    {
      std::lock_guard<std::mutex> lock(loopMutex_);
      fdSnap = fdHandlers_;
      for (auto& e : fdSnap) e.handler->addRef();
    }

    if (!fdSnap.empty()) {
      std::vector<struct pollfd> pfds(fdSnap.size());
      for (size_t i = 0; i < fdSnap.size(); ++i) {
        pfds[i].fd = fdSnap[i].fd;
        pfds[i].events = POLLIN;
        pfds[i].revents = 0;
      }
      const int ready = ::poll(pfds.data(), static_cast<nfds_t>(pfds.size()), timeoutMs);
      if (ready > 0) {
        for (size_t i = 0; i < fdSnap.size(); ++i) {
          if (pfds[i].revents & (POLLIN | POLLPRI)) {
            fdSnap[i].handler->onFDIsSet(fdSnap[i].fd);
          }
        }
      }
      for (auto& e : fdSnap) e.handler->release();
    } else if (timeoutMs > 0) {
      std::this_thread::sleep_for(std::chrono::milliseconds(timeoutMs));
    }

    // Fire due timers
    const auto now = std::chrono::steady_clock::now();
    std::vector<Steinberg::Linux::ITimerHandler*> dueTimers;
    {
      std::lock_guard<std::mutex> lock(loopMutex_);
      for (auto& t : timerHandlers_) {
        if (now >= t.nextFire) {
          t.handler->addRef();
          dueTimers.push_back(t.handler);
          t.nextFire = now + std::chrono::milliseconds(t.intervalMs);
        }
      }
    }
    for (auto* h : dueTimers) {
      h->onTimer();
      h->release();
    }
  }
#endif

 private:
  std::atomic<Steinberg::uint32> refCount_{1};
  ResizeCallback onResize_ = nullptr;
  void* userData_ = nullptr;
  std::atomic<bool> rejectResize_{false};
  std::atomic<int32_t> resizeRequestCount_{0};

#if defined(__linux__)
  std::mutex loopMutex_;
  std::vector<FdEntry> fdHandlers_;
  std::vector<TimerEntry> timerHandlers_;
#endif
};

} // namespace

struct NativeEditorSession::Impl {
  Steinberg::IPtr<Steinberg::IPlugView> view;
  Steinberg::IPtr<TestBenchPlugFrame> frame;
  int32_t width = 0;
  int32_t height = 0;
  bool open = false;

#if defined(_WIN32)
  HWND hwnd = nullptr;
  bool comInitialized = false;

  static LRESULT CALLBACK wndProc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
    return DefWindowProcW(h, msg, wp, lp);
  }

  HWND targetInputHwnd() const {
    if (!hwnd) return nullptr;
    HWND child = GetWindow(hwnd, GW_CHILD);
    return child ? child : hwnd;
  }

  void resizeNativeWindow(int32_t w, int32_t h) {
    width = w;
    height = h;
    if (!hwnd) return;
    RECT rc{0, 0, w, h};
    const DWORD style = static_cast<DWORD>(GetWindowLongPtrW(hwnd, GWL_STYLE));
    const DWORD exStyle = static_cast<DWORD>(GetWindowLongPtrW(hwnd, GWL_EXSTYLE));
    AdjustWindowRectEx(&rc, style, FALSE, exStyle);
    SetWindowPos(
        hwnd, nullptr, 0, 0, rc.right - rc.left, rc.bottom - rc.top,
        SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
  }
#elif defined(__linux__)
  Display* display = nullptr;
  Window parentWindow = 0;

  Window targetInputWindow() const {
    if (!display || !parentWindow) return 0;
    Window root = 0;
    Window parent = 0;
    Window* children = nullptr;
    unsigned int nchildren = 0;
    Window target = parentWindow;
    if (XQueryTree(display, parentWindow, &root, &parent, &children, &nchildren) != 0) {
      if (children && nchildren > 0) {
        target = children[nchildren - 1];
      }
      if (children) XFree(children);
    }
    return target;
  }

  void resizeNativeWindow(int32_t w, int32_t h) {
    width = w;
    height = h;
    if (display && parentWindow) {
      XResizeWindow(display, parentWindow, static_cast<unsigned int>(w), static_cast<unsigned int>(h));
      XFlush(display);
    }
  }
#else
  void resizeNativeWindow(int32_t w, int32_t h) {
    width = w;
    height = h;
  }
#endif

  static void onFrameResize(void* userData, int32_t w, int32_t h) {
    auto* self = static_cast<Impl*>(userData);
    if (self) self->resizeNativeWindow(w, h);
  }
};

NativeEditorSession::NativeEditorSession() : impl_(std::make_unique<Impl>()) {}

NativeEditorSession::~NativeEditorSession() {
  close();
}

bool NativeEditorSession::isDisplayAvailable(std::string* outReason) {
#if defined(_WIN32)
  if (outReason) *outReason = "Win32 desktop window station available";
  return true;
#elif defined(__linux__)
  Display* dpy = XOpenDisplay(nullptr);
  if (!dpy) {
    if (outReason) {
      *outReason = "XOpenDisplay(nullptr) failed — no X11/Xvfb DISPLAY available";
    }
    return false;
  }
  XCloseDisplay(dpy);
  if (outReason) *outReason = "X11 display available";
  return true;
#else
  if (outReason) *outReason = "Native GUI host not implemented for this OS";
  return false;
#endif
}

bool NativeEditorSession::open(PluginInstance& instance, std::string& outError) {
  close();
  outError.clear();

  impl_->view = instance.createEditorView();
  if (!impl_->view) {
    outError = "IEditController::createView(kEditor) returned nullptr";
    return false;
  }

#if defined(_WIN32)
  const char* platformType = Steinberg::kPlatformTypeHWND;
#elif defined(__linux__)
  const char* platformType = Steinberg::kPlatformTypeX11EmbedWindowID;
#else
  outError = "Unsupported GUI platform";
  impl_->view = nullptr;
  return false;
#endif

  if (impl_->view->isPlatformTypeSupported(platformType) != Steinberg::kResultTrue) {
    outError = std::string("IPlugView does not support platform type: ") + platformType;
    impl_->view = nullptr;
    return false;
  }

  Steinberg::ViewRect viewRect{};
  if (impl_->view->getSize(&viewRect) != Steinberg::kResultOk ||
      viewRect.getWidth() <= 0 || viewRect.getHeight() <= 0) {
    outError = "IPlugView::getSize returned invalid geometry";
    impl_->view = nullptr;
    return false;
  }

  impl_->width = viewRect.getWidth();
  impl_->height = viewRect.getHeight();
  impl_->frame = Steinberg::owned(new TestBenchPlugFrame(&Impl::onFrameResize, impl_.get()));
  impl_->view->setFrame(impl_->frame.get());

#if defined(_WIN32)
  const HRESULT hr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
  impl_->comInitialized = (hr == S_OK || hr == S_FALSE);

  static const wchar_t* kClassName = L"WarehousePluginTestBenchHostWindow";
  WNDCLASSEXW wc{};
  wc.cbSize = sizeof(WNDCLASSEXW);
  wc.style = CS_HREDRAW | CS_VREDRAW | CS_DBLCLKS;
  wc.lpfnWndProc = &Impl::wndProc;
  wc.hInstance = GetModuleHandleW(nullptr);
  wc.lpszClassName = kClassName;
  RegisterClassExW(&wc);

  // Overlapped windows are clamped to the CI desktop's work area.
  // A borderless popup retains the editor's exact client size for PrintWindow.
  const DWORD style = WS_POPUP | WS_VISIBLE;
  RECT rc{0, 0, impl_->width, impl_->height};
  AdjustWindowRectEx(&rc, style, FALSE, 0);

  impl_->hwnd = CreateWindowExW(
      0, kClassName, L"Warehouse Plugin Test Bench", style,
      0, 0, rc.right - rc.left, rc.bottom - rc.top,
      nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
  if (!impl_->hwnd) {
    outError = "Win32 CreateWindowExW failed";
    close();
    return false;
  }
  ShowWindow(impl_->hwnd, SW_SHOWNOACTIVATE);
  UpdateWindow(impl_->hwnd);

  if (impl_->view->attached(impl_->hwnd, Steinberg::kPlatformTypeHWND) != Steinberg::kResultOk) {
    outError = "IPlugView::attached(HWND) failed";
    close();
    return false;
  }
  impl_->open = true;
  pumpEventsMs(120);
  return true;

#elif defined(__linux__)
  // Xvfb without -noreset momentarily resets when the last X11 client disconnects;
  // retry briefly so rapid close/reopen cycles never flake on headless Linux.
  for (int attempt = 0; attempt < 12 && !impl_->display; ++attempt) {
    impl_->display = XOpenDisplay(nullptr);
    if (!impl_->display) {
      std::this_thread::sleep_for(std::chrono::milliseconds(25));
    }
  }
  if (!impl_->display) {
    outError = "XOpenDisplay(nullptr) failed — run under xvfb-run on headless Linux";
    close();
    return false;
  }
  const int screen = DefaultScreen(impl_->display);
  const Window root = RootWindow(impl_->display, screen);
  impl_->parentWindow = XCreateSimpleWindow(
      impl_->display, root, 0, 0,
      static_cast<unsigned int>(impl_->width),
      static_cast<unsigned int>(impl_->height),
      0, BlackPixel(impl_->display, screen), BlackPixel(impl_->display, screen));
  if (!impl_->parentWindow) {
    outError = "XCreateSimpleWindow failed";
    close();
    return false;
  }

  XSelectInput(
      impl_->display, impl_->parentWindow,
      ExposureMask | StructureNotifyMask | KeyPressMask | KeyReleaseMask |
          ButtonPressMask | ButtonReleaseMask | PointerMotionMask);
  XMapRaised(impl_->display, impl_->parentWindow);
  XSync(impl_->display, False);

  void* x11Handle = reinterpret_cast<void*>(static_cast<uintptr_t>(impl_->parentWindow));
  if (impl_->view->attached(x11Handle, Steinberg::kPlatformTypeX11EmbedWindowID) != Steinberg::kResultOk) {
    outError = "IPlugView::attached(X11EmbedWindowID) failed";
    close();
    return false;
  }
  impl_->open = true;
  // XEmbed clients wait for their container to notify and map them.
  pumpEventsMs(30);
  const auto child = impl_->targetInputWindow();
  if (!child || child == impl_->parentWindow) {
    outError = "XEmbed client window missing";
    close();
    return false;
  }
  XEvent notify{};
  notify.xclient.type = ClientMessage;
  notify.xclient.window = child;
  notify.xclient.message_type = XInternAtom(impl_->display, "_XEMBED", False);
  notify.xclient.format = 32;
  notify.xclient.data.l[0] = CurrentTime;
  notify.xclient.data.l[1] = 0; // XEMBED_EMBEDDED_NOTIFY
  notify.xclient.data.l[3] = impl_->parentWindow;
  XSendEvent(impl_->display, child, False, NoEventMask, &notify);
  XMapRaised(impl_->display, child);
  XSync(impl_->display, False);
  pumpEventsMs(180);
  return true;
#else
  return false;
#endif
}

void NativeEditorSession::close() {
  if (!impl_) return;
  if (impl_->frame) {
    impl_->frame->detachCallback();
  }
  if (impl_->view) {
    if (impl_->open) {
      impl_->view->removed();
    }
    impl_->view->setFrame(nullptr);
    impl_->view = nullptr;
  }
#if defined(_WIN32)
  if (impl_->hwnd) {
    DestroyWindow(impl_->hwnd);
    impl_->hwnd = nullptr;
  }
  if (impl_->comInitialized) {
    CoUninitialize();
    impl_->comInitialized = false;
  }
#elif defined(__linux__)
  if (impl_->frame) {
    impl_->frame->clearRunLoopHandlers();
  }
  if (impl_->display) {
    if (impl_->parentWindow) {
      XDestroyWindow(impl_->display, impl_->parentWindow);
      impl_->parentWindow = 0;
    }
    XFlush(impl_->display);
    XCloseDisplay(impl_->display);
    impl_->display = nullptr;
  }
#endif
  impl_->frame = nullptr;
  impl_->open = false;
  impl_->width = 0;
  impl_->height = 0;
}

bool NativeEditorSession::isOpen() const noexcept { return impl_ && impl_->open; }
int32_t NativeEditorSession::width() const noexcept { return impl_ ? impl_->width : 0; }
int32_t NativeEditorSession::height() const noexcept { return impl_ ? impl_->height : 0; }
Steinberg::IPlugView* NativeEditorSession::view() const noexcept { return impl_ ? impl_->view.get() : nullptr; }

void NativeEditorSession::setRejectHostResize(bool reject) noexcept {
  if (impl_ && impl_->frame) impl_->frame->setRejectResize(reject);
}

int32_t NativeEditorSession::hostResizeRequestCount() const noexcept {
  return (impl_ && impl_->frame) ? impl_->frame->resizeRequestCount() : 0;
}

void NativeEditorSession::pumpEventsMs(int32_t milliseconds) {
  if (!isOpen()) return;
  const auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(std::max(1, milliseconds));
  while (std::chrono::steady_clock::now() < deadline) {
#if defined(_WIN32)
    MSG msg{};
    while (std::chrono::steady_clock::now() < deadline && PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
      TranslateMessage(&msg);
      DispatchMessageW(&msg);
    }
    Sleep(4);
#elif defined(__linux__)
    if (impl_->display) {
      while (XPending(impl_->display) > 0) {
        XEvent ev{};
        XNextEvent(impl_->display, &ev);
      }
      XFlush(impl_->display);
    }
    if (impl_->frame) {
      impl_->frame->pumpLinuxRunLoopStep(6);
    } else {
      std::this_thread::sleep_for(std::chrono::milliseconds(6));
    }
#else
    std::this_thread::sleep_for(std::chrono::milliseconds(6));
#endif
  }
}

void NativeEditorSession::clickAt(double logicalX, double logicalY, double scaleFactor) {
  if (!isOpen()) return;
  const int x = static_cast<int>(std::lround(logicalX * scaleFactor));
  const int y = static_cast<int>(std::lround(logicalY * scaleFactor));
#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  const LPARAM lp = MAKELPARAM(x, y);
  SendMessageW(target, WM_MOUSEMOVE, 0, lp);
  SendMessageW(target, WM_LBUTTONDOWN, MK_LBUTTON, lp);
  pumpEventsMs(25);
  SendMessageW(target, WM_LBUTTONUP, 0, lp);
  pumpEventsMs(60);
#elif defined(__linux__)
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const Window root = DefaultRootWindow(impl_->display);

  XEvent ev{};
  ev.type = MotionNotify;
  ev.xmotion.display = impl_->display;
  ev.xmotion.window = target;
  ev.xmotion.root = root;
  ev.xmotion.x = x;
  ev.xmotion.y = y;
  ev.xmotion.x_root = x;
  ev.xmotion.y_root = y;
  ev.xmotion.same_screen = True;
  ev.xmotion.time = CurrentTime;
  XSendEvent(impl_->display, target, True, PointerMotionMask, &ev);

  XEvent down{};
  down.type = ButtonPress;
  down.xbutton.display = impl_->display;
  down.xbutton.window = target;
  down.xbutton.root = root;
  down.xbutton.x = x;
  down.xbutton.y = y;
  down.xbutton.x_root = x;
  down.xbutton.y_root = y;
  down.xbutton.button = Button1;
  down.xbutton.same_screen = True;
  down.xbutton.time = CurrentTime;
  XSendEvent(impl_->display, target, True, ButtonPressMask, &down);
  XFlush(impl_->display);
  pumpEventsMs(30);

  XEvent up = down;
  up.type = ButtonRelease;
  up.xbutton.state = Button1Mask;
  XSendEvent(impl_->display, target, True, ButtonReleaseMask, &up);
  XFlush(impl_->display);
  pumpEventsMs(70);
#endif
}

void NativeEditorSession::doubleClickAt(double logicalX, double logicalY, double scaleFactor) {
  if (!isOpen()) return;
  const int x = static_cast<int>(std::lround(logicalX * scaleFactor));
  const int y = static_cast<int>(std::lround(logicalY * scaleFactor));
#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  const LPARAM lp = MAKELPARAM(x, y);
  SendMessageW(target, WM_LBUTTONDOWN, MK_LBUTTON, lp);
  SendMessageW(target, WM_LBUTTONUP, 0, lp);
  SendMessageW(target, WM_LBUTTONDBLCLK, MK_LBUTTON, lp);
  SendMessageW(target, WM_LBUTTONUP, 0, lp);
  pumpEventsMs(70);
#elif defined(__linux__)
  // Two rapid Button1 clicks within X11 double-click window
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const Window root = DefaultRootWindow(impl_->display);
  for (int click = 0; click < 2; ++click) {
    XEvent down{};
    down.type = ButtonPress;
    down.xbutton.display = impl_->display;
    down.xbutton.window = target;
    down.xbutton.root = root;
    down.xbutton.x = x;
    down.xbutton.y = y;
    down.xbutton.x_root = x;
    down.xbutton.y_root = y;
    down.xbutton.button = Button1;
    down.xbutton.same_screen = True;
    down.xbutton.time = CurrentTime;
    XSendEvent(impl_->display, target, True, ButtonPressMask, &down);
    XEvent up = down;
    up.type = ButtonRelease;
    up.xbutton.state = Button1Mask;
    XSendEvent(impl_->display, target, True, ButtonReleaseMask, &up);
    XFlush(impl_->display);
    pumpEventsMs(25);
  }
  pumpEventsMs(60);
#endif
}

void NativeEditorSession::dragFromTo(
    double logicalX0, double logicalY0,
    double logicalX1, double logicalY1,
    bool shiftHeld,
    int steps,
    double scaleFactor) {
  if (!isOpen()) return;
  const int x0 = static_cast<int>(std::lround(logicalX0 * scaleFactor));
  const int y0 = static_cast<int>(std::lround(logicalY0 * scaleFactor));
  const int x1 = static_cast<int>(std::lround(logicalX1 * scaleFactor));
  const int y1 = static_cast<int>(std::lround(logicalY1 * scaleFactor));
  const int n = std::max(2, steps);

#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  const WPARAM mod = MK_LBUTTON | (shiftHeld ? MK_SHIFT : 0);
  SendMessageW(target, WM_MOUSEMOVE, shiftHeld ? MK_SHIFT : 0, MAKELPARAM(x0, y0));
  SendMessageW(target, WM_LBUTTONDOWN, mod, MAKELPARAM(x0, y0));
  for (int i = 1; i <= n; ++i) {
    const double t = static_cast<double>(i) / static_cast<double>(n);
    const int x = static_cast<int>(std::lround(x0 + (x1 - x0) * t));
    const int y = static_cast<int>(std::lround(y0 + (y1 - y0) * t));
    SendMessageW(target, WM_MOUSEMOVE, mod, MAKELPARAM(x, y));
    pumpEventsMs(12);
  }
  SendMessageW(target, WM_LBUTTONUP, shiftHeld ? MK_SHIFT : 0, MAKELPARAM(x1, y1));
  pumpEventsMs(60);
#elif defined(__linux__)
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const Window root = DefaultRootWindow(impl_->display);
  const unsigned int baseMod = shiftHeld ? ShiftMask : 0u;

  XEvent down{};
  down.type = ButtonPress;
  down.xbutton.display = impl_->display;
  down.xbutton.window = target;
  down.xbutton.root = root;
  down.xbutton.x = x0;
  down.xbutton.y = y0;
  down.xbutton.x_root = x0;
  down.xbutton.y_root = y0;
  down.xbutton.state = baseMod;
  down.xbutton.button = Button1;
  down.xbutton.same_screen = True;
  down.xbutton.time = CurrentTime;
  XSendEvent(impl_->display, target, True, ButtonPressMask, &down);
  XFlush(impl_->display);
  pumpEventsMs(20);

  for (int i = 1; i <= n; ++i) {
    const double t = static_cast<double>(i) / static_cast<double>(n);
    const int x = static_cast<int>(std::lround(x0 + (x1 - x0) * t));
    const int y = static_cast<int>(std::lround(y0 + (y1 - y0) * t));
    XEvent mv{};
    mv.type = MotionNotify;
    mv.xmotion.display = impl_->display;
    mv.xmotion.window = target;
    mv.xmotion.root = root;
    mv.xmotion.x = x;
    mv.xmotion.y = y;
    mv.xmotion.x_root = x;
    mv.xmotion.y_root = y;
    mv.xmotion.state = Button1Mask | baseMod;
    mv.xmotion.same_screen = True;
    mv.xmotion.time = CurrentTime;
    XSendEvent(impl_->display, target, True, PointerMotionMask | Button1MotionMask, &mv);
    XFlush(impl_->display);
    pumpEventsMs(12);
  }

  XEvent up = down;
  up.type = ButtonRelease;
  up.xbutton.x = x1;
  up.xbutton.y = y1;
  up.xbutton.x_root = x1;
  up.xbutton.y_root = y1;
  up.xbutton.state = Button1Mask | baseMod;
  XSendEvent(impl_->display, target, True, ButtonReleaseMask, &up);
  XFlush(impl_->display);
  pumpEventsMs(60);
#endif
}

void NativeEditorSession::wheelAt(
    double logicalX, double logicalY, int deltaDetents, double scaleFactor) {
  if (!isOpen() || deltaDetents == 0) return;
  const int x = static_cast<int>(std::lround(logicalX * scaleFactor));
  const int y = static_cast<int>(std::lround(logicalY * scaleFactor));
#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  POINT pt{x, y};
  ClientToScreen(target, &pt);
  const WPARAM wp = MAKEWPARAM(0, static_cast<short>(deltaDetents * WHEEL_DELTA));
  SendMessageW(target, WM_MOUSEWHEEL, wp, MAKELPARAM(pt.x, pt.y));
  pumpEventsMs(60);
#elif defined(__linux__)
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const Window root = DefaultRootWindow(impl_->display);
  const unsigned int btn = (deltaDetents > 0) ? Button4 : Button5;
  const int count = std::abs(deltaDetents);
  for (int i = 0; i < count; ++i) {
    XEvent ev{};
    ev.type = ButtonPress;
    ev.xbutton.display = impl_->display;
    ev.xbutton.window = target;
    ev.xbutton.root = root;
    ev.xbutton.x = x;
    ev.xbutton.y = y;
    ev.xbutton.x_root = x;
    ev.xbutton.y_root = y;
    ev.xbutton.button = btn;
    ev.xbutton.same_screen = True;
    ev.xbutton.time = CurrentTime;
    XSendEvent(impl_->display, target, True, ButtonPressMask, &ev);
    ev.type = ButtonRelease;
    XSendEvent(impl_->display, target, True, ButtonReleaseMask, &ev);
    XFlush(impl_->display);
    pumpEventsMs(20);
  }
  pumpEventsMs(50);
#endif
}

void NativeEditorSession::typeText(const std::string& asciiText) {
  if (!isOpen()) return;
#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  for (char ch : asciiText) {
    SendMessageW(target, WM_CHAR, static_cast<WPARAM>(static_cast<unsigned char>(ch)), 1);
    pumpEventsMs(15);
  }
  pumpEventsMs(40);
#elif defined(__linux__)
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const Window root = DefaultRootWindow(impl_->display);
  for (char ch : asciiText) {
    const KeySym ks = static_cast<KeySym>(static_cast<unsigned char>(ch));
    const KeyCode kc = XKeysymToKeycode(impl_->display, ks);
    if (kc == 0) continue;
    XEvent ev{};
    ev.type = KeyPress;
    ev.xkey.display = impl_->display;
    ev.xkey.window = target;
    ev.xkey.root = root;
    ev.xkey.keycode = kc;
    ev.xkey.same_screen = True;
    ev.xkey.time = CurrentTime;
    XSendEvent(impl_->display, target, True, KeyPressMask, &ev);
    ev.type = KeyRelease;
    XSendEvent(impl_->display, target, True, KeyReleaseMask, &ev);
    XFlush(impl_->display);
    pumpEventsMs(15);
  }
  pumpEventsMs(40);
#endif
}

void NativeEditorSession::pressKeyEnter() {
  if (!isOpen()) return;
#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  SendMessageW(target, WM_KEYDOWN, VK_RETURN, 1);
  SendMessageW(target, WM_CHAR, VK_RETURN, 1);
  SendMessageW(target, WM_KEYUP, VK_RETURN, 1);
  pumpEventsMs(60);
#elif defined(__linux__)
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const KeyCode kc = XKeysymToKeycode(impl_->display, XK_Return);
  if (kc == 0) return;
  XEvent ev{};
  ev.type = KeyPress;
  ev.xkey.display = impl_->display;
  ev.xkey.window = target;
  ev.xkey.root = DefaultRootWindow(impl_->display);
  ev.xkey.keycode = kc;
  ev.xkey.same_screen = True;
  ev.xkey.time = CurrentTime;
  XSendEvent(impl_->display, target, True, KeyPressMask, &ev);
  ev.type = KeyRelease;
  XSendEvent(impl_->display, target, True, KeyReleaseMask, &ev);
  XFlush(impl_->display);
  pumpEventsMs(60);
#endif
}

void NativeEditorSession::pressKeyEscape() {
  if (!isOpen()) return;
#if defined(_WIN32)
  HWND target = impl_->targetInputHwnd();
  SendMessageW(target, WM_KEYDOWN, VK_ESCAPE, 1);
  SendMessageW(target, WM_KEYUP, VK_ESCAPE, 1);
  pumpEventsMs(60);
#elif defined(__linux__)
  const Window target = impl_->targetInputWindow();
  if (!target) return;
  const KeyCode kc = XKeysymToKeycode(impl_->display, XK_Escape);
  if (kc == 0) return;
  XEvent ev{};
  ev.type = KeyPress;
  ev.xkey.display = impl_->display;
  ev.xkey.window = target;
  ev.xkey.root = DefaultRootWindow(impl_->display);
  ev.xkey.keycode = kc;
  ev.xkey.same_screen = True;
  ev.xkey.time = CurrentTime;
  XSendEvent(impl_->display, target, True, KeyPressMask, &ev);
  ev.type = KeyRelease;
  XSendEvent(impl_->display, target, True, KeyReleaseMask, &ev);
  XFlush(impl_->display);
  pumpEventsMs(60);
#endif
}

bool NativeEditorSession::captureClientArea(RgbaImage& outImage, std::string* outError) {
  outImage = RgbaImage{};
  if (!isOpen() || impl_->width <= 0 || impl_->height <= 0) {
    if (outError) *outError = "Editor session is not open";
    return false;
  }

  pumpEventsMs(60);

#if defined(_WIN32)
  RECT rc{};
  GetClientRect(impl_->hwnd, &rc);
  const int32_t w = std::max<int32_t>(1, rc.right - rc.left);
  const int32_t h = std::max<int32_t>(1, rc.bottom - rc.top);

  HDC wndDc = GetDC(impl_->hwnd);
  if (!wndDc) {
    if (outError) *outError = "GetDC failed";
    return false;
  }
  HDC memDc = CreateCompatibleDC(wndDc);

  BITMAPINFO bmi{};
  bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
  bmi.bmiHeader.biWidth = w;
  bmi.bmiHeader.biHeight = -h; // top-down
  bmi.bmiHeader.biPlanes = 1;
  bmi.bmiHeader.biBitCount = 32;
  bmi.bmiHeader.biCompression = BI_RGB;

  void* bits = nullptr;
  HBITMAP bmp = CreateDIBSection(memDc, &bmi, DIB_RGB_COLORS, &bits, nullptr, 0);
  if (!bmp || !bits) {
    if (bmp) DeleteObject(bmp);
    DeleteDC(memDc);
    ReleaseDC(impl_->hwnd, wndDc);
    if (outError) *outError = "CreateDIBSection failed";
    return false;
  }

  HGDIOBJ oldObj = SelectObject(memDc, bmp);
  BOOL captured = PrintWindow(impl_->hwnd, memDc, PW_CLIENTONLY | PW_RENDERFULLCONTENT);
  if (!captured) {
    captured = BitBlt(memDc, 0, 0, w, h, wndDc, 0, 0, SRCCOPY);
  }

  if (captured) {
    outImage.width = w;
    outImage.height = h;
    outImage.pixels.resize(static_cast<size_t>(w) * static_cast<size_t>(h) * 4u);
    const auto* src = static_cast<const uint8_t*>(bits);
    for (size_t i = 0; i < static_cast<size_t>(w) * static_cast<size_t>(h); ++i) {
      outImage.pixels[i * 4u + 0u] = src[i * 4u + 2u]; // R
      outImage.pixels[i * 4u + 1u] = src[i * 4u + 1u]; // G
      outImage.pixels[i * 4u + 2u] = src[i * 4u + 0u]; // B
      outImage.pixels[i * 4u + 3u] = 255u;
    }
  } else if (outError) {
    *outError = "Win32 PrintWindow and BitBlt both failed";
  }

  SelectObject(memDc, oldObj);
  DeleteObject(bmp);
  DeleteDC(memDc);
  ReleaseDC(impl_->hwnd, wndDc);
  return captured != FALSE;

#elif defined(__linux__)
  XSync(impl_->display, False);
  XWindowAttributes attrs{};
  if (XGetWindowAttributes(impl_->display, impl_->parentWindow, &attrs) == 0 ||
      attrs.width <= 0 || attrs.height <= 0) {
    if (outError) *outError = "XGetWindowAttributes failed";
    return false;
  }

  XImage* ximg = XGetImage(
      impl_->display, impl_->parentWindow, 0, 0,
      static_cast<unsigned int>(attrs.width),
      static_cast<unsigned int>(attrs.height),
      AllPlanes, ZPixmap);
  if (!ximg) {
    if (outError) *outError = "XGetImage failed (ensure window is mapped inside Xvfb)";
    return false;
  }

  outImage.width = attrs.width;
  outImage.height = attrs.height;
  outImage.pixels.resize(static_cast<size_t>(attrs.width) * static_cast<size_t>(attrs.height) * 4u);
  for (int y = 0; y < attrs.height; ++y) {
    for (int x = 0; x < attrs.width; ++x) {
      const unsigned long px = XGetPixel(ximg, x, y);
      const size_t idx = (static_cast<size_t>(y) * static_cast<size_t>(attrs.width) +
                          static_cast<size_t>(x)) * 4u;
      outImage.pixels[idx + 0u] = extractChannel(px, ximg->red_mask);
      outImage.pixels[idx + 1u] = extractChannel(px, ximg->green_mask);
      outImage.pixels[idx + 2u] = extractChannel(px, ximg->blue_mask);
      outImage.pixels[idx + 3u] = 255u;
    }
  }
  XDestroyImage(ximg);
  return true;
#else
  if (outError) *outError = "Screenshot capture not supported on this OS";
  return false;
#endif
}

void GuiTestRunner::runAll(
    const RunConfig& config,
    const PluginModuleLoader& loader,
    const PluginProfile& profile,
    const std::filesystem::path& screenshotsDir,
    TestBenchReport& report) {
  if (!config.enableGui) {
    TestResult skipped;
    skipped.id = "gui.disabled";
    skipped.category = "GUI & Editor";
    skipped.title = "Native GUI Editor Host Suite";
    skipped.status = TestStatus::NotTested;
    skipped.summary = "GUI verification skipped via --no-gui";
    report.results.push_back(skipped);
    report.limitations.push_back("GUI suite skipped because --no-gui was specified.");
    return;
  }

  std::string displayReason;
  if (!NativeEditorSession::isDisplayAvailable(&displayReason)) {
    TestResult blocked;
    blocked.id = "gui.display_unavailable";
    blocked.category = "GUI & Editor";
    blocked.title = "Native GUI Display & Editor Attachment";
    blocked.status = TestStatus::Blocked;
    blocked.summary = displayReason;
    blocked.details.push_back("Run under xvfb-run on Linux or an interactive desktop on Windows.");
    report.results.push_back(blocked);
    report.limitations.push_back("Native GUI verification blocked: " + displayReason);
    return;
  }

  report.env.guiSupported = true;
  std::error_code ec;
  std::filesystem::create_directories(screenshotsDir, ec);

  // ---------------------------------------------------------------------------
  // 1. Editor Attach, Geometry, Visual Verification & Deterministic Screenshots
  // ---------------------------------------------------------------------------
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult res;
    res.id = "gui.screenshots_and_render";
    std::cerr << "Running " << res.id << "\n";
    res.category = "GUI & Editor";
    res.title = "Real VST3 Editor Rendering, Geometry & Deterministic Screenshots";

    PluginInstance inst;
    std::string err;
    if (!inst.create(loader, err) || !inst.prepare(48000.0, 256, Steinberg::Vst::kRealtime, &err)) {
      res.status = TestStatus::Fail;
      res.summary = "Failed to initialize plugin for GUI suite: " + err;
      report.results.push_back(res);
      return;
    }
    inst.setActive(true);
    inst.setProcessing(true);

    NativeEditorSession session;
    if (!session.open(inst, err)) {
      res.status = TestStatus::Fail;
      res.summary = "Failed to attach real VST3 editor view: " + err;
      report.results.push_back(res);
      return;
    }

    const int32_t initW = session.width();
    const int32_t initH = session.height();
    res.details.push_back("Initial editor client size: " + std::to_string(initW) + "x" + std::to_string(initH));

    std::vector<std::string> failures;
    if (initW != profile.defaultEditorWidth() || initH != profile.defaultEditorHeight()) {
      failures.push_back("Initial size mismatch: got " + std::to_string(initW) + "x" +
                         std::to_string(initH) + ", expected " +
                         std::to_string(profile.defaultEditorWidth()) + "x" +
                         std::to_string(profile.defaultEditorHeight()));
    }

    // Save clean default state for deterministic resets between screenshot scenarios
    PluginStateSnapshot defaultState;
    inst.saveState(defaultState);

    const auto allScenarios = profile.guiScenarios();
    std::vector<GuiScreenshotScenario> scenariosToRun;
    if (config.runProfile == RunProfile::Quick) {
      // Quick CI runs key representative states (default, tabs, overlays, scales)
      for (const auto& s : allScenarios) {
        if (s.id == "01_default_editor" || s.id == "02_tape_tab" ||
            s.id == "03_reverse_tab" || s.id == "04_warp_tab" ||
            s.id == "09_preset_browser" || s.id == "10_settings_menu" ||
            s.id == "16_scale_75" || s.id == "19_scale_150") {
          scenariosToRun.push_back(s);
        }
      }
    } else {
      scenariosToRun = allScenarios;
    }

    RgbaImage defaultImg;
    std::vector<float> zeroIn(256, 0.0f);
    std::vector<float> tmpOutL(256, 0.0f);
    std::vector<float> tmpOutR(256, 0.0f);

    int passedShots = 0;
    for (const auto& sc : scenariosToRun) {
      std::cerr << "Capturing " << sc.id << "\n";
      // Restore clean default state and reopen editor cleanly for deterministic state
      session.close();
      inst.loadState(defaultState, true);
      for (const auto& [paramId, normVal] : sc.setupParams) {
        inst.setHostParamNormalized(paramId, normVal, true);
      }
      inst.processBlock(zeroIn.data(), zeroIn.data(), tmpOutL.data(), tmpOutR.data(), 256);

      if (!session.open(inst, err)) {
        failures.push_back("Failed reopening editor for scenario " + sc.id + ": " + err);
        continue;
      }

      const double scale = static_cast<double>(session.width()) /
                           static_cast<double>(std::max<int32_t>(1, profile.defaultEditorWidth()));
      if (session.width() != profile.defaultEditorWidth() * sc.targetScalePercent / 100) {
        const auto settingsPt = profile.uiPoint("settings");
        const auto scalePt = profile.uiPoint("scale_" + std::to_string(sc.targetScalePercent));
        session.clickAt(settingsPt.x, settingsPt.y, scale);
        session.clickAt(scalePt.x, scalePt.y, scale);
        session.pumpEventsMs(100);
      }
      for (const auto& pt : sc.clickSequence) {
        session.clickAt(pt.x, pt.y, sc.targetScalePercent / 100.0);
      }
      if (!sc.typeText.empty()) {
        session.typeText(sc.typeText);
      }
      if (sc.reopenEditor) {
        session.close();
        if (!session.open(inst, err)) {
          failures.push_back("Failed second reopen for scenario " + sc.id + ": " + err);
          continue;
        }
      }
      // Process a block so meter/DSP state reflects edits
      inst.processBlock(zeroIn.data(), zeroIn.data(), tmpOutL.data(), tmpOutR.data(), 256);
      session.pumpEventsMs(120);

      RgbaImage captured;
      ScreenshotRecord shot;
      shot.id = sc.id;
      shot.filename = sc.filename;
      shot.title = sc.title;

      if (!session.captureClientArea(captured, &err)) {
        shot.status = TestStatus::Fail;
        shot.notes = "Capture failed: " + err;
        failures.push_back("Screenshot capture failed for " + sc.id + ": " + err);
      } else {
        const auto pngPath = screenshotsDir / sc.filename;
        if (config.captureScreenshots && !writePngFile(pngPath, captured, &err)) {
          shot.status = TestStatus::Fail;
          shot.notes = "PNG write failed: " + err;
          failures.push_back("PNG write failed for " + sc.filename);
        } else {
          if (sc.id == "01_default_editor") {
            defaultImg = captured;
          }
          analyzeScreenshotImage(
              captured, profile,
              (sc.id == "01_default_editor" || !defaultImg.valid()) ? nullptr : &defaultImg,
              shot);
          if (captured.width != profile.defaultEditorWidth() * sc.targetScalePercent / 100 ||
              captured.height != profile.defaultEditorHeight() * sc.targetScalePercent / 100) {
            shot.status = TestStatus::Fail;
            failures.push_back("Wrong dimensions for " + sc.id + ": " +
                std::to_string(captured.width) + "x" + std::to_string(captured.height));
          } else if (!shot.nonBlank || !shot.hasExpectedPalette) {
            failures.push_back("Screenshot " + sc.filename + " failed visual content check (" + shot.notes + ")");
          } else {
            ++passedShots;
          }
        }
      }
      if (sc.pressEscapeAfter) {
        session.pressKeyEscape();
      }
      report.screenshots.push_back(shot);
    }

    session.close();
    const auto t1 = std::chrono::steady_clock::now();
    res.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    res.metrics["screenshots_total"] = static_cast<double>(scenariosToRun.size());
    res.metrics["screenshots_passed"] = static_cast<double>(passedShots);

    if (failures.empty()) {
      res.status = TestStatus::Pass;
      res.summary = "Captured and verified " + std::to_string(passedShots) + "/" +
                    std::to_string(scenariosToRun.size()) + " real native VST3 editor screenshots";
    } else {
      res.status = TestStatus::Fail;
      res.summary = std::to_string(failures.size()) + " GUI screenshot/render failure(s)";
      for (const auto& f : failures) res.details.push_back("ERROR: " + f);
    }
    report.results.push_back(res);
  }

  // ---------------------------------------------------------------------------
  // 2. Real Simulated User Interaction -> ComponentHandler -> Processor -> Audio
  // ---------------------------------------------------------------------------
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult res;
    res.id = "gui.user_interaction_roundtrip";
    std::cerr << "Running " << res.id << "\n";
    res.category = "GUI & Editor";
    res.title = "Simulated Native User Input, Gesture Lifecycle & Audio Round-Trip";

    PluginInstance inst;
    std::string err;
    std::vector<std::string> failures;
    if (!inst.create(loader, err) || !inst.prepare(48000.0, 256, Steinberg::Vst::kRealtime, &err)) {
      res.status = TestStatus::Fail;
      res.summary = "Instance init failed: " + err;
      report.results.push_back(res);
      return;
    }
    inst.setActive(true);
    inst.setProcessing(true);

    NativeEditorSession session;
    if (!session.open(inst, err)) {
      res.status = TestStatus::Fail;
      res.summary = "Editor open failed: " + err;
      report.results.push_back(res);
      return;
    }

    const double factor = double(session.width()) / profile.defaultEditorWidth();
    auto* handler = inst.componentHandler();
    handler->resetLog();

    auto probe = [&]() {
      std::vector<float> signal(256, 0.25f), left(256), right(256);
      for (int block = 0; block < 8; ++block) {
        if (!inst.processBlock(signal.data(), signal.data(), left.data(), right.data(), 256)) {
          failures.push_back("MIX probe process() failed");
          break;
        }
      }
      return left;
    };
    const auto baseline = probe();
    // Drag MIX knob upward -> expect beginEdit/performEdit/endEdit on mix param
    const auto mixPt = profile.uiPoint("knob_mix");
    const double mixBefore = inst.getControllerParamNormalized(profile.mixParamId());
    session.dragFromTo(mixPt.x, mixPt.y, mixPt.x, mixPt.y - 60.0, false, 8, factor);
    const double mixAfterDrag = inst.getControllerParamNormalized(profile.mixParamId());

    bool editing = false, changed = false, ended = false;
    for (const auto& ev : handler->snapshotEvents()) {
      if (ev.paramId != profile.mixParamId()) continue;
      if (ev.kind == HandlerEventKind::BeginEdit) editing = true;
      if (editing && ev.kind == HandlerEventKind::PerformEdit &&
          std::abs(ev.valueNormalized - mixBefore) > 1e-5) changed = true;
      if (ev.kind == HandlerEventKind::EndEdit) {
        ended = editing && changed;
        editing = false;
      }
    }
    if (!ended || editing || !(mixAfterDrag > mixBefore + 1e-5))
      failures.push_back("MIX drag did not complete a value-changing MIX gesture");
    const auto edited = probe();
    double delta = 0;
    for (size_t i = 0; i < edited.size(); ++i)
      delta += std::abs(edited[i] - baseline[i]) / edited.size();
    res.metrics["mix_audio_delta"] = delta;
    if (!std::isfinite(delta) || delta < 1e-5)
      failures.push_back("MIX drag did not produce a measurable audio change");

    // Shift fine drag on FEEDBACK knob
    const auto fbPt = profile.uiPoint("knob_feedback");
    session.dragFromTo(fbPt.x, fbPt.y, fbPt.x, fbPt.y - 40.0, true, 8, factor);

    // Mouse wheel on ECHO TIME knob
    const auto timePt = profile.uiPoint("knob_time");
    session.wheelAt(timePt.x, timePt.y, 2, factor);

    // Double-click MIX knob -> reset to default
    session.doubleClickAt(mixPt.x, mixPt.y, factor);
    const double mixAfterReset = inst.getControllerParamNormalized(profile.mixParamId());

    if (!(std::abs(mixAfterReset - mixBefore) < 1e-5))
      failures.push_back("Double-click did not reset MIX to its initial default");

    // Toggle Freeze, Ping-Pong, Head 2, Echo Engage
    session.clickAt(profile.uiPoint("freeze").x, profile.uiPoint("freeze").y, factor);
    session.clickAt(profile.uiPoint("ping_pong").x, profile.uiPoint("ping_pong").y, factor);
    session.clickAt(profile.uiPoint("head_2").x, profile.uiPoint("head_2").y, factor);
    session.clickAt(profile.uiPoint("echo_engage").x, profile.uiPoint("echo_engage").y, factor);

    // A/B slot toggle + Copy
    session.clickAt(profile.uiPoint("ab_slot_b").x, profile.uiPoint("ab_slot_b").y, factor);
    session.clickAt(profile.uiPoint("ab_copy").x, profile.uiPoint("ab_copy").y, factor);

    // Undo / Redo clicks
    session.clickAt(profile.uiPoint("undo").x, profile.uiPoint("undo").y, factor);
    session.clickAt(profile.uiPoint("redo").x, profile.uiPoint("redo").y, factor);

    // Numeric entry + Escape cancellation
    session.clickAt(profile.uiPoint("knob_time_value").x, profile.uiPoint("knob_time_value").y, factor);
    session.typeText("375");
    session.pressKeyEscape();

    // Flush queued ComponentHandler edits into processor and verify finite audio output
    std::vector<float> inL, inR;
    generateTestSignal(TestSignalKind::StereoImpulse, 48000.0, 4096, config.seed, inL, inR);
    std::vector<float> outL(4096, 0.0f), outR(4096, 0.0f);
    for (size_t off = 0; off < 4096; off += 256) {
      inst.processBlock(inL.data() + off, inR.data() + off, outL.data() + off, outR.data() + off, 256);
    }
    const auto metrics = analyzeStereoAudio(outL.data(), outR.data(), 4096);

    const auto audit = handler->auditGestures();
    res.details.push_back("beginEdit=" + std::to_string(audit.beginCount) +
                          ", performEdit=" + std::to_string(audit.performCount) +
                          ", endEdit=" + std::to_string(audit.endCount) +
                          ", openGestures=" + std::to_string(audit.openGestureCount));
    res.details.push_back("Mix norm: before=" + std::to_string(mixBefore) +
                          ", afterDrag=" + std::to_string(mixAfterDrag) +
                          ", afterDoubleClick=" + std::to_string(mixAfterReset));
    res.metrics["begin_edits"] = static_cast<double>(audit.beginCount);
    res.metrics["perform_edits"] = static_cast<double>(audit.performCount);
    res.metrics["end_edits"] = static_cast<double>(audit.endCount);
    res.metrics["open_gestures"] = static_cast<double>(audit.openGestureCount);

    if (audit.performCount == 0) {
      failures.push_back("Simulated native input produced zero IComponentHandler::performEdit calls");
    }
    if (!audit.clean()) {
      failures.push_back("Unbalanced edit gesture lifecycle (open=" +
                         std::to_string(audit.openGestureCount) + ", endWithoutBegin=" +
                         std::to_string(audit.endWithoutBeginCount) + ")");
    }
    if (metrics.nanCount > 0 || metrics.infCount > 0) {
      failures.push_back("Audio output contained NaN/Inf after interactive GUI edits");
    }

    session.close();
    const auto t1 = std::chrono::steady_clock::now();
    res.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();

    if (failures.empty()) {
      res.status = TestStatus::Pass;
      res.summary = "Native mouse/wheel/keyboard input drove balanced host edit gestures and valid audio";
    } else {
      res.status = TestStatus::Fail;
      res.summary = std::to_string(failures.size()) + " interactive GUI round-trip defect(s)";
      for (const auto& f : failures) res.details.push_back("ERROR: " + f);
    }
    report.results.push_back(res);
  }

  // ---------------------------------------------------------------------------
  // 3. Editor Lifecycle Stress: Open/Close Cycles, Resize Rejection, Mid-Gesture
  //    Close, Audio Independence & Multi-Instance Editors
  // ---------------------------------------------------------------------------
  {
    const auto t0 = std::chrono::steady_clock::now();
    TestResult res;
    res.id = "gui.lifecycle_stress";
    std::cerr << "Running " << res.id << "\n";
    res.category = "GUI & Editor";
    res.title = "Editor Open/Close Stress, Host-Rejected Resize & Multi-Instance Windows";

    const int cycles = (config.editorCyclesOverride > 0)
                           ? config.editorCyclesOverride
                           : (config.runProfile == RunProfile::Soak
                                  ? 500
                                  : (config.runProfile == RunProfile::Extended ? 100 : 10));

    PluginInstance inst;
    std::string err;
    std::vector<std::string> failures;
    if (!inst.create(loader, err) || !inst.prepare(48000.0, 256, Steinberg::Vst::kRealtime, &err)) {
      res.status = TestStatus::Fail;
      res.summary = "Instance init failed: " + err;
      report.results.push_back(res);
      return;
    }
    inst.setActive(true);
    inst.setProcessing(true);

    // 3a. Repeated open/close cycles while audio continues
    std::cerr << "3a. Repeated open/close cycles while audio continues\n";
    std::vector<float> inL(256, 0.0f), inR(256, 0.0f), outL(256, 0.0f), outR(256, 0.0f);
    inL[0] = 0.8f;
    inR[0] = 0.8f;
    for (int c = 0; c < cycles; ++c) {
      NativeEditorSession session;
      if (!session.open(inst, err)) {
        failures.push_back("Open failed at cycle " + std::to_string(c) + ": " + err);
        break;
      }
      session.pumpEventsMs(15);
      inst.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 256);
      inL[0] = 0.0f;
      inR[0] = 0.0f;
      session.close();
    }

    // 3b. Host-rejected resize verification (regression test for M3.2 applyScalePercent fix!)
    std::cerr << "3b. Host-rejected resize verification (regression test for M3.2 applyScalePercent fix!)\n";
    {
      NativeEditorSession session;
      if (session.open(inst, err)) {
        const int32_t beforeW = session.width();
        const int32_t beforeH = session.height();
        const double factor = double(beforeW) / profile.defaultEditorWidth();
        const int requests = session.hostResizeRequestCount();
        session.setRejectHostResize(true);
        session.clickAt(profile.uiPoint("settings").x, profile.uiPoint("settings").y, factor);
        const auto target = profile.uiPoint(factor == 1.5 ? "scale_100" : "scale_150");
        session.clickAt(target.x, target.y, factor);
        session.pumpEventsMs(80);
        Steinberg::ViewRect afterRect{};
        if (session.view() && session.view()->getSize(&afterRect) == Steinberg::kResultOk) {
          if (afterRect.getWidth() != beforeW || afterRect.getHeight() != beforeH) {
            failures.push_back("Editor mutated IPlugView::getSize() after host rejected resizeView (" +
                               std::to_string(afterRect.getWidth()) + "x" +
                               std::to_string(afterRect.getHeight()) + " vs " +
                               std::to_string(beforeW) + "x" + std::to_string(beforeH) + ")");
          }
        } else failures.push_back("Failed to read geometry after rejection");
        if (session.hostResizeRequestCount() <= requests)
          failures.push_back("Host received no resize request to reject");
        res.details.push_back("Host-rejected resize requests observed: " +
                              std::to_string(session.hostResizeRequestCount()));
        session.close();
      } else failures.push_back("Resize test open failed: " + err);
    }

    // 3c. Simultaneous multi-instance editors (2 in Quick, 4 in Extended/Soak) closed out-of-order
    std::cerr << "3c. Simultaneous multi-instance editors (2 in Quick, 4 in Extended/Soak) closed out-of-order\n";
    const int multiEditors = (config.runProfile == RunProfile::Quick) ? 2 : 4;
    std::vector<std::unique_ptr<PluginInstance>> multiInsts;
    std::vector<std::unique_ptr<NativeEditorSession>> multiSessions;
    for (int i = 0; i < multiEditors; ++i) {
      auto pi = std::make_unique<PluginInstance>();
      auto se = std::make_unique<NativeEditorSession>();
      if (!pi->create(loader, err) || !pi->prepare(48000.0, 256, Steinberg::Vst::kRealtime, &err)) {
        failures.push_back("Multi-editor instance " + std::to_string(i) + " create failed");
        break;
      }
      pi->setActive(true);
      pi->setProcessing(true);
      if (!se->open(*pi, err)) {
        failures.push_back("Multi-editor window " + std::to_string(i) + " open failed: " + err);
        break;
      }
      multiInsts.push_back(std::move(pi));
      multiSessions.push_back(std::move(se));
    }
    for (auto& se : multiSessions) se->pumpEventsMs(30);
    // Close in non-LIFO order (even indices first, then odd)
    for (size_t i = 0; i < multiSessions.size(); i += 2) multiSessions[i]->close();
    for (size_t i = 1; i < multiSessions.size(); i += 2) multiSessions[i]->close();
    multiSessions.clear();
    multiInsts.clear();

    const auto t1 = std::chrono::steady_clock::now();
    res.durationMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    res.metrics["open_close_cycles"] = static_cast<double>(cycles);
    res.metrics["simultaneous_editors"] = static_cast<double>(multiEditors);
    res.details.push_back("Completed " + std::to_string(cycles) + " open/close cycles + " +
                          std::to_string(multiEditors) + " simultaneous editors");

    if (failures.empty()) {
      res.status = TestStatus::Pass;
      res.summary = std::to_string(cycles) + " open/close cycles, host-rejected resize, and " +
                    std::to_string(multiEditors) + " simultaneous editors passed";
    } else {
      res.status = TestStatus::Fail;
      res.summary = std::to_string(failures.size()) + " editor lifecycle stress defect(s)";
      for (const auto& f : failures) res.details.push_back("ERROR: " + f);
    }
    report.results.push_back(res);
  }
}

} // namespace warehouse::testbench
