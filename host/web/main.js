import { createResetController } from './resetController.js';
import { createTransportState } from './transportState.js';
import { createTransportController } from './transportController.js';
import { DEFAULT_CONTROL_STATE, deserializePresetFromText, serializePreset } from './presetSerialization.js';
import { formatRuntimeError } from './runtimeDiagnostics.js';
import { convertMidiTimestampToAudioFrames } from './webMidiTime.js';

const PARAM = {
  flutterDepth: 0,
  wowDepth: 1,
  dropoutSeverity: 2,
  drive: 3,
  noise: 4,
  tapeSpeed: 5,
  tapeAge: 6,
  headBumpAmount: 7,
  azimuthError: 8,
  flutterRate: 9,
  wowRate: 10,
  delayActive: 11,
  delayTimeMs: 12,
  feedback: 13,
  dryWet: 14,
  delayWet: 15,
  activeHeads: 16,
  bpm: 17,
  headsMusical: 18,
  guitarFocus: 19,
  tone: 20,
  pingPong: 21,
  freeze: 22,
  reverse: 23,
  reverseSmear: 24,
  spring: 25,
  springDecay: 26,
  springDamping: 27,
  springMix: 28,
  reset: 29,
  warpActive: 30,
  warpSpeed: 31,
  warpGrainMs: 32,
  warpStereo: 33,
  warpFeedback: 34,
  warpMode: 35,
  reverseMode: 36,
  reverseDivision: 37
};

const ALL_PARAM_IDS = Object.keys(PARAM).filter(id => id !== 'reset');

const CONTINUOUS_PARAM_IDS = new Set([
  'flutterDepth', 'wowDepth', 'dropoutSeverity', 'drive', 'noise',
  'tapeSpeed', 'tapeAge', 'headBumpAmount', 'azimuthError',
  'flutterRate', 'wowRate', 'delayTimeMs', 'feedback', 'dryWet', 'delayWet',
  'bpm', 'tone', 'springDecay', 'springDamping', 'springMix',
  'warpSpeed', 'warpGrainMs', 'warpStereo', 'warpFeedback'
]);

const PARAM_METADATA = {
  flutterDepth: { group: 'Tape Dynamics', engineParamId: PARAM.flutterDepth, layer: 'AudioParam (Smooth)' },
  wowDepth: { group: 'Tape Dynamics', engineParamId: PARAM.wowDepth, layer: 'AudioParam (Smooth)' },
  dropoutSeverity: { group: 'Tape Quality', engineParamId: PARAM.dropoutSeverity, layer: 'AudioParam (Smooth)' },
  drive: { group: 'Saturation', engineParamId: PARAM.drive, layer: 'AudioParam (Smooth)' },
  noise: { group: 'Tape Noise', engineParamId: PARAM.noise, layer: 'AudioParam (Smooth)' },
  tapeSpeed: { group: 'Tape Speed', engineParamId: PARAM.tapeSpeed, layer: 'AudioParam (Smooth)' },
  tapeAge: { group: 'Tape Age', engineParamId: PARAM.tapeAge, layer: 'AudioParam (Smooth)' },
  headBumpAmount: { group: 'Low Freq Bump', engineParamId: PARAM.headBumpAmount, layer: 'AudioParam (Smooth)' },
  azimuthError: { group: 'Stereo Width', engineParamId: PARAM.azimuthError, layer: 'AudioParam (Smooth)' },
  flutterRate: { group: 'Modulation Speed', engineParamId: PARAM.flutterRate, layer: 'AudioParam (Smooth)' },
  wowRate: { group: 'Modulation Speed', engineParamId: PARAM.wowRate, layer: 'AudioParam (Smooth)' },
  delayActive: { group: 'Master Bypass', engineParamId: PARAM.delayActive, layer: 'MessagePort (Toggle)' },
  delayTimeMs: { group: 'Time Domain', engineParamId: PARAM.delayTimeMs, layer: 'AudioParam (Live Smooth)' },
  feedback: { group: 'Feedback Loop', engineParamId: PARAM.feedback, layer: 'AudioParam (Smooth)' },
  dryWet: { group: 'Mix', engineParamId: PARAM.dryWet, layer: 'AudioParam (Smooth)' },
  delayWet: { group: 'Mix', engineParamId: PARAM.delayWet, layer: 'AudioParam (Smooth)' },
  activeHeads: { group: 'Multitap Configuration', engineParamId: PARAM.activeHeads, layer: 'MessagePort (Int Enum)' },
  bpm: { group: 'Tempo Sync', engineParamId: PARAM.bpm, layer: 'AudioParam (Smooth)' },
  headsMusical: { group: 'Time Mode', engineParamId: PARAM.headsMusical, layer: 'MessagePort (Toggle)' },
  guitarFocus: { group: 'DSP Focus', engineParamId: PARAM.guitarFocus, layer: 'MessagePort (Toggle)' },
  tone: { group: 'EQ / Filtering', engineParamId: PARAM.tone, layer: 'AudioParam (Smooth)' },
  pingPong: { group: 'Stereo Spatialization', engineParamId: PARAM.pingPong, layer: 'MessagePort (Toggle)' },
  freeze: { group: 'Buffer Mode', engineParamId: PARAM.freeze, layer: 'MessagePort (Toggle)' },
  reverse: { group: 'Playback Direction', engineParamId: PARAM.reverse, layer: 'MessagePort (Toggle)' },
  reverseSmear: { group: 'Artifact Handling', engineParamId: PARAM.reverseSmear, layer: 'MessagePort (Toggle)' },
  spring: { group: 'Reverb Toggle', engineParamId: PARAM.spring, layer: 'MessagePort (Toggle)' },
  springDecay: { group: 'Spring Length', engineParamId: PARAM.springDecay, layer: 'AudioParam (Smooth)' },
  springDamping: { group: 'Spring Filter', engineParamId: PARAM.springDamping, layer: 'AudioParam (Smooth)' },
  springMix: { group: 'Reverb Mix', engineParamId: PARAM.springMix, layer: 'AudioParam (Smooth)' },
  warpActive: { group: 'Warp Mode', engineParamId: PARAM.warpActive, layer: 'MessagePort (Toggle)' },
  warpSpeed: { group: 'Warp Pitch', engineParamId: PARAM.warpSpeed, layer: 'AudioParam (Smooth)' },
  warpGrainMs: { group: 'Warp Grain', engineParamId: PARAM.warpGrainMs, layer: 'AudioParam (Smooth)' },
  warpStereo: { group: 'Warp Stereo', engineParamId: PARAM.warpStereo, layer: 'AudioParam (Smooth)' },
  warpFeedback: { group: 'Warp Feedback', engineParamId: PARAM.warpFeedback, layer: 'AudioParam (Smooth)' },
  warpMode: { group: 'Warp Mode', engineParamId: PARAM.warpMode, layer: 'MessagePort (Int Enum)' },
  reverseMode: { group: 'Playback Direction', engineParamId: PARAM.reverseMode, layer: 'MessagePort (Int Enum)' },
  reverseDivision: { group: 'Tempo Sync', engineParamId: PARAM.reverseDivision, layer: 'MessagePort (Int Enum)' }
};

