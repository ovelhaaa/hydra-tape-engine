/**
 * HYDRA — External Web Host Controls (Browser-Only Utility Chrome)
 *
 * Visually and architecturally separated from the portable 1200x760 HYDRA
 * plugin faceplate. Provides browser-only workflows (Web Audio init, file I/O,
 * live mic input, recording/WAV export, Web MIDI, diagnostics, performance
 * settings, hide-chrome toggle, and Legacy UI switch) without polluting the
 * studio instrument panel.
 */

import { HydraRuntimeSnapshot, HydraWebRuntime } from './HydraWebBridge';

export interface HostUiCallbacks {
  onTogglePerformanceCap: (fps30: boolean) => void;
  onToggleAnimationPaused: (paused: boolean) => void;
  onChromeVisibilityChange: () => void;
}

export class WebHostControls {
  private root: HTMLElement;
  private runtime: HydraWebRuntime;
  private callbacks: HostUiCallbacks;

  private barEl: HTMLElement;
  private drawerEl: HTMLElement;
  private restoreBtn: HTMLButtonElement;

  private startBtn!: HTMLButtonElement;
  private connectBtn!: HTMLButtonElement;
  private resetBtn!: HTMLButtonElement;
  private loadFileBtn!: HTMLButtonElement;
  private fileInput!: HTMLInputElement;
  private playBtn!: HTMLButtonElement;
  private stopBtn!: HTMLButtonElement;
  private loopBtn!: HTMLButtonElement;
  private micBtn!: HTMLButtonElement;
  private recBtn!: HTMLButtonElement;
  private offlineBtn!: HTMLButtonElement;
  private downloadAnchor!: HTMLAnchorElement;
  private exportPresetBtn!: HTMLButtonElement;
  private importPresetBtn!: HTMLButtonElement;
  private importPresetInput!: HTMLInputElement;
  private drawerToggleBtn!: HTMLButtonElement;
  private hideChromeBtn!: HTMLButtonElement;

  private midiSelect!: HTMLSelectElement;
  private tempoIntBtn!: HTMLButtonElement;
  private tempoTapBtn!: HTMLButtonElement;
  private tempoMidiBtn!: HTMLButtonElement;
  private stressBtn!: HTMLButtonElement;
  private fps30Btn!: HTMLButtonElement;
  private animPauseBtn!: HTMLButtonElement;
  private statusReadout!: HTMLElement;
  private diagReadout!: HTMLElement;

  private chromeHidden = false;
  private drawerOpen = false;
  private fps30Enabled = false;
  private animPaused = false;
  private unsubscribe: (() => void) | null = null;

  constructor(root: HTMLElement, runtime: HydraWebRuntime, callbacks: HostUiCallbacks) {
    this.root = root;
    this.runtime = runtime;
    this.callbacks = callbacks;

    this.barEl = document.createElement('div');
    this.barEl.className = 'wh-host-bar';

    this.drawerEl = document.createElement('div');
    this.drawerEl.className = 'wh-host-drawer';
    this.drawerEl.hidden = true;

    this.restoreBtn = document.createElement('button');
    this.restoreBtn.type = 'button';
    this.restoreBtn.className = 'wh-host-restore-tab';
    this.restoreBtn.textContent = 'Host Controls';
    this.restoreBtn.hidden = true;
    this.restoreBtn.addEventListener('click', () => this.setChromeHidden(false));

    this.buildBar();
    this.buildDrawer();

    this.root.appendChild(this.barEl);
    this.root.appendChild(this.drawerEl);
    this.root.appendChild(this.restoreBtn);

    this.unsubscribe = this.runtime.subscribe({
      onStateChange: (snap) => this.syncFromSnapshot(snap),
    });
    this.syncFromSnapshot(this.runtime.getSnapshot());
  }

  public dispose(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.barEl.remove();
    this.drawerEl.remove();
    this.restoreBtn.remove();
  }

  public setAnimationPausedState(paused: boolean): void {
    this.animPaused = paused;
    this.animPauseBtn.dataset.active = String(paused);
    this.animPauseBtn.textContent = paused ? 'Reels: Paused' : 'Reels: Moving';
  }

