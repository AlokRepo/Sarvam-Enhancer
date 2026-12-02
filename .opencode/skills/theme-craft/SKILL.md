---
name: Theme Craft
description: Design, add, or rework an Indus Enhancer theme with a deliberate mood — cozy, frosty, rainy, forest, paper, neon, or any other vibe — and ship it so the palette survives the repo's contrast suite. Use whenever the user asks for a new theme, a seasonal or special theme, a palette change, or atmosphere ("make it cozier", "warmer", "calmer", "more magical"), and for CSS ambience such as snow, aurora, grain, glow, frost, rain, or embers.
---

# Theme Craft

This extension re-skins Sarvam Indus by overriding design tokens. A theme is not a
stylesheet: it is 24 authored colours that `vars()` expands into roughly 70 CSS
variables, fits for contrast, and emits into `src/themes.generated.css` at build
time. Atmosphere is a separate, optional layer in `src/theme.css`.

Read this file before editing. Then load the reference that matches the job:

| File | Read it when |
|---|---|
| `references/palette-recipes.md` | Choosing colours. Seven worked palettes, each audited. |
| `references/atmosphere.md` | Adding a visual signature (snow, aurora, grain, glow, rain). |
| `references/verification.md` | Running checks, or a check failed and you need the failure modes. |

## What a theme is made of

`src/themes.js` holds the catalogue.

```js
{
  id: 'cozy-ember', name: 'Cozy Ember', kind: 'dark',   // kind: light | dark | system
  ui:   { bg, surface, card, text, muted, subtle, border,
          accent, accentText, danger, success, warning },   // 12
  code: { bg, card, border, fg, kw, num, str, com, ent }    // 9
}
```

`CODE_EXTRA[id] = { var, add, del }` adds the three roles that the first six code
colours would otherwise collapse. Those three are not optional in practice: Indus
emits nine distinct Shiki colours, and without them, JavaScript variables render as
constants and YAML keys render as strings.

What `vars()` does not fix, and therefore what you own:

- **`text` is used as authored.** It must clear 4.5:1 on `bg`, `surface` and `card`
  (aim for 7:1 on `card`). `muted` and `subtle` are nudged automatically, so author
  them near their intended hue rather than pre-darkening.
- **`accent` is only fitted against `accentText`.** A beautiful accent can still be
  invisible against the surfaces it sits on and pass every test. This repo has
  shipped that mistake once. Check it yourself with
  `node tools/theme-audit.mjs <id>` and keep it at 3:1 or better on all three
  surfaces.
- **Borders, surfaces and the relationship between them** are judgement, not maths.

## Design rules that actually matter

1. **Build a surface ladder, not three greys.** `bg`, `surface` and `card` should
   sit within roughly 6–12 lightness points of each other, with `card` clearly the
   most separated. If they are equidistant, panes stop reading as depth and the app
   looks flat. Dark themes usually put `surface` below `bg` and `card` above it;
   light themes invert that.
2. **One warm signal in a cold palette.** Winter Special keeps a lantern amber for
   variables inside an otherwise ice-blue scheme. Without it the eye has no anchor
   and the theme reads as "dark mode with a filter".
3. **Keep the accent on screen.** Declare it, then *place* it: focus rings, active
   nav items, selection, links, the composer rim. An accent that only appears in
   `::selection` does not exist. This is also the cheapest accessibility win, since
   the app's own focus ring is faint.
4. **Two hue families plus signals.** One for surfaces, one for the accent, and the
   danger/success/warning triad. A third decorative hue competes with code tokens,
   which already need nine separable colours.
5. **Desaturate large areas, saturate small ones.** Big surfaces above ~25% HSL
   saturation look like a toy; an accent below ~50% looks abandoned. The same
   number is wrong in both places.
6. **One signature move.** Snow *or* aurora *or* grain. Two effects fight, and the
   one that lands over text usually wins the fight in the wrong direction.
7. **Light themes are subtractive.** Paper texture, soft vignette, warm card —
   never additive glow or light particles. Glow on white is mud.
8. **Do not touch generated CSS.** `src/themes.generated.css` is built from
   `themes.js` and is checked for staleness. Edit the source, then run the build.

## Workflow

0. **Say the vibe in one sentence, with a place and a time.** "A low-lit cabin in
   December", not "warm dark". Then name the signature move that will make it
   recognisable in a screenshot. If you cannot name one, you have a palette, not a
   theme.
