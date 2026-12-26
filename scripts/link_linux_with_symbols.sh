#!/usr/bin/env bash
set -euo pipefail
objcopy_bin=$1
symbols=$2
shift 2
args=("$@")
output=""
for ((i=0; i<${#args[@]}; ++i)); do
  if [[ "${args[i]}" == -o ]]; then output="${args[i+1]}"; break; fi
done
[[ -n "$output" ]] || { echo "Missing linker output path" >&2; exit 1; }
"$@"
mkdir -p "$(dirname "$symbols")"
"$objcopy_bin" --only-keep-debug "$output" "$symbols"
