# Pulse

A private, offline habit tracker that runs from your iPhone's Home Screen.
Plain HTML, CSS and JavaScript: no accounts, no server, nothing to build.

## Put it online (first time only)

You need a free account at https://github.com and the free GitHub Desktop app
from https://desktop.github.com. Git itself is already on this Mac.

A free account needs the project to be **public** for this to work. People can
see the app's code, including the starter habit names. They can't see what you
log, because that never leaves your phone.

### 1. Upload the project

1. On github.com, open your profile picture > **Settings** > **Emails** and turn
   on **Keep my email addresses private**. This keeps your address out of the
   public project.
2. Open GitHub Desktop and sign in when asked. If it offers a choice of email,
   pick the one ending in `users.noreply.github.com`.
3. Choose **File > Add Local Repository**, pick the `pulse` folder inside your
   home folder, then click **Add Repository**.
4. At the bottom left, type `First version` in the Summary box and click
   **Commit to main**. A commit is a saved snapshot of the project.
5. Click **Publish repository**. Keep the name `pulse`, **untick "Keep this code
   private"**, and click **Publish Repository**.

### 2. Turn on GitHub Pages (the free hosting)

1. In GitHub Desktop choose **Repository > View on GitHub**.
2. On that web page, open **Settings**, then **Pages** in the left menu.
3. Under Build and deployment, set Source to **Deploy from a branch**.
4. Under Branch, pick **main** and **/ (root)**, then click **Save**.
5. Wait a few minutes and refresh. Your address appears at the top:
   `https://YOUR-USERNAME.github.io/pulse/`

### 3. Install it on your iPhone

1. Open that address in **Safari**.
   A guide appears with these same steps.
2. Tap the **•••** button next to the address bar, then **Share**.
3. Scroll down and tap **Add to Home Screen**. If it's missing, tap **Edit
   Actions** at the bottom and add it.
4. Keep **Open as Web App** switched on and tap **Add**.
5. Open Pulse from the new icon, and always use the icon from then on. Safari
   and the Home Screen app keep separate data.

To check offline use: open the app once, turn on Flight Mode, close the app
fully, and open it again.

## Ship an update later

1. In `sw.js`, raise `VERSION` (for example `1.0.0` to `1.0.1`). Phones only
   notice an update when this changes. New files must also be added to `FILES`
   in `sw.js`.
2. In GitHub Desktop, type a summary, click **Commit to main**, then **Push
   origin**.
3. Wait a few minutes, then open Pulse on the phone. Tap **Update available, tap
   to reload** when it appears. If it doesn't, close the app fully and reopen it.
4. Check **Settings** in the app: the version at the bottom should match `sw.js`.

Updates replace the app's files only. Your habits and history are kept.

## Finding your way around

- **Log:** tap a habit on Today. For minutes, pick an amount. Hold a count habit
  to type a number.
- **Training:** tap **Upper** or **Lower** on its card. Both count towards the
  weekly goal. Tap the other one to switch, or the same one to undo. Change the
  types, or add them to another tick habit, under Edit > Session types.
- **See a habit's progress:** tap it in Habits or Overview. From Today, hold a
  tick habit, or tap **View progress** in the number pad.
- **Fix a past day:** open the habit and tap the day in its calendar. Swipe the
  calendar to change month.
- **Temporary schedule:** open the habit, tap **Add change** and set an end date.
  The usual schedule returns by itself the next day.
- **Export notes:** open the habit and tap **Export notes**.

## How the numbers work

- Every past day is judged by the schedule and target in force on that day.
- Today, or this week, only counts as missed once it's over.
- "Times a week" habits count weeks, not days, in a streak. Moving a habit
  between day-based and week-based schedules starts a new streak.
- If a "times a week" habit starts partway through a week, the screen shows the
  full goal, but the streak is kinder: that first week needs fewer sessions.
- Best and worst days appear once at least two weekdays have each come up twice.

## How the data is stored and how to back it up

Everything is kept on the phone in IndexedDB, a small database built into the
browser. Nothing is sent anywhere, and it isn't synced to other devices.

**Deleting the Home Screen icon deletes the data.** iOS can also clear web app
storage by itself, so keep a recent backup. Pulse asks iOS to protect its data,
and Settings shows whether iOS agreed.

### Back up

1. In Pulse, open **Settings** and tap **Back up everything**.
2. In the share sheet, tap **Save to Files** and choose a folder. iCloud Drive
   is best, because the file then survives losing the phone.

The file holds every habit, logged day, note and setting as plain text (JSON).
It isn't encrypted, so treat it as private. Today shows a reminder after 30 days
without a backup.

### Restore

1. Open **Settings** and tap **Restore from a backup**. On a new phone, the same
   button is at the bottom of the welcome screen.
2. Pick the `pulse-backup-....json` file and check the summary.
3. Tap **Replace with backup** (or **Restore backup** if Pulse is empty).

Restoring replaces everything in the app. It doesn't merge the two. An **Undo**
button stays up for 15 seconds. A damaged or wrong file is refused and changes
nothing.

## How the code is organised

| File | Job |
| --- | --- |
| `js/db.js` | The only file that touches storage |
| `js/state.js` | Logging, undo and editing habits; tells screens what changed |
| `js/utils/schedule.js` | Due days, streaks and completion rates |
| `js/utils/dates.js` | Calendar maths |
| `js/utils/backup.js` | Makes backup files and checks them before a restore |
| `js/utils/export-notes.js` | Builds the notes text file and spreadsheet |
| `js/ui/` | One file per screen |
| `js/components/` | Rings, sheets, number pad, tab bar |
| `css/tokens.css` | Every colour, size and corner radius |
| `sw.js` | Offline copy and updates |
| `test.html` | Open in a browser to run the automatic tests |

Fonts: Space Grotesk and Inter, both under the SIL Open Font Licence (see `fonts/`).
