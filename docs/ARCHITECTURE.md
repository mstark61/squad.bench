# Squad Bench: architecture

`index.html` is about 30,000 lines. Don't read it from top to bottom. Use this map to find the part you need, then read only that.

## Finding your way

```sh
grep -n -- "--- Module: " index.html                  # every module and its line
grep -n "Module: src/views/deskMode.js" index.html    # where one starts
grep -n "desk-thumbbar" index.html                    # a CSS class: styles, markup and handlers
```

The `src/...` paths are names inside `index.html`, not files. There is no `src` folder and no build step: edit `index.html` directly.

The file has four parts, in this order:

1. **Theme script** in `<head>`: applies the saved theme before anything is drawn.
2. **Styles**: the design system first, then a block for each screen.
3. **Page shell**: header, one `<section id="view-...">` per tab, bottom tabs, and empty containers for the modal, painting screen and notices.
4. **Modules**: the app itself.

## How modules work

```js
// --- Module: src/state/example.js ---
__modules['src/state/example.js'] = (function () {
const { store } = __modules['src/state/store.js'];
function doThing() {}
  return { doThing };
})();
```

- **Order matters.** Modules run from top to bottom, so one can only use modules above it at the top of its code.
- To use a module that comes later, look it up inside a function when it's needed: `__modules['src/views/deskMode.js'].openDeskMode()`. Several screens open each other this way.
- Nothing is shared unless it's in the `return`.
- Tests find modules by the `// --- Module: ... ---` line, so keep that exact format.

## Module map

Lower layers never depend on higher ones at the top of their code.

### Data
| Module | What it holds |
|---|---|
| `src/data/masterPaints.js` | The built-in paint catalog, paint types and brands |
| `src/data/presetRecipes.js` | Ready-made schemes |

### Calculations (no page or saved data)
| Module | What it does |
|---|---|
| `src/utils/color.js` | Hex, Lab and CIEDE2000 color matching |
| `src/utils/colorWords.js` | Reads a search such as "greyish blue" as a color |
| `src/utils/pigmentMix.js` | Predicts real paint mixes and searches for them |
| `src/utils/image.js` | Photo resizing, value filters, eyedropper |
| `src/utils/photoPalette.js` | Finds parts, tones and main colors in a photo |
| `src/utils/paletteEngine.js` | Color harmonies and palette rules |
| `src/data/paintFixes.js` | Brings saved rack and shopping copies up to date when the catalog had a paint wrong |
| `src/utils/paintKey.js` | Decides when two paints are the same paint: brand and name, plus the range for names the catalog uses twice |
| `src/utils/paintTimes.js` | Model sizes, and logged time per model |

### Saving and syncing
| Module | What it does |
|---|---|
| `src/sync/engine.js` | Smart Merge: timestamps, deletions, combining devices |
| `src/db/storage.js` | Saves and loads, upgrades old data, restore points, linked file |

