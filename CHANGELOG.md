# Changelog

## 2.1.2 — 2026-12-24

- Opening the page no longer moves Live. Loading or reloading the phone page could send every mapped fader and knob to its default position. The page now shows the values of Live and waits for your hand.
- A mapping stays with its Set and its track. A Set you never mapped opens without the mappings of another one. Insert, move or delete tracks and devices: the control follows what you mapped, and stops when it is gone.
- The phone comes back faster. After the screen sleeps, a dead connection is replaced in about 4 seconds instead of 29. An old tab no longer takes control from the new one. After the Wi-Fi drops or Live restarts, the phone tries again every 4 seconds at most instead of every 30, and a touch on the page tries at once.
- RC Surface on the home screen. Add the page to the home screen and it opens in landscape, without the browser bar.
- Jump to Cue. Map a pad to a locator of the Arrangement and jump there with a tap.
- Two quick drags on a fader or knob no longer count as a double tap, which reset it.
- Changing the pad mode, or SYNC and FREE, no longer sends the parameter of a stopped modulator to zero. A pad you are holding is released.
- A snapshot stores and recalls the real values of Live, tempo included, and does not press momentary pads.
- With FREE chosen, AUT records an XY while Live is stopped. PERF OFF stops the AUT loops that are playing.
- On Windows, the REC page draws the waveform of an audio clip again: Live writes the render to a folder that RC Surface refused.
- Drawing the waveform of a long clip on the REC page no longer freezes the faders and modulators for about a second.
- Deleting a track while its volume is being read no longer stops every control until Live restarts.
- REC starts from wherever Live is stopped. Away from a round position it could refuse with a pre-roll marker message.
- Deleting or renaming a track while REC records it no longer locks the recorder. STOP answers, Punch Out goes back to what it was and the next REC records, without restarting Live.
- The separate mappings page (`/static/admin/mappings.html`, not linked from the panel) works again when mappings already exist, and has the look of the rest of RC Surface. The Mappings tab of the panel never had this defect.
- Turning the microphone on is no longer read as a hit. A refused microphone leaves AUD off, and a camera that never answers says so.
- When Live refuses to remove a mapping, the phone keeps showing it.
- The Network tab names a phone hotspot and can install the firewall rule.
- Clear All and Load Preset stop a running modulator before clearing, so its parameter no longer keeps moving.
- A phone that connects later opens on the positions the other phones already show.
- A note waiting for its bar is timed again when the tempo changes. The status of a Jump to Cue pad refuses a locator with a repeated name, as the jump does.
- A phone at rest sends a quarter of the data and uses about a third of the processor. On Android a finger reaches Live a frame sooner.
- While Live plays, the position on the REC page shows bar and beat.
- A touch the browser takes away (a notification, a palm) no longer switches off a lit toggle pad or a running modulator.
- The phone page travels compressed: on a weak Wi-Fi it opens in about a third of the time.
- In the panel, Command Latency shows the round trip the phone measures, and the connected client shows its name or the kind of device.
- A mapping made on the phone now shows in the open panel: editing that control in the panel no longer removed the target the phone had added. Also in the panel: the search finds a control by the name the list shows, the Server CPU bar reads the whole machine, the curve of the selected control draws, and a group counts its active controls.
- A damaged server key file no longer keeps the server from starting.
- While the phone has no connection to Live, its pages dim, so you see at once that nothing you touch is arriving. They light up again when it reconnects.
- Preserve 2.1 mappings, presets and projects; the companion Max devices are unchanged. Physical Mac/Live recording acceptance remains pending.

## 2.1.1 — 2026-11-20

- Build the local certificate authority with `node:crypto` `webcrypto` because Live 12.4 betas' extension host has no global `crypto`, so 2.1.0 fell back to a self-signed certificate and hid the Certificate section in the panel.
- Add one-click copy to every address in the Live panel (QR, network, certificate, Open and admin links) and label CERT as `Local CA` when the install page exists.
- Preserve 2.0 and 2.1 mappings, presets and projects; the companion Max devices are unchanged. Physical Mac/Live recording acceptance remains pending.

## 2.1.0 — 2026-11-06

- Give REC three local views (Record, Arrangement, Clip) over one shared capture bar and one fixed mode bar. List tracks as native rows with ARM, SOLO, MUTE and a native volume fader; group rows expand on the phone without changing the Set. Select a range between two markers, focus a take, and move the destinations and CLICK into the REC header. Retire the CUE client.
- Make CFG explicit: holding a pad or any control no longer opens the CFG panel, and CFG opens only by tapping CFG at the top, the same way AUT is tapped to write automation in the XY pads.
- Announce the address that reaches the network, judged per address and not per adapter: the route out first, then a gateway on the same subnet, with hotspots, virtual adapters and VPNs behind them. A cable holding a fixed lighting address and the router address now gives the router address. A public address reaches the QR only by an explicit USE, because the QR carries the control token. A phone that connects proves its network for 30 days.
- Add a Network tab to the panel: why the address was chosen, USE to pin one, FIND SETUP to walk the addresses with a QR each, and a read-only diagnosis of certificate and firewall that gives a command to copy. The Network address selector on Main offers the same choice and the server keeps it. A choice made in an earlier 2.0.1 preview lived in the browser and is not migrated.
- Cover a new address without restarting: moving to another network issues a certificate and swaps it on the running server, and the phone is told the new address only once it is covered. A new virtual adapter no longer replaces the certificate.
- Move the network details out of the Main page of the Live panel; they live only in the Network tab.
- Sign the server certificate with a local certificate authority of this computer and hand it over on a plain page at the HTTPS port + 1; the Network tab has a Certificate section with a QR, so the phone and the computer install it once and the browser stops warning.
- Show AUT warnings only in the yellow toast, never twice.
- Start the AbletonOSC transport with the server instead of at activation, keep the `current_song_time` listener only while a Launch Clip mapping needs it, keep the socket of a throttled background tab, re-send running modulators to a new session, and pause vision with a notice while the page is hidden. Re-arm Launch Clip after a release that never had a link.
- Keep the client card when a phone resumes its session, answer 400 to a malformed static path, and hold a pending Network choice in the panel instead of reverting it.
- Preserve 2.0 mappings, presets and projects; the companion Max devices are unchanged. Physical Mac/Live recording acceptance remains pending.

## 2.0.1 — 2026-10-29

- Fix the stopped-server panel by embedding every local script and font; Start, Close and the automatic-start preference remain usable without an HTTP server.
- Prefer known physical LAN interfaces over virtual bridges/VPNs for the QR. Add a local Network address selector that preserves the HTTPS port and complete session URL; only announced private addresses covered by the current certificate are offered.
- Preserve 2.0 mappings, presets and projects. Install AbletonOSC in the User Library so it survives Live updates; REC and SYNC require it. Physical Mac/Live recording acceptance remains pending.

Ableton RC Surface uses a consolidated release history. The complete source
state is represented by the current release; obsolete preview packages and
intermediate release records are intentionally not published.

