#!/usr/bin/env python3
"""Package both backends and check their identity against the same release gates."""

import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess

from package_audio_hardware import (
    FLAGS, ROOT, require, sha, verify_assembly, verify_gates, verify_identity,
)


def size_report(log):
    sizes = {}
    for region in ("RAM", "Flash"):
        match = re.search(
            rf"{region}:\s+\[.*?\]\s+[\d.]+% \(used (\d+) bytes from (\d+) bytes\)",
            log,
        )
        require(match, f"missing {region} size")
        sizes[region] = {"used_bytes": int(match[1]), "capacity_bytes": int(match[2])}
    return sizes


def package_backend(backend, selection, commit, gates, dest):
    environment = f"esp32-s3-hydra-live-{backend}"
    build = ROOT / ".pio" / "build" / environment
    flags = {**FLAGS, "HYDRA_AUDIO_CODEC": selection}
    verify_assembly(gates / f"{backend}-disassembly.txt")
    verify_identity(build, commit, environment, flags)
    identity = (build / "hydra_firmware_identity.h").read_text()
    definitions = re.findall(r"-D\s*(HYDRA_[A-Z0-9_]+)=(\d+)", identity)
    require(
        sorted(definitions) == sorted((key, str(value)) for key, value in flags.items()),
        f"{backend} Live flags differ or are duplicated",
    )

    dest.mkdir()
    for name in ("firmware.bin", "firmware.elf", "bootloader.bin", "partitions.bin",
                 "hydra_firmware_identity.h"):
        shutil.copy2(build / name, dest / name)
    for name in ("firmware.map", "boot_app0.bin", "flasher_args.json"):
        if (build / name).is_file():
            shutil.copy2(build / name, dest / name)

    pins = {"MCLK": 14, "BCLK": 15, "LRCK": 16, "TX": 17, "RX": 18}
    if backend == "wm8978":
        pins.update({"SDA": 1, "SCL": 2})
    manifest = {
        "commit": commit,
        "environment": environment,
        "backend": "WM8978" if selection else "PCM1808+PCM5102",
        "platform": "pioarduino 55.03.36",
        "flags": flags,
        "pinout": pins,
        "sample_rate_hz": 44100,
        "block_frames": 128,
        "channels": 2,
        "slot_bits": 32,
        "adc_payload_bits": 24,
        "nominal_mclk_hz": 11289600,
        "nominal_bclk_hz": 2822400,
        "memory": size_report((gates / f"{backend}-build.txt").read_text(encoding="utf-8-sig")),
        "core_sha256": sha(ROOT / "dsp/core/tape_core.cpp"),
        "firmware_sha256": sha(dest / "firmware.bin"),
        "status": ["READY_FOR_PHYSICAL_VALIDATION", "PENDING_MODULE_POWER_VERIFICATION",
                   "PENDING_PHYSICAL_AUDIO_TEST"],
    }
    (dest / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest, indent=2))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--gates", type=Path, required=True)
    parser.add_argument("--output", type=Path,
                        default=ROOT / "artifacts/hydra-dual-audio-backend-firmware")
    args = parser.parse_args()
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    require(not subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=no"],
                                        cwd=ROOT, text=True).strip(), "tracked checkout must be clean")
    verify_gates(args.gates)
    for name in ("native", "wasm"):
        log = (args.gates / f"{name}.txt").read_text(encoding="utf-8-sig")
        require(re.search(r"audio_hardware_wm8978_control\s+[.]+\s+Passed", log),
                f"{name} WM8978 control suite")
    args.output.mkdir(parents=True, exist_ok=True)
    require(not any(args.output.iterdir()), "use a fresh package directory")
    for backend, selection in (("pcm", 0), ("wm8978", 1)):
        package_backend(backend, selection, commit, args.gates, args.output / backend)
    shutil.copytree(args.gates, args.output / "gates")
    for name in ("HYDRA_AUDIO_BACKENDS.md", "HYDRA_WM8978G_WIRING.md",
                 "HYDRA_PCM1808_PCM5102_WIRING.md"):
        shutil.copy2(ROOT / "docs" / name, args.output / name)
    hashes = {p.relative_to(args.output).as_posix(): sha(p)
              for p in sorted(args.output.rglob("*")) if p.is_file()}
    (args.output / "sha256.json").write_text(json.dumps(hashes, indent=2) + "\n", encoding="utf-8")
    for name, digest in hashes.items():
        require(sha(args.output / name) == digest, f"{name} hash")


if __name__ == "__main__":
    main()
