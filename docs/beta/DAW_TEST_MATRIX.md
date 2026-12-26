# HYDRA `0.3.0-beta.1` — Manual DAW Compatibility Test Matrix

**Product:** Warehouse Plugins — HYDRA Magnetic Tape Echo (`0.3.0-beta.1`, VST3)  
**Policy:** Every test cell that has **not** been physically executed in a real DAW installation MUST remain marked `NOT TESTED`. Automated CI (Steinberg `validator` + Warehouse Plugin Test Bench) is tracked separately and never substitutes for real DAW sign-off.

**Legend:** `NOT TESTED` · `PASS` · `PARTIAL` · `FAIL`

---

## 1. Windows x64 DAW Matrix

| Test Item | REAPER | Ableton Live | Cubase | FL Studio | Studio One | Bitwig Studio |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 1. Plugin detection & scan | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 2. Insert on stereo track / bus | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 3. Editor UI load & bundled fonts | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 4. Real-time audio processing | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 5. Parameter automation (read/write) | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 6. Preset switching (Factory & User) | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 7. Project save | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 8. Project reopen & state/A-B recall | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 9. Offline rendering / bounce | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 10. Bypass (plugin & host) | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 11. Sample-rate change (44.1 / 48 / 96 kHz) | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 12. Multiple simultaneous instances | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 13. Editor resize / UI scale (`75%–150%`) | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |
| 14. Clean plugin removal from track | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED | NOT TESTED |

### Windows Tester Metadata Log
| DAW & Exact Version | Windows Version & Display DPI | Audio Interface & Buffer | Commit SHA (`BUILD_INFO.json`) | Tester | Date | Notes / Issues |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| *Pending* | — | — | — | — | — | — |

---

## 2. Linux x86_64 DAW Matrix

| Test Item | REAPER | Bitwig Studio | Ardour |
| :--- | :---: | :---: | :---: |
| 1. Plugin detection & scan | NOT TESTED | NOT TESTED | NOT TESTED |
| 2. Insert on stereo track / bus | NOT TESTED | NOT TESTED | NOT TESTED |
| 3. Editor UI load & bundled fonts | NOT TESTED | NOT TESTED | NOT TESTED |
| 4. Real-time audio processing | NOT TESTED | NOT TESTED | NOT TESTED |
| 5. Parameter automation (read/write) | NOT TESTED | NOT TESTED | NOT TESTED |
| 6. Preset switching (Factory & User) | NOT TESTED | NOT TESTED | NOT TESTED |
| 7. Project save | NOT TESTED | NOT TESTED | NOT TESTED |
| 8. Project reopen & state/A-B recall | NOT TESTED | NOT TESTED | NOT TESTED |
| 9. Offline rendering / bounce | NOT TESTED | NOT TESTED | NOT TESTED |
| 10. Bypass (plugin & host) | NOT TESTED | NOT TESTED | NOT TESTED |
| 11. Sample-rate change (44.1 / 48 / 96 kHz) | NOT TESTED | NOT TESTED | NOT TESTED |
| 12. Multiple simultaneous instances | NOT TESTED | NOT TESTED | NOT TESTED |
| 13. Editor resize / UI scale (`75%–150%`) | NOT TESTED | NOT TESTED | NOT TESTED |
| 14. Clean plugin removal from track | NOT TESTED | NOT TESTED | NOT TESTED |

### Linux Tester Metadata Log
| DAW & Exact Version | Linux Distro & Display Server (X11 / XWayland) | Audio Backend (PipeWire / JACK / ALSA) & Buffer | Commit SHA (`BUILD_INFO.json`) | Tester | Date | Notes / Issues |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| *Pending* | — | — | — | — | — | — |