1. **Start from a recipe.** Copy the closest object out of
   `references/palette-recipes.md`, rename `id`/`name`, and adjust. Starting from
   validated colours is faster than inventing 24 and fixing them one at a time.
2. **Register it.** Append the object to `THEMES` (before the closing `]`, after
   `winter-special`). Add its three extra roles to `CODE_EXTRA`. If the theme has a
   light/dark twin that should answer `Alt`+`Shift`+`D`, add the pair to `PAIRS` in
   `src/content.js`; popup previews and swatches follow the catalogue automatically.
3. **Build and audit.**
   ```powershell
   npm run build
   node tools/theme-audit.mjs <id> --strict
   ```
   `--strict` treats duplicate code roles as errors. Fix hard issues before going
   further; near-duplicate warnings are judgement calls, but for a theme you are
   designing on purpose, separate them.
   If the accent fails the 3:1 check, move the *surface* or the accent — never the
   text — and re-run.
4. **Add atmosphere only if the theme needs it.** Read `references/atmosphere.md`.
   Prefer CSS-keyed rules on `html[data-sve-theme="<id>"]` so switching themes
   removes the effect for free. Anything that needs a runtime node (the snowfall
   overlay) must be created and torn down by `content.js` and gated on the theme.
5. **Verify.** `npm test`, then `npm run check`, then `npm run e2e`. The e2e loads
   the real directory in Chrome, which is the only check that catches a broken
   extension load.
6. **Look at it.** Open `demo/demo.html?theme=<id>` for a token-level preview, and
   if a real Indus tab is available, verify on it. If you cannot reach the live app,
   say so — a structural replica is evidence about CSS resolution, not proof about
   the real DOM.
7. **Document.** Add a row to the README theme table, a sentence about the vibe, and
   a note on any signature effect. Update the theme count if the README states one.

## Traps this repo has already paid for

- **Snow over text.** The near layer once ran `.95` opacity on near-white dots over
  a near-black surface, which is roughly 19:1 contrast noise sitting on 5:1 content.
  It was legible in a screenshot and would have been annoying within a week. Fix was
  `opacity: .5` plus `filter: blur(2px)`: bokeh is the correct depth cue *and* a soft
  dot damages a glyph less than a hard one. Any particle layer gets this treatment.
- **Blurring every layer.** The obvious way to make a soft field is `filter: blur()`
  on all three depths — and it costs frames. Two blurred, 300%-tall, full-width layers
  dropped 20 of 99 frames while scrolling a fresh document (p95 33ms). Multic-stop
  gradients diffuse for free; keep at most the one blur that sits over text, and only
  after the layer raster is one viewport tall. Frame pacing is measured with
  `requestAnimationFrame` against the same page with the effect off, never judged by
  eye.
- **The invisible accent.** Winter's ice cyan only reached selection states at
  first, so the UI read as monochrome navy. `:focus-visible` and active nav items
  are where an accent earns its keep.
- **Trusting a remembered number.** Winter was called "the weakest theme on
  contrast" in a plan; measured, it is the strongest in the catalogue at 5.10:1.
  Measure before asserting, and re-check the claim when it drives a design change.
- **A false-passing test.** The snow tests first ran in the fixture page's main
  world, where `chrome.storage` does not exist; every assertion passed while testing
  nothing. Storage-dependent behaviour is driven through the real popup page.
- **`backdrop-filter` per pane.** A long chat is many panes, and one backdrop layer
  each turns scrolling into jank. Translucent gradients give the same read.
- **Top-level `_` files.** Chrome refuses to load an unpacked extension containing
  them. The e2e catches this; do not "fix" it by renaming the helper into the root.
- **A stale generated stylesheet.** `npm test` fails if `themes.generated.css` does
  not match `themes.js`. Run `npm run build`.

## Definition of done

- [ ] Palette added to `THEMES` **and** `CODE_EXTRA`; `PAIRS` updated if it has a twin.
- [ ] `npm run build` ran, `theme-audit --strict` reports no hard issues.
- [ ] `npm test`, `npm run check`, `npm run e2e` pass.
- [ ] Accent is visible in the UI (focus ring / active nav / composer), not just declared.
- [ ] Atmosphere, if any: compositor-only, scoped to the theme, `prefers-reduced-motion`
      respected, never a high-contrast particle over text.
- [ ] README table and blurb updated.
- [ ] The extension still loads unpacked (e2e proves it).
