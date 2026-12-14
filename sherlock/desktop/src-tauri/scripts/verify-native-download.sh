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

    local archive="${staging}/${url##*/}"
    echo "Downloading ${url}"
    curl -fSL "$url" -o "$archive"
    if command -v sha256sum >/dev/null; then
        printf '%s  %s\n' "$checksum" "$archive" | sha256sum -c -
    else
        printf '%s  %s\n' "$checksum" "$archive" | shasum -a 256 -c -
    fi

    case "$url" in
        *.tgz) tar -xzf "$archive" -C "$staging" ;;
        *.zip)
            if command -v unzip >/dev/null; then
                unzip -q "$archive" -d "$staging"
            else
                FRANK_NATIVE_ARCHIVE="$(cygpath -w "$archive")" \
                FRANK_NATIVE_STAGING="$(cygpath -w "$staging")" \
                    powershell.exe -NoProfile -NonInteractive -Command \
                    'Expand-Archive -LiteralPath $env:FRANK_NATIVE_ARCHIVE -DestinationPath $env:FRANK_NATIVE_STAGING -ErrorAction Stop'
            fi
            ;;
    esac

    cp "${staging}/${member}" "${staging}/${filename}"
    mv -f "${staging}/${filename}" "$target"
    mkdir -p "$stamp_dir"
    printf '%s\n' "$checksum" > "$stamp"
    echo "${library} installed to ${target}"
)
