/**
 * HYDRA — Shared M3.1 Industrial Workflow Controls & Overlays
 *
 * Renders:
 *   1. Machined Header Utility Bay: A / B / Copy (A>B / B>A), Undo / Redo, Settings gear.
 *   2. Compact Parameter Lock Badges: Mix Lock (beside MIX) and Tempo Lock (beside TEMPO).
 *   3. Compact Preset Browser Overlay (Factory + User, search, Save/Save As/Rename/Delete/Import/Export).
 *   4. Compact Settings & UI Scaling Overlay (75%..150% + Mix Lock, Tempo Lock, Tape Animation).
 *   5. Inline Numeric Parameter Entry Field.
 *
 * 100% DOM-free, zero regex, zero try/catch, GeaStack strict-mode compatible.
 */

import { HitRegionRegistry } from '../../warehouse/interaction/HitTest';
import {
  RenderCommandBuffer,
  TEXT_ALIGN_CENTER,
  TEXT_ALIGN_LEFT,
  TEXT_ALIGN_RIGHT,
} from '../../warehouse/rendering/RenderCommandBuffer';
import {
  WH_ALUMINUM_SHADOW,
  WH_AMBER,
  WH_BEVEL_LIGHT,
  WH_BORDER_HAIRLINE,
  WH_BORDER_STRONG,
  WH_CAVITY_BEZEL,
  WH_CAVITY_INNER,
  WH_CHARCOAL,
  WH_CHARCOAL_DEEP,
  WH_DARK_BORDER,
  WH_GRAPHITE_CAP,
  WH_GRAPHITE_CAP_HI,
  WH_GRAPHITE_CAP_HOVER,
  WH_GRAPHITE_SIDEWALL,
  WH_INK_BLACK,
  WH_INK_LIGHT,
  WH_INK_LIGHT_MUTED,
  WH_INK_MUTED,
  WH_LOGO_RED,
  WH_OLIVE,
  WH_ORANGE,
  WH_ORANGE_LIT,
  WH_PANEL_LIGHT,
  WH_PANEL_SUB,
  WH_RADIUS_CONTROL,
  WH_RADIUS_PANEL,
  WH_SHADOW_MED,
  WH_WARM_GRAY,
} from '../../warehouse/theme/WarehouseTheme';
import {
  AB_A_H,
  AB_A_W,
  AB_A_X,
  AB_A_Y,
  AB_B_H,
  AB_B_W,
  AB_B_X,
  AB_B_Y,
  AB_COPY_H,
  AB_COPY_W,
  AB_COPY_X,
  AB_COPY_Y,
  BROWSER_H,
  BROWSER_W,
  BROWSER_X,
  BROWSER_Y,
  HIT_AB_COPY,
  HIT_AB_SLOT,
  HIT_NUMERIC_FIELD,
  HIT_OVERLAY_BACKDROP,
  HIT_PRESET_ACTION,
  HIT_PRESET_ROW,
  HIT_PRESET_SEARCH,
  HIT_REDO,
  HIT_SCALE_OPTION,
  HIT_SETTINGS_BTN,
  HIT_SETTINGS_TOGGLE,
  HIT_UNDO,
  PRESET_ACT_CANCEL_DEL,
  PRESET_ACT_CANCEL_TEXT,
  PRESET_ACT_CLOSE,
  PRESET_ACT_COMMIT_TEXT,
  PRESET_ACT_CONFIRM_DEL,
  PRESET_ACT_DELETE,
  PRESET_ACT_EXPORT,
  PRESET_ACT_IMPORT,
  PRESET_ACT_RENAME,
  PRESET_ACT_SAVE,
  PRESET_ACT_SAVE_AS,
  PRESET_ACT_SCROLL_DOWN,
  PRESET_ACT_SCROLL_UP,
  REDO_BTN_H,
  REDO_BTN_W,
  REDO_BTN_X,
  REDO_BTN_Y,
  SETTINGS_BTN_H,
  SETTINGS_BTN_W,
  SETTINGS_BTN_X,
  SETTINGS_BTN_Y,
  SETTINGS_MENU_H,
  SETTINGS_MENU_W,
  SETTINGS_MENU_X,
  SETTINGS_MENU_Y,
  UNDO_BTN_H,
  UNDO_BTN_W,
  UNDO_BTN_X,
  UNDO_BTN_Y,
} from '../editor/HydraLayout';
import {
  BROWSER_TEXT_NONE,
  BROWSER_TEXT_RENAME,
  BROWSER_TEXT_SAVE_AS,
  HydraEditorState,
} from '../model/HydraEditorState';
import { HYDRA_FACTORY_PRESETS } from '../model/HydraFactoryPresets';
import { getHydraParamDescriptor } from '../model/HydraParamCatalog';

export const BROWSER_VISIBLE_ROWS = 9;
export const UI_SCALE_PRESETS = [75, 90, 100, 110, 125, 150];
const FACTORY_CATEGORIES = ['Studio', 'Dub Echo', 'Slapback', 'Lo-Fi', 'Reverse', 'Warp', 'Reverb'];