  public setFps30State(fps30: boolean): void {
    this.fps30Enabled = fps30;
    this.fps30Btn.dataset.active = String(fps30);
    this.fps30Btn.textContent = fps30 ? 'Render: 30 FPS' : 'Render: 60 FPS';
  }

  private setChromeHidden(hidden: boolean): void {
    this.chromeHidden = hidden;
    this.barEl.hidden = hidden;
    if (hidden) {
      this.drawerOpen = false;
      this.drawerEl.hidden = true;
    }
    this.restoreBtn.hidden = !hidden;
    this.callbacks.onChromeVisibilityChange();
  }

  private makeButton(label: string, extraClass = ''): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wh-host-btn ${extraClass}`.trim();
    btn.textContent = label;
    return btn;
  }

  private buildBar(): void {
    const leftGroup = document.createElement('div');
    leftGroup.className = 'wh-host-group';

    const tag = document.createElement('span');
    tag.className = 'wh-host-label';
    tag.textContent = 'WEB HOST';
    leftGroup.appendChild(tag);

    this.startBtn = this.makeButton('Start Audio', 'wh-host-btn-accent');
    this.startBtn.addEventListener('click', () => {
      void this.runtime.startAudio();
    });

    this.connectBtn = this.makeButton('Connect DSP');
    this.connectBtn.addEventListener('click', () => {
      void this.runtime.toggleConnect();
    });

    this.resetBtn = this.makeButton('Clear Buffers');
    this.resetBtn.addEventListener('click', () => {
      void this.runtime.resetDsp();
    });

    leftGroup.append(this.startBtn, this.connectBtn, this.resetBtn);

    const centerGroup = document.createElement('div');
    centerGroup.className = 'wh-host-group';

    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = 'audio/*';
    this.fileInput.hidden = true;
    this.fileInput.addEventListener('change', () => {
      const f = this.fileInput.files?.[0];
      if (f) void this.runtime.loadAudioFile(f);
    });

    this.loadFileBtn = this.makeButton('Load Audio');
    this.loadFileBtn.addEventListener('click', () => {
      this.fileInput.value = '';
      this.fileInput.click();
    });

    this.playBtn = this.makeButton('Play');
    this.playBtn.addEventListener('click', () => {
      void this.runtime.playAudio();
    });

    this.stopBtn = this.makeButton('Stop');
    this.stopBtn.addEventListener('click', () => {
      this.runtime.stopAudio();
    });

    this.loopBtn = this.makeButton('Loop');
    this.loopBtn.addEventListener('click', () => {
      this.runtime.toggleRepeat();
    });

    this.micBtn = this.makeButton('Mic Input');
    this.micBtn.addEventListener('click', () => {
      void this.runtime.toggleMicInput();
    });

    this.recBtn = this.makeButton('Rec Out');
    this.recBtn.addEventListener('click', async () => {
      const res = await this.runtime.toggleLiveRecording();
      if (!res.active && res.downloadUrl) {
        this.showDownload(res.downloadUrl, res.fileName || 'hydra-live-recording.webm', 'Save Rec');
      }
    });

    this.offlineBtn = this.makeButton('Render WAV');
    this.offlineBtn.addEventListener('click', async () => {
      const res = await this.runtime.runOfflineRender();
      if (res.downloadUrl) {
        this.showDownload(res.downloadUrl, res.fileName || 'hydra-offline-render.wav', 'Save WAV');
      }
    });

    this.downloadAnchor = document.createElement('a');
    this.downloadAnchor.className = 'wh-host-btn wh-host-btn-accent';
    this.downloadAnchor.hidden = true;

    centerGroup.append(
      this.fileInput,
      this.loadFileBtn,
      this.playBtn,
      this.stopBtn,
      this.loopBtn,
      this.micBtn,
      this.recBtn,
      this.offlineBtn,
      this.downloadAnchor
    );

    const rightGroup = document.createElement('div');
    rightGroup.className = 'wh-host-group';

    this.exportPresetBtn = this.makeButton('Export JSON');
    this.exportPresetBtn.addEventListener('click', () => {
      this.runtime.exportPresetJson();
    });

    this.importPresetInput = document.createElement('input');
    this.importPresetInput.type = 'file';
    this.importPresetInput.accept = '.json,application/json';
    this.importPresetInput.hidden = true;
    this.importPresetInput.addEventListener('change', () => {
      const f = this.importPresetInput.files?.[0];
      if (f) void this.runtime.importPresetFile(f);
    });

    this.importPresetBtn = this.makeButton('Import JSON');
    this.importPresetBtn.addEventListener('click', () => {
      this.importPresetInput.value = '';
      this.importPresetInput.click();
    });

    this.drawerToggleBtn = this.makeButton('MIDI / Diag');
    this.drawerToggleBtn.addEventListener('click', () => {
      this.drawerOpen = !this.drawerOpen;
      this.drawerEl.hidden = !this.drawerOpen;
      this.drawerToggleBtn.dataset.active = String(this.drawerOpen);
      this.callbacks.onChromeVisibilityChange();
    });

    this.hideChromeBtn = this.makeButton('Hide Host');
    this.hideChromeBtn.addEventListener('click', () => this.setChromeHidden(true));

    const legacyLink = document.createElement('a');
    legacyLink.className = 'wh-host-btn';
    legacyLink.href = './';
    legacyLink.textContent = 'Legacy UI';
    legacyLink.title = 'Switch back to original HYDRA web control center';

    rightGroup.append(
      this.exportPresetBtn,
      this.importPresetInput,
      this.importPresetBtn,
      this.drawerToggleBtn,
      this.hideChromeBtn,
      legacyLink
    );

    this.barEl.append(leftGroup, centerGroup, rightGroup);
  }

  private buildDrawer(): void {
    const row = document.createElement('div');
    row.className = 'wh-host-drawer-grid';

    // 1. MIDI & Tempo Clock
    const midiSec = document.createElement('div');
    midiSec.className = 'wh-host-drawer-section';

    const midiTitle = document.createElement('div');
    midiTitle.className = 'wh-host-drawer-title';
    midiTitle.textContent = 'MIDI CLOCK & TRANSPORT';

    const midiRow = document.createElement('div');
    midiRow.className = 'wh-host-group';

    this.midiSelect = document.createElement('select');
    this.midiSelect.className = 'wh-host-select';
    this.midiSelect.innerHTML = '<option value="">(No MIDI Input)</option>';
    this.midiSelect.addEventListener('change', () => {
      this.runtime.selectMidiInput(this.midiSelect.value);
    });

    const midiResetBtn = this.makeButton('Reset MIDI');
    midiResetBtn.addEventListener('click', () => this.runtime.resetMidiClock());

    this.tempoIntBtn = this.makeButton('INT');
    this.tempoIntBtn.addEventListener('click', () => this.runtime.setTempoSource(0));
    this.tempoTapBtn = this.makeButton('TAP');
    this.tempoTapBtn.addEventListener('click', () => this.runtime.setTempoSource(1));
    this.tempoMidiBtn = this.makeButton('MIDI');
    this.tempoMidiBtn.addEventListener('click', () => this.runtime.setTempoSource(2));

    const trPlay = this.makeButton('Clock Play');
    trPlay.addEventListener('click', () => this.runtime.transportCommand('transportPlay'));
    const trStop = this.makeButton('Clock Stop');
    trStop.addEventListener('click', () => this.runtime.transportCommand('transportStop'));

    midiRow.append(
      this.midiSelect,
      midiResetBtn,
      this.tempoIntBtn,
      this.tempoTapBtn,
      this.tempoMidiBtn,
      trPlay,
      trStop
    );
    midiSec.append(midiTitle, midiRow);

    // 2. Performance & Diagnostics
    const diagSec = document.createElement('div');
    diagSec.className = 'wh-host-drawer-section';

    const diagTitle = document.createElement('div');
    diagTitle.className = 'wh-host-drawer-title';
    diagTitle.textContent = 'PERFORMANCE & DIAGNOSTICS';

    const diagControls = document.createElement('div');
    diagControls.className = 'wh-host-group';

    this.fps30Btn = this.makeButton('Render: 60 FPS');
    this.fps30Btn.addEventListener('click', () => {
      this.setFps30State(!this.fps30Enabled);
      this.callbacks.onTogglePerformanceCap(this.fps30Enabled);
    });

    this.animPauseBtn = this.makeButton('Reels: Moving');
    this.animPauseBtn.addEventListener('click', () => {
      this.setAnimationPausedState(!this.animPaused);
      this.callbacks.onToggleAnimationPaused(this.animPaused);
    });

    this.stressBtn = this.makeButton('Stress Test');
    this.stressBtn.addEventListener('click', () => {
      void this.runtime.runStressTest();
    });

    diagControls.append(this.fps30Btn, this.animPauseBtn, this.stressBtn);

    this.statusReadout = document.createElement('div');
    this.statusReadout.className = 'wh-host-status';
    this.statusReadout.textContent = 'Standby — click Start Audio to initialize engine.';

    this.diagReadout = document.createElement('div');
    this.diagReadout.className = 'wh-host-diag';

    diagSec.append(diagTitle, diagControls, this.statusReadout, this.diagReadout);

    // 3. Official Warehouse Plugins Brand Strip (uses attached official logo asset)
    const brandSec = document.createElement('div');
    brandSec.className = 'wh-host-drawer-brand';

    const logoImg = document.createElement('img');
    logoImg.src = './assets/warehouse-logo.jpg';
    logoImg.alt = 'Warehouse Plugins';
    logoImg.className = 'wh-host-brand-logo';

    const brandMeta = document.createElement('span');
    brandMeta.className = 'wh-host-brand-meta';
    brandMeta.textContent = 'HYDRA Web Host Wrapper (Shared AudioWorklet Runtime)';

    brandSec.append(logoImg, brandMeta);

    row.append(midiSec, diagSec);
    this.drawerEl.append(row, brandSec);
  }

  private showDownload(url: string, fileName: string, label: string): void {
    this.downloadAnchor.href = url;
    this.downloadAnchor.download = fileName;
    this.downloadAnchor.textContent = label;
    this.downloadAnchor.hidden = false;
  }

  private syncFromSnapshot(snap: HydraRuntimeSnapshot): void {
    this.startBtn.textContent = snap.audioStarted ? 'Audio Ready' : 'Start Audio';
    this.startBtn.dataset.active = String(snap.audioStarted);

    this.connectBtn.textContent = snap.connected ? 'DSP Connected' : 'Connect DSP';
    this.connectBtn.dataset.active = String(snap.connected);

    this.playBtn.dataset.active = String(snap.playing);
    this.loopBtn.textContent = snap.repeatEnabled ? 'Loop: ON' : 'Loop: OFF';
    this.loopBtn.dataset.active = String(snap.repeatEnabled);

    this.micBtn.textContent = snap.micActive ? 'Mic: LIVE' : 'Mic Input';
    this.micBtn.dataset.active = String(snap.micActive);

    this.recBtn.textContent = snap.recording ? 'Stop Rec' : 'Rec Out';
    this.recBtn.dataset.active = String(snap.recording);

    this.tempoIntBtn.dataset.active = String(snap.tempoSource === 0);
    this.tempoTapBtn.dataset.active = String(snap.tempoSource === 1);
    this.tempoMidiBtn.dataset.active = String(snap.tempoSource === 2);

    // Sync MIDI dropdown list cleanly
    const existingIds = Array.from(this.midiSelect.options).map((o) => o.value).join('|');
    const incomingIds = ['', ...snap.midiInputs.map((i) => i.id)].join('|');
    if (existingIds !== incomingIds) {
      this.midiSelect.innerHTML = '<option value="">(No MIDI Input)</option>';
      for (const inp of snap.midiInputs) {
        const opt = document.createElement('option');
        opt.value = inp.id;
        opt.textContent = inp.name;
        this.midiSelect.appendChild(opt);
      }
    }
    this.midiSelect.value = snap.selectedMidiInputId || '';

    const fileSuffix = snap.loadedFileName ? ` | File: ${snap.loadedFileName}` : '';
    this.statusReadout.textContent = `${snap.statusMessage}${fileSuffix}`;
    this.statusReadout.dataset.state = snap.statusState;
    this.diagReadout.textContent = snap.latencyReport
      ? snap.latencyReport
      : snap.lowPowerMode
      ? 'Low-power visual throttle active.'
      : 'Single shared AudioWorklet engine active.';
  }
}