const DEBUG_ROUNDTRIP = false;
const UI_THROTTLE_NORMAL_MS = 33;
const UI_THROTTLE_LOW_POWER_MS = 120;

const statusEl = document.getElementById('status');
const player = document.getElementById('player');
const fileInput = document.getElementById('fileInput');
const startBtn = document.getElementById('startBtn');
const playBtn = document.getElementById('playBtn');
const stopBtn = document.getElementById('stopBtn');
const repeatBtn = document.getElementById('repeatBtn');
const connectBtn = document.getElementById('connectBtn');
const bypassBtn = document.getElementById('bypassBtn');
const resetBtn = document.getElementById('resetBtn');
const offlineBtn = document.getElementById('offlineBtn');
const exportPresetBtn = document.getElementById('exportPresetBtn');
const importPresetBtn = document.getElementById('importPresetBtn');
const importPresetInput = document.getElementById('importPresetInput');
const downloadLink = document.getElementById('downloadLink');
const previewBadge = document.getElementById('previewBadge');
const perfBadge = document.getElementById('perfBadge');
const actionFeedback = document.getElementById('actionFeedback');
const paramMapTableBody = document.getElementById('paramMapTableBody');
const latencyCheckBtn = document.getElementById('latencyCheckBtn');
const latencyReport = document.getElementById('latencyReport');

let context;
let source;
let fxNode;
let bypass = false;
let connected = false;
let currentFileArrayBuffer;
const uiState = {};
const engineState = {};
let lowPowerMode = false;
let uiUpdateThrottleMs = UI_THROTTLE_NORMAL_MS;
let uiVisualUpdateAt = 0;
let uiNeedsFlush = false;
let performanceMonitorStarted = false;
let lastRafAt = 0;
let lowPerfSamples = 0;
let rafId = 0;

// Cached WASM Binary to pass securely into Worklet instance constructors
let cachedWasmBinary = null;

async function getWasmBinary() {
  if (cachedWasmBinary) return cachedWasmBinary;
  setStatus('Fetching DSP binary...', 'info');
  const response = await fetch('./hydra_dsp.wasm');
  if (!response.ok) {
    throw new Error(`Failed to download WASM module: ${response.status} ${response.statusText}`);
  }
  cachedWasmBinary = await response.arrayBuffer();
  return cachedWasmBinary;
}

const transportState = createTransportState();
createTransportController({ player, transportState, setStatus });

function updateRepeatUI({ isRepeatEnabled }) {
  repeatBtn.textContent = isRepeatEnabled ? 'Repeat ON' : 'Repeat OFF';
  repeatBtn.setAttribute('aria-pressed', String(isRepeatEnabled));
  repeatBtn.dataset.pressed = String(isRepeatEnabled);
}

updateRepeatUI(transportState.getState());
transportState.subscribe(updateRepeatUI);

function setStatus(msg, state = 'info') {
  statusEl.textContent = msg;
  statusEl.dataset.state = state;
}

function setActionFeedback(msg, state = 'info') {
  actionFeedback.textContent = msg;
  actionFeedback.dataset.state = state;
}

function reportRuntimeError(contextLabel, error, feedbackFallback = 'Web DSP runtime exception') {
  const { hint, message } = formatRuntimeError(contextLabel, error);
  setStatus(message, 'error');
  setActionFeedback(hint || feedbackFallback, 'error');
  console.error(`${contextLabel}:`, error);
}

function updatePreviewBadge() {
  const previewActive = !player.paused && connected;
  previewBadge.textContent = previewActive ? 'Preview Active' : 'Preview Inactive';
  previewBadge.dataset.state = previewActive ? 'success' : 'info';
}

function applyLowPowerMode(enabled) {
  lowPowerMode = enabled;
  uiUpdateThrottleMs = enabled ? UI_THROTTLE_LOW_POWER_MS : UI_THROTTLE_NORMAL_MS;
  perfBadge.textContent = enabled ? 'Visual Fallback: ON' : 'Visual Fallback: OFF';
  perfBadge.dataset.state = enabled ? 'warning' : 'info';
}

function post(message) {
  if (fxNode) fxNode.port.postMessage(message);
}

function getAudioParamName(id) {
  return `p_${id}`;
}

function setContinuousParam(id, value, node = fxNode) {
  if (!node) return;
  const param = node.parameters.get(getAudioParamName(id));
  if (!param) return;
  const t = node.context.currentTime;
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(t);
  } else {
    param.cancelScheduledValues(t);
  }
  param.linearRampToValueAtTime(value, t + 0.015);
}

function waitForWorkletReady(node) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timeout waiting for Hydra worklet readiness')), 10000);
    const onMessage = (event) => {
      if (event.data?.type === 'ready') {
        clearTimeout(timeout);
        node.port.removeEventListener('message', onMessage);
        resolve();
      } else if (event.data?.type === 'error') {
        clearTimeout(timeout);
        node.port.removeEventListener('message', onMessage);
        reject(new Error(event.data.message || 'Hydra worklet failed to initialize'));
      }
    };
    node.port.addEventListener('message', onMessage);
    node.port.start();
  });
}

let audioGraphInitPromise = null;
let workletReady = false;

async function ensureAudioGraph() {
  if (context && fxNode && workletReady) return;
  if (audioGraphInitPromise) return audioGraphInitPromise;

  audioGraphInitPromise = (async () => {
    setStatus('Initializing Audio Graph...', 'info');
    
    // Obtain pre-fetched WASM ArrayBuffer in the main thread to bypass AudioWorklet scope limits
    const wasmBinary = await getWasmBinary();
    
    const nextContext = new AudioContext({ sampleRate: 48000 });
    try {
      await nextContext.audioWorklet.addModule('./hydra-processor.js');
      
      const nextFxNode = new AudioWorkletNode(nextContext, 'hydra-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: {
          wasmBinary: wasmBinary
        }
      });

      const readyPromise = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Timeout waiting for Hydra worklet readiness'));
        }, 10000);

        nextFxNode.port.onmessage = (event) => {
          if (event.data?.type === 'ready') {
            clearTimeout(timeout);
            workletReady = true;
            setStatus('WASM initialized in AudioWorklet context.', 'success');
            syncAllParams(nextFxNode);
            notifyWarehouseState();
            resolve();
          } else if (event.data?.type === 'error') {
            clearTimeout(timeout);
            const msg = event.data.message || 'Hydra worklet failed to initialize';
            setStatus(`Worklet Exception: ${msg}`, 'error');
            setActionFeedback('Worklet execution failed', 'error');
            notifyWarehouseState();
            reject(new Error(msg));
          } else if (event.data?.type === 'stateAck') {
            engineState[event.data.key] = event.data.value;
          } else if (event.data?.type === 'transportTelemetry') {
            updateTransportUI(event.data);
            emitWarehouseTelemetry(event.data);
          }
        };
      });

      context = nextContext;
      fxNode = nextFxNode;
      await readyPromise;
      startPerformanceMonitor();
    } catch (error) {
      workletReady = false;
      if (context === nextContext) {
        context = null;
        fxNode = null;
      }
      try {
        await nextContext.close();
      } catch {
        // Ignore close errors during failed startup rollback
      }
      throw error;
    }
  })();

  try {
    await audioGraphInitPromise;
  } finally {
    audioGraphInitPromise = null;
  }
}