function getFactoryCategory(idx: number): string {
  if (idx >= 0 && idx < FACTORY_CATEGORIES.length) return FACTORY_CATEGORIES[idx];
  return 'Factory';
}

function containsCaseInsensitive(haystack: string, needle: string): boolean {
  const nLen = needle.length;
  if (nLen === 0) return true;
  const hLen = haystack.length;
  if (nLen > hLen) return false;
  for (let i = 0; i <= hLen - nLen; i++) {
    let matched = true;
    for (let j = 0; j < nLen; j++) {
      let hc = haystack.charCodeAt(i + j);
      let nc = needle.charCodeAt(j);
      if (hc >= 65 && hc <= 90) hc += 32;
      if (nc >= 65 && nc <= 90) nc += 32;
      if (hc !== nc) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return text.slice(0, maxChars);
  return text.slice(0, maxChars - 2) + '..';
}

function drawMicroKey(
  cmd: RenderCommandBuffer,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  active: boolean,
  hovered: boolean,
  pressed: boolean,
  enabled: boolean,
  accent: number,
  fontSize: number = 7.6
): void {
  const bg = !enabled
    ? WH_CHARCOAL_DEEP
    : active
    ? WH_CHARCOAL
    : hovered
    ? WH_GRAPHITE_CAP_HOVER
    : WH_GRAPHITE_CAP;
  const travel = pressed && enabled ? 0.8 : 0.0;
  cmd.fillRoundedRect(x, y + travel, w, h - travel, WH_RADIUS_CONTROL, bg);
  const border = !enabled
    ? WH_DARK_BORDER
    : active
    ? accent
    : hovered
    ? WH_ORANGE
    : WH_CAVITY_BEZEL;
  cmd.strokeRoundedRect(x, y + travel, w, h - travel, WH_RADIUS_CONTROL, active ? 1.15 : 0.9, border);
  const textCol = !enabled
    ? WH_WARM_GRAY
    : active
    ? accent
    : WH_INK_LIGHT;
  cmd.drawText(label, x + w * 0.5, y + h * 0.5 + fontSize * 0.36 + travel * 0.5, fontSize, textCol, TEXT_ALIGN_CENTER, 1, 1);
}

/**
 * Draws a crisp miniature vector padlock icon (shackle + body) — zero emoji/font dependency.
 */
function drawPadlockGlyph(
  cmd: RenderCommandBuffer,
  cx: number,
  cy: number,
  locked: boolean,
  color: number
): void {
  // Shackle arc (seated when locked, raised when unlocked)
  const shackleY = locked ? cy - 1.2 : cy - 2.4;
  cmd.drawArc(cx, shackleY, 2.4, Math.PI, Math.PI * 2.0, 1.25, color);
  // Lock body
  cmd.fillRoundedRect(cx - 3.4, cy - 1.0, 6.8, 5.2, 1.0, color);
}

/**
 * Draws a subtle hardware parameter lock toggle beside MIX or TEMPO.
 */
export function drawCompactLockBadge(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState,
  hitKind: number,
  x: number,
  y: number,
  w: number,
  h: number,
  locked: boolean,
  label: string
): void {
  const hovered = state.hoverKind === hitKind;
  const pressed = state.pressKind === hitKind;
  hits.addRect(hitKind, 0, 0, x, y, w, h);

  const bg = locked ? WH_CHARCOAL : hovered ? WH_PANEL_SUB : WH_PANEL_LIGHT;
  const border = locked ? WH_AMBER : hovered ? WH_ORANGE : WH_BORDER_STRONG;
  const fg = locked ? WH_AMBER : hovered ? WH_INK_BLACK : WH_INK_MUTED;
  const travel = pressed ? 0.6 : 0.0;

  cmd.fillRoundedRect(x, y + travel, w, h, WH_RADIUS_CONTROL, bg);
  cmd.strokeRoundedRect(x, y + travel, w, h, WH_RADIUS_CONTROL, locked ? 1.05 : 0.85, border);
  drawPadlockGlyph(cmd, x + 9.0, y + h * 0.5 + 0.5 + travel, locked, fg);
  cmd.drawText(label, x + 16.5, y + h * 0.5 + 2.8 + travel, 6.8, fg, TEXT_ALIGN_LEFT, 1, 1);
}

/**
 * Draws the machined M3.1 Header Utility Bay (A/B, Copy, Undo/Redo, Settings gear).
 */
export function drawHeaderWorkflowControls(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  // Slot A
  const aActive = state.activeSlot === 0;
  hits.addRect(HIT_AB_SLOT, 0, 0, AB_A_X, AB_A_Y, AB_A_W, AB_A_H);
  drawMicroKey(
    cmd,
    AB_A_X,
    AB_A_Y,
    AB_A_W,
    AB_A_H,
    state.slotAModified !== 0 ? 'A*' : 'A',
    aActive,
    state.hoverKind === HIT_AB_SLOT && state.hoverTargetId === 0,
    state.pressKind === HIT_AB_SLOT && state.pressTargetId === 0,
    true,
    WH_AMBER,
    7.8
  );

  // Slot B
  const bActive = state.activeSlot === 1;
  hits.addRect(HIT_AB_SLOT, 1, 0, AB_B_X, AB_B_Y, AB_B_W, AB_B_H);
  drawMicroKey(
    cmd,
    AB_B_X,
    AB_B_Y,
    AB_B_W,
    AB_B_H,
    state.slotBModified !== 0 ? 'B*' : 'B',
    bActive,
    state.hoverKind === HIT_AB_SLOT && state.hoverTargetId === 1,
    state.pressKind === HIT_AB_SLOT && state.pressTargetId === 1,
    true,
    WH_AMBER,
    7.8
  );

  // Copy A>B / B>A
  hits.addRect(HIT_AB_COPY, 0, 0, AB_COPY_X, AB_COPY_Y, AB_COPY_W, AB_COPY_H);
  drawMicroKey(
    cmd,
    AB_COPY_X,
    AB_COPY_Y,
    AB_COPY_W,
    AB_COPY_H,
    aActive ? 'A>B' : 'B>A',
    false,
    state.hoverKind === HIT_AB_COPY,
    state.pressKind === HIT_AB_COPY,
    true,
    WH_ORANGE,
    7.4
  );

  // Undo & Redo
  const canUndo = state.history.canUndo() !== 0;
  const canRedo = state.history.canRedo() !== 0;
  hits.addRect(HIT_UNDO, 0, 0, UNDO_BTN_X, UNDO_BTN_Y, UNDO_BTN_W, UNDO_BTN_H);
  drawMicroKey(
    cmd,
    UNDO_BTN_X,
    UNDO_BTN_Y,
    UNDO_BTN_W,
    UNDO_BTN_H,
    'UNDO',
    false,
    state.hoverKind === HIT_UNDO,
    state.pressKind === HIT_UNDO,
    canUndo,
    WH_ORANGE,
    7.2
  );

  hits.addRect(HIT_REDO, 0, 0, REDO_BTN_X, REDO_BTN_Y, REDO_BTN_W, REDO_BTN_H);
  drawMicroKey(
    cmd,
    REDO_BTN_X,
    REDO_BTN_Y,
    REDO_BTN_W,
    REDO_BTN_H,
    'REDO',
    false,
    state.hoverKind === HIT_REDO,
    state.pressKind === HIT_REDO,
    canRedo,
    WH_ORANGE,
    7.2
  );

  // Settings / UI Scale mechanical key (38 px tall matching Preset Bar)
  const setOpen = state.settingsOpen !== 0;
  const setHover = state.hoverKind === HIT_SETTINGS_BTN;
  const setPress = state.pressKind === HIT_SETTINGS_BTN;
  hits.addRect(HIT_SETTINGS_BTN, 0, 0, SETTINGS_BTN_X, SETTINGS_BTN_Y, SETTINGS_BTN_W, SETTINGS_BTN_H);

  const travelY = setPress ? 1.2 : 0.0;
  const sy = SETTINGS_BTN_Y + travelY;
  const sh = SETTINGS_BTN_H - travelY;
  cmd.fillRoundedRect(
    SETTINGS_BTN_X,
    sy,
    SETTINGS_BTN_W,
    sh,
    WH_RADIUS_CONTROL,
    setOpen ? WH_CHARCOAL : setHover ? WH_GRAPHITE_CAP_HOVER : WH_GRAPHITE_CAP
  );
  cmd.strokeRoundedRect(
    SETTINGS_BTN_X,
    sy,
    SETTINGS_BTN_W,
    sh,
    WH_RADIUS_CONTROL,
    setOpen ? 1.2 : 0.95,
    setOpen ? WH_AMBER : setHover ? WH_ORANGE : WH_CAVITY_BEZEL
  );

  // Vector 6-tooth mechanical gear icon (3 crossed diameters + rim + hub) + scale readout
  const gx = SETTINGS_BTN_X + SETTINGS_BTN_W * 0.5;
  const gy = sy + 13.0;
  const gearCol = setOpen ? WH_AMBER : setHover ? WH_ORANGE_LIT : WH_INK_LIGHT;
  for (let t = 0; t < 3; t++) {
    const a = (t * Math.PI) / 3.0;
    const dx = Math.cos(a) * 5.8;
    const dy = Math.sin(a) * 5.8;
    cmd.drawLine(gx - dx, gy - dy, gx + dx, gy + dy, 1.6, gearCol);
  }
  cmd.strokeCircle(gx, gy, 3.6, 1.4, gearCol);
  cmd.fillCircle(gx, gy, 1.7, setOpen ? WH_CHARCOAL : WH_GRAPHITE_CAP);
  cmd.drawText(
    String(state.uiScalePercent) + '%',
    gx,
    sy + sh - 5.0,
    6.8,
    setOpen ? WH_AMBER : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_CENTER,
    1,
    1
  );
}

/**
 * Builds the filtered preset entry list (factory first, then user) into parallel arrays
 * owned by caller or directly iterated for rendering & hit testing.
 */
export function countFilteredPresets(state: HydraEditorState): number {
  let total = 0;
  const q = state.browserSearch;
  const fCount = HYDRA_FACTORY_PRESETS.length;
  for (let i = 0; i < fCount; i++) {
    const p = HYDRA_FACTORY_PRESETS[i];
    if (containsCaseInsensitive(p.name, q) || containsCaseInsensitive(getFactoryCategory(i), q)) {
      total += 1;
    }
  }
  for (let u = 0; u < state.userPresetCount; u++) {
    if (
      containsCaseInsensitive(state.userPresetNames[u], q) ||
      containsCaseInsensitive(state.userPresetCategories[u], q)
    ) {
      total += 1;
    }
  }
  return total;
}

/**
 * Draws the compact Preset Browser Overlay anchored inside 1200x760 below the Preset Bar.
 */
export function drawPresetBrowserOverlay(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  // Full-canvas backdrop hit catcher to dismiss overlay when clicking outside
  hits.addRect(HIT_OVERLAY_BACKDROP, 0, 0, 0, 0, state.width, state.height);

  const x = BROWSER_X;
  const y = BROWSER_Y;
  const w = BROWSER_W;
  const h = BROWSER_H;

  // Drop shadow & anodized dark chassis frame
  cmd.fillRoundedRect(x + 4, y + 6, w, h, WH_RADIUS_PANEL, WH_SHADOW_MED);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_PANEL, WH_CHARCOAL);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_PANEL, 1.35, WH_ORANGE);
  // Eat pointer events inside overlay box so clicks on empty overlay padding don't dismiss it
  hits.addRect(HIT_PRESET_ACTION, 0, 0, x, y, w, h);

  // Header strip
  cmd.fillRoundedRect(x + 2, y + 2, w - 4, 30, 2, WH_CHARCOAL_DEEP);
  cmd.drawText('PRESET LIBRARY', x + 12, y + 21, 9.6, WH_INK_LIGHT, TEXT_ALIGN_LEFT, 1, 1);
  const slotBadge = state.activeSlot === 0 ? 'SLOT A' : 'SLOT B';
  cmd.drawText(slotBadge, x + 132, y + 21, 8.2, WH_AMBER, TEXT_ALIGN_LEFT, 1, 1);

  // Close key
  const closeX = x + w - 28;
  const closeY = y + 7;
  hits.addRect(HIT_PRESET_ACTION, 0, PRESET_ACT_CLOSE, closeX, closeY, 20, 20);
  drawMicroKey(
    cmd,
    closeX,
    closeY,
    20,
    20,
    'X',
    false,
    state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_CLOSE,
    false,
    true,
    WH_ORANGE,
    8.5
  );

  // Search box
  const searchX = x + 12;
  const searchY = y + 38;
  const searchW = w - 24;
  const searchH = 26;
  const searchActive = state.browserSearchFocused !== 0 && state.browserTextMode === BROWSER_TEXT_NONE;
  hits.addRect(HIT_PRESET_SEARCH, 0, 0, searchX, searchY, searchW, searchH);
  cmd.fillRoundedRect(searchX, searchY, searchW, searchH, WH_RADIUS_CONTROL, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(
    searchX,
    searchY,
    searchW,
    searchH,
    WH_RADIUS_CONTROL,
    searchActive ? 1.2 : 0.9,
    searchActive ? WH_AMBER : WH_DARK_BORDER
  );
  const searchText =
    state.browserSearch.length > 0
      ? state.browserSearch + (searchActive ? '|' : '')
      : searchActive
      ? '|'
      : 'Filter presets by name or category...';
  cmd.drawText(
    searchText,
    searchX + 9,
    searchY + 17,
    9.0,
    state.browserSearch.length > 0 || searchActive ? WH_INK_LIGHT : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_LEFT,
    0,
    1
  );

  // Action bar: SAVE | SAVE AS | IMPORT | EXPORT
  const actY = y + 70;
  const actH = 24;
  const actGap = 6;
  const actW = (searchW - actGap * 3) / 4;
  const actCodes = [PRESET_ACT_SAVE, PRESET_ACT_SAVE_AS, PRESET_ACT_IMPORT, PRESET_ACT_EXPORT];
  const actLabels = ['SAVE', 'SAVE AS', 'IMPORT', 'EXPORT'];
  for (let i = 0; i < 4; i++) {
    const ax = searchX + i * (actW + actGap);
    const code = actCodes[i];
    hits.addRect(HIT_PRESET_ACTION, 0, code, ax, actY, actW, actH);
    drawMicroKey(
      cmd,
      ax,
      actY,
      actW,
      actH,
      actLabels[i],
      i === 0 && state.presetModified !== 0,
      state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === code,
      state.pressKind === HIT_PRESET_ACTION && state.pressAux === code,
      true,
      WH_AMBER,
      7.8
    );
  }

  let listTopY = actY + actH + 8;

  // Optional inline Save As / Rename prompt bar (zero window.prompt!)
  if (state.browserTextMode !== BROWSER_TEXT_NONE) {
    const promptH = 34;
    cmd.fillRoundedRect(searchX, listTopY, searchW, promptH, WH_RADIUS_CONTROL, WH_CHARCOAL_DEEP);
    cmd.strokeRoundedRect(searchX, listTopY, searchW, promptH, WH_RADIUS_CONTROL, 1.2, WH_AMBER);
    const promptTag = state.browserTextMode === BROWSER_TEXT_SAVE_AS ? 'NAME:' : 'RENAME:';
    cmd.drawText(promptTag, searchX + 8, listTopY + 21, 8.2, WH_AMBER, TEXT_ALIGN_LEFT, 1, 1);
    cmd.drawText(
      truncateLabel(state.browserTextBuffer, 26) + '|',
      searchX + 58,
      listTopY + 21,
      9.4,
      WH_INK_LIGHT,
      TEXT_ALIGN_LEFT,
      1,
      1
    );
    const okX = searchX + searchW - 96;
    const cancelX = searchX + searchW - 48;
    hits.addRect(HIT_PRESET_ACTION, 0, PRESET_ACT_COMMIT_TEXT, okX, listTopY + 6, 42, 22);
    drawMicroKey(cmd, okX, listTopY + 6, 42, 22, 'OK', true, state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_COMMIT_TEXT, false, true, WH_OLIVE, 7.6);
    hits.addRect(HIT_PRESET_ACTION, 0, PRESET_ACT_CANCEL_TEXT, cancelX, listTopY + 6, 42, 22);
    drawMicroKey(cmd, cancelX, listTopY + 6, 42, 22, 'ESC', false, state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_CANCEL_TEXT, false, true, WH_ORANGE, 7.6);
    listTopY += promptH + 6;
  } else if (state.browserConfirmDeleteIdx >= 0 && state.browserConfirmDeleteIdx < state.userPresetCount) {
    const delH = 34;
    cmd.fillRoundedRect(searchX, listTopY, searchW, delH, WH_RADIUS_CONTROL, WH_CHARCOAL_DEEP);
    cmd.strokeRoundedRect(searchX, listTopY, searchW, delH, WH_RADIUS_CONTROL, 1.2, WH_LOGO_RED);
    const targetName = truncateLabel(state.userPresetNames[state.browserConfirmDeleteIdx], 18);
    cmd.drawText('DELETE "' + targetName + '"?', searchX + 8, listTopY + 21, 8.4, WH_AMBER, TEXT_ALIGN_LEFT, 1, 1);
    const yesX = searchX + searchW - 108;
    const noX = searchX + searchW - 50;
    hits.addRect(HIT_PRESET_ACTION, state.browserConfirmDeleteIdx, PRESET_ACT_CONFIRM_DEL, yesX, listTopY + 6, 52, 22);
    drawMicroKey(cmd, yesX, listTopY + 6, 52, 22, 'DELETE', true, state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_CONFIRM_DEL, false, true, WH_LOGO_RED, 7.4);
    hits.addRect(HIT_PRESET_ACTION, 0, PRESET_ACT_CANCEL_DEL, noX, listTopY + 6, 44, 22);
    drawMicroKey(cmd, noX, listTopY + 6, 44, 22, 'KEEP', false, state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_CANCEL_DEL, false, true, WH_ORANGE, 7.4);
    listTopY += delH + 6;
  }

  // Preset list rows (Factory 0..6, then User 0..N-1)
  const footerH = 32;
  const availH = y + h - footerH - listTopY - 6;
  const rowH = 28;
  const maxVisible = Math.max(4, Math.min(BROWSER_VISIBLE_ROWS, Math.floor(availH / rowH)));

  const q = state.browserSearch;
  const totalMatches = countFilteredPresets(state);
  const maxScroll = totalMatches > maxVisible ? totalMatches - maxVisible : 0;
  if (state.browserScroll > maxScroll) state.browserScroll = maxScroll;
  if (state.browserScroll < 0) state.browserScroll = 0;

  const listW = totalMatches > maxVisible ? searchW - 22 : searchW;
  let matchIdx = 0;
  let drawn = 0;

  // Factory presets
  const fCount = HYDRA_FACTORY_PRESETS.length;
  for (let i = 0; i < fCount; i++) {
    const p = HYDRA_FACTORY_PRESETS[i];
    const cat = getFactoryCategory(i);
    if (!containsCaseInsensitive(p.name, q) && !containsCaseInsensitive(cat, q)) continue;
    if (matchIdx >= state.browserScroll && drawn < maxVisible) {
      const ry = listTopY + drawn * rowH;
      const selected = state.presetIsUser === 0 && state.presetIndex === i;
      const hovered = state.hoverKind === HIT_PRESET_ROW && state.hoverTargetId === i && state.hoverAux === 0;
      hits.addRect(HIT_PRESET_ROW, i, 0, searchX, ry, listW, rowH - 2);
      cmd.fillRoundedRect(
        searchX,
        ry,
        listW,
        rowH - 2,
        1.5,
        selected ? WH_GRAPHITE_CAP_HOVER : hovered ? WH_GRAPHITE_CAP : WH_CHARCOAL_DEEP
      );
      if (selected) {
        cmd.strokeRoundedRect(searchX, ry, listW, rowH - 2, 1.5, 1.0, state.presetModified !== 0 ? WH_AMBER : WH_ORANGE);
      }
      cmd.drawText('FAC', searchX + 8, ry + 17, 7.2, WH_ORANGE, TEXT_ALIGN_LEFT, 1, 1);
      const labelText = selected && state.presetModified !== 0 ? p.name + ' *' : p.name;
      cmd.drawText(
        truncateLabel(labelText, 24),
        searchX + 36,
        ry + 17,
        9.4,
        selected ? WH_AMBER : WH_INK_LIGHT,
        TEXT_ALIGN_LEFT,
        selected ? 1 : 0,
        0
      );
      cmd.drawText(
        truncateLabel(cat, 14),
        searchX + listW - 8,
        ry + 17,
        7.6,
        WH_INK_LIGHT_MUTED,
        TEXT_ALIGN_RIGHT,
        0,
        1
      );
      drawn += 1;
    }
    matchIdx += 1;
  }

  // User presets
  for (let u = 0; u < state.userPresetCount; u++) {
    const uName = state.userPresetNames[u];
    const uCat = state.userPresetCategories[u];
    if (!containsCaseInsensitive(uName, q) && !containsCaseInsensitive(uCat, q)) continue;
    if (matchIdx >= state.browserScroll && drawn < maxVisible) {
      const ry = listTopY + drawn * rowH;
      const selected = state.presetIsUser !== 0 && state.presetIndex === u;
      const hovered = state.hoverKind === HIT_PRESET_ROW && state.hoverTargetId === u && state.hoverAux === 1;
      const renBtnX = searchX + listW - 66;
      const delBtnX = searchX + listW - 32;

      hits.addRect(HIT_PRESET_ROW, u, 1, searchX, ry, listW - 70, rowH - 2);
      cmd.fillRoundedRect(
        searchX,
        ry,
        listW,
        rowH - 2,
        1.5,
        selected ? WH_GRAPHITE_CAP_HOVER : hovered ? WH_GRAPHITE_CAP : WH_CHARCOAL_DEEP
      );
      if (selected) {
        cmd.strokeRoundedRect(searchX, ry, listW, rowH - 2, 1.5, 1.0, state.presetModified !== 0 ? WH_AMBER : WH_ORANGE);
      }
      cmd.drawText('USR', searchX + 8, ry + 17, 7.2, WH_AMBER, TEXT_ALIGN_LEFT, 1, 1);
      const labelText = selected && state.presetModified !== 0 ? uName + ' *' : uName;
      cmd.drawText(
        truncateLabel(labelText, 21),
        searchX + 36,
        ry + 17,
        9.4,
        selected ? WH_AMBER : WH_INK_LIGHT,
        TEXT_ALIGN_LEFT,
        selected ? 1 : 0,
        0
      );

      // Compact Rename & Delete micro-buttons on each user preset row
      hits.addRect(HIT_PRESET_ACTION, u, PRESET_ACT_RENAME, renBtnX, ry + 3, 30, 20);
      drawMicroKey(
        cmd,
        renBtnX,
        ry + 3,
        30,
        20,
        'REN',
        false,
        state.hoverKind === HIT_PRESET_ACTION && state.hoverTargetId === u && state.hoverAux === PRESET_ACT_RENAME,
        false,
        true,
        WH_AMBER,
        6.8
      );
      hits.addRect(HIT_PRESET_ACTION, u, PRESET_ACT_DELETE, delBtnX, ry + 3, 28, 20);
      drawMicroKey(
        cmd,
        delBtnX,
        ry + 3,
        28,
        20,
        'DEL',
        false,
        state.hoverKind === HIT_PRESET_ACTION && state.hoverTargetId === u && state.hoverAux === PRESET_ACT_DELETE,
        false,
        true,
        WH_LOGO_RED,
        6.8
      );
      drawn += 1;
    }
    matchIdx += 1;
  }

  if (totalMatches === 0) {
    cmd.drawText(
      'No presets match filter',
      searchX + listW * 0.5,
      listTopY + 38,
      9.4,
      WH_INK_LIGHT_MUTED,
      TEXT_ALIGN_CENTER,
      0,
      1
    );
  }

  // Optional scroll buttons when list overflows
  if (totalMatches > maxVisible) {
    const sbX = searchX + searchW - 18;
    const sbH = maxVisible * rowH - 2;
    hits.addRect(HIT_PRESET_ACTION, 0, PRESET_ACT_SCROLL_UP, sbX, listTopY, 18, 22);
    drawMicroKey(cmd, sbX, listTopY, 18, 22, '^', false, state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_SCROLL_UP, false, state.browserScroll > 0, WH_ORANGE, 8.2);
    hits.addRect(HIT_PRESET_ACTION, 0, PRESET_ACT_SCROLL_DOWN, sbX, listTopY + sbH - 22, 18, 22);
    drawMicroKey(cmd, sbX, listTopY + sbH - 22, 18, 22, 'v', false, state.hoverKind === HIT_PRESET_ACTION && state.hoverAux === PRESET_ACT_SCROLL_DOWN, false, state.browserScroll < maxScroll, WH_ORANGE, 8.2);
  }

  // Footer status bar
  const footY = y + h - footerH;
  cmd.drawLine(x + 10, footY, x + w - 10, footY, 0.85, WH_DARK_BORDER);
  const showStatus = state.browserStatusMsg.length > 0 && state.hostTimeMs < state.browserStatusUntilMs;
  const leftFoot = showStatus
    ? state.browserStatusMsg
    : String(HYDRA_FACTORY_PRESETS.length) + ' FACTORY  |  ' + String(state.userPresetCount) + ' USER';
  cmd.drawText(leftFoot, x + 12, footY + 20, 7.8, showStatus ? WH_AMBER : WH_INK_LIGHT_MUTED, TEXT_ALIGN_LEFT, 1, 1);

  const lockNote =
    state.mixLock !== 0 && state.tempoLock !== 0
      ? 'TAPE MIX + TEMPO LOCKED'
      : state.mixLock !== 0
      ? 'TAPE MIX LOCKED'
      : state.tempoLock !== 0
      ? 'TEMPO LOCKED'
      : 'RECALL ALL';
  cmd.drawText(
    lockNote,
    x + w - 12,
    footY + 20,
    7.6,
    state.mixLock !== 0 || state.tempoLock !== 0 ? WH_AMBER : WH_INK_LIGHT_MUTED,
    TEXT_ALIGN_RIGHT,
    1,
    1
  );
}

/**
 * Draws the compact Settings & UI Scaling Overlay anchored below the Settings gear key.
 */
export function drawSettingsOverlay(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  hits.addRect(HIT_OVERLAY_BACKDROP, 0, 0, 0, 0, state.width, state.height);

  const hasPrefWarn = state.prefSaveFailed !== 0;
  const x = SETTINGS_MENU_X;
  const y = SETTINGS_MENU_Y;
  const w = SETTINGS_MENU_W;
  const h = hasPrefWarn ? SETTINGS_MENU_H + 34 : SETTINGS_MENU_H;

  cmd.fillRoundedRect(x + 3, y + 5, w, h, WH_RADIUS_PANEL, WH_SHADOW_MED);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_PANEL, WH_CHARCOAL);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_PANEL, 1.25, WH_ORANGE);
  hits.addRect(HIT_SETTINGS_TOGGLE, -1, 0, x, y, w, h); // Swallow interior clicks

  cmd.fillRoundedRect(x + 2, y + 2, w - 4, 26, 2, WH_CHARCOAL_DEEP);
  cmd.drawText('PREFERENCES & SCALE', x + 10, y + 19, 8.6, WH_INK_LIGHT, TEXT_ALIGN_LEFT, 1, 1);

  // Interface Scale 2x3 grid
  cmd.drawText('UI SCALE', x + 10, y + 43, 7.6, WH_INK_LIGHT_MUTED, TEXT_ALIGN_LEFT, 1, 1);
  const pad = 10;
  const gap = 6;
  const btnW = (w - pad * 2 - gap * 2) / 3;
  const btnH = 24;
  for (let i = 0; i < UI_SCALE_PRESETS.length; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const sc = UI_SCALE_PRESETS[i];
    const bx = x + pad + col * (btnW + gap);
    const by = y + 50 + row * (btnH + gap);
    hits.addRect(HIT_SCALE_OPTION, sc, 0, bx, by, btnW, btnH);
    drawMicroKey(
      cmd,
      bx,
      by,
      btnW,
      btnH,
      String(sc) + '%',
      state.uiScalePercent === sc,
      state.hoverKind === HIT_SCALE_OPTION && state.hoverTargetId === sc,
      false,
      true,
      WH_AMBER,
      8.0
    );
  }

  // Divider
  cmd.drawLine(x + pad, y + 114, x + w - pad, y + 114, 0.85, WH_DARK_BORDER);
  cmd.drawText('PRESET RECALL LOCKS & VIEW', x + pad, y + 129, 7.4, WH_INK_LIGHT_MUTED, TEXT_ALIGN_LEFT, 1, 1);

  const toggleLabels = [
    'TAPE MIX LOCK (PRESETS)',
    'TEMPO LOCK (PRESETS)',
    'TAPE ANIMATION',
    'CONTEXTUAL HELP',
  ];
  const toggleStates = [
    state.mixLock !== 0,
    state.tempoLock !== 0,
    state.animationPaused === 0,
    state.contextualHelp !== 0,
  ];
  for (let t = 0; t < 4; t++) {
    const ty = y + 137 + t * 28;
    const tw = w - pad * 2;
    const th = 22;
    hits.addRect(HIT_SETTINGS_TOGGLE, t, 0, x + pad, ty, tw, th);
    const hovered = state.hoverKind === HIT_SETTINGS_TOGGLE && state.hoverTargetId === t;
    cmd.fillRoundedRect(x + pad, ty, tw, th, 1.5, hovered ? WH_GRAPHITE_CAP : WH_CHARCOAL_DEEP);
    cmd.strokeRoundedRect(x + pad, ty, tw, th, 1.5, 0.9, toggleStates[t] ? WH_AMBER : WH_DARK_BORDER);
    cmd.drawText(toggleLabels[t], x + pad + 8, ty + 14.5, 7.8, WH_INK_LIGHT, TEXT_ALIGN_LEFT, 1, 1);
    cmd.drawText(
      toggleStates[t] ? 'ON' : 'OFF',
      x + pad + tw - 8,
      ty + 14.5,
      7.8,
      toggleStates[t] ? WH_AMBER : WH_INK_LIGHT_MUTED,
      TEXT_ALIGN_RIGHT,
      1,
      1
    );
  }

  if (hasPrefWarn) {
    const ny = y + SETTINGS_MENU_H - 4;
    const nw = w - pad * 2;
    const nh = 30;
    cmd.fillRoundedRect(x + pad, ny, nw, nh, 1.5, WH_CHARCOAL_DEEP);
    cmd.strokeRoundedRect(x + pad, ny, nw, nh, 1.5, 0.85, WH_AMBER);
    const msg =
      state.prefStatusMsg.length > 0
        ? state.prefStatusMsg
        : 'Preference applied for this session only. Unable to save settings.';
    // Split cleanly at period + space if present for compact 2-line studio readout
    let splitIdx = -1;
    for (let i = 0; i < msg.length - 1; i++) {
      if (msg.charCodeAt(i) === 46 && msg.charCodeAt(i + 1) === 32) {
        splitIdx = i + 1;
        break;
      }
    }
    if (splitIdx > 0) {
      const line1 = truncateLabel(msg.slice(0, splitIdx), 46);
      const line2 = truncateLabel(msg.slice(splitIdx + 1), 46);
      cmd.drawText(line1, x + pad + 7, ny + 12, 7.0, WH_AMBER, TEXT_ALIGN_LEFT, 0, 0);
      cmd.drawText(line2, x + pad + 7, ny + 23, 7.0, WH_INK_LIGHT_MUTED, TEXT_ALIGN_LEFT, 0, 0);
    } else {
      cmd.drawText(truncateLabel(msg, 46), x + pad + 7, ny + 18, 7.0, WH_AMBER, TEXT_ALIGN_LEFT, 0, 0);
    }
  }
}

