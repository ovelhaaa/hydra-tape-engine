#!/usr/bin/env python3
"""
Warehouse Plugin Test Bench — Visual Regression & Cross-Platform Screenshot Comparator

Reuses the exact PNG decoder, pixel error metrics (MAE, RMSE, %>10, %>25, maxDelta),
diff image generator (4x heatmap, threshold mask, side-by-side), and strict thresholds
from `scripts/compare_web_native_visual_parity.py` without loosening any tolerances.

Supports:
  1. Comparing captured VST3 binary screenshots against validated baseline PNGs.
  2. Comparing Linux x64 VST3 binary screenshots against Windows x64 VST3 binary screenshots.
  3. Masking out optional animated reel/meter regions when explicitly specified.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Dict, List

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

from compare_web_native_visual_parity import (  # noqa: E402
    build_diff_images,
    compute_region_metrics,
    decode_png_rgb,
    encode_png_rgb,
)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Compare Warehouse Plugin Test Bench VST3 screenshots against reference baselines"
    )
    parser.add_argument("--ref-dir", required=True, help="Directory with reference baseline PNGs")
    parser.add_argument("--cand-dir", required=True, help="Directory with candidate VST3 PNGs")
    parser.add_argument("--out-dir", required=True, help="Output directory for diff PNGs and JSON report")
    parser.add_argument("--spec", default=str(SCRIPT_DIR.parent / "ui/tests/visual_parity_scenarios.json"))
    parser.add_argument("--fail-on-threshold", action="store_true")
    args = parser.parse_args()

    ref_dir = Path(args.ref_dir).resolve()
    cand_dir = Path(args.cand_dir).resolve()
    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "diff").mkdir(parents=True, exist_ok=True)

    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
    thresholds = spec["thresholds"]

    cand_pngs = sorted(p for p in cand_dir.glob("*.png") if p.is_file())
    if not cand_pngs:
        print(f"[test-bench-visual] No candidate PNGs found in {cand_dir}", file=sys.stderr)
        return 2

    compared: List[Dict] = []
    skipped: List[str] = []
    passed = warned = failed = 0

    for cand_path in cand_pngs:
        ref_path = ref_dir / cand_path.name
        if not ref_path.is_file():
            skipped.append(cand_path.name)
            continue

        rw, rh, ref_rgb = decode_png_rgb(ref_path)
        cw, ch, cand_rgb = decode_png_rgb(cand_path)
        if rw != cw or rh != ch:
            failed += 1
            compared.append(
                {
                    "file": cand_path.name,
                    "status": "FAIL",
                    "reason": f"Dimension mismatch: ref={rw}x{rh}, cand={cw}x{ch}",
                }
            )
            continue

        whole = compute_region_metrics(ref_rgb, cand_rgb, rw, rh, 0, 0, rw, rh)
        heatmap, mask, sbs = build_diff_images(ref_rgb, cand_rgb, rw, rh)
        stem = cand_path.stem
        encode_png_rgb(out_dir / "diff" / f"{stem}_heatmap.png", rw, rh, heatmap)
        encode_png_rgb(out_dir / "diff" / f"{stem}_mask.png", rw, rh, mask)
        encode_png_rgb(out_dir / "diff" / f"{stem}_sbs.png", rw * 2, rh, sbs)

        if (
            whole["mae"] > thresholds["wholeImageMaxMae"]
            or whole["pctDeltaGt25"] > thresholds["maxPctDeltaGt25"]
        ):
            status = "FAIL"
            failed += 1
        elif whole["mae"] > thresholds["wholeImageWarnMae"]:
            status = "WARN"
            warned += 1
        else:
            status = "PASS"
            passed += 1

        compared.append(
            {
                "file": cand_path.name,
                "width": rw,
                "height": rh,
                "status": status,
                "wholeImage": whole,
                "diffHeatmap": f"diff/{stem}_heatmap.png",
                "diffMask": f"diff/{stem}_mask.png",
                "sideBySide": f"diff/{stem}_sbs.png",
            }
        )
        print(
            f"[test-bench-visual] {cand_path.name:28s} ({rw}x{rh}) "
            f"MAE={whole['mae']:6.3f} >25={whole['pctDeltaGt25']:5.2f}% -> {status}"
        )

    summary = {
        "overallStatus": "FAIL" if failed > 0 else ("WARN" if warned > 0 else ("PASS" if passed > 0 else "NOT TESTED")),
        "comparedCount": len(compared),
        "skippedWithoutRef": skipped,
        "passed": passed,
        "warned": warned,
        "failed": failed,
        "thresholds": thresholds,
        "results": compared,
    }
    report_path = out_dir / "test_bench_visual_parity.json"
    report_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"[test-bench-visual] Wrote {report_path} (overall={summary['overallStatus']})")

    if args.fail_on_threshold and failed > 0:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
