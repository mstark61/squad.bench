# Squad Bench: product principles

Read this before adding, changing or removing a feature. `FEATURES.md` says what the app does. This says why, and what to do when goals conflict.

## What it is

Squad Bench helps miniature painters decide what to paint next, know which paints they have, and remember how they painted something.

## Who it's for

Any miniature painter, including someone opening it for the first time. When a newcomer's needs conflict with Matthew's own habits or a power user's wishes, the newcomer wins.

- A new feature must make sense without reading `FEATURES.md`.
- Put advanced options behind a menu or on the Tools tab, not in the way of the main job.
- Don't assume one game, army or paint brand.

## Three promises

Never break these, even for a feature that seems worth it.

1. **It works offline.** Once opened, everything except finding updates works with no connection.
2. **Data stays on the device.** Tasks, paints, recipes and photos are never uploaded. They leave only when the painter chooses to share or save a file or link.
3. **Updates never cost a painter their data.** Anything saved in an older version still opens in the new one. Anything that overwrites or bulk-deletes saves a restore point first. If a save fails, say so.

## Never add

- Social feeds or public profiles. Sharing one recipe by link, image or file is fine.
- Features that need an AI service. Color matching, photo palettes and planning run on the device with ordinary code.

## Ask Matthew first

- **Splitting up `index.html` or adding a build step.** The app is one HTML file. You can suggest changing that, but don't do it without his agreement.
- **Accounts or cloud sync.** Possible someday, only as an option. The app must stay fully usable without an account.
- **Ads.** Possible someday. Most ad services contact other sites and track people, which breaks promise 2, so agree on how before writing any code.
- **Paid features.** Not planned.
- **Removing a feature** or changing how saved data is stored.

## Choosing between options

1. Keep all three promises.
2. Make the common job quicker: start painting, check a step off, find a paint.
3. Prefer improving a feature that exists over adding another.
4. Make it work on iPhone, iPad and laptop. If it can't work on one of them, hide it there.
