# RC Surface

[![PolyForm Noncommercial](https://img.shields.io/badge/license-PolyForm--Noncommercial-blue.svg)](LICENSE)
[![v2.1.2](https://img.shields.io/badge/version-2.1.2-blue.svg)](https://github.com/ntworm/rc-surface/releases/tag/v2.1.2)
[![CI](https://github.com/ntworm/rc-surface/actions/workflows/ci.yml/badge.svg)](https://github.com/ntworm/rc-surface/actions/workflows/ci.yml)

**Português:** [README.pt-BR.md](README.pt-BR.md) · [página em português](https://ntworm.github.io/rc-surface/pt-br.html)

[Live landing page](https://ntworm.github.io/rc-surface/): interactive surface map, install walkthrough and workflow reference.

Moving a knob in Live away from the laptop usually means a MIDI controller on the desk, cabled to the computer and mapped by hand.

RC Surface is an extension for Ableton Live 12 that turns the phone or tablet you already have into a control surface: pads, knobs, faders, XY pads, mixer, transport and track recording, in the browser. Each control can move a Live parameter, play a MIDI note or launch a clip. The phone's motion sensors, microphone and camera can be mapped the same way. Nothing is installed on the phone: the extension runs inside Live and serves the surface over your local network.

**Who it is for:** musicians and performers who use Live and want hands-on control without extra hardware.

## Requirements

- Ableton Live 12.4.5+ Suite (Beta) with the official Extensions SDK.
- A phone or tablet on the same trusted Wi-Fi/LAN: iOS 15.4+ Safari or Chromium on Android, held in landscape.
- **AbletonOSC** (UDP `11000` / `11001`), optional: core parameter bindings and sensors work without it; `REC`, `Launch Clip`, `TRN`, `AUT` in `SYNC` and Deep Sync need it.

## Quick start

1. **Download.** `RC-Surface-2.1.2.ablx` and `RC-Midi-Receiver.amxd` (plus the optional `RC-Audio-Sender.amxd`) from the [latest release](https://github.com/ntworm/rc-surface/releases/latest). Verify the files with `SHA256SUMS.txt`.
2. **Install.** Double-click `RC-Surface-2.1.2.ablx` to install in Live (restart Live if it is open), then enable **RC Surface** under *Options → Preferences → Extensions*.
3. **Connect.** In Live, open *Extensions → RC Surface → Show panel* and scan the QR code with the phone. Install the certificate authority of this computer once, from the plain page at the HTTPS port + 1; the **Certificate** section of the **Network** tab links that page. If the phone does not open the page, open the **Network** tab: it shows the address the QR code uses and has **FIND SETUP**.
4. **Control.** Use the seven surface tabs to control Live. Tap **MAP** in the header to bind parameters, trigger MIDI notes or launch clips.

> **Storage:** RC Surface stores projects, presets and mappings in `storageDirectory/surface-v2/` (schema 2). See [docs/INSTALL.md](docs/INSTALL.md).

## Pages

**Desktop keyboard control** nudges any continuous control (knob, fader, XY pad, toggle, square) when the client has focus. The header overlays **MAP**, **AUT**, **TRN** and **CFG** sit above the pages, and **CFG** opens Config Mode (CFG).

| Page | What it does |
| :--- | :--- |
| **`PERF`** | 12 velocity/pressure pads (modes A/B/C/D), two Static/Physics XY pads, 8 synced LFO/Square toggles (`T1`–`T8`) and 4 snapshot slots. The LFO waveform preview shows the active modulator shape (sine, triangle, ramp up, ramp down, square pulse with swing/ratchet) and the rate ceiling in the SYNC modal before sending to Live. |
| **`MIX`** | 8 mappable rotary knobs (`270°` arc) and 8 mappable full-height faders. |
| **`SNP`** | 16 snapshot slots that recall surface control states. |
| **`SNS`** | Phone motion (accelerometer/gyroscope) and 3D orientation sensors with posture calibration. |
| **`AUD`** | Real-time microphone analysis with 12 spectral/band-onset descriptors. K-weighted loudness shows momentary, short-term and integrated loudness, with ITU-R BS.1770 weighting. |
| **`VID`** | Local single-hand camera tracking (bundled MediaPipe Hands) with continuous `X / Y / Z / PALM / FACE` inputs and up to 15 learned poses (`G1`–`G15`). |
| **`REC`** | Recording station with three local views (**RECORD / ARRANGEMENT / CLIP**, with **Record** as the default) sharing one fixed capture bar (**REC / STOP**, **PRE-ROLL**, **PASSES**, **START / END**, **CLICK**) and one fixed mode bar. The [User Guide](docs/USER-GUIDE.md#16-rec) describes the three views. |
| **`MAP`** | Header overlay for on-phone mapping: bind a touch or sensor source to a Live parameter (**Bind**), trigger quantized MIDI notes through `RC-Midi-Receiver.amxd` (**Trigger Note**), which passes upstream MIDI through byte-for-byte (`midiin → midiout`), fire Session clips and clip-advance rules (**Launch Clip**), or jump the playhead to a Live locator (**Jump to Cue**), which needs AbletonOSC like Launch Clip. The response-curve and Burst handles need a `0.6 s` hold. |
| **`TRN`** | Header overlay for transport and locators. |
| **`AUT`** | Header overlay for XY gesture loops: record and loop movement on `XY 1` and `XY 2` after a `3–2–1` countdown, synced to Live (`1–5 bars`) or free (`1–30 seconds`). |
| **`CFG`** | Customize each pad individually (modes A/B/C/D and Mode D burst timing), the `T1`–`T8` modulators and the independent Static/Physics XY behavior (friction, bounce, speed, trails). |

## What is new in 2.1.2

- **Opening the page no longer moves Live.** Loading or reloading the phone page could send every mapped fader and knob to its default position. The page now shows the values of Live and waits for your hand.
- **A mapping stays with its Set and its track.** A Set you never mapped opens without the mappings of another one. Insert, move or delete tracks and devices: the control follows what you mapped, and stops when it is gone.
- **The phone comes back faster.** After the screen sleeps, a dead connection is replaced in about 4 seconds instead of 29. An old tab no longer takes control from the new one.
- **RC Surface on the home screen.** Add the page to the home screen and it opens in landscape, without the browser bar.
- **Jump to Cue.** Map a pad to a locator of the Arrangement and jump there with a tap.

See the [2.1.2 release](https://github.com/ntworm/rc-surface/releases/tag/v2.1.2) for the files and the full notes.

## What is new in 2.1.0

- **REC.** Three views (Record, Arrangement, Clip) share one capture bar; tracks are listed with **ARM / SOLO / MUTE** and a volume fader.
- **Network tab.** The QR code uses the address that reaches the network. The tab shows the reason for the choice, **USE** pins an address and **FIND SETUP** lists each address with its own QR code.
- **Local certificate.** A certificate authority of this computer signs the server certificate for localhost and private network addresses. The **Certificate** section of the **Network** tab links an install page on the HTTPS port + 1.
- **CFG.** Tap **CFG** in the header to enter configuration mode, then tap a pad, knob, fader or XY pad to edit its settings.
- **macOS.** The AbletonOSC link starts with the server.
- **Compatibility.** 2.0 mappings, presets and projects work unchanged; reload the browser after installing. Recording and playback have not yet been verified in Live on macOS.

See the [2.1.0 release](https://github.com/ntworm/rc-surface/releases/tag/v2.1.0) for the files and the full notes.

## Documentation

- [User Guide](docs/USER-GUIDE.md): surface tabs, gestures, mapping modes, snapshots, calibration and Stage mode.
- [Installation Guide](docs/INSTALL.md): certificates, LAN setup, companion Max for Live devices and troubleshooting.
- [Customization & Control Catalog](docs/CUSTOMIZATION.md): complete control name catalog (`pad-*`, `knob-*`, `fader-*`, `xy-*`, `toggle-*`, `sensor.*`) and extension points.
- [Compatibility](docs/COMPATIBILITY.md) · [Contracts](docs/CONTRACTS.md) · [FAQ](docs/FAQ.md)
- [Security Policy](docs/SECURITY.md) · [Privacy](docs/PRIVACY.md) · [Contributing](CONTRIBUTING.md)

## Development

Requires **Node.js 24.16.0** (Node 24.x) and the Ableton Extensions SDK/CLI tarballs (`1.0.0-beta.0`) placed in `vendor/` (see `vendor/README.md`).

```powershell
npm run check:vendor
npm ci
npm test
npm run lint
npm run ci
npm run build:prod-ablx
```

## Security

> [!WARNING]
> **Security notice:** RC Surface runs an HTTPS/WebSocket server on your local network. Controller and admin actions require session tokens, and only the admin token is drawn on every server start, but the bridge is designed strictly for trusted home or studio networks. Do not expose ports to the public internet or share session QR codes or URLs. See [docs/SECURITY.md](docs/SECURITY.md) for the full threat model.

- **Local processing.** Camera frames and microphone audio are analyzed locally in the phone browser; raw media never leaves the device.
- **Max for Live devices.** `Trigger Note` requires `RC-Midi-Receiver.amxd` on the target MIDI track. Replace legacy v1 receiver instances in older Sets so no unauthenticated UDP port stays open.

## License

PolyForm Noncommercial 1.0.0: free for noncommercial use, redistribution and modification; commercial sale of this software or modified versions is not permitted. See [LICENSE](LICENSE) for the full text and the Required Notice.
© Gabriel Worm · <https://github.com/ntworm/rc-surface>.

Ableton and Live are trademarks of Ableton AG. RC Surface is an independent project, not affiliated with, endorsed by, or sponsored by Ableton AG.