## 2.0.0

- Transport Lite uses two rows: PLAY/STOP/PREV/NEXT, then CLICK, Global Quantization and REFRESH; the status line appears only when something needs attention. Opening TRN reads Live's global quantization even without a Launch Clip mapping, instead of waiting until a value was chosen. CLICK is never locked by REC: it changes during setup, pre-roll, capture and playback, and a choice made during pre-roll is not overwritten by its restore. The REC timeline draws a fine bar/beat grid with bar numbers behind the markers, thinning with zoom.

- Preserve the original lateral header layout and keep common controls in fixed positions across tabs, with STAGE/EXIT and status visible in Stage Mode. Keep native REC volume observations flowing through pending starts, running pre-roll and unrelated OSC timeouts; retire passive phone replies older than a confirmed action. ARM/disarm still require stopped transport. Transport Lite shows CLICK and Global Quantization in its main row before REFRESH, without a settings button.

- Mobile follow-up: REC adopts a socket handshake that finished before the page script ran, so a reload during a take restores its range and 4/∞ passes instead of waiting for Live with 1 selected. The header shows AUT only on PERF, CFG only on PERF/MIX and hides MAP on REC (closing an open MAP there), which keeps STAGE/EXIT on screen; STAGE gives the tabs their own row on narrow phones. VID moves + ADD POSE beside the recognition selector and halves the detector and MAP/CLUTCH strips so the pose cards get the space. MAP action buttons and the curve shrink; on touch, the three curve points and the Burst peak edit only after a 0.6 s hold, so taps and scrolls never change values and cancel restores the selected value. CFG and Deep Sync are compact and the Swing/Phase Offset sliders use the flat themed range. TRN gains a settings row with Live's confirmed global quantization and the shared metronome (same as REC CLICK); metronome sound, rhythm and count-in are not exposed to extensions.

- Keep passive track, volume and transport observations fresh during REC so controls do not expire mid-take. Interpolate the cursor between observed positions, stop on stale/disconnected state, and offer 1–10 total passes then infinity.

- Resume fresh track/transport polling after capture STOP, including cleanup failure, while preserving ARM and cleanup ownership. Manual REC zoom centers the selected marker or range midpoint; scrolling uses timeline-relative coordinates on phone and desktop.

- Replace the REC Loop toggle with an optional END: Until STOP records freely from a fixed cursor or marker; a bounded end enables 1–10 total passes or unlimited repetition. Confirm native Punch Out, count observed wraps on the computer, disable Loop for the last finite pass and confirm STOP without disarming inputs. Keep pre-roll before the first pass, compact four-block controls and secondary CLICK; guard external changes, missing observations and stale ownership. Physical capture/timing acceptance remains pending.

- Move the AbletonOSC listener back to `11001` once it frees. Stock AbletonOSC replies only there, so a fallback port taken while RC Setlist briefly held `11001` at startup left REC, play state and every confirmation silent (`OSC: SDK`). Only a listener this surface owns alone and that has heard no reply is moved.
- Isolate card ARM confirmation from unrelated full-REC reads in large Sets. Observe capabilities and every armable input, preserve MULTI/EXCLUSIVE cohort and identity checks, skip non-armable group ARM getters, and retry only missing GET evidence. Unconfirmed writes mark cards unknown until fresh reconciliation without replay; REC keeps its complete preflight. AbletonOSC answers a group's ARM getter with nil, so full REC reads now accept a fresh `can_be_armed=false` as that track's ARM evidence instead of timing out REC, rename, audition and BACK TO ARR in Sets with groups.
- Fix Session STOP recovery for native Clip Stop index -2 and confirmed stopped clips with retained indices. Release attempt locks through fresh polling without reload/repeated writes, preserving queued -2 and unknown-state vetoes. Add explicit BACK TO ARR with all-Session idle/record-off checks and native confirmation; preserve transport state and never return on passive mode changes.
- Sort REC marker lists by timeline time without mutating native cue indices or names. Keep confirmed meter labels visibly stale without rebuilding marker menus during polling; marker jumps use bounded relevant transport/identity/monitor reads while recording retains full preflight.
- Add ARRANGEMENT/CLIP destinations inside REC. CLIP records a verified empty Session scene across every explicitly armed input, with 1/2/4/8/16 native bars and Global/None/1bar/1beat launch quantization in collapsed CFG. Observe queued/recording/playing states, serialize with Arrangement, and stop only still-owned clips without changing global transport, quantization or arms. Retire stale ownership without reconnect replay; retain bounded pending STOP when native quantization or identity confirmation requires explicit retry. No existing-clip overdub or take/comp browser.
- Distinguish clearly different local finger bends, including the thumb, with majority-supported joint evidence so one finger cannot disappear in the whole-hand match. Preserve natural curl tolerance, saved descriptors, calibration and recognition/loss timing; hidden or incorrect camera landmarks remain a physical-test limit.
- Expand AUT to integer FREE durations of 1–30 seconds via a themed slider and SYNC lengths of 1–5 bars. Preserve 10-second/2-bar defaults, old saved durations, bounded buffers and stopped restores across browser, project, preset and snapshot paths.
- Rename REC tracks inline by double-clicking the name, Enter to confirm and Escape to cancel. Keep polling drafts/focus; validate exact index/id/old name, serialize the SDK name setter and confirm it without arm/solo/mute/transport writes. Block owned recording attempts and preserve priority STOP.

- Add REC track cards with observed ARM/SOLO/MUTE, cumulative ARM MULTI and explicit ARM EXCLUSIVE. Record the verified armed input set, including ten-input workflows; STOP disarms only that attempt's identities. Configure and confirm Punch In automatically for both direct and pre-roll starts, restoring only the owned original setting.
- Warn when three to six learned-pose captures have clear finger disagreements without a majority; general RETAKE reviews the latest capture and KEEP remains advisory. Preserve recognition evaluation and timing. Add PALM/FACE to the lower MAP strip and phone/panel/admin catalogs, with normalized parameter/note/clip inputs and existing Safe loss handling.
- Fix pre-roll resuming at Live's previous stopped position despite a successful song-time readback. Establish the native playback start with an exact existing locator or a temporary SDK-owned locator, remove/verify the temporary locator before arming or Play, then start record-off playback before native Punch In. Preserve original locators and block unconfirmed cleanup; STOP stays immediate and SDK waits are bounded.
- Highlight both XY targets in AUT and add separate 44px configuration buttons above them. Open, close or switch settings without arming or changing a loop; place the menu beside the XY column when space permits, preserving status and access to both buttons.
- Add browser-local REC pre-roll OFF/1/2/4 bars, using observed meter, record-off playback and native Punch In at the selected marker. Restore owned click at the first observed crossing; priority STOP restores owned temporary state and disarms its track. Guard late starts, changed state and stale ownership. Show bar.beat above each timeline marker with end gutters; native count-in/metronome interaction and capture boundaries still require physical acceptance.
- Use Live's native locator jump when selecting a marker or starting REC, preserving that marker as the next playback start. Setting song position alone could leave Play starting from an older point.
- Confirm Loop setters with bounded getter reads under one two-second deadline. Send each setter once, retain track/marker/state guards and let STOP cancel pending confirmation; missing confirmation blocks recording.
- Arrangement REC uses the exact observed armed input set, start marker and optional Loop/end marker. Marker selection positions native playback; header Play auditions. Loop repeats until STOP. The surface does not set native count-in or guarantee capture/take preservation.
- Keep passive REC refreshes from discarding valid observations, blocking controls or revoking a prepared attempt on read failure. Current user actions supersede passive reads; late read replies cannot replace their state.
- Blink the white XY mapping-takeover target while pending, respecting reduced motion. Keep the orange dot as the actual XY position.
- Keep MAP/AUT/CFG header controls visible. Preserve AUT clock receipt metadata through MAP rendering; recover a stale position listener even when beat/tempo messages keep arriving. Play/pause state now waits for canonical Live observations.
- Decode AbletonOSC T/F booleans in REC preflight and track armability, retaining strict unknown-state and monitor-enum guards.
- Compact the VID cards, theme the scrollbar, grey Add Pose at fifteen cards and add a discrete card-removal X. Sparse IDs survive reload, Add reuses the first free ID, and removal explicitly releases held notes without shifting other mappings. CLR continues to retain its card; removed IDs retain their MAP destinations for deliberate reuse.

