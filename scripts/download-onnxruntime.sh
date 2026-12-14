#!/usr/bin/env bash
# Use the same native library as the desktop build and CI.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "${SCRIPT_DIR}/../sherlock/desktop/src-tauri/scripts/download-onnxruntime.sh" "$@"
