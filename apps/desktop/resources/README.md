# Desktop Resources

- `tray-icon.png`: Minimal 32×32 transparent PNG used for the Windows system tray icon (rounded `#1F5EFF` brand badge with white `V` mark). Packaged via `extraResources` in `electron-builder.yml`.
- `bin/whisper/`: Verified minimal Windows x64 `whisper.cpp` v1.9.6 runtime (`whisper-cli.exe`, `whisper.dll`, `ggml*.dll`, and `MANIFEST.json` with SHA-256 digests). Excludes `llama.dll`, `parakeet.dll`, `SDL2.dll`, and unrelated test/server binaries. Packaged via `extraResources` to `<resourcesPath>/bin/whisper/`.
