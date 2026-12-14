#!/usr/bin/env bash
# Download the correct PDFium shared library for the current platform.
# Places the library in src-tauri/lib/ for development and bundling.
set -euo pipefail

PDFIUM_VERSION="8179"  # Match the pdfium_8179 feature in Cargo.toml.
BASE_URL="https://github.com/bblanchon/pdfium-binaries/releases/download/chromium%2F${PDFIUM_VERSION}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIB_DIR="${SCRIPT_DIR}/../lib"
mkdir -p "${LIB_DIR}"

OS="$(uname -s)"
ARCH="$(uname -m)"

case "${OS}" in
    Linux)
        case "${ARCH}" in
            x86_64)  ARCHIVE="pdfium-linux-x64.tgz"; SHA256="b4766a6bf2856efbcc6c3cc7d6ae9022bdc6bb36ddc1acdd92d1f1873f773f4b" ;;
            aarch64) ARCHIVE="pdfium-linux-arm64.tgz"; SHA256="18bb6d568257b28d14f6c3b8bfb48caf73d4615b319ca4d43b424c2a03431d9f" ;;
            *)       echo "Unsupported Linux arch: ${ARCH}"; exit 1 ;;
        esac
        LIB_NAME="lib/libpdfium.so"
        TARGET_NAME="libpdfium.so"
        ;;
    Darwin)
        case "${ARCH}" in
            x86_64)       ARCHIVE="pdfium-mac-x64.tgz"; SHA256="b29bbfe37efcad5b443fa3556c0485ec96fc1992d5b19d84df49d48fbed1d0d2" ;;
            arm64|aarch64) ARCHIVE="pdfium-mac-arm64.tgz"; SHA256="44b7c6f55dd33454d0909728bd0adf6c86a8e141b36f07a6b6f50e228e1dfb46" ;;
            *)            echo "Unsupported macOS arch: ${ARCH}"; exit 1 ;;
        esac
        LIB_NAME="lib/libpdfium.dylib"
        TARGET_NAME="libpdfium.dylib"
        ;;
    MINGW*|MSYS*|CYGWIN*|Windows_NT)
        ARCHIVE="pdfium-win-x64.tgz"; SHA256="836a77c9053f624839c66010cddea7b675628a36b8831d2330178bb169d241b6"
        LIB_NAME="bin/pdfium.dll"
        TARGET_NAME="pdfium.dll"
        ;;
    *)
        echo "Unsupported OS: ${OS}"
        exit 1
        ;;
esac

source "${SCRIPT_DIR}/verify-native-download.sh"
install_native_download "${BASE_URL}/${ARCHIVE}" "${SHA256}" "${LIB_NAME}" "${TARGET_NAME}" pdfium