function connectGraph() {
  if (!source || !fxNode || !context) return;
  source.disconnect();
  fxNode.disconnect();
  if (connected) {
    source.connect(fxNode).connect(context.destination);
  } else {
    source.connect(context.destination);
  }
  if (liveRecorder && liveRecorder.state === 'recording' && liveRecDest) {
    fxNode.connect(liveRecDest);
  }
}

async function ensurePlaybackReady() {
  await ensureAudioGraph();
  if (context.state !== 'running') await context.resume();
  if (!source) {
    source = context.createMediaElementSource(player);
  }
  connectGraph();
}

function getControlStateFromUI() {
  const snapshot = {};
  ALL_PARAM_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') {
      snapshot[id] = el.checked ? 1 : 0;
    } else {
      snapshot[id] = Number(el.value);
    }
  });
  return { ...DEFAULT_CONTROL_STATE, ...snapshot };
}

function applyControlStateToUI(controlState) {
  Object.entries(controlState).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') {
      el.checked = value >= 0.5;
    } else {
      el.value = String(value);
    }
  });
  syncAllParams();
}

function syncAllParams(node = fxNode) {
  ALL_PARAM_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const value = el.type === 'checkbox' ? (el.checked ? 1 : 0) : Number(el.value);
    uiState[id] = value;
    if (CONTINUOUS_PARAM_IDS.has(id)) {
      setContinuousParam(PARAM[id], value, node);
    } else {
      node?.port.postMessage({ type: 'command', command: id, value });
    }
  });
  if (node) {
    const bpmVal = Number(uiState.bpm ?? DEFAULT_CONTROL_STATE.bpm);
    if (Number.isFinite(bpmVal) && bpmVal > 0) {
      node.port.postMessage({ type: 'transportSetBpm', bpm: bpmVal });
    }
    if (node === fxNode) {
      node.port.postMessage({ type: 'bypass', enabled: Boolean(bypass) });
      if (warehouseTempoSource !== 0) {
        node.port.postMessage({ type: 'setTempoSource', source: warehouseTempoSource });
      }
    }
  }
  requestUIFlush();
}

function renderParamMapping() {
  if (!paramMapTableBody) return;
  const rows = Object.entries(PARAM_METADATA).map(([id, meta]) => {
    const control = document.getElementById(id);
    let val = '-';
    if (control) {
      val = control.type === 'checkbox' ? (control.checked ? '1 (True)' : '0 (False)') : Number(control.value).toFixed(2);
    }
    return `<tr>
      <td><code>${id}</code></td>
      <td>${meta.group}</td>
      <td align="center">${meta.engineParamId}</td>
      <td>${meta.layer}</td>
      <td align="right"><strong>${val}</strong></td>
    </tr>`;
  });
  paramMapTableBody.innerHTML = rows.join('');
}

function updateControlReadouts() {
  ALL_PARAM_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (!el || el.type === 'checkbox') return;
    const valDisplay = document.querySelector(`[data-value-for="${id}"]`);
    if (valDisplay) {
      const val = Number(el.value);
      valDisplay.textContent = val % 1 === 0 ? val.toString() : val.toFixed(1);
    }
  });
}

function requestUIFlush() {
  uiNeedsFlush = true;
  if (rafId) return;
  const tick = (ts) => {
    rafId = 0;
    if (uiNeedsFlush && ts - uiVisualUpdateAt >= uiUpdateThrottleMs) {
      uiNeedsFlush = false;
      uiVisualUpdateAt = ts;
      updateControlReadouts();
      renderParamMapping();
    }
    if (uiNeedsFlush) {
      rafId = requestAnimationFrame(tick);
    }
  };
  rafId = requestAnimationFrame(tick);
}

function startPerformanceMonitor() {
  if (performanceMonitorStarted) return;
  performanceMonitorStarted = true;
  const monitor = (ts) => {
    if (lastRafAt) {
      const delta = ts - lastRafAt;
      if (delta > 45) {
        lowPerfSamples += 1;
      } else {
        lowPerfSamples = Math.max(0, lowPerfSamples - 1);
      }
      if (lowPerfSamples > 25 && !lowPowerMode) applyLowPowerMode(true);
      if (lowPerfSamples < 5 && lowPowerMode) applyLowPowerMode(false);
    }
    lastRafAt = ts;
    requestAnimationFrame(monitor);
  };
  requestAnimationFrame(monitor);
}

async function runLatencyStabilityCheck() {
  if (!fxNode || !context) {
    latencyReport.textContent = 'Initialize audio first to benchmark processing stress.';
    setActionFeedback('Validation unavailable without live audio', 'warning');
    return;
  }
  const scenarioStart = performance.now();
  const benchParams = ['delayTimeMs', 'feedback', 'dryWet', 'drive', 'flutterDepth', 'wowDepth'];
  const rounds = 40;
  for (let i = 0; i < rounds; i++) {
    const phase = i / rounds;
    benchParams.forEach((id, idx) => {
      const el = document.getElementById(id);
      if (!el) return;
      const min = Number(el.min);
      const max = Number(el.max);
      const sweep = (Math.sin((phase * Math.PI * 2) + idx) + 1) / 2;
      const value = min + (max - min) * sweep;
      setContinuousParam(PARAM[id], value);
    });
    requestUIFlush();
    await new Promise((resolve) => setTimeout(resolve, 8));
  }
  const elapsedMs = performance.now() - scenarioStart;
  const baseLatencyMs = (context.baseLatency || 0) * 1000;
  latencyReport.textContent = `Stress test finished: ${rounds} cycles across parameters in ${elapsedMs.toFixed(1)}ms | baseLatency=${baseLatencyMs.toFixed(2)}ms | fallback=${lowPowerMode ? 'ON' : 'OFF'}`;
  setActionFeedback('Control stabilization validated', 'success');
}

fileInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  player.src = url;
  currentFileArrayBuffer = await file.arrayBuffer();
  setStatus(`Loaded: ${file.name}`, 'success');
  setActionFeedback('Audio source loaded into memory', 'success');
});

startBtn.addEventListener('click', async () => {
  try {
    await ensurePlaybackReady();
    setStatus('Audio engine started. Press Play to stream output.', 'success');
  } catch (error) {
    reportRuntimeError('Engine start exception', error);
  }
});

playBtn.addEventListener('click', async () => {
  try {
    await ensurePlaybackReady();
    await player.play();
    setStatus('Playback active.', 'success');
    updatePreviewBadge();
  } catch (error) {
    reportRuntimeError('Playback exception', error);
  }
});

stopBtn.addEventListener('click', () => {
  player.pause();
  player.currentTime = 0;
  setStatus('Playback stopped and rewound.', 'info');
  updatePreviewBadge();
});

repeatBtn.addEventListener('click', () => {
  transportState.toggleRepeat();
  const { isRepeatEnabled } = transportState.getState();
  setStatus(isRepeatEnabled ? 'Playback loop enabled.' : 'Playback loop disabled.', 'info');
});

connectBtn.addEventListener('click', () => {
  connected = !connected;
  connectBtn.textContent = connected ? 'Disconnect DSP Chain' : 'Connect DSP Chain';
  connectBtn.dataset.pressed = String(connected);
  connectGraph();
  updatePreviewBadge();
  setActionFeedback(connected ? 'Wet FX routing active' : 'Dry routing active', connected ? 'success' : 'info');
});

bypassBtn.addEventListener('click', () => {
  bypass = !bypass;
  bypassBtn.textContent = `Bypass: ${bypass ? 'ACTIVE' : 'OFF'}`;
  bypassBtn.dataset.pressed = String(bypass);
  post({ type: 'bypass', enabled: bypass });
  setActionFeedback(bypass ? 'Plugin bypassed' : 'Plugin active', bypass ? 'warning' : 'success');
});

// Serialize explicit destructive resets and resume only after a correlated ack.
const resetWithAudioSuspended = createResetController({
  getContext: () => context,
  getNode: () => fxNode
});
resetBtn.addEventListener('click', async () => {
  resetBtn.disabled = true;
  try {
    await resetWithAudioSuspended();
    setStatus('DSP Core cleared with the audio context suspended.', 'info');
    setActionFeedback('DSP buffers cleared', 'success');
  } catch (error) {
    setStatus(`DSP reset failed: ${error.message}`, 'error');
    setActionFeedback('Reset failed; audio remains suspended', 'error');
  } finally {
    resetBtn.disabled = false;
  }
});

function updateTransportUI(data) {
  const beatDotsEl = document.getElementById('transportBeatDots');
  const posDisplayEl = document.getElementById('transportPositionDisplay');
  const syncBadgeEl = document.getElementById('transportSyncBadge');
  const bpmInputEl = document.getElementById('transportBpmInput');

  if (syncBadgeEl) {
    if (data.playing) {
      if (data.reverseClamped) {
        syncBadgeEl.textContent = 'SYNC: LIMITED';
        syncBadgeEl.setAttribute('data-state', 'warning');
      } else {
        syncBadgeEl.textContent = 'SYNC: LOCKED';
        syncBadgeEl.setAttribute('data-state', 'success');
      }
    } else {
      syncBadgeEl.textContent = 'PAUSED';
      syncBadgeEl.setAttribute('data-state', 'warning');
    }
  }

  const reverseWarnEl = document.getElementById('reverseClampedWarning');
  if (reverseWarnEl) {
    if (data.reverseClamped) {
      reverseWarnEl.style.display = 'block';
      reverseWarnEl.textContent = `REVERSE TIME LIMITED — requested ${Math.round(data.reverseRequestedMs)} ms / effective ${Math.round(data.reverseEffectiveMs)} ms`;
    } else {
      reverseWarnEl.style.display = 'none';
    }
  }

  if (posDisplayEl) {
    const currentBar = Number(data.barIndex) + 1;
    const currentBeat = (Number(data.beatIndex) % Number(data.num || 4)) + 1;
    posDisplayEl.textContent = `Bar ${currentBar} : Beat ${currentBeat} (${Number(data.musicalPos).toFixed(2)})`;
  }

  if (beatDotsEl) {
    const totalBeats = Number(data.num) || 4;
    const currentBeatIdx = Number(data.beatIndex) % totalBeats;
    let dots = '';
    for (let b = 0; b < totalBeats; b++) {
      dots += (b === currentBeatIdx ? '● ' : '○ ');
    }
    beatDotsEl.textContent = dots.trim();
  }

  if (bpmInputEl && document.activeElement !== bpmInputEl) {
    bpmInputEl.value = Math.round(data.bpm);
  }

  if (data.tapTempo) {
    const tt = data.tapTempo;
    const badge = document.getElementById('tapTempoStatusBadge');
    const detail = document.getElementById('tapTempoDetail');
    if (badge) {
      if (tt.status === 3) {
        badge.textContent = 'TAP REJECTED';
        badge.setAttribute('data-state', 'error');
      } else if (tt.status === 2) {
        badge.textContent = 'TEMPO LOCKED';
        badge.setAttribute('data-state', 'success');
      } else if (tt.status === 1) {
        badge.textContent = 'ACQUIRING';
        badge.setAttribute('data-state', 'warning');
      } else {
        badge.textContent = 'TAP TO SET TEMPO';
        badge.setAttribute('data-state', 'idle');
      }
    }
    if (detail) {
      const confPct = Math.round((tt.confidence || 0) * 100);
      const estStr = tt.estimatedBpm > 0 ? tt.estimatedBpm.toFixed(1) : '--';
      detail.textContent = `Est: ${estStr} BPM | Taps: ${tt.tapCount} | Conf: ${confPct}%`;
    }
  }

  if (data.midiClock) {
    const mc = data.midiClock;
    const badge = document.getElementById('midiClockStatusBadge');
    const detail = document.getElementById('midiClockDetail');
    if (badge) {
      if (mc.syncStatus === 2) {
        badge.textContent = 'SYNC: LOCKED';
        badge.setAttribute('data-state', 'success');
      } else if (mc.syncStatus === 1) {
        badge.textContent = 'ACQUIRING';
        badge.setAttribute('data-state', 'warning');
      } else if (mc.syncStatus === 3) {
        badge.textContent = 'HOLDOVER';
        badge.setAttribute('data-state', 'warning');
      } else if (mc.syncStatus === 4) {
        badge.textContent = 'SIGNAL LOST';
        badge.setAttribute('data-state', 'error');
      } else {
        badge.textContent = 'DISCONNECTED';
        badge.setAttribute('data-state', 'idle');
      }
    }
    if (detail) {
      const estStr = mc.estimatedBpm > 0 ? mc.estimatedBpm.toFixed(1) : '--';
      const jitterStr = (mc.estimatedJitterMs || 0).toFixed(1);
      const phaseStr = (mc.phaseErrorBeats || 0).toFixed(3);
      detail.textContent = `Ext: ${estStr} BPM | Phase: ${phaseStr} | Jitter: ${jitterStr}ms`;
    }

    const btnInt = document.getElementById('tempoSourceInternalBtn');
    const btnTap = document.getElementById('tempoSourceTapBtn');
    const btnMidi = document.getElementById('tempoSourceMidiBtn');
    if (btnInt && btnTap && btnMidi) {
      btnInt.classList.toggle('active', mc.tempoSource === 0);
      btnTap.classList.toggle('active', mc.tempoSource === 1);
      btnMidi.classList.toggle('active', mc.tempoSource === 2);
    }
  }
}