- Keep active toggles running across Square waveform swaps, preserving mode-D deadlines and valid rhythmic pins on the host. Animate full-width values with transforms; avoid repeated DOM reads/writes for unchanged labels/trails.
- Add mode-specific pad CFG, sparse project/preset/snapshot persistence and effective-mode echo/disconnect guards. Second right-click on the same control closes CFG.

- Eight uniform Toggles T1–T8, all inheriting Global until explicitly configured. One state/gesture model and CFG; independent destinations.
- Five waveforms. Square is the single zero-to-depth pulse, retaining swing/ratchet from the former Stutter in Advanced.
- Preserve Global through performance persistence; shared B/C/D modes follow the pads after save/restore.
- Compact CFG: no touch-owned rate/depth fields, only supported subdivisions for current BPM/shape/swing/ratchet, Advanced settings and viewport-bounded scrolling.
- Direct CFG buttons for waveform/mode/timing; expandable subdivision editor groups note value and Straight/Dotted/Triplet. Static XY hides physics settings without discarding them; animated toggle fill spans its full width.
- One centred Toggles heading, waveform labels and pad-compatible mode colours; remove the obsolete migration banner.
- Both XY panels independently select Static/Physics with friction/bounce/speed, independent trails, separate touch/frame clocks and frame-independent friction integration.
- Breaking persistence: isolated surface-v2 host storage, project/preset schema 2, revised performance payload schema 2 and fresh browser performance keys. No migration of earlier data, including the first candidate's forced overrides/snapshots.
- Existing recognition, thumb identity, MIDI and safe-loss corrections retained. The installed candidate was reported working without observed errors or bugs; this is reported-use acceptance, not an exhaustive hardware/latency matrix. No publication or automatic installation; distinguish candidate revisions by commit/hash.

### Included from the development cycle

### Context settings and MIDI safety

- Route header settings by PERF/AUD/VID/SNS and preserve contextual calibration;
  opening settings never starts a source. Hide gear on MIX/SNP.
- Add three learned-pose gate loss policies: indefinite hold, timed hold and
  release on loss. New projects default to 10 seconds; existing projects retain
  inherited behavior until explicit selection. Host monotonic watchdog uses
  fresh accepted evidence, releases once and protects retired sessions.
- Translate Receiver errors and mapping notices in English/PT-BR.
- Preserve upstream MIDI bytes through a direct Receiver midiin → midiout path,
  independent of generated-note arming/Panic. Replace the existing Receiver
  instance with the candidate device to gain MIDI Thru.

### Learned poses

- Include thumb identity in learned-pose safety using both IP curl and palm
  opposition. A clear opposing thumb vetoes entry/HOLD; uncertain finger
  evidence blocks new onsets without duplicating a held note. TEST explains
  uncertain/mismatched fingers. Keep saved v9 takes, distance/calibration and
  presets; a thumb hidden by an edge-on view does not qualify a fresh trigger.
- Preserve learned finger identity with four to six takes: at least three clear
  examples and a strict majority veto a visibly opposing finger. An extra
  uncertain/opposing capture cannot disable that protection. Equally supported
  opposing finger states reject recognition until the bank is repaired; saved
  takes, three-take behavior and recognition presets remain unchanged.
- Correct learned-pose geometry for camera frame proportions. Version 8 poses require recapture; new saves use version 9.
- Preserve active poses during missing-hand tracking and apply pose Safe loss after its grace interval.
- Every learned pose accepts up to six takes, with recognition starting at three. Show the count directly in each slot and remove the Takes selector; preserve existing captures when restoring older preferences.
- Use second-neighbor scoring and leave-one-take-out calibration across the saved take bank.
- Add indexed inconsistent-take warnings, nearest-take TEST diagnostics and an offline labeled-session benchmark.


### Added

- Editable **Set global quantization** in Launch Clip, with an explicit Apply
  action, Live confirmation, visible failure and no automatic replay. The
  clip's effective quantization remains separate. Confirmed global changes
  cancel unsent RC returns; pending writes suspend them and unconfirmed writes
  cancel them. Requests already queued in Live remain under Live's control.
- **Launch Clip** in MAP, beside Bind and Trigger Note: a control — a learned
  pose G1–G3, a pad, a detector — asks Live for a Session clip chosen by its
  real track and clip names, through the existing AbletonOSC link and with
  Live's own launch quantization. Choice per mapping: launch a clip, advance a
  list (one step per quantized entry) or stop the track. Holding a pose does
  not repeat, hand loss and reconnection never relaunch, and a request Live
  already has is not sent again. The editor shows destination, effective
  quantization and the state Live reports (waiting, playing), never a sent
  message as playback.
- Optional **After it starts** rules, labelled as RC Surface rules and
  separate from native Follow Actions (which no API exposes): go to another
  clip or stop the track after N passes, counted from Live's clip position
  with start-marker and loop-start offsets, refused or cancelled instead of
  guessing, with one late request when the window is missed. Return precision
  is still to be validated in Live 12.

### Fixed

- Confirmed hand absence or inference error releases learned poses and vision
  notes once, cancels queued Beat/Bar notes and requires fresh stable recovery.
  Launched clips and RC returns keep playing. TEST stays silent, with no
  phantom OFF; continuous Bind Safe loss and existing latch modes remain.
- Learned poses reject strong per-finger contradictions before acceptance and
  HOLD, so an open fifth finger (index, middle, ring or pinky; the thumb is
  not checked) cannot remain the learned four-finger pose.
  Small curls, Rock tolerance, direct switches and existing saved pose
  descriptors remain supported. Hand absence now releases momentary output.
