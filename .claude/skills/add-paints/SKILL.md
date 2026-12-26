---
name: add-paints
description: Add or correct paints in Squad Bench's Master Catalog, including names, SKUs, ranges and hex colors. Use when Matthew asks for a new brand, range or missing paint, or says a paint's color or number is wrong.
---

# Add or correct catalog paints

Painters shop and match colors from this data, so a wrong number sends someone to buy the wrong paint. Never guess one.

The catalog is `RAW_CATALOG` in `src/data/masterPaints.js` (inside `index.html`):

```js
['Army Painter', 'Matt Black', 'WP3001', 'Fanatic · Blacks & Greys', 'Base', '#231F20'],
// brand, name, SKU, range, type, hex
```

## 1. Agree the scope

Which brand and range, and is it new paints, corrections or both? List what the catalog has for that range now, so you add only what's missing.

## 2. Find the source

- **Names, SKUs and ranges:** the maker's own site, product list or color chart. Confirm any you're unsure of with a second source, such as a large shop.
- **Colors:** the maker's published hex if there is one. Otherwise sample the middle of the flat swatch on the maker's chart, away from edges, shine and text. Use one chart for the whole range so its colors stay consistent.
- Don't take colors from bottle photos or painted models. Don't work them out from the name.
- Keep the maker's exact spelling, including British spelling and accents.

If you can't confirm a SKU or color, leave that paint out and list it for Matthew.

## 3. Write the entries

- Brand must be in `DEFAULT_BRANDS`, spelled the same way. A new brand goes there too, and in the parser's brand prefixes in `src/utils/recipeParser.js`.
- Type must be in `PAINT_TYPES`. It decides which paints can stand in for each other: washes are `Shade`, one-coat paints are `Contrast`, airbrush ranges are `Air`.
- Hex is six digits, uppercase.
- Keep a range together, under a comment, in the maker's order.

**The same name in two ranges.** The app recognizes a paint by brand and name, plus whether it's an Air or Contrast paint (`src/utils/paintKey.js`). Two others with the same name are treated as one paint, so owning one looks like owning both. The test will stop you. Don't invent a new name or change `paintKey` to get past it: ask Matthew.

**Renaming a paint** changes how it's recognized. Painters who own it under the old name will see it as missing from the catalog. Ask first.

## 4. Check

```sh
cd tests && node --test master-catalog.test.mjs
```

It checks every entry's format, and that no name or SKU is repeated by mistake. Then:

1. Compare at least 10 entries, or all of a small batch, with the source again, SKU and color both.
2. Open Paints › Catalog, filter to the brand, and look at the swatches beside the maker's chart. A color that's clearly off is a sampling mistake.
3. Follow the `verify` skill.

## 5. Ship

Follow the `ship` skill. New paints and corrections change what painters see, so show Matthew first: how many were added or changed, the sources, a screenshot, and any you left out.