/**
 * Draws the shared inline Numeric Parameter Entry input anchored over the edited readout.
 */
export function drawNumericEntryOverlay(
  cmd: RenderCommandBuffer,
  hits: HitRegionRegistry,
  state: HydraEditorState
): void {
  if (state.numericParamId < 0) return;
  const desc = getHydraParamDescriptor(state.numericParamId);
  if (!desc) return;

  const w = state.numericBoxW > 64 ? state.numericBoxW : 82;
  const h = 24;
  let x = state.numericBoxX - w * 0.5;
  let y = state.numericBoxY - h * 0.5;
  if (x < 8) x = 8;
  if (x + w > state.width - 8) x = state.width - w - 8;
  if (y < 8) y = 8;
  if (y + h > state.height - 8) y = state.height - h - 8;

  const hasError = state.hostTimeMs < state.numericErrorUntilMs;
  hits.addRect(HIT_NUMERIC_FIELD, state.numericParamId, 0, x, y, w, h);

  cmd.fillRoundedRect(x + 1, y + 2, w, h, WH_RADIUS_CONTROL, WH_SHADOW_MED);
  cmd.fillRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, WH_CHARCOAL_DEEP);
  cmd.strokeRoundedRect(x, y, w, h, WH_RADIUS_CONTROL, 1.4, hasError ? WH_LOGO_RED : WH_AMBER);

  const display = state.numericText + '|';
  cmd.drawText(display, x + 7, y + 16, 10.0, hasError ? WH_LOGO_RED : WH_INK_LIGHT, TEXT_ALIGN_LEFT, 1, 1);
  if (desc.unit.length > 0) {
    cmd.drawText(desc.unit, x + w - 6, y + 15.5, 7.6, WH_AMBER, TEXT_ALIGN_RIGHT, 1, 1);
  }
}