- Launch Clip accepts real Live session handles of 45–46 digits and keeps
  their full string identity when saving and relinking. Save errors stay
  visible in both pickers, which remain open for retry.
- Visible **Refresh** buttons in Bind, Trigger Note and Launch Clip pickers
  reload Live tracks/clips while preserving the filter and available track
  selection.
- Empty MAP controls use the three entry cards without duplicate top
  shortcuts. Mapped controls keep shortcuts for additional mappings; Unbind,
  Clear Control and Clear All Mappings share one compact row in both states.

## Historical releases

The records below describe their own versions and evidence, not new 2.0 gates.

## [1.0.2] — 2026-09-30

### Added

- Test builds: every push to a branch other than `main` (or a manual run) builds an
  installable `.ablx` in GitHub Actions and keeps it for 14 days as a workflow
  artifact named after the commit, so a change can be tried in Live before it
  is merged. Nothing is published, and the workflow's token is read-only.
- The release workflow attaches the two Max for Live devices and a
  `SHA256SUMS.txt` next to the `.ablx`, and takes its notes from
  `.github/release-notes/<tag>.md`. It still creates a draft for the owner to
  publish.

### Changed

- On touch devices, hand tracking runs in a dedicated Web Worker
  (`vision-hands-worker.js`) where the browser supports `OffscreenCanvas`.
  On the page, every MediaPipe inference blocked the main thread for its
  whole duration, so with the camera on the phone's whole interface repainted
  only as fast as frames were analysed (21 FPS on a phone at ~46 ms per
  inference). The page now transfers one `ImageBitmap` per frame and receives
  plain landmarks back. A browser without worker support, a worker that fails
  to start and a worker that dies mid-set all fall back to tracking on the
  page. The Live panel's MediaPipe Latency reads `worker` or `main thread`.
- On touch devices the VID preview is the live `<video>` element, composited
  at the camera's own rate, and the hand is not drawn: landmarks describe a
  frame one inference old, so a skeleton over the live video trails the hand,
  and predicting it forward distorted it on fast moves. A computer with a mouse
  keeps the previous preview, the analysed frame with its hand drawn on top in
  sync, tracked on the page. Frames are no longer copied twice per inference
  into a CPU-backed canvas, the ambient colour sampler reads a private 32×24
  canvas, and the preview's `backdrop-filter` blur, invisible behind an opaque
  background but recomputed on every frame, is gone. VID readouts skip
  unchanged text writes.
- VID on a landscape phone gives the camera the whole left column at the full
  height (its width follows the height at 4:3). Camera commands, the three
  learned poses as compact one-line rows (CAPTURE, TEST, DELETE LAST, CLR and
  the status line), the detectors and the MAP/CLUTCH readouts share the
  right-hand column. On a 891×411 phone the preview grows from 303×228 to
  433×325. Tablets and desktop keep the previous arrangement.
- The landing page's VID plan view is redrawn to the new phone layout, and its
  numbered markers appear once each. The masthead, generated SEO block,
  `pt-br.html`, `llms-full.txt` and the social card read v1.0.2.

### Fixed

- STAGE followed only its own button: leaving fullscreen by a system gesture,
  the back button or a camera/microphone permission prompt left the page in
  stage mode with an EXIT button and no fullscreen. Losing fullscreen now
  leaves stage mode, as the user guide describes. The exit label is
  translated (EXIT/SAIR) and survives a language change while on stage. A
  quick STAGE then EXIT before the browser grants fullscreen no longer
  leaves the page fullscreen outside stage mode.

## [1.0.1] — 2026-09-29

### Added

- Synchronized Trigger Note: a note fires Now, on the Next Beat or on the next
  Bar, quantized to a fresh AbletonOSC transport position (at most 1000 ms
  old). Short notes last 1/16 to 4 bars (new synchronized notes default to
  1/4 bar) or 20–2000 ms; Now uses the connected Live BPM and meter for its
  release timer even while playback is stopped, and unknown musical metadata
  blocks the note with feedback. While Held sustains until the pose or
  control releases. Saved millisecond durations keep working. Scheduling runs
  one lane per track (latest wins, at most 64 lanes) with an automatic
  Note-Off; a retrigger on the same track retires the previous voice and its
  Note-Off timer before the new note starts (`TriggerNoteClock`,
  `TriggerNoteScheduler`).
- Safe note lifecycle: pending Beat/Bar notes are cancelled on transport
  stop, meter change, seek, loop jump, stale clock (over 1000 ms), unbinding
  or disconnection. A sounding Beat/Bar note is released on stop, clock loss,
  unbinding or disconnection; after a seek, loop jump or meter change it ends
  on its own Note-Off. Now notes are not tied to the transport: Short ends on
  its own Note-Off and While Held when the control releases, and unbinding or
  disconnection releases them early. A trigger that would fire more than
  20 ms late is dropped as missed.
- Contextual Trigger Note editor on the phone and in the Live panel, grouped
  as Destination (track and Receiver v2 status; Change keeps the note and
  timing), Note (pitch C-2 to G8, octave, MIDI number, fixed velocity) and
  Trigger (when and how long), with direct musical-fraction buttons and a
  Musical/ms switch. Gesture-training TEST stays MIDI-silent.
- **Performance** recognition preset for learned static poses, with explicit
  recognition states (`ready`, `candidate`, `held`, `releasing`, `unknown`):
  it tolerates the natural variation of expressive poses such as Rock and
  rearms quickly without false triggers on an open hand or a fist.
- Trusted live-write command `testTriggerNote`, authorized through
  `CommandExecutionContext`.
- The landing page exists in Portuguese as its own URL,
  https://ntworm.github.io/rc-surface/pt-br.html, generated from the English
  page and `docs/site-i18n.js` by `npm run build:site` and readable without
  JavaScript. Both pages carry a searchable title and description, canonical
  and hreflang links, Open Graph tags and JSON-LD; `docs/sitemap.xml`,
  `docs/llms.txt` and `docs/llms-full.txt` describe the site to search engines
  and AI assistants.
- An IndexNow workflow asks Bing and the other IndexNow engines to recrawl the
  landing after a Pages build that changes it. The Google Search Console
  verification file is published in `docs/`.
- `README.pt-BR.md` (also shipped in the tester kit) and `CITATION.cff`.

### Changed

- When the hand leaves the frame for a moment, vision mappings hold the last
  real pose and value, including a sustained note, and the camera badge shows
  the last-known state. A real pose release, Camera OFF, Panic, unbinding and
  disconnection still release vision notes. New vision mappings default to
  Safe loss **hold**; vision mappings saved with the former `release` default
  migrate to `hold` once, while explicit `zero`, `center` and `custom`
  settings and non-vision mappings are unchanged. `release` can be chosen
  again in the editor.
