Prezl 0.2.0 adds live reload, so edits to your project show up in the app as you save, and fixes two rough edges in the presenter aids.

## Highlights

- **Live reload.** Prezl now watches the project folder and reloads when a file changes. You stay where you were: same screen, same open tabs and active file, same back/forward history and cover ticks, and the scroll position doesn't move. No demo auto-launches on reload. If a save breaks the project (say, a typo in `prezl.yaml`), the error shows and the last good copy stays loaded until you fix it. On by default; turn it off in **Settings → Live reload** for a live talk.

## Fixes

- **Sharp text under the magnifier.** Zoomed-in text was a stretched, blurry bitmap on macOS. It now renders crisply at the real zoom level, including while panning.
- **Cursor halo at window edges.** The halo no longer lingers after the pointer leaves the window, and no longer jumps around when the pointer is near the edge.

## Internal

- Regression tests for the demo picker, trackpad-pinch zoom, and video scrub maths.
- New Claude Code plugin (`prezl-author` skill) for authoring Prezl projects with Claude. See the getting-started guide.

## Companion VS Code extension

`prezl-vscode` 0.4.0 shows Prezl authoring problems as you type. It is released separately and works with this version.

## Install

| Platform | Asset | Notes |
| --- | --- | --- |
| Windows | `Prezl_0.2.0_x64-setup.exe` | NSIS installer |
| Windows (portable) | `Prezl_0.2.0_x64-portable.exe` | Single self-contained exe. Drop it anywhere and run; state lives in a `data/` folder next to it |
| macOS | `Prezl_0.2.0_universal.dmg` | Universal binary (arm64 + x86_64) |
| Linux | `Prezl_0.2.0_amd64.AppImage` | Portable, no install required |
| Linux | `Prezl_0.2.0_amd64.deb` / `.rpm` | Distro packages |

The portable Windows build keys off its filename: keep "portable" in the name and state stays next to the exe; rename it to `Prezl.exe` and it falls back to `%APPDATA%`.

## Known limitations

- **Builds are unsigned.** Windows SmartScreen will warn on first run; click *More info → Run anyway*. macOS Gatekeeper will block first launch: right-click the app and choose *Open*, or run `xattr -dr com.apple.quarantine /Applications/Prezl.app`.
- **No auto-update.** Each release is a fresh download.