const transportPlayBtn = document.getElementById('transportPlayBtn');
const transportPauseBtn = document.getElementById('transportPauseBtn');
const transportStopBtn = document.getElementById('transportStopBtn');
const transportResetBtn = document.getElementById('transportResetBtn');
const transportBpmInput = document.getElementById('transportBpmInput');
const transportTapBtn = document.getElementById('transportTapBtn');
const transportTapResetBtn = document.getElementById('transportTapResetBtn');

function triggerTapTempo() {
  post({ type: 'tapTempoEvent', timestampFrames: 0 });
  if (transportTapBtn) {
    transportTapBtn.style.transform = 'scale(0.95)';
    setTimeout(() => {
      if (transportTapBtn) transportTapBtn.style.transform = '';
    }, 80);
  }
}

if (transportTapBtn) {
  transportTapBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerTapTempo();
  });
}

if (transportTapResetBtn) {
  transportTapResetBtn.addEventListener('click', () => {
    post({ type: 'tapTempoReset' });
    setStatus('Tap Tempo: Reset estimator', 'info');
  });
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const tag = document.activeElement ? document.activeElement.tagName : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 't' || e.key === 'T') {
    e.preventDefault();
    triggerTapTempo();
  }
});

if (transportPlayBtn) {
  transportPlayBtn.addEventListener('click', () => {
    post({ type: 'transportPlay' });
    setStatus('Transport: Play', 'info');
  });
}
if (transportPauseBtn) {
  transportPauseBtn.addEventListener('click', () => {
    post({ type: 'transportPause' });
    setStatus('Transport: Paused', 'info');
  });
}
if (transportStopBtn) {
  transportStopBtn.addEventListener('click', () => {
    post({ type: 'transportStop' });
    setStatus('Transport: Stopped', 'info');
  });
}
if (transportResetBtn) {
  transportResetBtn.addEventListener('click', () => {
    post({ type: 'transportReset' });
    setStatus('Transport: Reset to beat 0.0', 'info');
  });
}

const tempoSourceInternalBtn = document.getElementById('tempoSourceInternalBtn');
const tempoSourceTapBtn = document.getElementById('tempoSourceTapBtn');
const tempoSourceMidiBtn = document.getElementById('tempoSourceMidiBtn');

if (tempoSourceInternalBtn) {
  tempoSourceInternalBtn.addEventListener('click', () => {
    post({ type: 'setTempoSource', source: 0 });
    setStatus('Tempo Source: Internal', 'info');
  });
}
if (tempoSourceTapBtn) {
  tempoSourceTapBtn.addEventListener('click', () => {
    post({ type: 'setTempoSource', source: 1 });
    setStatus('Tempo Source: Tap', 'info');
  });
}
if (tempoSourceMidiBtn) {
  tempoSourceMidiBtn.addEventListener('click', () => {
    post({ type: 'setTempoSource', source: 2 });
    setStatus('Tempo Source: MIDI External', 'info');
  });
}

const midiClockResetBtn = document.getElementById('midiClockResetBtn');
const midiInputSelect = document.getElementById('midiInputSelect');
let midiAccess = null;
let activeMidiInput = null;

function onMidiMessage(event) {
  const data = event.data;
  if (!data || data.length === 0) return;
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const audioTime = (context && typeof context.currentTime === 'number') ? context.currentTime : 0.0;
  const sampleRate = (context && typeof context.sampleRate === 'number') ? context.sampleRate : 48000.0;
  const tsFrames = convertMidiTimestampToAudioFrames(event.timeStamp, now, audioTime, sampleRate);

  for (let i = 0; i < data.length; ++i) {
    const byte = data[i];
    if (byte === 0xF8 || byte === 0xFA || byte === 0xFB || byte === 0xFC) {
      post({
        type: 'midiClockEvent',
        statusByte: byte,
        timestampFrames: tsFrames,
        midiTimestamp: event.timeStamp,
        hostNow: now,
        audioCurrentTime: audioTime
      });
    }
  }
}

function updateMidiInputs() {
  if (!midiAccess || !midiInputSelect) return;
  const currentVal = midiInputSelect.value;
  midiInputSelect.innerHTML = '<option value="">(No MIDI Input)</option>';
  const inputs = Array.from(midiAccess.inputs.values());
  for (const input of inputs) {
    const opt = document.createElement('option');
    opt.value = input.id;
    opt.textContent = input.name || `MIDI Port (${input.id})`;
    midiInputSelect.appendChild(opt);
  }
  if (currentVal && inputs.some(i => i.id === currentVal)) {
    midiInputSelect.value = currentVal;
  } else {
    if (activeMidiInput) {
      activeMidiInput.onmidimessage = null;
      activeMidiInput = null;
      post({ type: 'midiClockReset' });
      setStatus('MIDI device disconnected', 'warning');
      const badge = document.getElementById('midiClockStatusBadge');
      if (badge) {
        badge.textContent = 'Disconnected';
        badge.className = 'status-badge badge-secondary';
      }
      const detail = document.getElementById('midiClockDetail');
      if (detail) {
        detail.textContent = 'Device disconnected';
      }
    }
  }
}

async function initWebMidi() {
  if (typeof navigator !== 'undefined' && navigator.requestMIDIAccess) {
    try {
      midiAccess = await navigator.requestMIDIAccess({ sysex: false });
      updateMidiInputs();
      midiAccess.onstatechange = () => updateMidiInputs();
    } catch (err) {
      console.warn('Web MIDI access error:', err);
      setStatus('Web MIDI not available or permission denied', 'warning');
    }
  }
}

