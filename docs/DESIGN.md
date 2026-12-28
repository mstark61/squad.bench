# Squad Bench: design principles

Read this before changing how anything looks, moves or reads. The current design is the standard: protect it and extend it. Don't restyle it unless Matthew asks.

It should feel like **a well-made workshop tool: calm, fast and polished.** The painter is often holding a brush, with the screen an arm's length away.

## Part 1: The standard

These apply to any app of Matthew's.

1. **The content is the color.** Backgrounds, borders and controls stay quiet so the painter's own work stands out. One accent color, used only for the header's + button, the current item and focus.
2. **One main action per screen.** It is `.btn-primary`, a neutral filled button. Only the header's + button is filled with the accent color. Everything else is outlined, plain, or in a menu.
3. **Structure from spacing and type, not boxes.** Use hairlines and headings between rows. Don't put cards inside cards.
4. **Few taps.** The next likely step is already on screen. Prefer undo to "Are you sure?", and confirm only what can't be undone. Success shows as the change itself; `notice()` is for errors and for results nothing on screen shows.
5. **Every state is designed.** Empty, loading, long text, error and offline get the same care as the main view. An empty screen says what to do next.
6. **Nothing is cut off, overlapping or jumpy** at any size from 320px up. Numbers that change use fixed-width digits.
7. **Motion explains, briefly.** About a quarter second or less, to show where something came from. None when the device asks for reduced motion.
8. **Readable by everyone.** Text has at least 4.5:1 contrast in every theme. Focus is visible. Color never carries meaning alone: add a word or an icon.
9. **Feels at home on the device.** Bottom tabs and sheets on phones, side panels on wide screens, and clear of notches and home bars.

**Don't add:** decorative gradients, glows or glass, emoji as icons (achievements are the exception), all-caps labels, a second accent color, pop-up messages of any kind, or text explaining what the layout should make obvious.

### Wording

Plain and short, like a good label.

- "14 paints. 3 are out." Not "Nice work! Three paints need restocking." and not "Your armory lacks three paints."
- Buttons say what happens: **Start painting**, **Add paint**. Not "Submit" or "OK".
- Sentence case. No exclamation marks, jokes or lore.
- Errors say what happened and what to do next.
- Some older messages don't follow this yet. Fix them when you're already changing that screen.
- Use the words painters use (wash, basecoat, rack), and the same word for the same thing everywhere.

## Part 2: Squad Bench

### Building blocks

Everything is defined once near the top of the `<style>` block in `index.html`. Reuse it before adding anything.

- **Colors:** always the variables (`--bg-*`, `--text-*`, `--accent*`, `--ok-*`, `--info-*`, `--warn-*`, `--bad-*`), never a raw hex. There are nine themes, five dark and four light, so a fixed color will be wrong in some of them. Real paint colors are the exception.
- **Text on a paint color** uses `inkOn()`, and every swatch keeps its `--swatch-edge` outline so black and white paints still show.
- **Corners:** `--radius-sm` to `--radius-xl`. Bigger things get rounder corners.
- **Type:** Inter if installed, otherwise the system font. 15px body, 13px smallest for anything new. Weight and size show importance, not color.
- **Icons:** line icons with class `ico`. An icon on its own needs an `aria-label`.
- **Controls:** `.btn` with `.btn-primary`, `.btn-secondary`, `.btn-ghost` or `.btn-danger`, plus `.input`, `.menu-pop`, `showModal()` and `notice()`.

### Signature pieces

Keep these recognizable, and use them wherever they fit:

- **The ribbon:** one segment per step, in painting order. The current step is wider and ringed.
- **The scheme tile:** main color on the left, supporting colors stacked beside it.
- **The slab** on the painting screen: the paint itself, filling the view, with its name on it.

### Sizes

| | Most screens | Painting screen |
|---|---|---|
| Main button | 44px tall or more | 60px |
| Other buttons | 44px, or 38px in dense rows | 44px, or 60px for anything used every step |
| Paint name | 15px or more | 40px on a tablet |
| Instructions | 15px | 18px or more |

Form fields are 16px on touch screens, or iPhones zoom in.

### Layout

- Below 900px: one column, bottom tabs, sheets from the bottom.
- 900px and up: top tabs, side-by-side columns, tasks open in a panel on the right.
- An iPad held sideways is in the second group but is touch. Never rely on hover there, and check that narrow columns still fit.

### The painting screen

The most important screen. Before adding to it, ask whether the painter needs it with a brush in hand. If not, it belongs somewhere else.

## Checking a change

Follow the `verify` skill, then look at the screenshots and ask:

1. Is it obvious what to do first?
2. Would it look right beside the Tasks and painting screens?
3. Does it hold up in a light theme, with a very long name, and with nothing in it?
4. Can anything be removed?
