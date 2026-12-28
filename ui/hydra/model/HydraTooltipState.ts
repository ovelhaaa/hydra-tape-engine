/**
 * HYDRA — Deterministic Platform-Independent Contextual Tooltip State Machine
 *
 * Pure TypeScript, zero DOM/browser APIs, zero per-frame heap allocations,
 * strict `@geastack/compiler@1.0.101` compatible.
 *
 * Manages hover delay arming (600 ms), anti-flicker target stability,
 * interaction dismissal (drag/wheel/click/edit/blur/leave), and preference
 * enable/disable toggling identically across Web Canvas and Native VST3.
 */

export const TOOLTIP_HOVER_DELAY_MS = 600.0;

export class HydraTooltipState {
  public enabled: number = 1;
  public pending: number = 0;
  public visible: number = 0;

  public targetKind: number = 0;
  public targetId: number = -1;
  public targetAux: number = 0;
  public targetRegionIndex: number = -1;
  public hoverStartMs: number = -1.0;

  // Target suppressed after click/drag/wheel until pointer leaves or changes physical control
  public suppressedKind: number = 0;
  public suppressedId: number = -1;
  public suppressedAux: number = 0;
  public suppressedRegionIndex: number = -1;

  // Anchor rectangle in logical 1200x760 coordinates (from HitRegionRegistry)
  public anchorX: number = 0.0;
  public anchorY: number = 0.0;
  public anchorW: number = 0.0;
  public anchorH: number = 0.0;

  // Last rendered tooltip bounds in logical 1200x760 coordinates (for tests & verification)
  public lastBoxX: number = 0.0;
  public lastBoxY: number = 0.0;
  public lastBoxW: number = 0.0;
  public lastBoxH: number = 0.0;

  public setEnabled(enabledFlag: number): number {
    const next = enabledFlag !== 0 ? 1 : 0;
    if (this.enabled === next) return 0;
    this.enabled = next;
    if (next === 0) {
      return this.clearAll();
    }
    return 0;
  }

  /**
   * Immediately hides any visible or armed tooltip and suppresses re-arming
   * on the exact same physical control until the pointer leaves or moves to another target.
   */
  public dismiss(): number {
    const wasVisible = this.visible;
    if (this.targetKind !== 0) {
      this.suppressedKind = this.targetKind;
      this.suppressedId = this.targetId;
      this.suppressedAux = this.targetAux;
      this.suppressedRegionIndex = this.targetRegionIndex;
    }
    this.pending = 0;
    this.visible = 0;
    this.hoverStartMs = -1.0;
    this.lastBoxW = 0.0;
    this.lastBoxH = 0.0;
    return wasVisible;
  }

  /**
   * Fully clears hover, visible tooltip, pending timer, and suppression
   * (used on pointer leave, focus loss, editor close, or overlay transition).
   */
  public clearAll(): number {
    const wasVisible = this.visible;
    this.pending = 0;
    this.visible = 0;
    this.targetKind = 0;
    this.targetId = -1;
    this.targetAux = 0;
    this.targetRegionIndex = -1;
    this.hoverStartMs = -1.0;
    this.suppressedKind = 0;
    this.suppressedId = -1;
    this.suppressedAux = 0;
    this.suppressedRegionIndex = -1;
    this.lastBoxW = 0.0;
    this.lastBoxH = 0.0;
    return wasVisible;
  }

  public updateHoverTarget(
    kind: number,
    targetId: number,
    aux: number,
    regionIndex: number,
    anchorX: number,
    anchorY: number,
    anchorW: number,
    anchorH: number,
    nowMs: number,
    hasHelp: number
  ): number {
    if (this.enabled === 0 || hasHelp === 0 || kind === 0) {
      return this.clearAll();
    }

    if (
      this.suppressedKind === kind &&
      this.suppressedId === targetId &&
      this.suppressedAux === aux &&
      this.suppressedRegionIndex === regionIndex
    ) {
      this.pending = 0;
      const wasVisible = this.visible;
      this.visible = 0;
      return wasVisible;
    }

    if (
      this.targetKind === kind &&
      this.targetId === targetId &&
      this.targetAux === aux &&
      this.targetRegionIndex === regionIndex
    ) {
      if (this.visible === 0) {
        this.anchorX = anchorX;
        this.anchorY = anchorY;
        this.anchorW = anchorW;
        this.anchorH = anchorH;
        if (this.pending === 0) {
          this.pending = 1;
          this.hoverStartMs = Number.isFinite(nowMs) && nowMs >= 0.0 ? nowMs : -1.0;
        }
      }
      return 0;
    }

    // Moved onto a different physical control: reset timer cleanly and hide previous tooltip
    const wasVisible = this.visible;
    this.suppressedKind = 0;
    this.suppressedId = -1;
    this.suppressedAux = 0;
    this.suppressedRegionIndex = -1;
    this.targetKind = kind;
    this.targetId = targetId;
    this.targetAux = aux;
    this.targetRegionIndex = regionIndex;
    this.anchorX = anchorX;
    this.anchorY = anchorY;
    this.anchorW = anchorW;
    this.anchorH = anchorH;
    this.visible = 0;
    this.pending = 1;
    this.hoverStartMs = Number.isFinite(nowMs) && nowMs >= 0.0 ? nowMs : -1.0;
    this.lastBoxW = 0.0;
    this.lastBoxH = 0.0;
    return wasVisible;
  }

  /**
   * Advances the monotonic hover delay timer. Returns 1 strictly on the single
   * frame transition where the tooltip becomes visible (0 on all other ticks).
   */
  public tick(nowMs: number): number {
    if (this.enabled === 0 || this.pending === 0 || this.visible !== 0) {
      return 0;
    }
    if (!Number.isFinite(nowMs) || nowMs < 0.0) {
      return 0;
    }
    if (this.hoverStartMs < 0.0 || nowMs < this.hoverStartMs) {
      this.hoverStartMs = nowMs;
      return 0;
    }
    if (nowMs - this.hoverStartMs >= TOOLTIP_HOVER_DELAY_MS) {
      this.pending = 0;
      this.visible = 1;
      return 1;
    }
    return 0;
  }
}