if (midiInputSelect) {
  midiInputSelect.addEventListener('change', () => {
    if (activeMidiInput) {
      activeMidiInput.onmidimessage = null;
      activeMidiInput = null;
    }
    const id = midiInputSelect.value;
    if (id && midiAccess) {
      const input = midiAccess.inputs.get(id);
      if (input) {
        activeMidiInput = input;
        activeMidiInput.onmidimessage = onMidiMessage;
        setStatus(`MIDI device connected: ${input.name}`, 'success');
      }
    } else {
      post({ type: 'midiClockReset' });
      const badge = document.getElementById('midiClockStatusBadge');
      if (badge) {
        badge.textContent = 'Disconnected';
        badge.className = 'status-badge badge-secondary';
      }
      setStatus('MIDI disconnected', 'info');
    }
  });
}

if (midiClockResetBtn) {
  midiClockResetBtn.addEventListener('click', () => {
    post({ type: 'midiClockReset' });
    setStatus('MIDI Clock: Reset estimator', 'info');
  });
}

initWebMidi();
if (transportBpmInput) {
  transportBpmInput.addEventListener('change', () => {
    const val = Number(transportBpmInput.value);
    if (!isNaN(val) && val >= 30 && val <= 300) {
      post({ type: 'transportSetBpm', bpm: val });
      const bpmSlider = document.getElementById('bpm');
      if (bpmSlider) {
        bpmSlider.value = val;
        bpmSlider.dispatchEvent(new Event('input'));
      }
    }
  });
}

// Bind controls to their DSP parameters
ALL_PARAM_IDS.forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  const onInput = () => {
    const value = el.type === 'checkbox' ? (el.checked ? 1 : 0) : Number(el.value);
    uiState[id] = value;
    if (CONTINUOUS_PARAM_IDS.has(id)) {
      setContinuousParam(PARAM[id], value);
    } else {
      post({ type: 'command', command: id, value });
    }
    requestUIFlush();
  };
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
});

