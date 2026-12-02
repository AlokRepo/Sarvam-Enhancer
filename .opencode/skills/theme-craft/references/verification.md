# Verification

Four commands, in increasing cost. Run them in this order and stop at the first
failure.

| Command | What it proves |
|---|---|
| `npm run build` | `themes.generated.css` matches `themes.js`. |
| `node tools/theme-audit.mjs <id> [--strict]` | The design checks the suite does not make: accent visibility, role separation. |
| `npm test` | Build freshness, contrast/AA for every theme, manifest sanity. |
| `npm run check` | The three runtime scripts parse. |
| `npm run e2e` | Chrome actually loads the unpacked directory and the theme works on a real page. |

## Design audit

```powershell
node tools/theme-audit.mjs cozy-ember           # one theme, token table
node tools/theme-audit.mjs cozy-ember --strict  # duplicates become errors
node tools/theme-audit.mjs --all                # catalogue overview
```

Hard failures: any pair below 4.5:1 (or 7:1 for `fg`), code header below 4.5, or
`accent` below 3:1 on `bg`/`surface`/`card`. Warnings: duplicate or near-duplicate
code roles (Δ < 25 RGB). Shipped ports often reuse `str` as `add`, so warnings are
advisory for the catalogue and errors for a theme you are designing on purpose.

`--strict` is the right default for new work.

## The suite

```powershell
npm test
```

- `scripts/build-themes.mjs --check` — fails if the generated stylesheet is stale.
- `test/contrast.test.mjs` — loads `themes.js` in a VM, resolves every token the app
  can paint text with, and checks:
  - 18 UI pairs and 15 tatva pairs at 4.5:1
  - 9 code roles at 4.5:1 on the code background, `fg` at 7:1
  - the code header colour on the code card
  - every theme has a generated CSS block, with no `undefined`/`NaN`
  - the file on disk is byte-identical to a fresh build

The check count grows with the catalogue (currently 709); do not hardcode it in docs
or assertions.

`test/manifest.test.mjs` checks the MV3 manifest: permissions, host scope, declared
files exist, no top-level `_`-prefixed entries (Chrome rejects those).

## End to end

```powershell
npm run e2e
```

The harness starts Chrome with extension debugging enabled and:

1. loads **this directory** exactly as "Load unpacked" would, then
2. loads a second copy whose only change is `matches`, pointed at a localhost
   fixture built from captured Indus markup, and
3. drives the fixture and the extension popup over CDP.

Why the second copy: a fresh profile gets challenged by Cloudflare and has no Indus
session, so the public origin cannot be used. The fixture proves CSS resolution and
content-script behaviour; it does not prove anything about Sarvam's live DOM.

Two limitations worth knowing before you trust a green run:

- `ROOT` and the Chrome path are absolute in `tools/e2e.mjs`. Copy the repo and the
  harness needs those updated.
- The fixture page's main world has no `chrome.storage`. Storage-dependent checks
  must run against the **popup page** (`chrome-extension://<id>/src/popup.html`).
  An earlier snow test ran in the fixture world and passed while testing nothing.

## Visual check

```powershell
# token-level preview, no extension load needed
start demo/demo.html?theme=<id>
```

For the real thing, load the unpacked extension, open Indus, choose the theme, and
look at: the sidebar labels, a long code block, the composer, the focused element,
and the theme picker itself. Those five places cover every mistake the automated
checks cannot see.

If a browser automation tool is available, capture a screenshot and inspect it — a
theme can pass every ratio and still be ugly, and the inverse is also true.

## Failure modes

| Symptom | Cause | Fix |
|---|---|---|
| `themes.generated.css is stale` | edited `themes.js` without building | `npm run build` |
| A contrast pair fails at 4.4x | authored `text`, or an accent too close to `accentText` | move the surface/accent, not the text |
| Accent reads as grey | accent passes against `accentText` but not the surfaces | audit, then place it: focus ring, active nav, composer |
| Two code roles look identical | missing `CODE_EXTRA` entry, or a duplicate you chose | add distinct `var`/`add`/`del` |
| Chrome refuses to load unpacked | top-level file or directory starting with `_` | move it out of the extension root |
| Theme missing from the picker | not in `THEMES`, or popup cache | `npm test` won't catch a missing theme; check the popup |
| E2E passes but the feature is dead | assertion ran in the wrong world (no `chrome.storage`) | drive the popup page, not the fixture |
| `--all` is noisy | ported themes reuse roles by design | use `--strict` only on new work |

## Reporting

State what you ran and what it covered. "709 contrast checks, 23 e2e, audit clean"
is evidence. "Verified in the live app" is only true if you actually had an
authenticated Indus session; a structural replica is evidence about selectors and
CSS resolution, not about the real DOM. Say which selectors were inferred.
