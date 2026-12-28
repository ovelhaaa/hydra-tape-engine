# HYDRA `0.3.0-beta.1` — Beta Tester Guide

**Warehouse Plugins · Controlled External Beta Testing**

Thank you for helping test **HYDRA Magnetic Tape Echo (`0.3.0-beta.1`)**! Your musical and technical feedback directly shapes the final stability, workflow, and feel of HYDRA before any wider release.

---

## 1. Beta Scope & Expectations

- **What this build is:** A controlled beta candidate for real-world testing across DAWs, audio interfaces, monitors, and musical workflows.
- **What this build is NOT:** A final public or commercial release. Please do **not** redistribute the beta package outside the invited test group.
- **Safety first:** Test on a copy of any important mix project before saving over irreplaceable sessions.
- **Zero telemetry:** HYDRA collects no analytics or crash reports automatically — we rely 100% on your written feedback and bug reports.

---

## 2. Quick Testing Checklist (15–30 Minutes)

1. **Candidate Provenance Verification & Installation**
   - Confirm you are testing a **maintainer-approved Beta Candidate** (NOT an ordinary `HYDRA-PR-Verification-*` PR CI build).
   - Verify that your downloaded package's **SHA-256** matches the exact **Candidate ID**, **full Commit SHA**, **GitHub Actions Run ID**, and **SHA-256** published by the maintainer through a trusted channel. Do **not** override Windows SmartScreen based solely on a `.sha256` file bundled beside the installer.
   - Install using `Setup.exe` (Windows) or `./install.sh` (Linux), or manually extract `HYDRA.vst3`. If upgrading from an alpha copy, follow the installer's legacy-migration prompt (`--migrate-legacy` / `/MIGRATELEGACY=1`) so duplicate FUIDs are not left behind.
   - Confirm your DAW detects **HYDRA (Warehouse Plugins)** cleanly without blacklisting or crashes.
2. **Core DAW Workflow**
   - Insert HYDRA on a stereo track and on a stereo send/return bus.
   - Try all 7 Factory Presets (`Init Studio Tape` through `Spring Chamber Tails`).
   - Save a custom User Preset, rename it, export it, and verify it persists after restarting your DAW.
   - Test **A/B comparison**, **Undo/Redo**, **Tape Mix Lock**, **Tempo Lock**, **UI Scale** (`75%–150%`), **Contextual Help** tooltips (hover ~0.6 s & Settings toggle), **Bypass**, and **Automation** (TIME, FEEDBACK, TAPE MIX / *Texture Mix*, ECHO LVL / *Echo Level*, active heads, Reverse, Warp, Spring, Tempo Source).
   - Save your DAW project, close the DAW completely, reopen the project, and verify every parameter and A/B slot recalls identically.
   - Render/bounce a short stereo pass offline and compare it against real-time playback.
   - Record your results in **[DAW_TEST_MATRIX.md](DAW_TEST_MATRIX.md)**.

---

## 3. Musical Evaluation Script

Spend 15–30 minutes actually making music with HYDRA on your primary instrument or mix bus.

### For Guitarists
1. **Clean & Edge-of-Breakup Slapback:** Load `Slapback Console`, play chord stabs and lead phrases. Does the repeat sit behind your attack without masking pick definition? Try toggling **GTR FOCUS** on the **ECHO** tab.
2. **Multi-Head Rhythmic Grooves:** Enable `H1+H3` or `H1+H2+H3` with **GRID SYNC** on. Play dotted-eighth or syncopated arpeggios while sweeping **TONE** and **DRIVE**.
3. **Self-Oscillation & Dub Trails:** Push **FEEDBACK** above `70%` and sweep **TIME** slowly. Does the pitch shift and saturation feel organic and controllable?

### For Keyboardists & Synth Players
1. **Worn Tape Character:** Load `Worn Oxide Drift` on electric piano or poly-synth chords. Listen closely to **WOW**, **FLUTTER**, **AGE**, **AZIMUTH**, and **DROPOUT**.
2. **Ambient Swells & Freeze:** Play a sustained pad into `Reverse Rhythmic 1/4` or `Spring Chamber Tails`, engage **FREEZE**, and play lead notes over the frozen bed.
3. **Accidental Warp Textures:** Load `Accidental Warp Octave`, adjust **WRP SPD** (`0.50x` to `2.00x`), **GRAIN**, and **WRP FB**. Does it inspire usable textures?

### For Mix Engineers & Producers
1. **Aux Send & Insert Workflow:** Test HYDRA both as an insert (`TAPE MIX = 0%` with `ECHO LVL` controlling repeats for clean uncolored dry pass-through) and on a stereo send (`TAPE MIX = 100%` with **Tape Mix Lock** ON, noting that the short ~200-sample modulated tape texture remains present alongside echoes unless Warp is active). Audition presets on drums (snare throws), vocals, and guitars.
2. **Stereo Image & Clarity:** Toggle **PING-PONG** and **TONE** (`30%–70%`) in a dense mix. Do repeats remain readable without clouding the low mids?
3. **Automation & Offline Bounce:** Automate **FEEDBACK**, **TIME**, and **BYPASS** over an 8-bar transition, then render offline. Confirm zero clicks, stuck tails, or recall drift.

---

## 4. What We Especially Want Your Opinion On

When filling out **[FEEDBACK_FORM.md](FEEDBACK_FORM.md)**, please comment honestly on:
- **Musicality** — Does HYDRA feel inspiring and playable?
- **Tape Character** — How convincing and pleasant are Drive, Tone, Age, Wow/Flutter, and Hiss?
- **Repeat Clarity** — Do multi-head echoes sit cleanly in a mix?
- **Feedback Behavior** — How controllable and musical is high feedback?
- **Ease of Use & Parameter Clarity** — Are **TAPE MIX** vs **ECHO LVL**, contextual tooltips, knobs, tabs, preset browser, A/B, and locks intuitive?
- **Legibility** — Are labels, tooltips, readouts, and contrast comfortable at your monitor scale (`75%–150%`)?
- **Preset Usefulness** — Are the 7 factory presets good starting points?
- **Perceived Issues** — Any glitches, visual quirks, audio clicks, or workflow friction.
- **Continued Use** — Would you keep HYDRA in your regular plugin folder?

If you hit a bug, crash, or recall mismatch, please submit **[BUG_REPORT_TEMPLATE.md](BUG_REPORT_TEMPLATE.md)**.

## Maintainer approval evidence

Download `beta-evidence.json` directly from the successful **Validation-And-Performance** artifact of the trusted distribution run. Verify the repository, workflow, full commit and run ID in Actions. Use `--evidence beta-evidence.json --check linux-dist=PASS --check windows-dist=PASS` with `--approve-by` only after reviewing both jobs. The selector compares the selected files against that run's recorded hashes. This JSON is unsigned. Never accept a substitute supplied alongside an untrusted installer.