- Mapping editor: an unmapped control starts by choosing Bind or Trigger
  Note, and existing mappings form a labelled group showing type and
  destination. Bind offers direct Continuous/Toggle and Linear/Exp/Log/S
  buttons above a full-width graph whose handles are no longer clipped at the
  edges, smaller fader thumbs that keep a large touch area and double-click
  reset, and the uncommon settings under Advanced. The five maintenance
  actions (Bind, Trigger Note, Unbind Target, Clear Control, Clear All
  Mappings) sit right under the control title and stay reachable while
  scrolling; Advanced and Presets start collapsed. The mapping Test Note
  button and the redundant chord shortcuts are removed, and empty note
  feedback is hidden.
- In `trigger_note` mode the continuous controls (curve, ranges, drive,
  compression, smoothing) are hidden; their values survive a mode switch.
- MAP sliders and Trigger Note controls use the amber CFG theme
  (`morph-slider` and `--range-progress`) instead of the default blue accent.
- Repository renamed from `ntworm/ableton-rc-surface` to `ntworm/rc-surface`
  and the npm package name follows; GitHub redirects the old repository URL,
  the landing page now lives at https://ntworm.github.io/rc-surface/. The data
  folder name, the `ableton-rc:*` browser storage keys, the log prefix, the
  certificate common name and the project file format id are unchanged.
- The Portuguese text of the docs, the landing page and the phone reads the
  way Brazilian musicians talk, keeps their English jargon in English, and
  names the labels the Portuguese interface actually shows.
- `i18n.js` honours `<html data-default-locale>`, so a page published in one
  language opens in it; the phone and the panel are unaffected.

### Fixed

- Curve handles follow the shaped response under Drive and Compression, with
  matching hit testing and drag math. The preview uses the same safe
  compression bounds as Live, and a saturated or flat response keeps dragged
  values finite.
- Switching directly from one learned pose to another fires the new slot once
  it is held, without first releasing the hand.
- Incomplete MediaPipe landmark frames count as a briefly missing hand and
  recover on the next valid frame.
- The host no longer requires `globalThis.performance`, which Live's
  extension host may not provide; timing falls back to `Date.now()`.
- The transport clock recognises Live's play state (`isPlaying`) and clients
  receive clock snapshots on connect and on every update; an invalid scene
  time signature falls back to 4/4.
- The tester kit's `Migrate-RC-Surface-Data.ps1` no longer copies files to the
  wrong place when `LOCALAPPDATA` is given in 8.3 short form.
- Seven labels on the Portuguese landing page rendered in English.
- The VID pose status lines, the pose toasts and the MAP In/Out readout stayed
  in English in a Portuguese session.
- Two Receiver messages fell back to Portuguese text instead of English.
- The landing VID card keeps its example count inside the card on platforms
  that substitute wider glyphs.
- Docs: the README lists one direct XY pad (`xy-1`) and one physics joystick
  (`xy-2`), the CFG scope is described per control, and obsolete UDP 9000
  references are gone.

## [1.0.0] — 2026-09-21

### Release preparation — 2026-09-21

- The Ableton Extensions SDK and CLI tarballs are no longer tracked in the
  repository (`vendor/*.tgz` ignored). `vendor/manifest.json` records their
  names, sizes and SHA256; `npm run check:vendor` verifies local copies before
  `npm ci`, and hosted CI stages them from a private vendor repository. The
  built `.ablx` is unchanged: the SDK was already tree-shaken into the host
  bundle. See the README inside `vendor/`.
- Owner acceptance fixes from the 2026-09-19 rehearsal are included
  (CFG/MAP slider theme, LFO shape ceiling UX, stutter depth recall, vector
  RAF coalescing, single-controller docs, drift diagnostics, range progress
  fill).
- TRN beat flash and play state survive Live's AbletonOSC restart. Live
  builds the AbletonOSC control surface before the document loads and again
  after it; listeners registered with the first instance died with it while
  the second still answered probes, so the link looked alive and RC Surface
  never re-registered (owner bench 2026-09-21: no beat flash, stale play
  state). A quiet link now re-registers its listeners every 10 s and the
  liveness probe also asks `is_playing`. Replies to RC Surface's own polls
  no longer count as proof that the listeners are alive; only unsolicited
  pushes do, otherwise a selected device kept the link looking busy.
- RC-Midi-Receiver v2.2 arms **SDK Notes** by itself once the device has
  finished loading (after discarding any restored packet), so a pad mapped to
  a trigger note plays without clicking the device first. Device Off/On
  disarms and re-arms; Panic still disarms until clicked. Audio Sender input
  stays an explicit opt-in.
- The Live context-menu entry reads "RC Surface: Panel" instead of
  "RC Surface: RC Surface: Panel" (Live prefixes the extension name itself).
- The Live selection is no longer polled twice a second. AbletonOSC raises
  inside Live and logs a traceback every time `selected_device` is asked
  while no device is selected, which had grown the owner's
  `abletonosc.log` to 3.28 GB. MAP mode's "use selected" button and the TRN
  overlay ask for the selection when they open; a flowing link sends nothing.
- CFG shape override now reaches Live while the LFO is running. The bridge
  from the CFG store to the host modulator never fired in the real page:
  `control-config.js` loaded after `controls.js`, and the subscriber expected
  `(name, patch)` while the store emits one event object. Found on the
  owner's bench on 2026-09-21; load order fixed, subscriber fixed, and the
  bridge is now tested in the page's own script order.
- Learned VID gestures stay hand-specific: a pose learned with one hand is
  not matched by the other hand. The bilateral canonicalization tried on
  2026-09-20 was withdrawn after the owner's acceptance on 2026-09-21; learn
  the gesture with the hand you will perform it with.

### Renamed to RC Surface — 2026-09-16

- Product renamed from "Ableton RC Surface" to "RC Surface" across manifest,
  UI, docs, landing, kit, artifact names, and SPDX headers, per Ableton's
  Branding and Trademark Guidelines (the SDK licence makes them binding).
- Data folder moves from `worm.ableton-rc-surface` to `worm.rc-surface`
  (derived from manifest `name`). The kit ships a migrator script
  (`Migrate-RC-Surface-Data.cmd` / `.ps1` for Windows,
  `Migrate RC Surface Data.command` for macOS) that copies the old data
  into the new folder without moving or overwriting. The panel shows a one-line
  notice when no mappings file is found, pointing users to the migrator.
- GitHub repo slug and package.json `name` stay `ableton-rc-surface` for now
  (separate decision). Local storage keys `ableton-rc:*` and log prefix
  `[ableton-rc-surface]` stay so existing phone state is preserved.

### rc-surface-modulator-quality – 2026-09-17

