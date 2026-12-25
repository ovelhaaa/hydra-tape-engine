#!/usr/bin/env python3
"""
HYDRA M2.1 — Pure-Python Web Canvas 2D vs. Native VSTGUI Visual Parity Comparator

Zero external dependencies (Python 3 standard library only: zlib, struct, json, math, html).
Decodes Web and Native PNGs across all 16 visual parity scenarios, computes whole-image
and 12-region pixel error metrics (MAE, RMSE, %>10, %>25, maxDelta), emits 48 diff PNGs
(heatmap, mask, side-by-side per scenario), copies Web/Native PNGs into a self-contained
artifact directory, and generates both `visual_parity_report.json` and an interactive
`visual_parity_report.html` viewer.

Usage:
  python3 scripts/compare_web_native_visual_parity.py \
    --web-dir artifacts/visual-parity/web \
    --native-dir artifacts/visual-parity/native-linux \
    --native-label "Native VSTGUI 4.15.1 (Linux Cairo)" \
    --out-dir artifacts/visual-parity/report-linux
"""

from __future__ import annotations

import argparse
import html
import json
import math
import shutil
import struct
import sys
import zlib
from pathlib import Path
from typing import Dict, List, Tuple

PNG_SIG = b"\x89PNG\r\n\x1a\n"


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def decode_png_rgb(path: Path) -> Tuple[int, int, bytearray]:
    """Decode an 8-bit non-interlaced PNG into tightly packed RGB bytes (width * height * 3)."""
    data = path.read_bytes()
    if len(data) < 33 or data[:8] != PNG_SIG:
        raise ValueError(f"Invalid PNG signature: {path}")

    pos = 8
    width = height = bit_depth = color_type = interlace = 0
    idat_chunks: List[bytes] = []

    while pos + 8 <= len(data):
        length, ctype = struct.unpack(">I4s", data[pos : pos + 8])
        chunk_data = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _comp, _filt, interlace = struct.unpack(
                ">IIBBBBB", chunk_data
            )
        elif ctype == b"IDAT":
            idat_chunks.append(chunk_data)
        elif ctype == b"IEND":
            break

    if bit_depth != 8 or interlace != 0:
        raise ValueError(f"Unsupported PNG format (bit_depth={bit_depth}, interlace={interlace}): {path}")

    if color_type == 6:
        bpp = 4
    elif color_type == 2:
        bpp = 3
    elif color_type == 0:
        bpp = 1
    elif color_type == 4:
        bpp = 2
    else:
        raise ValueError(f"Unsupported PNG color_type={color_type}: {path}")

    raw = zlib.decompress(b"".join(idat_chunks))
    stride = width * bpp
    expected_len = height * (1 + stride)
    if len(raw) < expected_len:
        raise ValueError(f"Truncated PNG IDAT stream in {path}: {len(raw)} < {expected_len}")

    prev_row = bytearray(stride)
    rgb = bytearray(width * height * 3)
    src_idx = 0
    dst_idx = 0

    for _y in range(height):
        flt = raw[src_idx]
        src_idx += 1
        row = bytearray(raw[src_idx : src_idx + stride])
        src_idx += stride

        if flt == 1:  # Sub
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif flt == 2:  # Up
            for i in range(stride):
                row[i] = (row[i] + prev_row[i]) & 0xFF
        elif flt == 3:  # Average
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev_row[i]) >> 1)) & 0xFF
        elif flt == 4:  # Paeth
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                up = prev_row[i]
                up_left = prev_row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + _paeth(left, up, up_left)) & 0xFF
        elif flt != 0:
            raise ValueError(f"Unknown PNG scanline filter {flt} in {path}")

        prev_row = row

        if bpp == 3:
            rgb[dst_idx : dst_idx + stride] = row
            dst_idx += stride
        elif bpp == 4:
            for x in range(0, stride, 4):
                rgb[dst_idx] = row[x]
                rgb[dst_idx + 1] = row[x + 1]
                rgb[dst_idx + 2] = row[x + 2]
                dst_idx += 3
        elif bpp == 1:
            for x in range(stride):
                v = row[x]
                rgb[dst_idx] = v
                rgb[dst_idx + 1] = v
                rgb[dst_idx + 2] = v
                dst_idx += 3
        else:  # bpp == 2
            for x in range(0, stride, 2):
                v = row[x]
                rgb[dst_idx] = v
                rgb[dst_idx + 1] = v
                rgb[dst_idx + 2] = v
                dst_idx += 3

    return width, height, rgb


