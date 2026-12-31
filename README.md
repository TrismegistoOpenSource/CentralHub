<p align="center"><img src="docs/images/icon.png" width="128" alt="CentralHub icon"></p>
<h1 align="center">CentralHub</h1>

<p align="center"><strong>Archive, install and update programs from GitHub releases, public or private.</strong></p>

<p align="center">
  One list of repositories, one button to update them all.<br>
  Nothing is installed without a matching checksum.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square"></a>
  <img alt="Go and Wails" src="https://img.shields.io/badge/Go%20%2B%20Wails-v2.17.1-00ADD8?style=flat-square">
  <img alt="Platforms" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-lightgrey?style=flat-square">
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#under-the-hood">Under the hood</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#download">Download</a> ·
  <a href="#license">License</a>
</p>

<p align="center"><img src="docs/images/centralhub.jpg" width="100%" alt="CentralHub main window"></p>
<p align="center"><sub>The Updates view, with sample data.</sub></p>

## Features

| Feature | What it does |
|---|---|
| **Updates** | Installs and updates programs on this computer, for you only or for every user. It handles zip, `.exe`, `.msi`, AppImage, `.deb`, `.dmg` and `.pkg` packages, and swaps versions with a rename, so there is never half a program. |
| **Archive** | Saves every release in its own subfolder. You choose which packages to keep and how many versions; older ones go to the Trash. Interrupted downloads resume. A release published again under the same tag is saved again, and the old copy is kept with its date. |
| **Checksums and signatures** | A package without a published SHA-256 is never installed. Signed releases are always verified, and the signature is bound to repository and tag. |
| **Integrity** | The files of each installed program are checked again at every start. |
| **Private repositories** | One read-only key per repository, sent only to `api.github.com`. |
| **Uninstall** | Removes the program and asks before touching its settings. |
| **Three languages** | Italian, English and Spanish. |

## Under the hood

- **Go + [Wails](https://wails.io):** one native app that uses the system webview; the interface is plain HTML, CSS and JavaScript with no build step.
- **Light on GitHub limits:** the latest release of a public repository is read from the website, not from the API.
- **Local data only:** `config.json` in the system configuration folder, readable only by you, with a `.bak` copy before every save. Keys are stored there in plain text.
- **Tested on three systems:** each machine runs vet, race tests, packaging and a real launch on the same source fingerprint before a release.

## Quick start

Needs Go 1.27.3 and Wails 2.17.1. On Linux also `libgtk-3-dev libwebkit2gtk-4.1-dev build-essential pkg-config`; on Windows use Git Bash.

```bash
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.1
bash scripts/build.sh       # builds for the system it runs on
bash scripts/ci-locale.sh   # full local check of your own system
```

Build outputs go to `../build/`. The full manual (in Italian) is in [docs/MANUALE-IT.md](docs/MANUALE-IT.md).

## Download

Latest version: **[Releases](https://github.com/TrismegistoOpenSource/CentralHub/releases/latest)**.

| System | File |
|---|---|
| macOS 13 or later (Apple Silicon) | `CentralHub-AppleSilicon.zip` |
| macOS 13 or later (Intel) | `CentralHub-Intel.zip` |
| Linux (x86_64) | `CentralHub-Linux-x86_64.AppImage` (needs WebKitGTK 4.1) |
| Windows 10 and 11 | `CentralHub-Windows.zip` (portable, needs WebView2) |

Verify every file before opening it: `shasum -a 256 <file>` (macOS and Linux) or `Get-FileHash <file>` (Windows), against `SHA256SUMS.txt`. That list is signed (`SHA256SUMS.txt.sig`).

**macOS, first start:** the app has no Apple Developer signature, so macOS puts it in quarantine. Move it to Applications, then run:

```bash
xattr -dr com.apple.quarantine /Applications/CentralHub-AppleSilicon.app
```

## License

[MIT](LICENSE) © 2026 Trismegisto Open Source. Third-party components: [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md); every license text is also inside the app (click the version number). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). Security: [SECURITY.md](SECURITY.md).