- Per-shape LFO ceilings (sine 4 Hz, triangle 3 Hz, ramps 3 Hz, square
  12 Hz) are now measured against the write-ceiling rule
  `maxHz(shape) = floor(teto_efetivo / minPointsPerCycle(shape))` documented
  in the write-ceiling bench task. The values above are the **fallback**
  table for `teto_efetivo ≈ 50 escritas/s` because the live bench (task
  `rc-surface-write-ceiling-2026-09-16`) is still pending its physical
  run. When the live measurement lands, regenerate the table and update
  the source files (`src/live/transport-clock.ts:11`,
  `static/phone-v3/controls.js:17`) plus the frozen contract test
  (`tests/contracts-freeze.test.mjs`).
- LFO rate grid now offers slower subdivisions up to **8 beats**
  (`32, 16, 8, 4, 3, 8/3, 2, ...` in `LFO_SUBDIVISIONS`), exposed in the
  browser as `[8] [4] [2]` buttons before the existing `4` entry. Persisted
  `lfoSubdivisionPinned`/`lfoSubdivision` already accept any positive
  value, so nothing migrates; snapshots keep their normalized rate 0..1.
- MIX fader is now **1 finger pixel = 1 thumb pixel**. The `makeFader`
  helper measures the live `.fader-track` height on every gesture start
  (`Math.max(24, track.getBoundingClientRect().height)`) instead of using
  a fixed 150 px range, so a 150 px drag = +0.5 on a 300 px track, +1.0 on
  a 150 px track and +0.10 on a 600 px track. Fallback 150 px is kept for
  headless test environments without layout.
- Stutter S1–S4 now show a **depth bar** inside the momentary gate. The
  bar follows the vertical drag live (intent, not latched state) and
  resets to 0% on release. Color matches the active pad mode
  (`.button.on.mode-a` blue, `-b` orange, `-c` green, `-d` red). Snapshots
  that restore `state.depth` through `controlSetters[name.depth]` repaint
  the bar so the saved depth is visible immediately.

### rc-surface-docs-site — 2026-09-17

- README.md adds a "1.0 Highlights" section covering Config Mode (CFG),
  the LFO waveform preview in the SYNC modal, desktop keyboard control
  and K-weighted loudness; the existing eight-knobs / eight-faders,
  MIX 8+8, MAP and Stage copy stays.
- docs/index.html now ships a "New in 1.0" card (`lp.highlights.*`)
  with four cells: Config Mode, LFO waveform preview, Desktop keyboard
  control, K-weighted loudness. Same prose in English and pt-BR
  through docs/site-i18n.js.
- docs/USER-GUIDE.md and docs/USER-GUIDE.pt-BR.md receive a new
  "## 9.5 Config Mode (CFG)" / "## 9.5 Modo Config (CFG)"
  chapter with structural parity; chapters 10..15 are renumbered to
  10..15 in both languages to keep the sequence contiguous.
- scripts/landing-runtime-contract.test.mjs gains a contract test
  that asserts every lp.highlights.* key has both en and pt-BR copy,
  the four feature cells are wired into docs/index.html and the CFG
  chapter is present in both USER-GUIDE files.

### Unreleased candidate corrections – 2026-09-08

- 2026-09-16 audio bands loudness: Low/Mid/High on the AUD tab are now K-weighted
  loudness (ITU-R BS.1770-4) mapped logarithmically from −50 LU to −5 LU,
  with a 400 ms momentaneous integrator on the K-weighted power. Flatness is
  mapped in dB (Wiener entropy): tonal → 0 (−60 dB), noise-like → 1 (0 dB).
  The bands GAIN knob acts as a ±dB offset on the loudness scale (±18 dB at
  the dial extremes). `sensor.audio.rms`, `sensor.audio.gate`, the attack
  detectors and the Max devices stay unchanged. Catalog hints, i18n EN/PT
  and the user guide document the new semantics.

- 2026-09-13 contextual CALIBRATE: independent SNS/AUD/VID session states,
  real sample collection/progress, cancel/reset and source invalidation.
  SNS requires a stable neutral posture; AUD adjusts RMS/envelope control gain
  from five seconds of playing sound; VID verifies light/tracking and enables
  only supported, confirmed automatic camera modes. No hand neutral, gesture
  changes, Live audio changes or latency compensation. Old persisted sensor
  offsets no longer silently restore into a new posture/session.

- 2026-09-12 r12 Stutter regression fix: restore gate-driven flashing at all
  allowed rates; no forced steady view above 5 Hz or replay of missed frames.
  Horizontal drag releases a fixed subdivision and rebases all four controls
  before Auto; vertical-only drag preserves it. Auto distributes reachable
  SYNC speeds; FREE spans 1–15 Hz without a capped dead zone (legacy ratchet
  raises the minimum). Settings disable unsupported divisions by BPM/swing/
  ratchet and disclose old requested → effective pins. Stored normalized rates
  can recall different speeds. Compact rate-only UI and LFO policy unchanged.

- 2026-09-12 experimental r11: per-shape LFO ceilings (sine 5 Hz, triangle
  8 Hz, ramps 6 Hz, square 15 Hz), applied in FREE/SYNC, paused fallback and
  snapshot morphs. Shape/ceiling remain in settings; rate/shape-cap changes
  retain oscillator phase. Shape changes can still change the instantaneous
  value. Saved normalized rates may play faster/differently. LFO/Stutter show
  only Hz in FREE or musical note duration in SYNC. Owner rejected extra
  AMP/status labels and depth markers; removed them and the extra shape shortcut.
  The initial steady high-rate Stutter view is superseded by r12 above. Its SYNC path honors the 15 Hz
  ratchet/swing-aware ceiling, so old fast settings can slow by octaves.
  No new Max device. New bandwidth candidates still require physical Live tests.

- 2026-09-12 r10 candidate: L1–L4 remain browser controls with continuous
  0.1–4 Hz FREE rates and Shift+horizontal drag for fine desktop adjustment.
  SYNC adds triplet/dotted divisions, giving ten Auto speeds at 120 BPM within
  the same 4 Hz ceiling. Running rate/subdivision changes preserve phase;
  Play/resume/seek can realign it to the beat. Auto presets can select different
  divisions from the expanded table. Replace the ABLX and reload the page;
  no AMXD change or target-automation lock. The native Max LFO r9 experiment
  was canceled and its source/build/test files removed; local artifacts remain
  as historical recovery. Active LFOs display effective Hz. Canceling and
  recreating the same target now retains its in-flight SDK lock, preventing
  overlapping writes while keeping only the newest pending value.
  Live waveform fidelity and latency remain unmeasured.
- 2026-09-10 r8 candidate: LFO bandwidth is capped at 4 Hz for editable automation.
  FREE maps the full gesture to 0.1–4 Hz; SYNC Auto filters rhythmic subdivisions,
  and faster pinned values slow by octaves. Host, preview, paused fallback and
  snapshot morphs share this policy. Deep Sync shows the effective division/rate.
  Old normalized rates are retained but may play more slowly. No stutter,
  SDK writer, smoothing, native Max or target-automation ownership change.
  This is a conservative product limit, not measured end-to-end performance.
  Selecting Auto now clears a previous host pin explicitly; malformed snapshot
  rates are clamped consistently on the browser and host.