def _png_chunk(ctype: bytes, payload: bytes) -> bytes:
    crc = zlib.crc32(ctype + payload) & 0xFFFFFFFF
    return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", crc)


def encode_png_rgb(path: Path, width: int, height: int, rgb: bytes | bytearray) -> None:
    """Encode tightly packed RGB bytes into a valid 8-bit PNG."""
    path.parent.mkdir(parents=True, exist_ok=True)
    stride = width * 3
    raw = bytearray(height * (1 + stride))
    src = 0
    dst = 0
    for _y in range(height):
        raw[dst] = 0  # Filter None
        dst += 1
        raw[dst : dst + stride] = rgb[src : src + stride]
        src += stride
        dst += stride

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    payload = PNG_SIG + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", idat) + _png_chunk(b"IEND", b"")
    path.write_bytes(payload)


def compute_region_metrics(
    web_rgb: bytearray,
    nat_rgb: bytearray,
    width: int,
    height: int,
    x0: int,
    y0: int,
    rw: int,
    rh: int,
) -> Dict[str, float | int]:
    rx0 = max(0, min(width, x0))
    ry0 = max(0, min(height, y0))
    rx1 = max(rx0, min(width, x0 + rw))
    ry1 = max(ry0, min(height, y0 + rh))
    pixel_count = (rx1 - rx0) * (ry1 - ry0)
    if pixel_count <= 0:
        return {
            "pixels": 0,
            "mae": 0.0,
            "rmse": 0.0,
            "pctDeltaGt10": 0.0,
            "pctDeltaGt25": 0.0,
            "maxDelta": 0,
        }

    sum_abs = 0
    sum_sq = 0
    sum_r = 0
    sum_g = 0
    sum_b = 0
    gt10 = 0
    gt25 = 0
    max_d = 0

    for y in range(ry0, ry1):
        row_base = (y * width + rx0) * 3
        row_end = (y * width + rx1) * 3
        for idx in range(row_base, row_end, 3):
            dr = abs(web_rgb[idx] - nat_rgb[idx])
            dg = abs(web_rgb[idx + 1] - nat_rgb[idx + 1])
            db = abs(web_rgb[idx + 2] - nat_rgb[idx + 2])
            sum_r += dr
            sum_g += dg
            sum_b += db
            sum_abs += dr + dg + db
            sum_sq += dr * dr + dg * dg + db * db
            md = dr if dr >= dg else dg
            if db > md:
                md = db
            if md > max_d:
                max_d = md
            if md > 10:
                gt10 += 1
                if md > 25:
                    gt25 += 1

    channels = pixel_count * 3
    return {
        "pixels": pixel_count,
        "mae": round(sum_abs / channels, 4),
        "rmse": round(math.sqrt(sum_sq / channels), 4),
        "pctDeltaGt10": round((gt10 * 100.0) / pixel_count, 4),
        "pctDeltaGt25": round((gt25 * 100.0) / pixel_count, 4),
        "maxDelta": int(max_d),
        "meanAbsDeltaR": round(sum_r / pixel_count, 4),
        "meanAbsDeltaG": round(sum_g / pixel_count, 4),
        "meanAbsDeltaB": round(sum_b / pixel_count, 4),
    }


