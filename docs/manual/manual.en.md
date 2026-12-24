# RC Surface: user manual

RC Surface puts the pads, knobs, faders, LFOs, sensors, camera and recording of your DAW on the phone screen, through the browser. There are two editions: the Ableton Live extension, free, and the LUNA add-on, paid. Where the steps change, this manual separates **In Live** and **In LUNA**.

## Install {#instalar}

### In Live {#live}

You need Ableton Live 12.4.5 Suite (Beta) or newer, on Windows or macOS, and a phone with a current browser, on the same Wi-Fi network as the computer.

1. Download the `RC-Surface-<version>.ablx` file from the [latest release](https://github.com/ntworm/rc-surface/releases/latest) page.
2. Double-click the file. The Live extension installer opens and you confirm the install.
3. Restart Live, if it was open.
4. In Live, open the **Extensions** menu and choose RC Surface. If the panel shows no QR code, click **Start**, in the footer.

![RC Surface panel in Ableton Live, with the QR code for the phone](img/painel-live.png)

Two extra pieces are optional:

- **AbletonOSC**, to use REC, TRN, Launch Clip, AUT in SYNC, Deep Sync and notes on **Next Beat** or **Bar**. Download [AbletonOSC](https://github.com/ideoforms/AbletonOSC), put the folder in Remote Scripts, inside the User Library, and choose AbletonOSC as Control Surface in the Live preferences **Link/Tempo/MIDI**, with Input and Output set to None.
- **RC-Midi-Receiver**, to play MIDI notes from the phone. Copy the `RC-Midi-Receiver.amxd` to the User Library and drag it onto the target MIDI track, one per track.

The extension is free. Anyone who wants to support the project can pay what they want.

### In LUNA {#luna}

You need LUNA 3.1.3 or newer, the phone and the computer on the same Wi-Fi network, and internet on both devices.

1. Get the key. The 30-day trial is at [gabworm.gumroad.com/l/rc-surface-luna-trial](https://gabworm.gumroad.com/l/rc-surface-luna-trial) and the paid version, US$19.90, one payment, at [gabworm.gumroad.com/l/rc-surface-luna](https://gabworm.gumroad.com/l/rc-surface-luna).
2. Download the `RC-Surface-LUNA-<version>.lunaaddon` and double-click it. LUNA installs the add-on.
3. Open a session in LUNA and open RC Surface from the Add Ons menu.
4. LUNA asks you to allow two servers: `rc-surface-hub.app-reports-worker.workers.dev`, which serves the phone page, and `app-reports.app-reports-worker.workers.dev`, which handles the licence and the update check. Allow both, or the add-on cannot reach the phone or the licence server. The path is Settings > Add Ons > SERVERS.
5. In the add-on window, paste the key in the licence field and press **Activate**. The activation needs internet.
6. Read the QR code in the window with the phone.

![LUNA add-on window, before you activate the key](img/addon-ativar.png)

In LUNA, the add-on window and the phone page are in English. In Live, the **EN** and **PT** buttons at the top of the panel change the language of the panel and the phone.

## Connect the phone {#celular}

### In Live {#celular-live}

The Live panel shows the performance QR code and, below it, the phone page address.

1. Point the phone camera at the QR code. The page opens in the default browser.
2. The first time, the browser warns that the connection is not private. This happens because the panel certificate is signed by an authority created on this computer. To continue, on Chrome for Android, tap Advanced and then Proceed to site. On Safari for iPhone, tap Show details, then visit this website and Visit.
3. Hold the phone in landscape, with both thumbs on the screen.

To stop seeing the warning, open the **Network** tab of the panel, go to **Certificate** and follow the three steps to install the **RC Surface local CA** authority on the phone.

If the page does not open, use **FIND SETUP**, in the **Network** tab: the panel shows one QR code per computer address, one at a time. Read each one until the phone connects. The address that worked is kept for that network.

![Network tab of the panel, with the address used in the QR code](img/painel-rede.png)

### In Live, as an app on the home screen {#celular-icone}

The page can open like an app, in landscape and without the browser bar. Install the certificate first, or the app may not open.

1. Connect the phone once.
2. On iPhone, tap Share and then Add to Home Screen. On Android, open the browser menu and tap Add to Home screen or Install app.

The icon keeps the address of this computer. If the address changes, read the QR code and add the page again.

### In LUNA {#celular-luna}

1. Open the RC Surface add-on in LUNA.
2. Point the phone camera at the QR code in the add-on window. The phone page opens in the browser.
3. If the camera does not read the code, open on the phone the address that appears in **LINK**.
4. Hold the phone in landscape. The add-on window shows **1 PHONE CONNECTED**.

The phone and the computer need to be on the same Wi-Fi, both with internet, because the phone page comes from the RC Surface server.

![Add-on window with one phone connected](img/addon-luna.png)

Use one controller at a time, in both editions: the phone or the computer browser, never both at once.

## First mapping {#primeiro}

To bind one phone control to a DAW parameter:

1. In the DAW, pick a parameter you can easily see, such as the volume of a track.
2. On the phone, open the MIX tab and tap **MAP**, near the BPM. The controls that can be bound get a blue outline.
3. Tap one of them, such as knob 1.
4. Tap **Bind**.
5. Open **Tracks**, choose the track and tap its volume, under **Mixer**. For a plug-in parameter, open the device inside the track. **Tempo** is under **Song / Main / Master**.
6. Tap **MAP** again to leave, then move the control. The DAW parameter follows.

In the MAP editor you also find **Refresh**, for when the tracks or the devices changed, **Unbind Target**, which removes the destination from the control, **Clear Control**, **Clear All Mappings** and the **Presets**.

![MIX tab with MAP on: the blue outline marks what can be bound](img/map.png)

![Editor for knob 1, with Bind and Trigger Note](img/bind.png)

## The phone screen {#tela}

The tabs sit at the top. Next to the BPM are the previous marker, play and the next marker, plus four buttons:

- **TRN** opens the transport.
- **MAP** binds the phone controls to the DAW parameters.
- **AUT** records motion loops on the XY pads. It shows in the PERF tab.
- **CFG** opens the settings of the control you tap. It shows in PERF and MIX.

**SYNC** locks the LFOs and the durations to the DAW tempo; tap it again to switch to **FREE**, with its own tempo. The expand icon turns on full screen.

The gear shows in PERF, VID, AUD and SNS and opens the settings of the tab: in PERF, Deep Sync; in VID, recognition and tracking loss; in AUD, the input and the analysis; in SNS, the sensor capabilities. **CALIBRATE** shows in SNS, AUD and VID, and each tab has its own calibration, which lasts until you reload the page.

| Tab | What you do |
| --- | --- |
| PERF | You play pads, LFOs and the two XY pads. |
| MIX | You move eight knobs and eight faders of the mixer. |
| SNP | You store and morph between snapshots. |
| SNS | You read the movement and the orientation of the device. |
| AUD | You analyze the microphone sound with twelve descriptors. |
| VID | You use the camera, the hand tracking and the learned poses. |
| REC | You arm, record and check takes. The screen is different in each edition. |
| PLG | LUNA only: it shows the parameters of the plug-in whose window is open. |

## Performance {#perf}

The PERF tab has twelve pads on the left, two XY pads in the middle and eight LFOs, T1 to T8, on the right.

The mode selector sits in the middle of the tab, with four buttons: A, B, C and D. The chosen mode applies to the pads and the LFOs, except the ones with a mode of their own in **CFG**.

- Mode A, momentary: the value starts at zero, rises as you drag up and returns to zero when you release. A note pad fires on touch, and an LFO stays on while you hold it.
- Mode B, hold: drag and release, and the value stays where you left it. On an LFO, a tap without dragging turns it off. To make the tap reset a pad too, choose **Reset to zero** in **Tap without drag**, in **CFG**.
- Mode C, toggle: one tap turns it on and another tap turns it off. A vertical drag remodulates the value without turning it off.
- Mode D, burst: the tap fires a one-shot envelope, with peak at 1. Drag vertically to change the peak between 0.15 and 1.

Each LFO has a wave, a mode and a timing. In **CFG**, choose **Sine**, **Triangle**, **Ramp Up**, **Ramp Dn** or **Square**. Each slot shows the short wave name and the effective mode. Drag horizontally to change the speed and vertically to change the depth.

![Settings of one control, opened by the CFG button](img/cfg.png)

The two XY pads, **XY 1** and **XY 2**, stay where you release them or keep moving, depending on the **CFG**: **Static** or **Physics**. In Physics you adjust the speed, the friction and the bounce. Each axis is mapped separately, as X and Y.

The block in the right corner is the snapshot shortcut: tap **CAP** and a slot from 1 to 4 to store the current state, and tap only the slot to go back to it. **OFF** turns off pads and LFOs, stops the AUT loops and returns the XY pads to the center. The recorded loops stay saved.

![PERF tab with pads, XY pads and LFOs](img/perf.png)

## Mixer {#mix}

The MIX tab has eight knobs, on the left, and eight faders, on the right.

- Drag vertically to set the value.
- A double tap on the fader restores the starting value: 85%, or 50% on bipolar parameters such as pan. You can change this value in **CFG**.
- A double tap on the knob returns it to 50%.
- A fader bound to a bipolar parameter fills from the center, because the middle is its rest position.

In the MIX tab you bind the volume, pan, sends, EQ and macros of the DAW.

![MIX tab with knobs and faders](img/mix.png)

## Trigger Note {#notas}

### In Live {#notas-live}

To play a MIDI note instead of moving a parameter:

1. On the phone, enter **MAP** and pick a pad, an LFO, an XY axis, a knob or a fader.
2. Tap **Trigger Note**.
3. Pick the target MIDI track.
4. If the `RC-Midi-Receiver.amxd` is not on the track, put the copy from your User Library on that MIDI track and try again. Live cannot add that device on its own.
5. Choose the **Note** and the **Octave**, set the **Velocity** and leave MAP mode.

In **Trigger**, **When** sets the moment: **Now**, **Next Beat** or **Bar**. The duration is **Short**, in bars, from 1/16 to 4, or in milliseconds, or **While Held**, which only works with **Now**. **Advanced** holds the **Trigger threshold**.

**Next Beat**, **Bar** and a duration in bars use the tempo from AbletonOSC. The first two also need Live playing. Without it, use **Now** and a duration in milliseconds.

The same editor offers two more destinations in Live: **Launch Clip**, which fires a Session clip, and **Jump to Cue**, which moves the playhead to a marker.

### In LUNA {#notas-luna}

The editor is the same, and you do not need to install anything on the track.

1. On the phone, enter **MAP** and pick a control.
2. Tap **Trigger Note**.
3. Pick the MIDI track, the note and the velocity.
4. Leave **MAP** and test at low volume. For the note to stop when you release, use a pad in mode A, with **Now** and **While Held**.

The moment, the duration and the **Trigger threshold** work as in Live. **Launch Clip** does not work in LUNA, which has no Session.

## Snapshots {#snapshots}

The SNP tab stores the state of all the performance controls at one instant and lets you mix between the snapshots.

1. Set the controls to the state you want to store.
2. Press **CAPTURE**.
3. Tap an empty slot. The slot now holds the current state.

There are eight slots, from 1 to 8, and the first four are the same as in the right corner of PERF. **Clear Slots** erases all eight right away, with no confirmation and no way back.

In **Grid (1-8)**, tapping a slot moves the controls from the current state to its state. **Transition Time** sets how long that takes: in **Free**, from 0.1 s to 5.0 s; in **Sync**, a musical length.

In **Vector XY (1-4)**, a pad with four corners shows, one for each snapshot, and you drag the point to blend the four.

The parameters bound in the DAW follow the morph during the transition.

![SNP tab with the eight snapshot slots](img/snp.png)

## Sensors {#sensores}

### SNS {#sensores-sns}

The SNS tab shows the readings of the device. Each reading can be bound to a DAW parameter with **MAP**.

The motion reading has six axes: **GX**, **GY** and **GZ** from the gyroscope, and **AX**, **AY** and **AZ** from the accelerometer. The orientation reading has three angles: **YAW**, **PITCH** and **ROLL**. The switches **Motion visible** and **Orientation visible** show and hide the panels; they do not cut the sensor transmission.

If the readings do not move, open the gear of the SNS tab, tap **Enable sensors** and accept the browser prompt.

![SNS tab with the motion and orientation readings](img/sns.png)

### AUD {#sensores-aud}

The AUD tab opens the microphone. Turn on **Audio input**; the selector starts at **Browser default** and lists the available inputs.

Twelve readings form four groups: **Attacks**, with **Transient**, **Kick** and **Snare**; **Tone**, with **Brightness**, **Centroid** and **Rolloff 95%**; **Texture**, with **Flux**, **Flatness** and **Spread**; and **Bands**, with **Low**, **Mid** and **High**.

The tab opens on **Amplitude**. Tap a group, in the graph bar, to see its knobs, such as **SENS**, **RELEASE**, **CURVE**, **SMOOTH** and **GAIN**.

To modulate by audio, enter **MAP**, pick a reading and use **Bind** on a parameter. Start with a small output range.

![AUD tab with the graph and the sound readings](img/aud.png)

### VID {#sensores-vid}

The VID tab uses the camera to follow a hand in front of the phone. Turn on **CAMERA** and accept the browser request.

To teach a pose, tap **CAPTURE POSE** and hold your hand still until it saves. Repeat until you have three examples and tap **TEST** to see the recognition. **DELETE LAST** removes the newest example, **CLR** clears them all and **+ ADD POSE** creates new poses.

The bottom strip shows the hand position (**X**, **Y** and **Z**), the palm size (**PALM**) and where it points (**FACE**). All of them can be mapped.

![VID tab with the camera and the pose bank](img/vid.png)

## Recording and transport {#gravar}

### In Live {#gravar-live}

REC and TRN depend on AbletonOSC. Without it, the buttons have no effect. To check, open **TRN** and look for **SYNCED**.

1. Stop playback and open the REC tab, on **Record**.
2. Tap **ARM** on the tracks you will record. **ARM ALL** arms them all, or disarms them if they are already armed.
3. In **START**, choose **Here**, **Use current cursor** or a marker.
4. In **END**, choose a marker, or **Until STOP** to stop by hand. With an end marker, **PASSES** records 1, 2, 3 or unlimited times.
5. In **PRE-ROLL**, choose 1, 2 or 4 bars of preparation, or OFF.
6. Tap **REC**. **STOP** ends it.

In **ARRANGEMENT**, **LOAD** shows the clips on the timeline, with **ZOOM**. In **TAKES**, with the transport stopped, marking a take as **GOOD** or **REVIEW** renames its clip in the Set.

In **CLIP**, you record into the Session: arm the tracks, choose a **SCENE** with an empty slot on all of them, set **LENGTH** and **QUANTIZE** and tap **REC**. **BACK TO ARR** returns to the Arrangement.

### In LUNA {#gravar-luna}

The REC tab in LUNA is a different screen, with names in English, and it does not need AbletonOSC. The timeline shows the session markers, with **START** and **END** at the ends of the section.

1. Stop the playback in LUNA and open **REC** on the phone.
2. In **UNTIL**, choose **→ MARKER** to record a range, or **NO END** to record until you stop. For the range, tap **START** or **END** and then the marker you want. The **+** button creates a marker at the current position.
3. Tap **ARM** on the track that will record. The **+** next to the tracks creates another one: **EMPTY**, **DUPLICATE** or **DUPLICATE + TAKES**.
4. Set the preparation: **PRE-ROLL** plays 1, 2 or 4 bars before, or none on **OFF**, and **COUNT-IN** counts before the start.
5. With **→ MARKER**, **LOOPS** repeats the range: 1, 2, 3 or unlimited.
6. Tap **REC**. The same button turns into **CANCEL** during the count and **STOP** during the recording.

**REHEARSE** plays the section without recording. **UNDO** undoes the last action that LUNA lets you undo. **PRE-ROLL**, **COUNT-IN** and **LOOPS** only change with the transport stopped. Known limit: sometimes, after a take, the loop stays on the recorded range; just set it again.

![REC tab in LUNA, with the section between START and END](img/rec.png)

On the **TAKES** page, the takes appear from the newest to the oldest. Tap one to choose it. To compare two of the same range and tracks, mark **A** and **B** and tap **COMPARE A/B**, with the transport stopped.

### Transport {#gravar-trn}

**TRN** opens **PLAY**, **STOP**, the previous and next markers, the **CLICK** and the **LOCATORS** list, with the markers and a search.

![Transport opened by the TRN button](img/trn.png)

## Movement loops {#aut}

**AUT** records the movement of one of the XY pads and repeats it in a loop.

1. In the PERF tab, turn on **AUT** in the header.
2. Press play in the DAW. To record with it stopped, hold your finger on the XY pad and choose **FREE**.
3. Tap the XY pad briefly and move it when **REC** shows.
4. The motion loops by itself when the capture ends.

The loop time is **SYNC** or **FREE**. In SYNC you pick from 1 to 5 bars; in FREE, from 1 to 30 seconds, in steps of one second. The XY settings, with Record / replace, Play loop, Stop loop and Clear loop, open with a long press on the XY.

Hold and move the XY during playback to take over the loop by hand. When you release, it goes back to the loop phase.

**AUT** repeats the XY movement, and the pads and LFOs do not enter the recording. In Live, it does not write automation into the Set. In LUNA, with the XY pad bound to a parameter and a loop recorded, hold your finger on the pad and tap **Write to LUNA** to write the loop as automation.

## Activate the licence {#ativar}

This section applies only to the LUNA edition. The Live extension is free and has no licence, key or activation.

In the add-on window, paste the key in the licence field and press **Activate**. The licence state shows above the form, with the days left of the trial or, on a paid licence, the days it is good for without internet. The **Buy RC Surface** button goes to the store and **Get a trial** to the 30-day trial.

The trial starts at the first activation and lasts 30 days. The licence costs US$19.90, a single payment. Both cover one computer.

To change computer, see [Can I change computers?](#duvidas-trocar).

## Problems {#problemas}

### The phone does not connect in Live {#problemas-conectar-live}

The phone and the computer need to be on the same Wi-Fi. Guest networks and client isolation on the router cut the connection, and the phone page does not open. In the **Network** tab of the panel, **Diagnosis** shows the certificate and the firewall without changing anything, and **FIND SETUP** tries one address at a time. If the computer has only a public IP, the panel shows the QR only after you click **USE** on the address.

### The phone does not connect in LUNA {#problemas-conectar-luna}

Open the add-on in LUNA and check the internet on both devices. The phone and the computer need to be on the same network. Reload the phone page and redo the connection through the add-on. If the add-on asks again for permission for the two servers, accept it.

### The browser warns about the certificate {#problemas-certificado}

This is the expected warning on the first Live connection, because the certificate is signed by an authority created on your computer. On Chrome for Android, tap Advanced and then Proceed to site. On Safari for iPhone, tap Show details, then visit this website and Visit. To not see the warning again, install the **RC Surface local CA** authority through the **Network** tab of the panel, in the **Certificate** section. On iOS 14.5 and older the warning has no way out, and the connection is blocked.

### The extension does not appear in Live {#problemas-extensao}

Open the **Extensions** menu of Live and look for RC Surface. If the menu does not exist, your Live is not 12.4.5 Suite (Beta) or newer. If the menu exists but the extension is not in it, check that the `RC-Surface-<version>.ablx` is in User Library > Extensions, install it again with a double-click and restart Live.

### REC or TRN does nothing in Live {#problemas-osc}

REC, TRN, Launch Clip, AUT in SYNC and Deep Sync depend on AbletonOSC. Install it in the Remote Scripts of the User Library, register it as Control Surface in **Link/Tempo/MIDI** with Input and Output set to None, and restart Live. To check, open **TRN** and look for **SYNCED**.

### The sensor gives no signal {#problemas-sensor}

Allow the movement in the browser and reopen the SNS tab. If the access needs a tap, use the gear of the SNS tab and **Enable sensors**. Then calibrate with **CALIBRATE**, with the device still in a neutral position. On a computer without motion sensors, the tab waits for the first reading and it is not a permission error. Camera and microphone ask for their own permissions.

### The note does not play in Live {#problemas-nota}

In Live, the `RC-Midi-Receiver.amxd` needs to be on the target MIDI track. Use Receiver v2 (SDK / LOCAL MAX, NO UDP) and keep only one per track. If the device is old, the extension refuses it and asks for the replacement. After choosing the track, leave **MAP** and play the control to check. **While Held** only works with the **Now** timing.

### The activation is refused {#problemas-ativacao}

Check the internet on both devices, paste the full key without extra spaces and press **Activate** again. If the error persists, send the error message to support, without the key.

## Questions {#duvidas}

### Can I change computers? {#duvidas-trocar}

In LUNA, yes. Paste the paid key on the new computer and press **Activate**: the licence moves to it, and the old one stops working within 14 days. The first three changes can be made whenever you want; after them, one every 30 days. If you need it earlier, write to gabwormtrad@gmail.com. The trial does not move between computers.

In Live there is no licence: you only install the extension on the other computer.

### How does the trial work? {#duvidas-teste}

The trial belongs to the LUNA edition: 30 days with all the features, counted from the first activation, on one computer. After that, the phone only connects again with a paid key.

### Two phones at the same time? {#duvidas-dois-celulares}

No. RC Surface supports one controller at a time. With the phone and the computer browser open at the same time, one steps on the other.

### Does it work on iPhone? {#duvidas-iphone}

Yes, with Safari 15.4 or newer on Live. On iOS 14.5 and older the phone does not accept the panel certificate, and the connection is blocked. In LUNA, the phone page comes from the internet, so the certificate warning does not appear.

### Do I need internet? {#duvidas-internet}

On Live, no. The panel and the phone only need to be on the same local network, and the data of your Set does not leave it. On LUNA, yes, on both devices: the phone page, the start of the connection and the licence go through the RC Surface servers. After that, the controls go straight from one device to the other. Hand tracking and the audio detectors run in the phone browser, offline.

### How do I undo a change? {#duvidas-desfazer}

In **MAP**, tap a control: **Unbind Target** removes the chosen target, **Clear Control** removes all its targets, and **Clear All Mappings** erases everything. None of the three can be undone in the app. What already changed in the DAW you undo in the DAW itself. Before changing the mappings, save a preset in **Presets**, in the same editor. To go back to the values of the controls, use a snapshot.

### Do the audio and camera leave the phone? {#duvidas-privacidade}

No. The picture and the sound are analyzed in the phone browser, and only the numbers and the commands leave it. In LUNA, failure reports are sent only if you allow it, in the first notice or in **Send failure reports**, in the add-on window.

### Which edition of Ableton Live do I need? {#duvidas-edicao}

Live 12 Suite, at beta version 12.4.5 or newer. That is the one that opens extensions. Live Standard, Intro and Lite do not work. For LUNA, from 3.1.3 on, there is the add-on.

## Update and uninstall {#atualizar}

### In Live {#atualizar-live}

To update, download the newest `RC-Surface-<version>.ablx` from the [latest release](https://github.com/ntworm/rc-surface/releases/latest) page. Live does not install an extension over an older one: in Settings > Extensions, open **RC Surface**, press **Uninstall**, then choose the new `.ablx` and restart Live. Uninstalling keeps your mappings, presets and projects. Reload the phone page afterwards.

To uninstall, in Live, open Extensions, then Manage Extensions, and remove the entry. To start from zero, delete the data folder of the extension in Preferences/Extensions: it keeps the mappings, the presets and the certificates.

### In LUNA {#atualizar-luna}

When a new version comes out, the add-on window shows the **Update** link, with its number. Download the new file from your [Gumroad library](https://app.gumroad.com/library) or, on the trial, from the [trial page](https://gabworm.gumroad.com/l/rc-surface-luna-trial), double-click it and let LUNA install over it. The licence stays, and you do not need to activate again. Reload the phone page afterwards.

To uninstall, remove the add-on through the Add Ons menu of LUNA. The licence stays registered on the server; if you install again, paste the key again and press **Activate**.

## Help {#ajuda}

Questions and licence problems: write to gabwormtrad@gmail.com. Include the error message from the program and the version name, but not the licence key.

The Live extension and the release notes are at [github.com/ntworm/rc-surface](https://github.com/ntworm/rc-surface). The LUNA edition is in the [store](https://gabworm.gumroad.com/l/rc-surface-luna), and the trial is on the [trial page](https://gabworm.gumroad.com/l/rc-surface-luna-trial).
