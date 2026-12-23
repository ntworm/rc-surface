# Privacy — RC Surface for LUNA 1.0.0

## Network connections

- The hub Worker exchanges signaling messages to establish the WebRTC connection between your phone and the add-on. It stores no audio or session data.
- The add-on contacts the license Worker for activation and renewal. One key works on one computer, identified by a random ID. Updating or reinstalling the add-on on that computer keeps the license and does not ask for the key again. To move to another computer, activate the same key there. The first three moves have no waiting time, and after that it is one every 30 days. If you need it sooner, write to gabwormtrad@gmail.com.
- The reports Worker (app-reports.app-reports-worker.workers.dev) checks for a newer version. Update notices link to the Gumroad library (paid) or the trial page. The Buy, Get a trial and update links open in your default browser.

## Stored on the computer

The add-on keeps the license key and license document, the random ID of the computer, the phone address (room), the controller token and your answer about failure reports in LUNA’s preferences file on the computer. They stay there when you update or reinstall the add-on. Other add-ons installed in LUNA could read that file.

## Optional failure reports

Reporting is off by default. Choose Yes on first launch to allow automatic reports. Change the checkbox on the add-on page at any time to stop future reports.

The reports Worker receives scrubbed error text, the add-on version, license status and a failure fingerprint. Filtering may leave parts of file paths in the text. The add-on sends one report per failure kind and remembers the last 100 kinds. At most one report is sent every ten minutes, and a failed send still counts as attempted. A forgotten kind can be reported again.