def build_diff_images(
    web_rgb: bytearray, nat_rgb: bytearray, width: int, height: int
) -> Tuple[bytearray, bytearray, bytearray]:
    """Generate (heatmap_rgb, mask_rgb, side_by_side_rgb)."""
    total = width * height * 3
    heatmap = bytearray(total)
    mask = bytearray(total)
    sbs = bytearray(width * 2 * height * 3)

    for i in range(0, total, 3):
        wr, wg, wb = web_rgb[i], web_rgb[i + 1], web_rgb[i + 2]
        nr, ng, nb = nat_rgb[i], nat_rgb[i + 1], nat_rgb[i + 2]
        dr = abs(wr - nr)
        dg = abs(wg - ng)
        db = abs(wb - nb)
        md = max(dr, dg, db)

        # Amplified perceptual heatmap (4x boost)
        amp = min(255, md * 4)
        if amp == 0:
            heatmap[i], heatmap[i + 1], heatmap[i + 2] = 10, 14, 24
        elif amp < 85:
            t = amp * 3
            heatmap[i], heatmap[i + 1], heatmap[i + 2] = 12, t, 140 + (t >> 2)
        elif amp < 170:
            t = (amp - 85) * 3
            heatmap[i], heatmap[i + 1], heatmap[i + 2] = t, 255, max(0, 200 - t)
        else:
            t = (amp - 170) * 3
            heatmap[i], heatmap[i + 1], heatmap[i + 2] = 255, max(0, 255 - t), 16

        # Highlight mask over dimmed grayscale native background
        gray = (nr * 77 + ng * 150 + nb * 29) >> 9  # 0..127 dimmed luma
        if md > 25:
            mask[i], mask[i + 1], mask[i + 2] = 255, 36, 48
        elif md > 10:
            mask[i], mask[i + 1], mask[i + 2] = 240, 88, 224
        else:
            mask[i], mask[i + 1], mask[i + 2] = gray, gray, gray

    # Side-by-side horizontal composite (Web left | Native right)
    row_bytes = width * 3
    sbs_row_bytes = row_bytes * 2
    for y in range(height):
        src = y * row_bytes
        dst = y * sbs_row_bytes
        sbs[dst : dst + row_bytes] = web_rgb[src : src + row_bytes]
        sbs[dst + row_bytes : dst + sbs_row_bytes] = nat_rgb[src : src + row_bytes]

    return heatmap, mask, sbs


