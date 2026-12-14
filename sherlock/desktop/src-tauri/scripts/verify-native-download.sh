# Shared by the PDFium and ONNX Runtime installers.
install_native_download() (
    local url="$1" checksum="$2" member="$3" filename="$4" library="$5"
    local target="${LIB_DIR}/${filename}"
    local stamp_dir="${SCRIPT_DIR}/../target/native-downloads"
    local stamp="${stamp_dir}/${library}"

    if [[ -s "$target" && -f "$stamp" && "$(cat "$stamp")" == "$checksum" ]]; then
        echo "${library} already present at ${target}"
        return
    fi

    local staging
    staging="$(mktemp -d "${LIB_DIR}/.${library}.XXXXXX")"
    trap 'rm -rf "$staging"' EXIT

    echo "Downloading ${url}"
    curl -fSL "$url" -o "${staging}/archive"
    if command -v sha256sum >/dev/null; then
        printf '%s  %s\n' "$checksum" "${staging}/archive" | sha256sum -c -
    else
        printf '%s  %s\n' "$checksum" "${staging}/archive" | shasum -a 256 -c -
    fi

    case "$url" in
        *.tgz) tar -xzf "${staging}/archive" -C "$staging" ;;
        *.zip) unzip -q "${staging}/archive" -d "$staging" ;;
    esac

    cp "${staging}/${member}" "${staging}/${filename}"
    mv -f "${staging}/${filename}" "$target"
    mkdir -p "$stamp_dir"
    printf '%s\n' "$checksum" > "$stamp"
    echo "${library} installed to ${target}"
)