- 2026-09-10 r7 candidate: active LFO preview continues while transport is stopped
  and re-locks to beat position on Play/seek. Internal clock ignores the playhead.
  Host fallback now honors pinned LFO subdivisions. Stutter remains unchanged
  following owner acceptance. High-rate fidelity and SYNC/FREE transitions remain
  unapproved; no new frequency ceiling or native Max motor was introduced.

- 2026-09-09 r6 candidate: stutter uses X=rate and Y=amplitude; amplitude setters
  and snapshot morphs now carry depth, retaining compatibility with older snapshots.
  Analog stutter shares the latest-value SDK lane with LFO/XY; OFF discards unsent
  pulse history and bypasses smoothing. Explicit event mappings stay ordered.
- FREE modulator rate changes preserve phase instead of applying the new rate
  retroactively. FREE LFO rate morphs integrate frequency across delayed ticks;
  clock-stop fallback advances from the last synced phase. High-rate LFO fidelity
  in real Live automation is still unapproved; no new frequency cap was introduced.

- 2026-09-09: Main/Master target picker now shares the collapsed track/device
  hierarchy and search behavior. Control frames no longer wait for MAP's 500 ms
  visual snapshot cadence. Negotiated 8 ms shared batches retain pad edge order,
  bound backlog, suppress remote echoes and preserve legacy host compatibility.
- Continuous controls/LFOs use one latest-value SDK writer per physical target,
  with no implicit ramp at Smooth 0. Independent discrete target queues no longer
  block behind a slow SDK target; explicit smoothing and MIDI ordering remain.
  Physical end-to-end latency is not yet measured.

- Receiver v2.1.1 trial: align the short parameter name exposed by Live with
  the SDK contract, fixing false "old Receiver" detection. Artifact-derived
  discovery/filtering/note tests now cover short and long names; no host change.
- Receiver v2.1 manual-SDK trial: expose the command to Live's API and block
  restored commands until SDK Notes is enabled manually. OFF/Panic/deactivation
  disarm; the previous value is cleared before enabling. Same one-write-per-note
  SDK transport, no new network path. Do not automate/map the internal packet;
  manual workflow and save/reopen acceptance remain pending.
- Song Tempo profiles use global signatures; old track-scoped signatures and
  unsigned legacy profiles relink without discarding valid mappings.
- Receiver v2 removes UDP entirely. Trigger Note targets the selected device
  through a versioned SDK parameter, with ordered ON/OFF and captured releases.
  Old/ambiguous Receivers are rejected instead of broadcasting notes.
- Standalone Audio Sender uses opt-in internal Max messaging; replace both
  devices and all old Set instances. New transport/latency acceptance in Live
  remains pending; old field results do not certify v2.
- Installation EN/PT distinguishes a local candidate from a public release.

### Added

- MIX 8 knobs + 8 faders, flat arcs and keyboard control, preserving IDs 1–6.
- Browser audio-input selection, remembered locally, explicit device failure
  and unplug feedback without silent microphone fallback.
- Preset saves/deletes serialized with mapping changes; staged writes preserve
  the previous file on I/O failure. Deletion reports actual storage errors.
- Removed retired YIN/chroma/BPM work; amplitude attacks remain
  available for unpitched onsets. Session recovery messages use EN/PT-BR.
- Musical labels use quarter-note beats for stored snapshot/burst durations;
  AUD uses whole-note fractions to1/128 with straight/triplet/dotted choices.

- AUD now exposes twelve normalized, mappable built-in audio descriptors:
  transient, kick, snare, brightness, centroid, rolloff95, flux, flatness,
  spread, low, mid and high. Kick/snare are attack-weighted
  spectral heuristics, not instrument classifiers. Their fast control path
  does not wait for gate/pitch decisions or the general 30 Hz snapshot.
- Audio descriptors use continuous, short-window capture where AudioWorklet
  is available, with a labelled compatibility fallback. Bounded message and
  parameter-write paths discard superseded values instead of replaying stale
  attacks; physical microphone-to-Live latency still needs setup-specific testing.
- Removed Follow Detected Note, retired tonal DSP/controls, velocity editor and
  Audio Lab at the owner's request after unreliable musical results.
  Old unsupported mapping modes are discarded, never converted to continuous control.

- Pad mode D exposes its envelope in Deep Sync Settings. Under `SYNC` the
  burst takes its length from a subdivision grid, 4 quarter-note beats down to 1/16 beat, with
  the attack set as a percentage of that length so a short burst is not all
  attack. `FREE` keeps the fixed 520 ms envelope it always had.
- Snapshot transitions can follow Live's tempo. A Free/Sync pair above the
  transition slider switches it between seconds and a musical length, using
  the LFO subdivisions extended with 8 and 16 quarter-note beats.

### Fixed

- Overlapping server starts share one initialization. Stop and deactivation
  invalidate delayed startup/storage callbacks and close owned listeners
  before a replacement starts.
- Removing or replacing mappings invalidates unsent writes, including a
  discrete queue blocked by a slow Live call. Clear All and teardown release
  held trigger notes. Commands already sent to Live are not undone.
- AUD analysis needles rotate around the actual dial center at every size,
  matching the value arc. Desktop VID gives more width to the camera, aligns
  its controls at the top and keeps all four native-detector labels readable.
- MIX double-click and double-tap reset faders to their initial 85% position,
  or 50% for bipolar/pan mappings. SNP transition sliders use surface styling
  in both Free and Sync, retaining keyboard control and existing timing.
- VID capture-pose and delete-last labels wrap onto two lines inside G1/G2/G3,
  including PT-BR, without enlarging the cards.
- Phone pinch recognition accepts nearby fingertips and a gentler index bend
  with a positive palm-facing pose and three partly extended supporting fingers.
  Contact tolerance scales with the visible palm; clutch motion and release
  behavior remain unchanged. Pose-drop tolerance only preserves an engaged
  clutch, so one valid frame followed by rejected poses cannot start it.
- Desktop AUD/VID use readable controls and proportional camera framing instead
  of stretching phone-sized fields and pose buttons through tall panels. MIX
  gives knobs and faders equal full-height panels with responsive knob sizes.
  Fader thumbs remain aligned with their fill after hidden-tab initialization,
  resizing and STAGE changes.
- AUD replaces the retired Follow panel and Decisions counters with twelve
  readable detector cards beside the signal workspace. Audio capture lifecycle
  guards release stale values on stop, suspended input, or capture loss.
- Pinch Clutch reanchors after a brief release so a quick re-pinch does not
  jump to an old hand position or drift while stationary during release debounce.
- The snapshots page shipped three controls bound to nothing: Clear Slots, the
  transition-time slider and the morph-mode toggle. The transition always ran
  at 1.0 s and the vector morph pad — finished, drawing and blending four
  states — was unreachable because nothing ever revealed its section.