exportPresetBtn.addEventListener('click', () => {
  try {
    const timestamp = new Date().toISOString();
    const presetJson = serializePreset(getControlStateFromUI(), {
      name: `Hydra Preset - ${timestamp.slice(0, 19).replace('T', ' ')}`
    });
    const blob = new Blob([presetJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `hydra-preset-${timestamp.replace(/[:.]/g, '-')}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setStatus('Preset exported successfully.', 'success');
    setActionFeedback('Preset configuration saved', 'success');
  } catch (error) {
    setStatus(`Export failed: ${error.message}`, 'error');
    setActionFeedback('Failed to serialize preset', 'error');
  }
});

importPresetBtn.addEventListener('click', () => {
  importPresetInput.value = '';
  importPresetInput.click();
});

importPresetInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const { controlState, migratedFromVersion } = deserializePresetFromText(text);
    applyControlStateToUI(controlState);
    if (migratedFromVersion) {
      setStatus(`Preset successfully imported and updated from v${migratedFromVersion} schema.`, 'success');
      setActionFeedback('V1 configuration migrated', 'success');
    } else {
      setStatus('Preset imported and active.', 'success');
      setActionFeedback('Configuration ingested successfully', 'success');
    }
  } catch (error) {
    setStatus(`Import failed: ${error.message}`, 'error');
    setActionFeedback('JSON Schema rejection', 'error');
  }
});

player.addEventListener('play', updatePreviewBadge);
player.addEventListener('pause', updatePreviewBadge);
player.addEventListener('ended', updatePreviewBadge);
latencyCheckBtn.addEventListener('click', runLatencyStabilityCheck);

// Bootstrap baseline visualization readouts
updateControlReadouts();
updatePreviewBadge();
applyLowPowerMode(false);
connectBtn.dataset.pressed = String(connected);
bypassBtn.dataset.pressed = String(bypass);

function encodeWav(stereoChannels, sampleRate) {
  const leftChannel = stereoChannels[0];
  // Structural Mono Fallback: Duplicate left array buffer if input is single channel mono
  const rightChannel = stereoChannels[1] || stereoChannels[0];
  const length = leftChannel.length;
  
  const totalBytes = 44 + length * 4;
  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => [...str].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM Format
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true); // 16-bit PCM depth
  writeStr(36, 'data');
  view.setUint32(40, length * 4, true);

  let byteOffset = 44;
  for (let i = 0; i < length; i++) {
    const lSample = Math.max(-1, Math.min(1, leftChannel[i]));
    const rSample = Math.max(-1, Math.min(1, rightChannel[i]));
    view.setInt16(byteOffset, lSample * 32767, true);
    view.setInt16(byteOffset + 2, rSample * 32767, true);
    byteOffset += 4;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

offlineBtn.addEventListener('click', async () => {
  if (!currentFileArrayBuffer) {
    setStatus('Please load an input audio track first.', 'warning');
    setActionFeedback('Input buffer empty', 'warning');
    return;
  }

  setStatus('Commencing faster-than-realtime offline render...', 'info');
  setActionFeedback('Offline processing initiated', 'info');
  
  let decodeCtx = null;
  let offlineCtx = null;
  let offlineNode = null;
  
  try {
    // Read raw file contents at consistent 48kHz output sample rate
    decodeCtx = new AudioContext({ sampleRate: 48000 });
    const decoded = await decodeCtx.decodeAudioData(currentFileArrayBuffer.slice(0));
    await decodeCtx.close();

    const wasmBinary = await getWasmBinary();

    offlineCtx = new OfflineAudioContext(2, decoded.length, 48000);
    await offlineCtx.audioWorklet.addModule('./hydra-processor.js');

    offlineNode = new AudioWorkletNode(offlineCtx, 'hydra-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: {
        wasmBinary: wasmBinary
      }
    });

    await waitForWorkletReady(offlineNode);
    
    // Replicate current interactive configuration into the offline context
    offlineNode.port.postMessage({ type: 'bypass', enabled: false });
    syncAllParams(offlineNode);

    const src = offlineCtx.createBufferSource();
    src.buffer = decoded;
    src.connect(offlineNode).connect(offlineCtx.destination);
    src.start();

    const renderedBuffer = await offlineCtx.startRendering();
    
    // Cleanup WASM heap and handles to avoid leak accumulations
    offlineNode.port.postMessage({ type: 'destroy' });

    const channels = [];
    for (let c = 0; c < renderedBuffer.numberOfChannels; c++) {
      channels.push(renderedBuffer.getChannelData(c));
    }

    const wavBlob = encodeWav(channels, renderedBuffer.sampleRate);
    const exportUrl = URL.createObjectURL(wavBlob);
    
    downloadLink.href = exportUrl;
    downloadLink.style.display = 'inline-flex';
    downloadLink.textContent = 'Download Processed WAV File';
    
    setStatus('Offline render completed successfully.', 'success');
    setActionFeedback('Export artifact ready', 'success');
  } catch (error) {
    // Emergency cleanup routing
    if (offlineNode) offlineNode.port.postMessage({ type: 'destroy' });
    reportRuntimeError('Offline rendering pipeline failure', error);
  }
});

// ============================================================================
// Warehouse Plugins Shared Web Runtime Bridge (`?view=warehouse`)
// Shares the single AudioContext + AudioWorkletNode without duplication.
// ============================================================================
const warehouseListeners = new Set();
let warehouseLoadedFileName = '';
let warehouseLoadedAudioUrl = '';
let warehouseTempoSource = 0;
let micStream = null;
let micSourceNode = null;
let liveRecDest = null;
let liveRecorder = null;
let liveRecChunks = [];

function notifyWarehouseState() {
  if (warehouseListeners.size === 0) return;
  const snap = buildWarehouseSnapshot();
  warehouseListeners.forEach((l) => l.onStateChange?.(snap));
}

function buildWarehouseSnapshot() {
  const midiInputs = midiAccess
    ? Array.from(midiAccess.inputs.values()).map((inp) => ({
        id: inp.id,
        name: inp.name || `MIDI Port (${inp.id})`
      }))
    : [];
  return {
    audioStarted: Boolean(context && context.state === 'running'),
    workletReady: Boolean(fxNode && workletReady),
    audioContextState: context ? context.state : 'uninitialized',
    connected,
    bypassed: bypass,
    playing: Boolean(player && !player.paused),
    repeatEnabled: Boolean(transportState.getState().isRepeatEnabled),
    micActive: Boolean(micStream),
    recording: Boolean(liveRecorder && liveRecorder.state === 'recording'),
    lowPowerMode,
    loadedFileName: warehouseLoadedFileName,
    statusMessage: statusEl ? statusEl.textContent || '' : '',
    statusState: statusEl?.dataset?.state || 'info',
    actionFeedback: actionFeedback ? actionFeedback.textContent || '' : '',
    latencyReport: latencyReport ? latencyReport.textContent || '' : '',
    tempoSource: warehouseTempoSource,
    midiInputs,
    selectedMidiInputId: midiInputSelect ? midiInputSelect.value : '',
    controlState: getControlStateFromUI()
  };
}

function emitWarehouseTelemetry(data) {
  if (data?.midiClock && typeof data.midiClock.tempoSource === 'number') {
    warehouseTempoSource = data.midiClock.tempoSource;
  }
  warehouseListeners.forEach((l) => l.onTelemetry?.(data));
}

function setParamFromWarehouse(key, value) {
  if (!(key in PARAM) || key === 'reset') return;
  const el = document.getElementById(key);
  if (el) {
    if (el.type === 'checkbox') {
      el.checked = value >= 0.5;
    } else {
      el.value = String(value);
    }
  }
  uiState[key] = value;
  if (CONTINUOUS_PARAM_IDS.has(key)) {
    setContinuousParam(PARAM[key], value);
  } else {
    post({ type: 'command', command: key, value });
  }
  if (key === 'bpm') {
    post({ type: 'transportSetBpm', bpm: value });
    if (transportBpmInput) transportBpmInput.value = String(Math.round(value));
  }
  requestUIFlush();
}

// Mirror legacy UI user interactions back to any mounted Warehouse editor
ALL_PARAM_IDS.forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('input', () => {
    const value = el.type === 'checkbox' ? (el.checked ? 1 : 0) : Number(el.value);
    warehouseListeners.forEach((l) => l.onParamChange?.(id, value));
  });
});

const hydraWebRuntime = {
  getSnapshot: buildWarehouseSnapshot,
  async startAudio() {
    try {
      await ensurePlaybackReady();
      if (!connected) {
        connected = true;
        connectBtn.textContent = 'Disconnect DSP Chain';
        connectBtn.dataset.pressed = 'true';
        connectGraph();
        updatePreviewBadge();
      }
      setStatus('Audio engine ready (DSP chain connected).', 'success');
    } catch (error) {
      reportRuntimeError('Engine start exception', error);
    }
    notifyWarehouseState();
  },
  async toggleConnect() {
    if (!context) {
      try {
        await ensurePlaybackReady();
      } catch (error) {
        reportRuntimeError('Engine start exception', error);
        notifyWarehouseState();
        return connected;
      }
    }
    connected = !connected;
    connectBtn.textContent = connected ? 'Disconnect DSP Chain' : 'Connect DSP Chain';
    connectBtn.dataset.pressed = String(connected);
    connectGraph();
    updatePreviewBadge();
    setActionFeedback(connected ? 'Wet FX routing active' : 'Dry routing active', connected ? 'success' : 'info');
    notifyWarehouseState();
    return connected;
  },
  setBypass(enabled) {
    bypass = Boolean(enabled);
    bypassBtn.textContent = `Bypass: ${bypass ? 'ACTIVE' : 'OFF'}`;
    bypassBtn.dataset.pressed = String(bypass);
    post({ type: 'bypass', enabled: bypass });
    setActionFeedback(bypass ? 'Plugin bypassed' : 'Plugin active', bypass ? 'warning' : 'success');
    warehouseListeners.forEach((l) => l.onBypassChange?.(bypass));
    notifyWarehouseState();
  },
  async resetDsp() {
    try {
      await resetWithAudioSuspended();
      setStatus('DSP Core cleared with the audio context suspended.', 'info');
      setActionFeedback('DSP buffers cleared', 'success');
    } catch (error) {
      setStatus(`DSP reset failed: ${error.message}`, 'error');
      setActionFeedback('Reset failed; audio remains suspended', 'error');
    }
    notifyWarehouseState();
  },
  async loadAudioFile(file) {
    if (!file) return;
    if (warehouseLoadedAudioUrl) {
      URL.revokeObjectURL(warehouseLoadedAudioUrl);
    }
    warehouseLoadedAudioUrl = URL.createObjectURL(file);
    player.src = warehouseLoadedAudioUrl;
    currentFileArrayBuffer = await file.arrayBuffer();
    warehouseLoadedFileName = file.name;
    setStatus(`Loaded: ${file.name}`, 'success');
    setActionFeedback('Audio source loaded into memory', 'success');
    notifyWarehouseState();
  },
  async playAudio() {
    try {
      await ensurePlaybackReady();
      if (!connected) {
        connected = true;
        connectBtn.textContent = 'Disconnect DSP Chain';
        connectBtn.dataset.pressed = 'true';
        connectGraph();
      }
      await player.play();
      setStatus('Playback active.', 'success');
      updatePreviewBadge();
    } catch (error) {
      reportRuntimeError('Playback exception', error);
    }
    notifyWarehouseState();
  },
  stopAudio() {
    player.pause();
    player.currentTime = 0;
    setStatus('Playback stopped and rewound.', 'info');
    updatePreviewBadge();
    notifyWarehouseState();
  },
  toggleRepeat() {
    transportState.toggleRepeat();
    const { isRepeatEnabled } = transportState.getState();
    setStatus(isRepeatEnabled ? 'Playback loop enabled.' : 'Playback loop disabled.', 'info');
    notifyWarehouseState();
    return isRepeatEnabled;
  },
  async toggleMicInput() {
    if (micStream) {
      try {
        micSourceNode?.disconnect();
      } catch {
        // ignore
      }
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
      micSourceNode = null;
      setStatus('Microphone input disconnected.', 'info');
      notifyWarehouseState();
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('Microphone input is not supported in this browser.', 'error');
      notifyWarehouseState();
      return false;
    }
    try {
      await ensurePlaybackReady();
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      micSourceNode = context.createMediaStreamSource(micStream);
      connected = true;
      connectBtn.textContent = 'Disconnect DSP Chain';
      connectBtn.dataset.pressed = 'true';
      connectGraph();
      micSourceNode.connect(fxNode);
      setStatus('Live microphone input routed into HYDRA DSP.', 'success');
    } catch (error) {
      reportRuntimeError('Microphone input error', error);
      micStream = null;
      micSourceNode = null;
    }
    notifyWarehouseState();
    return Boolean(micStream);
  },
  async toggleLiveRecording() {
    if (liveRecorder && liveRecorder.state === 'recording') {
      return new Promise((resolve) => {
        liveRecorder.onstop = () => {
          const blob = new Blob(liveRecChunks, { type: liveRecorder.mimeType || 'audio/webm' });
          const downloadUrl = URL.createObjectURL(blob);
          const ext = blob.type.includes('ogg') ? 'ogg' : 'webm';
          const fileName = `hydra-live-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
          liveRecChunks = [];
          liveRecorder = null;
          if (fxNode && liveRecDest) {
            try {
              fxNode.disconnect(liveRecDest);
            } catch {
              // ignore if already disconnected
            }
          }
          setStatus('Live output recording ready for download.', 'success');
          notifyWarehouseState();
          resolve({ active: false, downloadUrl, fileName });
        };
        liveRecorder.stop();
      });
    }
    if (typeof MediaRecorder === 'undefined') {
      setStatus('Live MediaRecorder is not available in this browser.', 'error');
      notifyWarehouseState();
      return { active: false };
    }
    try {
      await ensurePlaybackReady();
      if (!liveRecDest) {
        liveRecDest = context.createMediaStreamDestination();
      }
      fxNode.connect(liveRecDest);
      liveRecChunks = [];
      liveRecorder = new MediaRecorder(liveRecDest.stream);
      liveRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) liveRecChunks.push(ev.data);
      };
      liveRecorder.start();
      setStatus('Recording live HYDRA output...', 'success');
      notifyWarehouseState();
      return { active: true };
    } catch (error) {
      reportRuntimeError('Live recording error', error);
      liveRecorder = null;
      notifyWarehouseState();
      return { active: false };
    }
  },
  async runOfflineRender() {
    offlineBtn.click();
    // Wait briefly until downloadLink updates or status settles
    await new Promise((resolve) => setTimeout(resolve, 120));
    notifyWarehouseState();
    return {
      downloadUrl: downloadLink?.href || undefined,
      fileName: 'hydra-offline-render.wav'
    };
  },
  async runStressTest() {
    await runLatencyStabilityCheck();
    notifyWarehouseState();
  },
  setParamByKey: setParamFromWarehouse,
  applyControlState(controlState, label) {
    applyControlStateToUI(controlState);
    if (typeof controlState.bpm === 'number') {
      post({ type: 'transportSetBpm', bpm: controlState.bpm });
    }
    warehouseListeners.forEach((l) => l.onControlStateApplied?.(controlState, label));
    notifyWarehouseState();
  },
  exportPresetJson() {
    exportPresetBtn.click();
    notifyWarehouseState();
  },
  async importPresetFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const { preset, controlState, migratedFromVersion } = deserializePresetFromText(text);
      applyControlStateToUI(controlState);
      if (typeof controlState.bpm === 'number') {
        post({ type: 'transportSetBpm', bpm: controlState.bpm });
        if (transportBpmInput) transportBpmInput.value = String(Math.round(controlState.bpm));
      }
      const label = (preset && preset.name) ? preset.name : file.name.replace(/\.json$/i, '');
      warehouseListeners.forEach((l) => l.onControlStateApplied?.(controlState, label));
      if (migratedFromVersion) {
        setStatus(`Preset imported and migrated from v${migratedFromVersion} schema.`, 'success');
      } else {
        setStatus(`Preset imported: ${label}`, 'success');
      }
    } catch (error) {
      setStatus(`Import failed: ${error.message}`, 'error');
    }
    notifyWarehouseState();
  },
  triggerTapTempo() {
    triggerTapTempo();
  },
  resetTapTempo() {
    post({ type: 'tapTempoReset' });
    setStatus('Tap Tempo: Reset estimator', 'info');
    notifyWarehouseState();
  },
  setTempoSource(sourceId) {
    warehouseTempoSource = sourceId | 0;
    post({ type: 'setTempoSource', source: warehouseTempoSource });
    setStatus(
      warehouseTempoSource === 2
        ? 'Tempo Source: MIDI External'
        : warehouseTempoSource === 1
        ? 'Tempo Source: Tap'
        : 'Tempo Source: Internal',
      'info'
    );
    notifyWarehouseState();
  },
  transportCommand(cmd) {
    post({ type: cmd });
    notifyWarehouseState();
  },
  selectMidiInput(id) {
    if (!midiInputSelect) return;
    midiInputSelect.value = id;
    midiInputSelect.dispatchEvent(new Event('change'));
    notifyWarehouseState();
  },
  resetMidiClock() {
    post({ type: 'midiClockReset' });
    setStatus('MIDI Clock: Reset estimator', 'info');
    notifyWarehouseState();
  },
  subscribe(listener) {
    warehouseListeners.add(listener);
    return () => warehouseListeners.delete(listener);
  }
};

window.__HYDRA_WEB_RUNTIME__ = hydraWebRuntime;

player.addEventListener('play', notifyWarehouseState);
player.addEventListener('pause', notifyWarehouseState);
player.addEventListener('ended', notifyWarehouseState);

// Conditionally mount the Warehouse Plugins graphical editor when `?view=warehouse`
(async function bootWarehouseEditorIfRequested() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('view') !== 'warehouse') return;
  const hostRoot = document.getElementById('warehouseHostRoot');
  if (!hostRoot) return;
  try {
    const mod = await import('./warehouse/hydra-warehouse.bundle.js');
    const mountFn = mod.mountWarehouseEditor || window.__HYDRA_WAREHOUSE_MOUNT__;
    if (typeof mountFn === 'function') {
      mountFn(hydraWebRuntime, hostRoot);
    }
  } catch (error) {
    console.error('Failed to mount Warehouse HYDRA editor:', error);
    setStatus(`Warehouse editor load error: ${error.message}`, 'error');
  }
})();

