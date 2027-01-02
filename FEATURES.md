# Squad Bench: Complete Feature List

Squad Bench tracks miniature painting projects and manages a paint inventory. The whole app is one `index.html` file. It works offline, runs entirely on your device, and needs no account or server.

---

## Contents

1. [Platform, storage & install](#1-platform-storage--install)
2. [Navigation, header & shortcuts](#2-navigation-header--shortcuts)
3. [Tasks: paint tasks](#3-tasks-paint-tasks)
4. [Task Detail Studio](#4-task-detail-studio)
5. [Photos: Photo Studio, Before/After](#5-photos)
6. [Goals Timeline](#6-goals-timeline)
7. ["At the Desk" Focus Mode](#7-at-the-desk-focus-mode)
8. [Session timer & time tracking](#8-session-timer--time-tracking)
   - [The Session tab](#the-session-tab)
9. [Recipes & Mixes](#9-recipes--mixes)
10. [Recipe tools & Tools tab: From Photo, Convert, Blend Ladder, Mix Finder, Paste / write recipe](#10-recipe-tools)
11. [Recipe sharing: card, PDF, link, JSON](#11-recipe-sharing)
12. [Paint Rack, Shopping List & Master Catalog](#12-paint-rack-shopping-list--master-catalog)
13. [Rack Audit & Rack Map](#13-rack-audit--rack-map)
14. [Session Prep ("Pull Paints")](#14-session-prep-pull-paints)
15. [Stats & Momentum](#15-stats--momentum)
16. [Achievements](#16-achievements)
17. [Folders & army points goals](#17-folders--army-points-goals)
18. [Multi-device sync, Smart Merge & backups](#18-multi-device-sync-smart-merge--backups)
19. [Color science engine](#19-color-science-engine)

---

## 1. Platform, storage & install

**Single file, works offline**
- To run it, open `index.html`. There is no build step, no dependencies, no CDN and no external fonts.
- All processing, including photos, happens in the browser. Nothing is uploaded.

**Storage**
- The app stores data locally, with no server. It uses IndexedDB first, then falls back to localStorage, then to session memory only.
- The **Sync** button in the header shows the sync status. The storage mode ("Device IndexedDB", "Browser LocalStorage" or "Session Memory") is shown at the top of **Sync and backup**; the header only mentions it when the app falls back to Session Memory, where nothing is saved between visits.
- The app asks the browser for persistent storage, so the browser is less likely to delete your data.

**Automatic data migration**
- v1 files and hand-edited files are accepted. Missing fields are filled in and hex colors are normalized.
- If a paint has no type, the app works it out from the name or range (for example "wash", "gold", "speedpaint" or "xpress").
- Old single-paint recipe steps become mix components.
- Legacy task status words are mapped to the current stages (for example "wip" becomes Ready and "finished" becomes Complete).

**Installable PWA**
- Name: Squad Bench. Short name: Squad Bench. Icons are 192 px, 512 px, 512 px maskable and SVG. The install theme color is dark and any screen orientation works. Inside the app, pick colors under Tools › Theme.
- The service worker (`squadbench-shell-v23`):
  - Loads the page from the network first, with a 3-second timeout before it falls back to the cached copy.
  - Serves icons and the manifest from the cache first.
  - Never caches sync JSON or user files.
  - Shows an offline fallback page if nothing has been cached yet.
  - Deletes old caches automatically.
- When a new version is found, a "A new version of Squad Bench is ready" banner appears with a Reload button. After an update, a "Squad Bench was updated" banner appears.
- On phones and tablets (iPhone, iPad and Android) where the app isn't installed yet, **Tools › Help › Add to Home Screen** shows the steps for Safari or Chrome. It is hidden once the app is installed.
- The service worker only registers over HTTPS or localhost. Opening the file directly also works.

## 2. Navigation, header & shortcuts

**Welcome & guided tour**
- **Welcome sheet** on a first visit only: it appears when the app finds no saved data on this device, so anyone with a saved paint inventory never sees it. It shows four feature tiles (Tasks, Recipes, Paint rack, Focus mode), an offline/privacy note, a sign-off from Matthew, and three buttons:
  - **Take the 1-minute tour**
  - **Explore the sample army** (keeps the sample data: Warhammer 40K, Star Wars: Legion, Bolt Action and Trench Crusade armies and an RX-78-2 Gundam)
  - **Start with a clean slate**: clears the sample tasks, recipes, paints and achievements, keeps one "My Collection" folder and opens Paints. **Undo** reverses it.
- The sample data's achievements are recorded but not announced over the welcome.
- **5-step tour**: dims the app and spotlights one item per step: Paints → Recipes → Tasks → Session → Focus. The Session step spotlights the **Session** tab: pick a color or a task, tap play, and Focus opens with the timer running. Back / Next (or ← / →), Skip tour (or Escape), progress bar, focus kept inside the card, and the app's single-key shortcuts paused. Finishing returns to the Tasks tab. Replay it from Tools › Help.
- Automated browsers skip the welcome unless the URL has `?welcome=auto` (normal first-visit rule) or `?welcome=1` (always); `?welcome=0` never shows it.

**Main views**
- **Tasks**, **Session**, **Recipes**, **Paints** and **Tools**. On computers they run along the top; on phones (under 900 px) they are the bottom bar.
- **Undo** and **Sync** are buttons on the right of the header. Goals is a view on the Tasks screen, next to the task list.

**Header**
- One row. On phones the title is the current screen's name instead of "Squad Bench".
- A live timer pill appears while a timer runs: "HH:MM:SS · Task", with a **Session** button that opens Focus. **End** on that screen logs or discards the time.
- During a timed session the pill shows time left.
- A dot on the Sync button means there are unsynced changes, and it lights up when something needs your attention.
- Each screen adds its own buttons to the header:
  - **Tasks**: **+ New task**.
  - **Paints**: **+ Add paint** (custom paint).
  - **Recipes**: **+ New recipe** (blank recipe).
  - Each is a single button. The other ways to add are on the **Tools** tab.
- The Recipes list also has **Preset schemes** and **Recipe from photo** buttons under the search box.
- **+ New task** appears in the header only on the Tasks tab. The `N` shortcut works on every screen.

**Keyboard shortcuts**

These are ignored while you are typing in a field, except Esc.

| Key | Action |
|---|---|
| `Esc` | Close the open sheet, otherwise leave the desk |
| `/` | Focus the current tab's search box |
| `N` | New Task |
| `D` | Open Desk/Focus Mode |
| `S` (or `T`) | Open the Session tab, or return to Focus while a timed session runs. Works inside Focus too. |
| `→` / `←` (Desk Mode) | Next / previous task in a run, otherwise step |
| `C` (Desk Mode) | Mark the current step done or not done |
| `1` / `2` / `3` (Rack Audit) | Set In stock / Low / Out |
| `→` or `Space` / `←` (Rack Audit) | Skip / go back |
| `Enter` / `Esc` (recipe quick-add) | Add the first result / close the list |
| `Ctrl/Cmd+V` (Photo wizard) | Paste an image |
| `L` / `Space` (Random Palette Generator) | Lock or unlock a swatch / reroll the unlocked swatches |

**Undo**
- **Undo** in the header reverses your last change. The task panel has its own Undo button, and so does the painting screen when no timer is running. While a timer runs or is paused, that screen keeps Pause and End together, without Undo.
- The last three changes are kept, and the number beside the button says how many. They last until you close the app.
- Anything that changes saved data counts: tasks, steps, recipes, paints, goals, imports. Starting or pausing the timer on its own does not.
- Undo puts back only what that change touched, so a running timer and new achievements stay.
- A sync merge clears the history. Use a restore point to go back past one.

**Messages**
- There are no pop-up messages. An error, or a result that nothing else on screen shows (a link copied, a sync finished), appears as a line under the header or at the top of the open window.

## 3. Tasks: paint tasks

**Task status**

Status depends on whether the task has a recipe:

- **With a recipe:** the task is on one of the recipe's Parts (for example Armour, Cloak, Base) or Complete. When every step of the current Part is checked off, the task moves to the next Part that still has open steps. It never moves to Complete on its own.
- **Without a recipe:** the task is Not Ready (the default), Ready, or Complete.
- Older saves and imports are mapped: Box and Built become Not Ready; Primed and every later painting stage become Ready (a task with a recipe then shows its first unfinished Part); Complete stays Complete. Typed aliases such as "wip", "primed", "varnished", "sealed", "in box" and "finished" are still understood.

- Moving a task to Complete records today's date. Moving it out of Complete clears that date.

**Tasks**

Tasks answers "what do I paint next?" first, then lists everything.

- **Continue painting**: the task you painted most recently (or the one being timed), with its next step, a strip of every paint in its recipe (done steps are faded, the current one is large) and the step number. If you haven't painted anything yet, it shows your newest task.
- **Goal cards**: when you have unfinished goals, each gets a card after Continue painting. The cards slide by every few seconds and loop around. Swipe or tap a dot to pick one, and use the pause button to hold still. They wait while you touch or point at them, and don't move on their own if your device asks for reduced motion. **View goal** opens the goal.
  - **Start painting** starts the timer and opens the desk on that step. While a timer runs it reads **Back to the desk**.
  - **✓** marks the step done from the Tasks tab. It can be undone.
- **Tasks**: every task as a row with its color tile, name and folder. Tap a row to open the task.
  - The **color tile** shows the main colors of the task's recipe or linked paints. A dashed tile means no recipe yet.
  - Tasks are listed by when you last painted them, then newest first, with completed tasks last. **Sort**: Last painted, Folder (grouped), Recently changed or Name; your choice is remembered on this device.
- **Folders**: a strip above the task list showing each army's progress (finished tasks out of all), with a bar in its main paint color that turns green when everything is done. Tap one to see only that folder. It scrolls sideways on phones and wraps on wider screens. **Edit folders** opens the folder editor.
- **Search** covers title, notes, tags, folder, recipe names and paints. Press `/` to focus it.
- **Status tabs** with counts on computers: All, In progress (any recipe Part), Ready, Not ready, Complete, and **Missing paint** when any unfinished task needs an out-of-stock paint.
- **Filter** opens a sheet with Folder, Status, Paint stock (Any, All paints on hand, or Missing paint) and Sort. Active filters show as removable chips.
- **Select** is the tick-box button beside Search (beside the tabs on phones). Paste / write list of tasks and Task CSV are on the **Tools** tab.

**Bulk select mode**
- Tap rows to select them. On phones the actions sit in a bar above the tab bar once something is selected. "Select All (N visible)" and "Clear Visible" are available.
- Bulk actions on the selected tasks:
  - **Set Status**
  - **Attach Recipe** (or choose **No Recipe** to remove attached recipes)
  - **Move** to a folder
- Each bulk action can be undone.

**New Paint Task modal**
- Fields:
  - Name (required)
  - Folder (remembers the current filter or last-used folder), with a **Manage folders** link under it. Coming back keeps what you typed and picks a folder you just added.
  - Optional recipe (remembered for next time)
  - **Model size**: Small, Medium (the default), Large or Extra Large
  - Models (0 to 60), typed or changed with **−1**, **+1** and **+5**. A task with 0 models is left out of runs and Time per model.
  - Army points
  - Ready to Paint? (Not Ready or Ready)
  - Tags
  - Notes
- After you create a task, it opens.

**⚡ Paste / write list of tasks**

It creates one task per pasted line. A line without a model count gets one model.
- Separators: commas, tabs, `|` or `;`. Leading bullets and numbering are removed.
- What a line can contain, in any order after the name:

| You type | It becomes |
|---|---|
| `10`, `x10`, `×10`, `10 models` / `minis` / `figs` | Model count (1–9999) |
| `10x Name`, `Name x10`, `Name (10)` | Model count written inside the name |
| `90pts`, `90 points`, or a second bare number | Points |
| `#tag` (several allowed, also inside the name) | Tags |
| A stage name or alias | That line's stage, overriding the group stage |
| Anything else | A tag, so nothing you type is lost |

- Group options:
  - Stage
  - Folder, with "New folder"
  - Tags for every task
  - **Recipe for every task**: tap **Choose recipe** for a searchable list with color-dot previews; you can pick several
  - Skip names already in your tasks, which also skips duplicates within the pasted list
- Your group settings are remembered.
- A live preview shows the task count, total models, total points, how many lines were skipped, and each row (first 40 shown).
- The result can be undone.

**Tasks CSV**
- **Export** includes every task, in the same order as the task list (`squadbench_jobs_YYYY-MM-DD.csv`).
  - It includes a UTF-8 BOM so Excel reads accents correctly.
  - Cells starting with `= + - @` are guarded against formula injection.
  - On phones and tablets it opens the share sheet.
- **Blank template** download.
- Editable columns: id, Name, Status, Models, Points, Folder, Tags, Completed, Notes.
- Read-only columns, exported only: Created, Minutes Logged, Paints, Recipes, Photos, Sub-assemblies.
- **Import**:
  - Pick a file or paste rows. The delimiter (comma, semicolon or tab) is detected, and quoted fields, CRLF and BOM are handled.
  - Many header aliases are accepted (title, qty, pts, army, faction and so on).
  - Matching: a row with an id updates that task. Optionally, a row without an id is matched by name; names that appear more than once are left alone. Any other row is added as a new task.
  - Unknown folders are created. Bad values produce warnings.
  - The preview shows counts of new, updated, unchanged and skipped rows, with a field-by-field diff for each update.
  - Import never deletes tasks, and it can be undone.

## 4. Task Detail Studio

A task opens in a panel: from the right on computers, full height from the bottom on phones. The top stays put while four tabs hold the rest.

**Top of the panel**
- Cover photo (the "finished" photo if there is one, otherwise the first) or the color tile, folder, models, points, time logged, and which paints are out.
- **Status** menu (the task's Parts for a task with a recipe) and **›** to move to the next status.
- The model size can be changed on the Details tab. Tasks from a pasted list or CSV, and tasks from before sizes, count as Medium.
- The paint strip for the whole recipe.
- **Start painting** (starts the timer and opens the desk, with your Session tab alarm if one is set), **Pull paints**, **Compare photos** (with two or more photos).

**Details tab**
- Title, folder, tags, models, army points and notes. Each saves when changed. Duplicate and Delete are here too.

**Time tab**
- Live timer: Start, Pause / Resume (paused intervals are tracked and subtracted), Stop and log, Discard.
- **Add time**: pick how long you painted (quick buttons, **−** / **+** by 5 minutes, or type hours and minutes) and add a note if you like. A recipe with several parts then shows **Where did it go?**, where you tick the parts and split the time, or skip. **Back** returns to the time, and closing adds nothing.
- **Parts** on any entry sets or changes how its time is split.
- Log list, newest first, marked as timer or manual. Each entry can be deleted.

**Steps tab**
- **Linked Paints (N)** (only on a task with no recipe; with a recipe, the checklist below lists the paints): linked paints show inline as removable chips. The button opens a paint picker with search and brand filter, to link or unlink paints for the task, and a **Save as recipe** action that turns the linked paints into a new recipe.
- Attach saved recipes. Attached recipes show as removable chips.
- **Checklist**: every step from every attached recipe in one list, with swatch, technique and note. One tick per step covers the whole squad, whatever its model count. The checklist, the desk and the paint strip all share the same data.

**Sub-Assemblies & Magnetization checklist**
- For detached heads, magnetized weapons, rubble bases and similar parts.

**Photos tab**
- Each photo is labelled WIP, Finished or Reference / Box Art.
- **Take photo** uses the camera; **Upload** picks a file.
- Photos are compressed automatically to at most 1280 px at JPEG quality 0.82.
- Each thumbnail shows its pin count.

**Export record**
- Saves a data file (JSON) of the task: its details, steps ticked, time logs and notes, with the recipes and paints it uses. Photos are left out. The format is a draft.

**Delete and duplicate**
- **Delete Task** asks for confirmation, stops any timer running on that task, and can be undone.
- **Duplicate Task** creates "(Copy)". The copy keeps the paints, recipes, tags, notes and sub-assemblies, and resets progress, time and photos.

## 5. Photos

**Photo Studio Inspector**

Seven view modes:

| Mode | What it shows |
|---|---|
| Color | The original photo |
| Luminance | Grayscale |
| 3-Band Notan | Shadow, midtone and highlight silhouette |
| 5-Band Value | Deep shadow through specular, as a posterized map |
| Saturation | Heat map of vivid versus muted areas |
| Squint | Blur that simulates tabletop distance |
| Contrast | High-contrast S-curve |

- **Value & Contrast Check** (always visible):
  - Contrast score out of 100. The verdicts are Strong contrast (72 and above), Balanced range (48 and above) and Flat: push shadows & highlights (below 48).
  - Shadow, midtone and highlight percentages.
  - Dynamic range (5th to 95th percentile).
- **Shared Photo Viewport (Zoom & Pan)**: pinch-zoom and two-finger pan on touch, wheel-zoom around cursor and drag-pan on desktop, plus `−` / `+` / `Fit` buttons; eyedropper taps and recipe pins map accurately at any zoom level.
- **💧 Eyedropper Matcher**:
  - Averages a 5×5 pixel patch of the unfiltered photo.
  - Shows the closest 3 paints in your rack and the closest 3 in the Master Catalog.
  - Suggests a Shadow, Midtone and Highlight trio from your rack, with **Link all 3**.
  - **Compare brands** opens the full equivalents list.
- **📍 Recipe Pins**:
  - Numbered pins on the photo, each with a label and an optional link to a recipe part.
- **🎨 Palette from Photo** extracts a 3–6 paint color palette from the photo (see §10).
- **📷 Build Recipe from This Photo** opens the photo recipe wizard with zoom/pan and pre-analysis crop (see §10).

**Before / After slider**
- Choose any two photos. Drag, click or use the range slider to wipe between them.

## 6. Goals Timeline
Open it from the **Goals** tab on the **Tasks** screen. It is a month-by-month roadmap of your painting goals, with a pace forecast for each one.
**Goal types** (tap **Add goal**)
- **One task**: finish a single task ("finish this squad"). Progress follows the task's recipe steps until it is Complete.
- **Set of tasks**: finish several specific tasks.
- **Task count**: finish N tasks from the goal's start date, optionally within one folder.
- **Points**: finish N points of tasks, optionally within one folder.
- **Time**: log N hours of painting.
- **Recipe / colors**: finish N tasks that use chosen recipes or any chosen colors.
- Count, points, time and recipe goals only count work done on or after the day the goal was created.

**Dated or open-ended**
- A dated goal shows on its due date. An open-ended goal has no deadline and shows at its projected finish date.
- Filter chips switch between All, Dated and Open-ended.

**Forecast and nudge**
- The forecast uses your finished work over the last 4 weeks. Each goal shows **On track**, **Behind** or **Open-ended**, plus the projected date.
- Open-ended goals never show a warning. Goals with no recent work show "No forecast yet" instead of guessing.
- When a dated goal is behind, a banner appears. **See why** shows your recent pace and the pace needed to hit the date, and **Not now** snoozes that goal for 3 days.

**Done goals**
- A goal is marked **Done** the first time it is seen complete, and stays on the roadmap for 45 days.

**Data**
- Goals are saved with your data and sync between devices with Smart Merge (a goal's tasks, recipes and colors merge as sets). Deleting a goal never changes your tasks.

## 7. "At the Desk" Focus Mode

A full-screen view for painting one step at a time. Open it with **Start painting** on the Tasks tab or in a task, from the **Session** tab, with the **Session** button on the running-timer pill, or the `D` key. The Session tab stays highlighted while it is open.

**Opening Focus**
- If you don't open it from a specific task, it picks one: the last desk task, then the task being timed, then the one you painted most recently.
- It opens on the step you left off at, or the first unfinished step.
- The screen stays awake while Focus is open (Wake Lock, where the browser supports it) and is re-acquired when you come back to the app.

**Top bar**
- **⌄** leaves the desk; the timer keeps running.
- A live timer with a pulsing dot.
- With an alarm set it also shows the time left.
- **Pause / Resume** (or **Start** if none is running) and **End**.
- **End** opens a three-button dialog: **End & Log Time**, **End & Discard Time** or **Keep Painting**. It shows the total tracked, the steps done and how the time will be split across tasks.
- When the alarm goes off, Focus plays the alarm and asks what to do next (see §8).

**The paint**
- **Steps** is a checklist of every step for the task. Tap a step to paint it, or tick it when it's done, in any order.
- Drag a step by its handle (or focus the handle and use ↑ ↓) to put this task in your own order. The recipe isn't changed. **Save as recipe** keeps your order as a new recipe.
- A task with no recipe builds its own: **Add a step** picks a paint from your rack, and you can change its technique and part or remove it.
- **Add photo** and **Notes** are saved on the task. **Steps from photo** (tasks without a shared recipe) reads the latest photo with Recipe from Photo; paints you don't own are skipped.
- **On this step** shows the time since your last Done, or since you picked a step.
- A large block in the paint's own color, with the paint name and brand, the technique and "Step X of N".
- Below it: the task, model count and the recipe Part the step belongs to.
- Mix steps show the **Mix Formula** with each paint's parts. The step's note is shown below.
- If a step's paint is marked Out, a banner names the closest in-stock substitute from your rack.
- A cue shows the next step: **Same paint next**, or **Rinse, then** the next paint.
- If the task has no recipe, you can pick one and **Attach Recipe** right here.
- When every step is done, an "All N recipe steps done" banner offers **Mark complete**.

**This run (right on wide screens, above Steps on phones)**
- Shown while a run is active (see §8): each task in the run with its models to go. Tap one to jump to it.
- Above the paint block, "Run: X of Y models" counts the run down.
- When the run is done, a **What next?** banner offers the next runs.

**Bottom dock**
- Full width, like the app's tab bar, with a thin line along its top edge that fills as the task's steps get done.
- One button. While painting one color it reads **Next task**: it marks the step done and opens the next task in This run, in list order. Otherwise it reads **Next step**. On a step that is already done it reads **Mark not done**, and with nothing left to paint it becomes **End & Log Session**.
- Done marks the step for every model on the task. The time since your last Done comes from the timer and is split across the models.
- Marking a step done records when it happened and moves the task to its next Part when the current Part is finished. It never marks the task Complete by itself.
- **Auto-advance** is on: after Done, Focus moves to the next unfinished step.
- To go back, tap a task in This run or a step in Steps. On a done step, **Mark not done** reverses it.

**Keys**: `←` / `→` previous or next task in a run, otherwise previous or next step, `C` done or not done, `S` / `T` back to the session or the Session tab, `Esc` closes an open sheet, then leaves Focus.

## 8. Session timer & time tracking

- One timer runs at a time, and it keeps running if you reload the page. Starting a timer on another task stops the first one and logs its time.
- **Pause / Resume** pauses the timer without ending the session; paused intervals are recorded and subtracted from both the logged session and any measured step durations.
- **Stop and log** records the active session (at least 1 minute) with the note "Timed painting session". **Discard** throws it away.
- **Where did the time go?** After a task session is logged, a screen lists the task's parts. Tick what you painted and the time splits evenly; **−** and **+** move it between parts 5 minutes at a time (1 minute in sessions under 10). Parts with a step ticked in the session start ticked. **Save time** records minutes per part, and **Skip** keeps just the total. With several tasks in one session it asks about each in turn. A recipe with one part is filled in without asking, and color runs don't ask.
- Manual entries are supported.
- If the timed task is deleted, the timer clears itself.
- **Sessions**:
  - Start from the **Session** tab (see below), **Start painting** on the Tasks tab or in a task, or the `S` / `T` key opens the tab.
  - When the alarm goes off, the timer pauses and you choose what to do (see **Time's up** below). If the app was closed, the session ends when you return: only the alarm window is logged (note "Quick session (N min)", or "Open session" for an open-ended one) and a line under the header says how long was logged and how many steps were done. **End** on the Focus screen ends a session early.
  - During a timed session the header timer pill shows time left and **Session**.
- **Session countdown**:
  - Warns at 5 minutes left ("Finish this step and rinse your brush.") and plays a soft three-bell alarm at zero.
  - The countdown stores its end timestamp in `localStorage` so it survives page reloads and background throttling, firing a browser Notification if permission is already granted and always saying so on screen when you return.
- **Step times**:
  - Checklist ticks (`stepDoneAt`) record timestamps and sync across devices. Ticks from older saves are still read and synced.
  - While the session timer is running on a task, step durations are measured between consecutive completions (and from session start to the first completion), subtracting paused time.
  - **Idle-gap exclusion**: gaps longer, per model, than `max(3 × running technique median, 45 min)` and gaps crossing a timer stop/start are automatically dropped.
  - Per-model time for a step is its measured step time divided by the task's model count.
  - Samples can be edited or excluded in the Task Detail Studio log list (undoable).
### The Session tab

Opens from the **Session** tab or `S` / `T`. You pick a color or a task, and the run builds itself around it.

- **Color** (first choice): every color your unfinished tasks still need, with the parts and model count. The one you can put on the most models is first. Colors that wait on an earlier step are listed under **After an earlier step**.
- **Task**: every unfinished task, last painted first. Tap one to see its colors. Tick the tasks you want (none are ticked to begin with) and tap **Start painting**. Ticks stay while you change folder or search, and **Unselect all** clears them. A task whose steps are all done keeps its own play button. The folder strip from the Tasks tab sits above the list; tap a folder to see only its tasks. Only folders with something left to paint are shown.
- **Search** filters either list by color, part, task or technique.
- **Play** on a color starts the timer and opens Focus on every task that is ready for that color.
- **Tap the color's name** instead to choose which tasks join. A task with an earlier step of that part still open is marked (e.g. "recess shade not done") and left out unless you tick it. **Unselect all** clears every tick, and then reads **Select all** to tick them all, marked tasks included.
- The task you tapped goes first, then the biggest tasks. The task you painted more recently breaks ties.
- **Ticked tasks** are painted one at a time, in the order listed, and nothing else joins. When you finish a part, the session moves to the next ticked task and opens the same part if it uses the same recipe. If the recipe is different, nothing is chosen until you pick a part from that task. **Next task**, or a tap in **This session**, moves on whenever you like. A task stays on screen after its last step so you can mark it complete.
- While painting, checking off a step moves you to the next task in the run. **This run** lists each task and the models to go.
- **Run done** offers the same paint again, the next step on what you just painted, and the biggest run going.
- **Alarm** (optional, at the top of Session): a gentle bell after 30, 60 or your own number of minutes (1 to 480), or Off. Your choice is remembered. It doesn't change what is in a run. Once painting has started the bar shows when it rings, and picking another time counts from now. It sounds on an iPhone set to silent, and may pause music or a podcast. It can't sound while the phone is locked or another app is open, so stay on the painting screen, which keeps the display awake.
- **Time's up**: a cozy music-box alarm plays, the timer pauses, and a prompt offers **+5 min**, **+15 min**, **Keep going, no timer** or **End & log session**. If the window ended while the app was closed, only the window is logged.
- While a timer is running, **Back to painting** returns to it.

## 9. Recipes & Mixes

**Recipe structure**
- A recipe has a name, folder, tags and notes, and a list of **Parts / Areas**.
- Each part is an ordered list of steps.
- Each step has:
  - One or more paints with **parts ratios** (1–20). More than one paint makes it a mix.
  - A technique.
  - A note. Thinning goes in the note (e.g. "2 thin coats, Water 2:1"). Recipes saved before this keep their thinning: it shows at the end of the note, and is folded into the note when you next edit it.
- The swatch for a mix step is predicted by pigment mixing.

**Layout: a recipe list, and each recipe as its own screen**
- **Recipe list**:
  - Search bar with a single **Filter** button (badge = number of active filters) that opens a sheet with **Folder**. Active filters show as removable chips.
  - Recipes are **grouped by folder** (e.g. by army). Tap a group's header to fold it; groups always open while you search.
  - Each recipe shows the name, a strip of its paints in order, part and step counts, **Used by N** (tasks that use the recipe) and **N out** when a paint is out of stock.
  - Tap a recipe to open it. On computers the list stays beside the open recipe.
- **Sub-tabs** (segmented tabs, without counts): **Recipes**, **Palettes** (saved palettes, synced across devices via Smart Merge, with Open in Generator, Make Recipe, Share/QR, and Delete) and **Wizard** (see Recipe Wizard below).
- **Header buttons**:
  - **+ New recipe** creates a blank recipe and opens it. **Preset schemes** and **Recipe from photo** are also buttons under the search box. The **Tools** tab has: **Paste / write recipe** , 📷 **From a photo** (with shared zoom/pan/crop viewport — Free, 1:1, 4:5, 3:4 presets applied before ~110k-px analysis, undoable, stored with recipe thumbnail, optional "Remember crop" per task photo), 📚 **Preset schemes** (46), and ⬆ **Import scheme file**.
- Other recipe tools are on the **Tools** tab (see §10).
- **Recipe screen**, top to bottom (one layout that fits a phone, tablet or computer):
  - **‹ Recipes** goes back to the list, next to the recipe's folder.
  - **⋯ menu**: Convert to My Paints, Clone recipe, Print card, Share, and Delete recipe… (asks for confirmation first and says how many tasks use the recipe; can be undone).
  - Inline name.
  - A summary line: parts, steps and paints out. **Details** opens folder, tags and notes.
  - **Apply to a task**.
  - **Parts** (wider than 900px): Collapse all / Expand all. Each part card has a caret, its name, a dot for each step's colour (tap a dot to change that step's paint), and a ⋯ menu with Move part up / Move part down, Move to top / Move to bottom (each shown only where it applies) and Remove part. Drag a part by its grip (left of the caret) to drop it above or below another part. Collapse all first to see every part at once.
  - **Parts** (phones and narrow screens): a list of parts, each with its name, steps and colours. Drag a part by its grip to reorder (or focus the grip and use ↑ ↓). Tap a part to slide up its editor: name, colour dots, Expand all / Collapse all for the steps, steps (drag by their grips to reorder), Add a step, Remove part, and Undo.
  - At the bottom: **+ Add part** and **Copy a part from…** (copies parts from any other recipe).

**Recipe Wizard** (Recipes › Wizard)
- Builds a new recipe from two choices: which parts you're painting, and a base color for each.
- **Parts:** tap names such as Armor, Trim, Cloak or Skin in the order you'll paint them, or type your own.
- **Colors:** tap a color (Red to White, plus Flesh, Gold and Silver) and then a paint, or search every paint by name or color. Your own paints are listed first. A brand menu starts on **Any brand**; pick a brand to see only its paints, your own included, in the color lists, search and swaps. With Any brand, the brand you own most is listed first and the rest wait under **Show more**.
- **Flesh** lists every paint with "flesh" in its name, including contrast paints but not washes or dry paints: yours first, and with Any brand, other brands under **Show more**. A part named Skin opens there.
- **Search by color:** type something like "greyish blue", "dark red", "pale bone", "blue grey" or "vallejo olive" and the closest paints by their actual color are listed first, then paints with those words in their name. Yours and your brand rank a little higher, and a brand picked in the menu limits the results to it.
- The shade and highlight appear at once, from general color rules (never copied from a preset):
  - Shades are darker and duller. Highlights are lighter, leaning toward yellow for reds and oranges and toward cyan for greens, blues and purples.
  - Metals and bone colors are shaded with a wash. Black gets two highlights instead of a shade.
  - A paint you own is used when it's close, or a mix of the base with one of yours. Otherwise a paint to buy is shown, from the base paint's brand when it has one close enough.
- Tap any swatch to change it, or leave the step out.
- Each part has its own **Simple** (basecoat, shade, highlight) or **Detailed** (adds a layer) switch, on the Colors and Review screens.
- **Review:** name the recipe and pick a folder. Paints you don't own go on the shopping list unless you tick **I already own them**.
- **Save recipe** opens it in the editor. **Save and apply to a task** also asks which task.

**Quick-add bar (on each part)**
- Typeahead that searches up to 6 paints in your rack and 5 Master Catalog paints you don't own.
- Picking a catalog paint adds it to your rack as Out, which puts it on the Shopping List.
- Technique "Auto":

| Paint type | Technique chosen |
|---|---|
| Primer | Primer |
| Shade | All-Over Wash |
| Contrast | Contrast / Speedpaint |
| Dry | Drybrush |
| Air | Airbrush |
| Technical or Pigment | Weathering / Enamel |
| Anything else | Basecoat for the first step, Layer after that |

- After each add, focus returns to the input so you can keep typing.

**Step rows**
- Each step is one row: number, swatch (the blended color for a mix), the paint name (a mix reads "2 Calgar Blue + 1 Bold Titanium White"), the technique, then the note on its own line. Long names and notes wrap. An **Out** tag shows when the step uses an out-of-stock paint.
- Tap a row to edit it in place; tap again to close it. The editor has:
  - Each paint with its parts input and paint picker. A paint shows **Out of stock** only when it is out; in-stock paints show no label. ✕ removes a paint from a mix.
  - A swap button beside each paint lists similar in-stock paints from your rack, and can swap it in the recipe's other steps too.
  - **+ Mix in a paint**, **Find a mix**, and **Swap for a substitute** when a paint is out.
  - Technique, and a full-width **Note** box (note, thinning, tips).
  - ↑ Up / ↓ Down to reorder, and Delete step.

**Paint picker popover**
- Search, brand and type filters, and an "In Stock Only" toggle. Your filter choices are remembered.

**Other recipe actions**
- **Apply to Task**: attaches the recipe and adds every paint it uses to the task.
- **Preset library**:
  - Schemes are grouped into collapsible categories (Bolt Action, Gundam, Star Wars: Legion, Techniques, Trench Crusade, Warhammer 40,000, Warhammer Age of Sigmar), listed alphabetically inside each.
  - Choose a target folder and how missing paints are stocked (marked Out, or all In Stock).
  - **Load scheme** loads the preset as written.
  - **Load with my paints** converts it to your own paints.
- Recipes record where they came from. Photo recipes show the outlined photo thumbnail and the shadow/mid/highlight colors for each part. Converted recipes show "Converted from X".

## 10. Recipe tools

**Tools tab**

Most of these tools live on the **Tools** tab (a bottom-bar slot on phones, a tab on desktop). It shows cards, each with a one-line explanation, in groups:

| Group | Cards |
|---|---|
| Appearance | Theme |
| Add tasks | Paste / write list of tasks, Task CSV |
| Add recipes | Paste / write recipe, Recipe from a photo, Preset schemes, Import scheme file |
| Plan a palette | Palette from Photo, Palette Generator |
| Mix & blend | Mix Finder, Blend Ladder |
| Your rack | Rack Map, Rack Audit, Paint CSV |
| Your painting | Stats & achievements, Time per model |
| Help | Read me, Take the tour, Send feedback, Add to Home Screen (phones and tablets, until installed) |

- 🎨 **Palette from Photo**: camera, gallery, paste, or task photo through the shared zoom/pan/crop viewport; k-means++ with white balance, glare removal, and backdrop exclusion; 3–6 paints with Complementary / Split-Complementary / Analogous / Triadic harmony labels, 60-30-10 roles, L* value check, owned-first `Owned` / `Mix` / `Buy?` badges, Save Palette, Make Recipe, + Shopping List, and Open in Generator.
- 🎲 **Palette Generator**: big color bars on one screen; start from scratch, a saved palette or a recipe, or pick up to six of your paints to build around; lock colors, reroll the rest (`L` and `Space` on a keyboard), step back to earlier palettes, tap a hex code to change a color, apply Warmer / Cooler / Grimdark / Brighter / Higher Contrast variations, L* value check, owned-first matching, Save, Make Recipe, + Shopping List, and `#palette=` Link / QR sharing.
- 📖 **Read me**: this feature list (FEATURES.md) inside the app. It is fetched next to the app, falling back to the repository's copy. The last copy read is kept on the device, so it opens offline too (marked "Offline copy"). A search box narrows the sheet to the sections that match and highlights the hits, and the Contents links jump within the sheet.
- ✉️ **Send feedback**: opens your email app with a new message to feedback@mstark.app (subject "Squad Bench feedback"). If nothing opens, write to that address directly.
- 📲 **Add to Home Screen**: shown only on phones and tablets where the app isn't installed yet. Opens short steps for Safari (iOS) or Chrome (Android).
- 🧭 **Take the tour**: replays the 5-step guided tour (see Welcome & guided tour).
- 🎨 **Theme**: opens a sheet to pick the color scheme: the default Slate Amber (dark slate with amber) or a dark or light Amber, Sage, Clay or Steel scheme. It changes colors only, applies at once and is remembered on this device.
- Saving a palette from Tools jumps to Recipes › Palettes. Saving a recipe from Mix Finder or Blend Ladder jumps to it in Recipes.
- Start **Recipe from a photo** and **Paste / write recipe** from **Tools → Add recipes**. **Convert** is in a recipe's ⋯ menu and on preset schemes.


All recipe tools share an **owned-first matching engine**:
- **Owned** means In Stock, or Low if "Count Low as owned" is on. Paints marked Out / Need never count.
- **Paint types are respected**:
  - Washes only swap for washes.
  - Contrast paints only swap for contrast paints.
  - Metallics only swap for metallics.
  - Primers, technical paints, pigments and basing materials each stay within their own type.
  - Base, Layer, Air and Dry paints are treated as one opaque group.
- **Match order**:
  1. An owned paint in your chosen brand.
  2. An owned paint from another brand.
  3. A 2-paint mix of owned paints, using 1:1, 2:1, 1:2, 3:1 or 1:3. The two paints must be within 60° of the target's hue, which avoids muddy mixes.
  4. A **buy suggestion** from the Master Catalog. It appears only if it is clearly better than what you own.
- Shared controls:
  - **Recipe brand**.
  - **Close enough** slider, ΔE 2.5–15, from Strict to Loose. The default is ΔE 6.2, "Close Match".
  - **Count Low as owned** checkbox.
  - These settings are saved on this device only and are not synced.
- Status badges: Owned, Swapped, Other brand, Mix, Buy?, No match.
- Nothing is added to the Shopping List unless you tap **+ Shopping list**.

### 📷 Recipe from Photo
- **Photo sources**: camera, gallery, pasted screenshot, or any task photo.
- **Tall phone screenshots** have their app bars cropped automatically.
- **Color correction**:
  - Tap something white or grey to correct the color cast.
  - **Auto color fix** uses a grey-world estimate.
  - Both can be undone.
- **Selecting parts**:
  - Tap the middle of a painted part. The part is traced using its edges, so shading doesn't split it and the backdrop is detected and excluded.
  - Tools: New part, **Add area**, **Erase**, Undo, Change photo.
  - **Size slider** grows or shrinks the outline.
  - **Same color elsewhere** also picks up matching patches on other pieces, such as split armour plates.
- **Main colors**: 7 chips from k-means clustering, each with its share of the picture. Tap one to add it as a part. The background is excluded.
- **For each part**:
  - Name suggestions: Armor, Trim, Cloth, Skin, Metal, Gold and others.
  - **Metal** checkbox, pre-ticked when the photo shows bright hot spots.
  - Glare is ignored when reading colors.
- **Detail level**:
  - **Shadow · Midtone · Highlight** gives 3 steps.
  - **Detailed** gives 4 steps: Basecoat, Recess Shade (a wash, or a Glaze if no wash is close), Layer and Edge Highlight.
  - Metallic parts get their own step plan.
- Each step's target is the **actual color read from the photo**. Tap any step to pick a different paint.
- The same paint is not repeated on consecutive steps when the photo's tones differ.
- **Saving**:
  - Choose a folder, and optionally **apply the recipe to the photo's task**.
  - The recipe is tagged `from-photo` and stores a thumbnail of about 10–20 KB with the parts outlined.

### 🔄 Convert to My Paints / Load with My Paints
- Rewrites every step of a recipe or preset using paints you own.
- Steps are grouped by part. Each paint shows the original → its replacement, plus a % match and a status badge.
- Summary counts: owned, swapped, mixed, need a buy.
- It avoids repeating a paint on consecutive steps, picking the next-best lighter or darker paint instead. If it can't, it shows a warning.
- Tap any replacement to choose a paint yourself.
- **Save as a new copy** is the default and keeps the original. **Replace the original** is also available.
- Steps with nothing suitable keep the original paint, which is added to your rack as Out / Need.

### 🎚 Blend Ladder
- Choose a **Shadow (dark)** and a **Highlight (light)** paint, plus an optional **Middle** paint.
- ✨ Suggest a shadow / ✨ Suggest a highlight picks one of your paints about 30 L darker or lighter. ⇅ Swap ends reverses them.
- Steps: 3–7 (default 5).
- Ratios: Pure, 4:1, 3:1, 2:1, 3:2, 1:1, 2:3, 1:2, 1:3, 1:4, Pure. They are chosen for **even color spacing**, preferring simpler ratios.
- When a single paint you own matches a mixed step, it adds "or just use X".
- Save as a new recipe, or add the ladder as a part of an existing recipe.

### 🎯 Mix Finder
- **Target color sources**:
  - Color picker (the **Picker** button or the big swatch) or hex code.
  - 🎨 **Any paint** from your rack or the Master Catalog, which is handy for paints you don't own.
  - 📷 A tap on a photo.
  - 💧 The screen **EyeDropper**, on desktop Chrome or Edge.
- **Options**:
  - Up to **2–5 paints** (default 4).
  - Ratios **Simple** (up to 6 parts) or **Finer** (up to 12 parts).
  - **Brand**: limit the mix to paints from one brand (default **All brands**). If that brand can't mix anything, it says "No match from <brand>". The choice resets every time the finder opens, and the "closest single paint" line still looks across all brands.
  - Your other options and last target are remembered on this device.
- **Which paints it mixes**: only owned base, layer, air and dry paints. Washes, primers and basing materials are left out.
- **How mixing is predicted**: a spectral pigment model (**Kubelka-Munk**, using spectral.js data), so blue and yellow make green.
  - It searches about 22 candidate paints for the target.
  - Simpler mixes win when accuracy is equal.
  - Near-duplicate results are removed.
- **Results** (5 picks, shown best % match first):
  - Target and predicted mix side by side.
  - Ratio such as "3 : 1 : 1", ΔE (CIEDE2000) and % match.
  - Proportion bar and parts for each paint.
  - Tips such as "add the black last" or "mix the complement in gradually".
  - Also shows the single closest paint you own, noting when it is a near-exact match.
- 💾 **Save to recipe** creates a new recipe, or adds the mix to an existing one. With **Add to a recipe**, a **Part** dropdown lists that recipe's parts (plus **+ New part**); picking a part adds the mix as a new step at the end of it.
- 🎯 **Find a mix** on a recipe step (in the recipe editor) opens the Mix Finder aimed at that step's color. The recipe and part are preselected, and the result is added as a new step right after it. The original step is left unchanged.

### Paste / write recipe: plain-language recipe parser
- Paste notes such as `Armor: Macragge Blue -> wash Nuln Oil -> Calgar Blue -> edge highlight Fenrisian Grey`. **Try Example** loads a sample.
- **What it understands**:

| Input | How it is read |
|---|---|
| Markdown headings, `Name:` lines, or inline `Part: step -> step` | Start of a part |
| `->`, `=>`, `→`, `>`, or commas | Separators between steps |
| `2:1 A + B`, `3:2:1`, `A/B`, `50/50`, `2 parts X` | Mixes and ratios |
| Brand prefixes (Citadel, GW, Vallejo, VMC, AK, Pro Acryl, Army Painter, TTC, Gamers Grass, Scale75, P3, AMMO, Ionic, Reaper, Tamiya, Golden, Liquitex…) | Removed before matching |
| Parentheses containing thinning words or ratios | Medium |
| Other parentheses | Note |

- Technique keywords are inferred from words like wash, recess, glaze, drybrush, edge, zenithal, stipple, weathering, oil wash, base and layer.
- **Fuzzy paint matching** checks your rack first, then the Master Catalog.
- The live preview tags each paint In Rack, Master Catalog or Unmatched.
- **Saving**: create a new recipe or append to the selected one. Paints that came from the catalog are added as Out or In Stock (your choice). Unmatched names are kept in the step note.

## 11. Recipe sharing

- **📱 Share** opens a Share sheet with a preview of the **recipe sheet**: the name, folder and notes, then each part with a color strip and numbered color blocks in two columns, with the paint, brand and product number, technique, note and mix ratios. It fits one page, with the type made bigger or a little smaller to fill it; long recipes continue on more pages.
  - **🖼 Share card image** makes a PNG of the sheet (longer recipes are stacked into one tall picture). On phones and tablets it opens the share sheet; on computers it downloads.
  - **📄 Save PDF** makes the sheet as a US Letter PDF, shared or downloaded the same way.
  - **🖨 Print Card** prints the same sheet.
  - **📋 Copy Link** copies the `#recipe=` link, compressed with deflate and Base64URL. Links contain no IDs or stock information.
  - Recipes have no QR code. Send the link or the JSON file instead (palettes still have a QR code).
- **Opening a shared link**: an import preview shows each paint marked "In Rack" or "New (Out)". **Import Recipe** then adds the recipe and any missing paints.
- **⬇ Download JSON** (`.recipe.json`, format `squadbench_recipe_v2`) includes the paints the recipe uses. **⬆ Import Scheme** reads it back and matches or adds those paints.

## 12. Paint Rack, Shopping List & Master Catalog

**Stock states and paint types**
- Stock: In Stock, Low, Out / Need. Tap a stock badge anywhere to cycle through them.
- Types:
  - Base / Opaque
  - Layer
  - Shade / Wash
  - Contrast / Speedpaint
  - Metallic
  - Dry
  - Technical / Effects
  - Pigment
  - Primer
  - Air
  - Basing Material

**Header buttons**
- **+ Add paint** adds a custom paint. Paint CSV (import and export), Rack Map and Rack Audit are on the Tools tab.

**Sub-views**
- Tabs: **Rack**, **Shopping** and **Catalog**. Rack and Shopping show counts.

**My Paint Rack**
- Search by name, SKU, set, finish or hex.
- **Stock**, **Finish** and **Brand** filters with counts sit beside the list on computers, and behind a **Filter** button on phones. Active filters show as removable chips.
- **Sort** by Brand, Name, Color or Stock; your choice is remembered on this device.
- The "Showing X of Y" line appears only when a search or filter is active.
- Each row shows swatch, name, brand, finish, SKU and range, with a **⋯** menu that shows the hex and has Find substitutes, Edit and Delete. Tapping the stock badge still cycles stock.

**🛒 Shopping List (built automatically)**
- What goes on it: Out paints, Low paints, and wishlist extras added from the catalog.
- A paint that a recipe added as Out leaves the list and the rack by itself once nothing uses it (no recipe, task or saved palette), for example after a substitute, **Replace the original** or deleting the recipe. Paints you added or marked Out yourself stay.
- For each paint it shows **"Needed by N tasks: …"**, the active tasks that need it. A note counts the urgent paints.
- The list is grouped by brand.
- Buttons:
  - **Bought** sets the paint back to In Stock.
  - On a wishlist paint, **Bought** adds it to your rack.
  - **Substitute** (rack paints) checks whether you already own an equivalent.
  - ✕ takes any paint off the list. A rack paint stays in your rack with the same stock, a wishlist paint is just removed, and recipes don't change. It's listed again if its stock changes and it runs low or out again. **Undo** brings it back.
- **Copy list** copies a store checklist. If the clipboard isn't available, it downloads a `.txt` file instead.

**📚 Master Catalog (4,923 entries)**
- Search, plus brand and finish filters.
- Golden covers SoFlat, Heavy Body, Fluid, OPEN and High Flow. A color name can be in several of them, so each Golden card names its line. Scale75 and Kimera Kolors cards do the same.
- Reaper covers Master Series Core Colors, Bones and Pathfinder. Reaper, Scale75 and Kimera Kolors swatch colors come from community lists and are approximate. Some Kimera Kolors are sold only in sets and have no product number.
- Includes basing materials: AK Interactive texture pastes, effects, water, tufts, flock, rocks, foliage and diorama supplies, Pro Acryl basing textures and weathering pigments, Army Painter tufts, and Gamers Grass tufts, flowers and shrubs. Their swatch colors are estimates. Texture pastes, tufts and dry pigments are never suggested as a match for a paint.
- Card buttons:
  - **+ Rack** adds the paint as In Stock. The card then shows "✓ In Rack".
  - **+ Shop** adds it to the wishlist.
  - **⇄ Sub** opens the equivalents finder.
- Shows 90 cards at first. **Show all** then loads 150 at a time as you scroll.
- Cards update in place, so adding a paint doesn't make the page jump.

**⇄ Color Equivalents finder (CIEDE2000)**
- The **5 closest substitutes in your rack**, preferring the same finish.
- **⇄ Use this** on a rack suggestion lists the recipes that use the paint. It only shows when a recipe uses it. Tick the ones to change, or **Select all**. Tasks using those recipes follow, and **Undo** restores them.
- The **8 closest Master Catalog paints from other brands**, with + Rack and + Shop buttons.
- **Brand** limits both lists to one brand. Picking the paint's own brand shows its other colors from that brand.
- **Color distance** slider: move it left to show only closer matches, from any distance up to 98% or better.
- Opens from a rack paint's ⋯ menu, catalog cards, the Shopping List, a recipe step with an Out paint, and the Photo Studio.

**Add / Edit Paint**
- **Fill in from the catalog** (when adding) searches the Master Catalog as you type and fills in the fields.
- Fields: brand, name, SKU, range or set, finish, stock, and a color picker linked to a hex field.

**Paints CSV / TSV**
- Export uses the columns Brand, Paint Name, Product Number, Set Name, Paint Type, Hex Code and Stock.
- Import:
  - Accepts a file or pasted spreadsheet rows, and detects the delimiter.
  - Guesses which column is which, and you can change the mapping.
  - Recognizes stock words.
  - Infers the paint type when it is missing.
  - A sample CSV is available to download.

## 13. Rack Audit & Rack Map

**✅ Rack Audit**
- Go through your paints card by card and mark each one.
- **Scope**: All paints, One brand, One finish, or Only Low & Out.
- **Order**: Brand and name, or By color (by hue, light to dark).
- **Marking a card**:
  - Buttons: **In stock / Low / Out**.
  - Keys: 1 / 2 / 3.
  - **Swipe** right for In stock, left for Out, up for Low.
- You can go Back, Skip, or Finish now.
- **Resume**: progress is saved on this device, so you can stop and continue later.
- **Summary**: how many paints were checked and changed, how many were added to the Shopping List, and a list of changes. **Undo all changes** reverts everything.

**🎨 Rack Map**
- Choose a finish group: All, Opaque, Shade, Contrast, Metallic or Pigment. Out paints are excluded.
- **Coverage**:
  - A grid of 3 lightness rows (Light, Mid, Dark) × 13 columns (12 hues from Red to Magenta, plus Neutral), 39 cells in all.
  - Each cell shows up to 6 paint dots.
  - Tap a filled cell to list its paints.
  - Tap an **empty gap** to see up to 5 catalog paints that would fill it, each with **+ Shop**.
- **Near-Duplicates**:
  - Finds pairs of paints in the same finish group that look almost the same.
  - A ΔE threshold slider runs from 2 to 8 (default 4). Pairs are sorted closest first, up to 150.

## 14. Session Prep ("Pull Paints")

- Opens from task details (Pull paints). Your ticks are kept until you reset them.
- A checklist of every bottle needed for **Remaining Steps** or **All Task Paints**, including each component of mixed steps.
- Each bottle shows which parts and techniques use it.
- Group by **Brand** or **Finish**.
- Tick bottles as you put them on the desk. The counter reads "On Desk: X / Y", and Reset Pulled clears the ticks.
- A stock summary shows N Out, N Low, or ✓ All In Stock.
- For Low or Out paints:
  - It finds the closest in-stock substitute.
  - **Swap**, next to "In-stock swap: <name>", replaces that paint in the task and in its attached recipes. The swap can be undone.
  - If no substitute is close enough, Low paints offer **Add to shopping list**; Out paints show "On shopping list".

## 15. Stats & Momentum

**Tools › Time per model**

- A graph for each model size, one dot for each Complete task with logged time (its total time divided by its models), oldest to newest. Each size has its own scale, starting at zero. Tap a dot for the task, or open **Show as list**.
- A partly timed task stays off the graph and is named under it: one where a step was checked off with no timer running or in the 12 hours before. Time added by hand counts as the whole task.

**Stats screen**

Open it from **Tools › Your painting › Stats & achievements**.


- **KPI cards**:
  - Models Painted (done / total, and tasks completed).
  - Pile of Potential (all unfinished models, split into not ready yet and in progress).
  - Paint Time (total logged).
  - Points painted.
- **Achievements summary** (on the **Stats** screen; has a **View all** button): unlocked count, Hobby Score, the 6 most recent medals, and the three closest to unlocking.
- **Painting streak**:
  - The last 16 weeks (112 days), shaded by minutes painted: 0, under 30, under 60, under 120, 120 or more.
  - **Current streak** (still alive if you painted yesterday but not yet today), **best streak**, and **active days**.
- **Pipeline**: a stacked bar of models by Not Ready, Ready, In Progress and Complete.
- **Added vs. Painted** for the last 6 months, with a net change badge.
- **Backlog Clearance Forecast**: your 6-month pace and how many months until the backlog is cleared.
- **Army milestones**: progress for each folder, by models and by points goal. **Set point goals** opens the folder editor.
- **Paint rack by brand** and **By paint type**: in stock / total for each brand, with counts by type.

## 16. Achievements

- **119 achievements in 9 categories**:

| Category | Count |
|---|---|
| Minis Painted | 10 |
| Paint Tasks | 18 |
| Color & Paints | 17 |
| Recipes & Mixes | 18 |
| Paint Rack | 11 |
| Time at the Desk | 19 |
| Streaks | 8 |
| Photos | 9 |
| Armies & Points | 9 |

- **Tiers and points**:

| Tier | Points each | Achievements |
|---|---|---|
| Bronze | 10 | 41 |
| Silver | 25 | 39 |
| Gold | 50 | 26 |
| Platinum | 100 | 13 |

- The **Hobby Score** is the total of your unlocked points, out of a maximum of 3,985.
- Example achievements:
  - Fresh Paint up to Apocalypse (1 to 250 minis painted).
  - By the Book (every recipe step checked on a finished task).
  - Rainbow Warrior (6 or more colors on a finished task).
  - Full Toolkit (all 13 techniques used).
  - Snapshot Scheme, Brand Switcher and Smooth Operator (using the photo, convert and Blend Ladder tools).
  - Time Lord (100 step time samples), Twenty-Minute Hero (5 sessions of 25 min or less).
  - Sealed & Protected (varnishing a task), Juggler (2+ tasks in one day), Color Runner (one paint across 5+ tasks).
  - Close-Up Specialist (pre-analysis photo crop), Color Theorist (all 4 harmonies saved), Palette Alchemist (turning a saved palette into a recipe).
  - Full Spectrum (a paint in all 12 hue slices).
  - Year of Paint (365 active days).
  - Goal Crusher (a folder's points goal reached).
- **7 secret achievements**: Speed Demon, Display Piece, Marathon, Night Owl Session, Weekend Warrior, Grey No More, Master Juggler.
- **Unlocking**:
  - Past work counts. The first time you open this feature, everything you've already earned unlocks.
  - New unlocks are recorded without a message. See them on the Stats screen.
  - Once earned, an achievement stays earned. Unlocks sync between devices, keeping the earliest date.
- **Achievements modal**:
  - Tier chips and a progress bar.
  - **Closest to unlocking** (top 3).
  - All / Unlocked / Locked filters.
  - Progress bars on locked achievements.

## 17. Folders & army points goals

- Create, rename or delete folders, for example "40K / Blood Angels" or "Star Wars / Shatterpoint".
- Each folder can have an optional **points goal**, set in steps of 50.
- You must keep at least one folder. Tasks and recipes in a deleted folder move to the first remaining folder.
- Folders appear as filters on the Tasks and Recipes tabs, and as milestones in Stats.

## 18. Multi-device sync, Smart Merge & backups

**Smart Merge**
- Every change is timestamped, down to individual fields and list items. The most recent edit wins, field by field.
- Deletions carry over to other devices instead of coming back.
- Work done on both devices is combined: time logs, checked steps, step completion timestamps (`stepDoneAt`), measured step time samples, photos, tags and sub-assemblies.
- The same paint, folder or recipe added on two devices becomes one item, and everything that referred to it is updated.
- Older files without timestamps still merge safely.
- **Merge preview**: before anything is applied, you see what will be added, updated (with the changed fields) and removed. A restore point is saved first.

**Linked Sync File (desktop Chrome/Edge)**
- Create a new sync file or link an existing one. The link is remembered across sessions.
- **Sync now** pulls in changes, lets you review them, then writes the result back.
- **Auto-save on edit** pauses instead of overwriting when the file has changes from another device that you haven't merged yet.
- The app checks the file quietly at launch and whenever you return to it, and shows a "N changes from another device" banner.

**iPhone / iPad / Safari / Firefox**
- **Save to Files / iCloud** on phones and tablets opens the share sheet. On computers, **Save sync file** downloads the file.
- **Merge files** accepts several files at once, such as iCloud conflict copies ("… 2.json").
- Includes a how-to for syncing through iCloud Drive.
- A reminder banner appears at most every 12 hours when you have changes that haven't been synced.

**Backups**
- **Replace with a file**: a full restore from a file, with a restore point saved first.
- **Local Restore Points**:
  - The 5 most recent snapshots are kept (2 when using localStorage).
  - One is saved automatically before every merge, sync, replace or reset. **Save one now** saves one by hand.
- **Reset to Sample Data**:
  - The demo data has tasks across six 40K armies, Star Wars Legion (Clones, Empire, Rebels), Bolt Action (US, German, British), Trench Crusade, the RX-78-2 Gundam and a terrain folder: the original 4 (with the "Ultramarines Parade Armor" recipe) plus Necrons, Orks, Blood Angels, Death Guard, T'au and Tyranids, each with a preset scheme. Seven of them are finished Blood Angels units with logged time, to show Time per model for every size. There are also three example goals.
  - A snapshot is saved before the reset.

## 19. Color science engine

- **CIELAB (D65) and CIEDE2000** are used for every color match. Match labels:

| Label | ΔE |
|---|---|
| Exact Twin | 2.6 or less |
| Close Match | 6.2 or less |
| Workable Sub | 11.5 or less |
| Nearest Tint | above 11.5 |

- Similarity % = 100 − 2.35 × ΔE.
- **Closest-paint finder** options:
  - Exclude a brand, to find cross-brand equivalents.
  - Skip Out paints.
  - Penalize metallic versus non-metallic mismatches.
- **Shadow / Midtone / Highlight trio**: the shadow target is 20 L darker with a cool shift, and the highlight target is 20 L lighter with a warm shift.
- **Mixing models**:
  - A fast blend for step swatches.
  - **Kubelka-Munk** spectral mixing (38 bands, 380–750 nm) for Mix Finder and owned mixes.
- **Photo engine**:
  - White balance, by tap or grey-world.
  - Glare detection and filling.
  - Tap-to-select parts by tracing edges.
  - Backdrop detection.
  - Tone bands for shadow, midtone, light and highlight.
  - k-means++ main colors.
  - Automatic screenshot cropping.
  - Processing is capped at about 110k pixels so it stays fast on phones.