def render_html_report(report: Dict, out_html: Path) -> None:
    """Generate a self-contained interactive Web vs. Native visual parity HTML report."""
    summary = report["summary"]
    scenarios_json = json.dumps(report["scenarios"])
    native_label = html.escape(report["nativeLabel"])
    web_label = html.escape(report["webLabel"])

    rows_html: List[str] = []
    for idx, sc in enumerate(report["scenarios"]):
        w = sc["wholeImage"]
        status_cls = "pass" if sc["status"] == "PASS" else ("warn" if sc["status"] == "WARN" else "fail")
        worst_reg = max(sc["regions"].items(), key=lambda kv: kv[1]["mae"])
        rows_html.append(
            f"<tr data-idx='{idx}' onclick='selectScenario({idx})'>"
            f"<td><strong>{html.escape(sc['id'])}</strong><div class='sub'>{html.escape(sc['label'])}</div></td>"
            f"<td>{sc['width']}x{sc['height']}</td>"
            f"<td>{w['mae']:.3f}</td>"
            f"<td>{w['rmse']:.3f}</td>"
            f"<td>{w['pctDeltaGt10']:.2f}%</td>"
            f"<td>{w['pctDeltaGt25']:.2f}%</td>"
            f"<td>{w['maxDelta']}</td>"
            f"<td>{html.escape(worst_reg[0])} ({worst_reg[1]['mae']:.2f})</td>"
            f"<td><span class='badge {status_cls}'>{html.escape(sc['status'])}</span></td>"
            f"</tr>"
        )

    doc = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>HYDRA M2.1 — Web vs. Native Visual Parity Report ({native_label})</title>
  <style>
    :root {{
      --bg: #111317; --panel: #191d23; --border: #2a313b;
      --text: #e6ebf2; --muted: #9aa5b4; --accent: #d94126;
      --pass: #2aa36b; --warn: #d89b28; --fail: #df3c3c;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0; padding: 24px; background: var(--bg); color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.45;
    }}
    h1, h2, h3 {{ margin: 0 0 8px; font-weight: 600; }}
    .header {{ display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 16px; margin-bottom: 20px; }}
    .meta {{ color: var(--muted); font-size: 13px; }}
    .cards {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 22px; }}
    .card {{ background: var(--panel); border: 1px solid var(--border); border-radius: 6px; padding: 14px; }}
    .card .k {{ color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }}
    .card .v {{ font-size: 22px; font-weight: 700; margin-top: 4px; }}
    .viewer {{ background: var(--panel); border: 1px solid var(--border); border-radius: 6px; padding: 16px; margin-bottom: 22px; }}
    .toolbar {{ display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }}
    button {{
      background: #232933; color: var(--text); border: 1px solid var(--border);
      padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px;
    }}
    button.active {{ background: var(--accent); border-color: var(--accent); color: #fff; }}
    .stage-wrap {{ position: relative; width: 100%; max-width: 1200px; margin: 0 auto; overflow: hidden; background: #000; border: 1px solid #000; }}
    .stage-wrap img {{ display: block; width: 100%; height: auto; user-select: none; }}
    .overlay-clip {{ position: absolute; inset: 0; overflow: hidden; pointer-events: none; }}
    .overlay-clip img {{ width: 100%; height: auto; max-width: none; }}
    .split-line {{ position: absolute; top: 0; bottom: 0; width: 2px; background: var(--accent); pointer-events: none; }}
    .slider-row {{ display: flex; align-items: center; gap: 12px; max-width: 1200px; margin: 10px auto 0; font-size: 13px; color: var(--muted); }}
    .slider-row input[type=range] {{ flex: 1; }}
    table {{ width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--border); font-size: 13px; }}
    th, td {{ padding: 9px 10px; border-bottom: 1px solid var(--border); text-align: left; }}
    th {{ background: #14181e; color: var(--muted); font-weight: 600; }}
    tbody tr {{ cursor: pointer; }}
    tbody tr:hover, tbody tr.selected {{ background: #232a35; }}
    .sub {{ font-size: 11px; color: var(--muted); }}
    .badge {{ display: inline-block; padding: 2px 8px; border-radius: 3px; font-size: 11px; font-weight: 700; }}
    .badge.pass {{ background: rgba(42,163,107,.18); color: #5ee3a3; }}
    .badge.warn {{ background: rgba(216,155,40,.2); color: #f5c969; }}
    .badge.fail {{ background: rgba(223,60,60,.2); color: #ff8585; }}
    .regions-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 14px; }}
    .reg-box {{ background: #14181e; border: 1px solid var(--border); padding: 8px 10px; border-radius: 4px; font-size: 12px; }}
    .note {{ color: var(--muted); font-size: 12px; margin-top: 16px; }}
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Warehouse Plugins — HYDRA Visual Parity Report</h1>
      <div class="meta">{web_label} vs. {native_label} · {summary['scenarioCount']} Scenarios · 12 Faceplate Regions</div>
    </div>
    <div><span class="badge {'pass' if summary['overallStatus']=='PASS' else ('warn' if summary['overallStatus']=='WARN' else 'fail')}">{html.escape(summary['overallStatus'])}</span></div>
  </div>

  <div class="cards">
    <div class="card"><div class="k">Scenarios Compared</div><div class="v">{summary['scenarioCount']}</div></div>
    <div class="card"><div class="k">Mean Whole-Image MAE</div><div class="v">{summary['meanWholeMae']:.3f}</div></div>
    <div class="card"><div class="k">Max Whole-Image MAE</div><div class="v">{summary['maxWholeMae']:.3f}</div></div>
    <div class="card"><div class="k">Mean % Pixels &gt; 25</div><div class="v">{summary['meanPctDeltaGt25']:.2f}%</div></div>
    <div class="card"><div class="k">Passed / Warn / Fail</div><div class="v">{summary['passed']} / {summary['warned']} / {summary['failed']}</div></div>
  </div>

  <div class="viewer">
    <div class="toolbar">
      <strong id="scTitle">Scenario</strong>
      <button id="btnSplit" class="active" onclick="setMode('split')">Split Slider (Web | Native)</button>
      <button id="btnWeb" onclick="setMode('web')">Web Canvas 2D</button>
      <button id="btnNative" onclick="setMode('native')">Native VSTGUI</button>
      <button id="btnHeat" onclick="setMode('heat')">Diff Heatmap (4x)</button>
      <button id="btnMask" onclick="setMode('mask')">Threshold Mask (&gt;10 / &gt;25)</button>
      <button id="btnSbs" onclick="setMode('sbs')">Side-by-Side PNG</button>
    </div>
    <div class="stage-wrap" id="stage">
      <img id="imgBase" alt="base render" />
      <div class="overlay-clip" id="overlayClip"><img id="imgTop" alt="comparison render" /></div>
      <div class="split-line" id="splitLine"></div>
    </div>
    <div class="slider-row" id="sliderRow">
      <span>Web (Left)</span>
      <input type="range" id="splitRange" min="0" max="100" value="50" oninput="updateSplit(this.value)" />
      <span>Native (Right)</span>
    </div>
    <div class="regions-grid" id="regionsGrid"></div>
  </div>

  <h2>All 16 Visual Parity Scenarios</h2>
  <table>
    <thead>
      <tr>
        <th>Scenario</th><th>Dimensions</th><th>MAE (0-255)</th><th>RMSE</th>
        <th>%&gt;10</th><th>%&gt;25</th><th>Max Delta</th><th>Highest-Delta Region</th><th>Status</th>
      </tr>
    </thead>
    <tbody id="scRows">
      {''.join(rows_html)}
    </tbody>
  </table>

  <p class="note">
    Methodology: Both Web Canvas 2D and Native VSTGUI render the identical canonical HYDRA faceplate
    (opcodes 1..13) using the exact same bundled Barlow and IBM Plex Mono OFL font files. Residual
    pixel deltas primarily reflect platform font-hinting and anti-aliasing differences between Chromium
    Skia, Cairo/Pango (Linux), and Direct2D/DirectWrite (Windows).
  </p>

  <script>
    const SCENARIOS = {scenarios_json};
    let currentIdx = 0;
    let currentMode = 'split';
    let splitPct = 50;

    function updateSplit(val) {{
      splitPct = Number(val);
      const clip = document.getElementById('overlayClip');
      const line = document.getElementById('splitLine');
      clip.style.clipPath = `inset(0 ${{100 - splitPct}}% 0 0)`;
      line.style.left = `${{splitPct}}%`;
    }}

    function setMode(mode) {{
      currentMode = mode;
      for (const [id, m] of [['btnSplit','split'],['btnWeb','web'],['btnNative','native'],['btnHeat','heat'],['btnMask','mask'],['btnSbs','sbs']]) {{
        document.getElementById(id).classList.toggle('active', m === mode);
      }}
      renderViewer();
    }}

    function selectScenario(idx) {{
      currentIdx = idx;
      document.querySelectorAll('#scRows tr').forEach((tr, i) => tr.classList.toggle('selected', i === idx));
      renderViewer();
    }}

    function renderViewer() {{
      const sc = SCENARIOS[currentIdx];
      document.getElementById('scTitle').textContent = `${{sc.id}} — ${{sc.label}} (${{sc.width}}x${{sc.height}})`;
      const base = document.getElementById('imgBase');
      const top = document.getElementById('imgTop');
      const clip = document.getElementById('overlayClip');
      const line = document.getElementById('splitLine');
      const sliderRow = document.getElementById('sliderRow');

      if (currentMode === 'split') {{
        base.src = sc.artifacts.native;
        top.src = sc.artifacts.web;
        clip.style.display = 'block';
        line.style.display = 'block';
        sliderRow.style.display = 'flex';
        updateSplit(splitPct);
      }} else {{
        clip.style.display = 'none';
        line.style.display = 'none';
        sliderRow.style.display = 'none';
        if (currentMode === 'web') base.src = sc.artifacts.web;
        else if (currentMode === 'native') base.src = sc.artifacts.native;
        else if (currentMode === 'heat') base.src = sc.artifacts.heatmap;
        else if (currentMode === 'mask') base.src = sc.artifacts.mask;
        else if (currentMode === 'sbs') base.src = sc.artifacts.sideBySide;
      }}

      const rg = document.getElementById('regionsGrid');
      rg.innerHTML = Object.entries(sc.regions).map(([rid, m]) => `
        <div class="reg-box">
          <strong>${{rid}}</strong><br/>
          MAE: ${{m.mae.toFixed(3)}} · RMSE: ${{m.rmse.toFixed(3)}}<br/>
          %&gt;10: ${{m.pctDeltaGt10.toFixed(2)}}% · %&gt;25: ${{m.pctDeltaGt25.toFixed(2)}}% · Max: ${{m.maxDelta}}
        </div>
      `).join('');
    }}

    selectScenario(0);
  </script>
</body>
</html>
"""
    out_html.write_text(doc, encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="HYDRA Web Canvas 2D vs. Native VSTGUI Visual Parity Comparator")
    parser.add_argument("--web-dir", required=True, help="Directory with Web Canvas 2D PNG renders")
    parser.add_argument("--native-dir", required=True, help="Directory with Native VSTGUI PNG renders")
    parser.add_argument("--out-dir", required=True, help="Output directory for JSON, HTML, and diff PNGs")
    parser.add_argument(
        "--spec",
        default=str(Path(__file__).resolve().parent.parent / "ui/tests/visual_parity_scenarios.json"),
        help="Path to visual_parity_scenarios.json",
    )
    parser.add_argument("--web-label", default="Web Canvas 2D (Chromium Skia)")
    parser.add_argument("--native-label", default="Native VSTGUI 4.15.1")
    parser.add_argument("--fail-on-threshold", action="store_true")
    args = parser.parse_args()

    web_dir = Path(args.web_dir).resolve()
    native_dir = Path(args.native_dir).resolve()
    out_dir = Path(args.out_dir).resolve()
    spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))

    (out_dir / "web").mkdir(parents=True, exist_ok=True)
    (out_dir / "native").mkdir(parents=True, exist_ok=True)
    (out_dir / "diff").mkdir(parents=True, exist_ok=True)

    thresholds = spec["thresholds"]
    logical_w = float(spec["logicalWidth"])
    logical_h = float(spec["logicalHeight"])

    results = []
    passed = warned = failed = 0

    for sc in spec["scenarios"]:
        sc_id = sc["id"]
        fname = sc["file"]
        web_png = web_dir / fname
        nat_png = native_dir / fname

        if not web_png.is_file():
            print(f"[visual-parity] ERROR: Missing Web PNG: {web_png}", file=sys.stderr)
            return 2
        if not nat_png.is_file():
            print(f"[visual-parity] ERROR: Missing Native PNG: {nat_png}", file=sys.stderr)
            return 2

        ww, wh, web_rgb = decode_png_rgb(web_png)
        nw, nh, nat_rgb = decode_png_rgb(nat_png)
        if ww != nw or wh != nh:
            print(
                f"[visual-parity] ERROR: Dimension mismatch on {sc_id}: web={ww}x{wh} vs native={nw}x{nh}",
                file=sys.stderr,
            )
            return 3

        whole = compute_region_metrics(web_rgb, nat_rgb, ww, wh, 0, 0, ww, wh)

        sx = ww / logical_w
        sy = wh / logical_h
        region_metrics: Dict[str, Dict[str, float | int]] = {}
        worst_region_mae = 0.0
        for reg in spec["regions"]:
            rx = int(round(reg["x"] * sx))
            ry = int(round(reg["y"] * sy))
            rw = int(round(reg["w"] * sx))
            rh = int(round(reg["h"] * sy))
            rm = compute_region_metrics(web_rgb, nat_rgb, ww, wh, rx, ry, rw, rh)
            region_metrics[reg["id"]] = rm
            if rm["mae"] > worst_region_mae:
                worst_region_mae = float(rm["mae"])

        heatmap, mask, sbs = build_diff_images(web_rgb, nat_rgb, ww, wh)
        heat_rel = f"diff/{sc_id}_diff_heatmap.png"
        mask_rel = f"diff/{sc_id}_diff_mask.png"
        sbs_rel = f"diff/{sc_id}_side_by_side.png"
        web_rel = f"web/{fname}"
        nat_rel = f"native/{fname}"

        encode_png_rgb(out_dir / heat_rel, ww, wh, heatmap)
        encode_png_rgb(out_dir / mask_rel, ww, wh, mask)
        encode_png_rgb(out_dir / sbs_rel, ww * 2, wh, sbs)
        shutil.copy2(web_png, out_dir / web_rel)
        shutil.copy2(nat_png, out_dir / nat_rel)

        if (
            whole["mae"] > thresholds["wholeImageMaxMae"]
            or worst_region_mae > thresholds["regionMaxMae"]
            or whole["pctDeltaGt25"] > thresholds["maxPctDeltaGt25"]
        ):
            status = "FAIL"
            failed += 1
        elif (
            whole["mae"] > thresholds["wholeImageWarnMae"]
            or worst_region_mae > thresholds["regionWarnMae"]
        ):
            status = "WARN"
            warned += 1
        else:
            status = "PASS"
            passed += 1

        results.append(
            {
                "id": sc_id,
                "label": sc["label"],
                "file": fname,
                "width": ww,
                "height": wh,
                "scale": sc["scale"],
                "status": status,
                "wholeImage": whole,
                "regions": region_metrics,
                "artifacts": {
                    "web": web_rel,
                    "native": nat_rel,
                    "heatmap": heat_rel,
                    "mask": mask_rel,
                    "sideBySide": sbs_rel,
                },
            }
        )
        print(
            f"[visual-parity] {sc_id:24s} ({ww}x{wh}) MAE={whole['mae']:6.3f} "
            f"RMSE={whole['rmse']:6.3f} >10={whole['pctDeltaGt10']:5.2f}% "
            f">25={whole['pctDeltaGt25']:5.2f}% worstRegMAE={worst_region_mae:6.3f} -> {status}"
        )

    whole_maes = [float(r["wholeImage"]["mae"]) for r in results]
    pct25s = [float(r["wholeImage"]["pctDeltaGt25"]) for r in results]
    overall = "FAIL" if failed > 0 else ("WARN" if warned > 0 else "PASS")

    report = {
        "schemaVersion": "1.0.0",
        "product": spec["product"],
        "manufacturer": spec["manufacturer"],
        "webLabel": args.web_label,
        "nativeLabel": args.native_label,
        "thresholds": thresholds,
        "summary": {
            "overallStatus": overall,
            "scenarioCount": len(results),
            "passed": passed,
            "warned": warned,
            "failed": failed,
            "meanWholeMae": round(sum(whole_maes) / max(1, len(whole_maes)), 4),
            "maxWholeMae": round(max(whole_maes, default=0.0), 4),
            "meanPctDeltaGt25": round(sum(pct25s) / max(1, len(pct25s)), 4),
            "diffPngCount": len(results) * 3,
        },
        "scenarios": results,
    }

    report_json = out_dir / "visual_parity_report.json"
    report_html = out_dir / "visual_parity_report.html"
    report_json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    render_html_report(report, report_html)

    print(
        f"[visual-parity] Summary: {overall} (passed={passed}, warned={warned}, failed={failed}, "
        f"meanMAE={report['summary']['meanWholeMae']:.3f}, maxMAE={report['summary']['maxWholeMae']:.3f})"
    )
    print(f"[visual-parity] Wrote {report_json} and {report_html}")

    if args.fail_on_threshold and failed > 0:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