- The XY 2 puck no longer sticks in a corner. Free flight treated it as
  stopped below 0.01 while each wall branch used 0.1, so a corner, which fires
  the x and y branches in the same frame, killed both velocities at once. All
  six checks now share one threshold.

- Local 1.0.0 Browser release candidate; public release and hardware acceptance
  are separate steps. Native Track remains experimental and owner-deferred.
- Phone MAP now binds controls without leaving the live surface, with a
  hierarchical Song/Main/Track/Return/Device/Parameter picker, per-axis XY
  selection, presets, inline ranges and curves, and fixed Trigger Note.
- Audio analysis has a live 2.5-second signal/descriptor timeline and grouped
  flat-arc controls; retired tonal settings are not offered in the active UI.
- Target Scale supports Auto, Linear, and Geometric conversion. Auto keeps
  mixer/tempo conservative and gives wide positive frequency/cutoff parameters
  musically useful travel; explicit overrides are preserved when valid.
- A single-flight continuous-target actuator serializes Live SDK writes and
  dezippers timed sensor frames without blocking newer destinations.

### Improved

- Every public mapping source uses finite normalized 0..1 values; descriptor Hz readouts are display-only.
- Mapping feedback applies the exact inverse of the selected target scale, so
  pickup/reconciliation and the moving curve dot agree with Live.
- VID now exposes only intentional performance inputs: direct X/Y/Z, four
  opt-in detectors, Victory rotation, Pinch Clutch X/Y/Z, and three numbered
  learned-pose slots. Palm/face/finger/colour detail remains diagnostic.
- The operator landing sheet now covers all six tabs plus MAP, includes the
  live AUD graph and analysis dials, and reconciles its control inventory with
  the shipping phone/panel behavior.

### Fixed

- All active mapping families clamp and quantize at the real Live boundary.
- Learned-pose templates keep the real numbered wire IDs (`gesture.1..3`)
  instead of creating dead slug-based admin entries that the phone never emits.
- Hand loss, camera stop, and the absent-hand cadence use the same complete
  vision loss contract, including clutch and learned-pose channels; Safe loss
  remains the owner of continuous target release.
- Live track/device/parameter names are inserted into the panel mapping picker
  as text, closing an HTML-injection path from user-controlled Live names.
- Mapping picker expansion keys include track kind, preventing Track 1 and
  Return 1 from opening or conflicting as the same branch.
- Camera startup/retry, pose-drop tolerance, clutch gating, pointer pressure,
  transport icon synchronization, mobile microphone release, and narrow VID
  layout regressions are corrected.
- The Audio Sender is an actual Max Audio Effect with visible controls and
  transparent stereo pass-through. The MIDI bridge preserves raw note bytes;
  the Sender rejects out-of-range estimates and waits 70 ms for pitch stability.
  Two stable-F3 note-on/note-off pairs were confirmed in Live without F#3/A-1
  transients.

### Security and release hygiene

- Diagnostic copy reports omit page query strings/fragments. Request and
  forwarded page-URL logs redact credential values even when parameter names
  are percent-encoded.
- The Max Receiver's UDP input is documented accurately as unauthenticated
  and network-listening. Windows firewall instructions and an OS-specific
  network-isolation acceptance gate replace the incorrect loopback-only claim.
- Tester kits include all six PT-BR operator guides and stop on missing
  required documentation, checksum inputs, or broken relative documentation links.
- CI and draft-release workflows now default to read-only repository access,
  grant write access only to the draft-release job, and pin every third-party
  Action to an immutable commit. Playwright system dependencies are installed
  only on Linux while Windows and macOS install the browser alone.
- Every actual server start now rotates controller and admin credentials, so a
  stopped session's QR URL, cookie, or still-open page cannot retain write
  access when Live reuses the same extension module.
- Command authorization now covers every registered command explicitly;
  read-only locale discovery is available to viewers as intended instead of
  falling through to the admin-only configuration default.
- Shared surface values and per-client history now enforce the existing
  2,048-signal bound, evicting the oldest signal instead of allowing a faulty
  authenticated controller to grow server memory without limit. History keys
  also treat JavaScript prototype names as data instead of executable object
  structure.
- Plain HTTP is loopback-only; LAN phone traffic requires HTTPS/WSS. Server
  URLs consistently separate the local admin surface from the LAN controller.
- WebSocket payloads/connections are bounded and reaped with heartbeat checks;
  browser log request bodies are size/time limited.
- Production builds fail on static-copy errors, remove stale source maps, and
  reject stale `.ablx` contents instead of silently packaging old output.
- Release metadata, operator sheet, tester guide, social card, and production
  package are aligned on `1.0.0`. The older local-only `v0.7.0` marker remains
  untouched and is not part of this release.

## [0.7.0] — 2026-08-27

### Added

- MIX 8 knobs + 8 faders, flat arcs and keyboard control, preserving IDs 1–6.
- Browser audio-input selection, remembered locally, explicit device failure
  and unplug feedback without silent microphone fallback.
- Preset saves/deletes serialized with mapping changes; staged writes preserve
  the previous file on I/O failure. Deletion reports actual storage errors.
- Removed retired YIN/chroma/BPM work; amplitude attacks remain
  available for unpitched onsets. Session recovery messages use EN/PT-BR.
- Musical labels use quarter-note beats for stored snapshot/burst durations;
  AUD uses whole-note fractions to1/128 with straight/triplet/dotted choices.

- Departure Mono is bundled and served offline as the interface typeface.
- An operator-sheet visual identity now covers the rebuilt project page and
  social card, with one amber accent, a carbon palette and zero-radius controls.
- The phone, panel and admin surfaces now share that visual system.
- Pinch Clutch adds three always-live X/Y/Z axes that hold their values between
  pinches and continue from the last position.
- `dev/THEME_CONTRACT.md` is the binding visual contract, indexed from the
  documentation README and protected by a regression test.

### Improved

- Finger extension is measured from each fingertip to its own MCP, while thumb
  state follows opposition instead of treating the thumb like another finger.
- Each learned gesture derives a widen-only tolerance from its own three takes.
- Static-pose recognition combines 42 normalized landmark coordinates with
  five articulation values in a 47-dimension hybrid descriptor.
- The phone Vision readout deck was rebuilt for continuous controls, detector
  state, learned poses and ambient colour without clipped values.
- The social-card generator reads the release from `package.json` and keeps its
  build-only Departure Mono source outside the distributable.

### Fixed

- Pinch Clutch no longer re-engages by itself after the tracked hand is lost.
- The clutch readout no longer freezes at `HELD`, and the AMBIENT card now
  renders its numeric values and colour swatch.
- Panel clutch tiles now receive live paint, while mapping chips and the knob
  block no longer override the theme with inline styling.

### Release hygiene

- Removed unreachable CSS and JavaScript from the panel and phone surfaces.
- Corrected false claims in the privacy policy, README, install guide,
  customization guide and user guide.
- Removed an orphaned screenshot script that exposed a local filesystem path.
- The distributable is `Ableton-RC-Surface-0.7.0.ablx`.
