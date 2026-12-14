#!/usr/bin/env bash
# Download the correct ONNX Runtime shared library for the current platform.
# Places the library in src-tauri/lib/ for development and bundling.
set -euo pipefail

# Match the API features in Cargo.toml. Newer macOS binaries require macOS 14.
ORT_VERSION="1.32.0"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIB_DIR="${SCRIPT_DIR}/../lib"
mkdir -p "${LIB_DIR}"

OS="$(uname -s)"
ARCH="$(uname -m)"

case "${OS}" in
    Linux)
        case "${ARCH}" in
            x86_64)
                ARCHIVE="onnxruntime-linux-x64-${ORT_VERSION}.tgz"
                SHA256="bb169b7e374731730d2ae406fb39de7be4b315f413a9132efe896261c31bb503"
                ;;
            aarch64)
                ARCHIVE="onnxruntime-linux-aarch64-${ORT_VERSION}.tgz"
                SHA256="81a46251dd90da4122f4b9ceb4433f836fbc79ee1eddffca7c09033af81a1939"
                ;;
            *)       echo "Unsupported Linux arch: ${ARCH}"; exit 1 ;;
        esac
        LIB_NAME="libonnxruntime.so"
        ;;
    Darwin)
        ORT_VERSION="1.23.2"
        case "${ARCH}" in
            x86_64)
                ARCHIVE="onnxruntime-osx-x86_64-${ORT_VERSION}.tgz"
                SHA256="d10359e16347b57d9959f7e80a225a5b4a66ed7d7e007274a15cae86836485a6"
                ;;
            arm64|aarch64)
                ARCHIVE="onnxruntime-osx-arm64-${ORT_VERSION}.tgz"
                SHA256="b4d513ab2b26f088c66891dbbc1408166708773d7cc4163de7bdca0e9bbb7856"
                ;;
            *)             echo "Unsupported macOS arch: ${ARCH}"; exit 1 ;;
        esac
        LIB_NAME="libonnxruntime.dylib"
        ;;
    MINGW*|MSYS*|CYGWIN*|Windows_NT)
        ARCHIVE="onnxruntime-win-x64-${ORT_VERSION}.zip"
        LIB_NAME="onnxruntime.dll"
        SHA256="aaa1d04fcf86bd31e84b90bc0cbde80e632bd0720dcc5d8ba05c4fe45c09d127"
        ;;
    *)
        echo "Unsupported OS: ${OS}"
        exit 1
        ;;
esac

BASE_URL="https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VERSION}"
INNER_DIR="${ARCHIVE%.tgz}"
INNER_DIR="${INNER_DIR%.zip}"

source "${SCRIPT_DIR}/verify-native-download.sh"
install_native_download "${BASE_URL}/${ARCHIVE}" "${SHA256}" "${INNER_DIR}/lib/${LIB_NAME}" "${LIB_NAME}" onnxruntime