### State and rules
| Module | What it does |
|---|---|
| `src/state/stepProfile.js` | Records how long steps take |
| `src/state/deskMemory.js` | The painting screen's memory on this device: step per task, recently used paints |
| `src/state/goals.js` | Goal progress and forecasts |
| `src/state/store.js` | **The center of the app:** the `store`, plus `esc`, `notice`, undo, `showModal` and icons |
| `src/state/timer.js` | The live session timer |
| `src/state/taskSteps.js` | Steps written while painting (a task's own recipe), and saving a task's step order as a recipe |
| `src/state/shadeRules.js` | Color families, and the Recipe Wizard's shade and highlight rules |
| `src/state/recipeTools.js` | Matches recipes to paints the painter owns |

### Screens
| Module | What it does |
|---|---|
| `src/views/photoViewport.js` | Shared zoom, pan and tap for photos |
| `src/views/photoRecipe.js` | Recipe from a photo |
| `src/views/schemeTools.js` | Scheme Planner and Blend Ladder |
| `src/views/mixFinder.js` | Mix Finder |
| `src/views/sessionPrep.js` | Pull These Paints checklist |
| `src/views/timeSplit.js` | Splitting a finished task session's time across parts |
| `src/views/deskMode.js` | The painting screen |
| `src/state/runs.js` | Runs: one step or paint on every model that needs it, and what to do next |
| `src/views/sessionStart.js` | Session tab: pick a color or task and start its run |
| `src/views/rackAudit.js` | Rack Audit |
| `src/views/rackMap.js` | Rack Map and duplicate finder |
| `src/views/paintsView.js` | Paints tab: rack, shopping list, catalog, paint CSV |
| `src/utils/recipeShare.js` | Share links, QR codes, the recipe sheet (print, image, PDF), the task record file, opening shared links |
| `src/utils/recipeParser.js` | Turns pasted text into a recipe |
| `src/views/paletteTools.js` | Palette from Photo and Palette Generator |
| `src/views/recipeWizard.js` | Recipes > Wizard: pick parts and base colors |
| `src/views/recipesView.js` | Recipes tab |
| `src/views/bulkJobs.js` | Paste / write list of tasks, and task CSV |
| `src/views/benchCards.js` | The Continue painting and goal cards that slide by on Tasks |
| `src/views/catalogView.js` | Tasks tab, the task panel and Photo Studio |
| `src/views/achievementsView.js` | Achievements |
| `src/views/statsView.js` | Stats |
| `src/views/welcomeTour.js` | Welcome sheet and tour |
| `src/views/readMe.js` | Shows `FEATURES.md` in the app |
| `src/views/goalsView.js` | Goals |
| `src/views/paintTimesView.js` | Tools > Time per model: the graph |
| `src/views/toolsView.js` | Tools tab |
| `src/app.js` | Startup, tab switching, keyboard shortcuts, backup and sync screens |

`catalog` is the old name for the Tasks tab (some code still says `home`), `job` for a task, and `desk` for the painting screen. Saved data uses these names, so don't rename them there.

## How data flows

1. A tap changes `store.state`.
2. `await store.persist()` stamps what changed for Smart Merge and saves it.
3. `store.notify()` redraws the active tab, and the painting screen if it's open.

Every `persist()` is compared with the one before it and kept for **Undo** (the last three). Call `store.nameUndo(label)` first if the automatic label would be vague, `persist({ undo: false })` for a background save, and `persist({ undo: 'reset' })` after a merge.

**A redraw replaces the HTML.** Anything half-typed, focused or scrolled is lost unless the screen puts it back. Don't call `notify()` while someone is typing, and attach event handlers again after each redraw.

Saved data (`store.state`) goes to IndexedDB, or to localStorage if that fails. Smaller choices for one device, such as theme and sort order, have their own `squadbench_...` localStorage keys and never sync.

## Common changes

**Add a field to a task, paint or recipe.** Give it a default and a type in `migrateStateToV2` (`src/db/storage.js`), or old saves and imports will be missing it. If it's a list or set inside a task, also add it to `COLLECTIONS` in `src/sync/engine.js`. Otherwise two devices will overwrite each other's items. Test loading data saved without the field.

**Add a whole new kind of saved thing.** As above, and also add it to `createSeedState` and `createBlankState`.

**Add a tool.** Write a module in `src/views/`, then list it in `src/views/toolsView.js`.

**Add a tab.** Add a `<section>`, buttons in both navigation bars, an entry in `VIEW_TITLES` and the list in `switchTab`, and a case in `renderActiveView`. Ask Matthew first: the bottom bar is full.

**Change icons, the manifest or `sw.js`.** Raise the number in `CACHE` in `sw.js`, or devices keep the old files. A change to `index.html` alone doesn't need it.

**Add a feature people will notice.** Describe it in `FEATURES.md`, which the app shows under Tools › Read me.

## Other files

| File | Purpose |
|---|---|
| `sw.js` | Offline copy. Tries the network first, then the saved copy after 3 seconds |
| `wrangler.jsonc`, `.assetsignore` | Cloudflare hosting, and what not to publish |
| `tests/` | `*.test.mjs` run in Node, `*-e2e.test.mjs` in a browser |
| `docs/clean_up.md` | What has been removed, and how to get it back |

If you add, rename, move or remove a module, update the map. `tests/architecture.test.mjs` fails until you do.
