# Sarvam Indus Enhancer

![Sarvam Indus Enhancer — Indus Light, theme picker, Indus Dark, Catppuccin Mocha, Tokyo Night,
Gruvbox Dark and Nord on the live app](docs/preview.png)

A small Chrome (Manifest V3) extension for **https://indus.sarvam.ai** that does two things:

1. **Fixes code blocks.** Indus renders chat code with Shiki using a *single* (GitHub Light)
   theme, then paints the block container near-black in dark mode. Token colours stay
   light-theme, so keywords turn dark red, comments turn grey, and normal code text goes
   almost invisible.
2. **Adds a real theme switcher.** 15 themes (Indus Light/Dark, Catppuccin, Tokyo Night, Nord,
   Gruvbox, Rosé Pine Moon, Solarized Light, One Dark, Dracula, GitHub Light/Dark, Kanagawa,
   Everforest) plus *Auto (System)*, applied to the whole UI — chat, sidebar, composer, buttons,
   code blocks.

## Install (2 minutes, no build step)

**Requirements:** Chrome 111 or newer. Nothing else — no `npm install`, no build, no Node.

1. **Download this repo.**
   - Either clone it: `git clone https://github.com/AlokRepo/Sarvam-Enhancer.git`
   - or **Code → Download ZIP** on GitHub, then unzip it anywhere (e.g. `C:\Extensions\Sarvam-Enhancer`).
   Keep the folder — Chrome loads the extension *from* it, so don't delete it afterwards.
2. **Open `chrome://extensions`** in your Chrome.
3. Turn on **Developer mode** — the toggle in the top-right corner.
4. Click **Load unpacked** (top-left), then select the **`Sarvam-Enhancer` folder** (the one that
   contains `manifest.json`, not the folder that contains the folder).
5. If Chrome asks, confirm. You should now see **Sarvam Indus Enhancer** listed with a new
   orange-to-purple icon. Click the puzzle-piece icon in the toolbar and **pin** it so you can
   reach it easily.
6. **Open or reload Indus** — https://indus.sarvam.ai/indus — and it is already themed.

The extension only runs on `https://indus.sarvam.ai/*`. It requests a single permission
(`storage`), has no background scripts, makes no network requests and contains no remote code.

> **Loading a fresh copy after editing?** On `chrome://extensions` click the **reload** arrow on the
> Sarvam Indus Enhancer card, then reload the Indus tab.

### Troubleshooting

| symptom | fix |
|---|---|
| Nothing changes on Indus | Reload the Indus tab (`Ctrl+R`); check the extension card is **Enabled** |
| "Load unpacked" is greyed out or errors | The folder contains a file/dir starting with `_`; unzip again or move the folder |
| Code blocks still look wrong | Confirm you are on `indus.sarvam.ai` and the extension card shows no errors |
| Theme resets every launch | You are in a different Chrome profile — extensions are per-profile, load it there too |

## Use

- **Toolbar popup** (click the icon) — pick a theme from the grid, drag **font size** (11–18px),
  toggle **soft-wrap** for long code lines, toggle the **floating button**. Everything applies
  immediately to any Indus tab you have open.
- **Floating button** (bottom-right of the chat, can be turned off) — opens the same theme list
  without leaving the page.
- **`Alt` + `Shift` + `D`** — quick flip between a theme and its light/dark twin
  (Indus Light ↔ Indus Dark, Catppuccin Latte ↔ Mocha, GitHub Light ↔ Dark; dark-only themes
  flip to Indus Light).
- **Auto (System)** is the default: Indus follows your OS light/dark setting, including live
  changes. Pick an explicit theme to make Indus ignore the OS.
- Settings are stored in `chrome.storage.sync`, so they follow your Google account across devices
  and survive updates.

### Removing it

`chrome://extensions` → **Remove** on the Sarvam Indus Enhancer card. No other files are touched.

## The bug, measured

Indus emits each Shiki token with inline `--sdm-c` (light colour) **and `--shiki-dark` set to the
same value**, so its own dark mode has no effect on token colours. Measured on the live chat
(text vs the block background):

| Token | Colour | Contrast on `#121212` (before) | After |
|---|---|---|---|
| default code text | `#24292E` | **1.28** — invisible | 16.02 |
| keyword | `#D73A49` | **4.10** — dark red | 7.51 |
| number / builtin | `#005CC5` | **2.98** | 9.73 |
| comment | `#6A737D` | **3.89** | 6.15 |
| class / entity | `#6F42C1` | **2.88** | 9.72 |
| string | `#032F62` | **1.42** | 12.31 |

Also repaired: the code-header language label, copy buttons, timestamps (`2.82` → `4.80`) and
the composer disclaimer (`1.66` → `4.99`).

## How it works

**Tokens, not screenshots.** Indus is fully token-driven: Tailwind/shadcn HSL variables
(`--background`, `--foreground`, `--card`, …) plus Sarvam's design tokens as RGB triplets
(`--tatva-background-primary`, `--tatva-content-primary`, …). Setting those for
`html[data-sve-theme="…"]` re-skins the entire app without touching components.

**Code palettes.** Each theme declares six code colours (`fg`, `kw`, `num`, `str`, `com`, `ent`).
`src/theme.css` remaps the known GitHub-Light Shiki palette to those colours by overriding
`--sdm-c` / `--shiki-dark` on inline-style-matched spans — a custom property with `!important`
beats the inline declaration, so no DOM rewriting is needed.

**Nine token roles, not six.** Indus' Shiki emits nine distinct colours; three of them carry
meaning that a coarse map destroys, which was found by generating 15 languages at once and
collecting every emitted colour:

| Shiki colour | what it colours | role | GitHub Dark |
|---|---|---|---|
| `#24292E` | default text | fg | `#E6EDF3` |
| `#D73A49` | keyword | kw | `#FF7B72` |
| `#005CC5` | constant / number | num | `#79C0FF` |
| `#E36209` | **variable, property name** | var | `#FFA657` |
| `#6F42C1` | class / entity | ent | `#D2A8FF` |
| `#032F62` | string | str | `#A5D6FF` |
| `#6A737D` | comment | com | `#8B949E` |
| `#22863A` | **YAML key, tag, inserted diff** | add | `#7EE787` |
| `#B31D28` | **deleted diff line** | del | `#FFA198` |

Mapping `#E36209` onto the constant colour (as a naive map does) makes JavaScript/TypeScript
variable names lose their colour, and `#22863A` onto strings makes YAML keys look like values.
`src/theme.css` keeps all nine apart, and the e2e asserts they stay distinguishable.

**Safety net.** Any token colour outside the known palette is contrast-checked at runtime and,
if it fails AA, lifted toward white (hue preserved) via an inline `--shiki-dark` override.

**No flash.** Theme tokens ship as a generated stylesheet (`src/themes.generated.css`) listed in
the manifest, so Chromium parses them at `document_start` — before the app paints and with no
runtime `<style>` injection or CSP dependency. The chosen theme id is mirrored to `localStorage`
and restored synchronously by the content script, then reconciled with `chrome.storage.sync`
(the source of truth). A `MutationObserver` re-asserts the `light`/`dark` class if the SPA
rewrites it after hydration.

**Contrast by construction.** `src/themes.js` runs a `fit()` pass that nudges each palette's text
and code colours until they clear WCAG AA against *every* surface they can land on, so a
hand-picked palette like Solarized or Everforest cannot ship a 3.6:1 comment colour.

## Verify

```powershell
npm run build     # regenerate src/themes.generated.css after editing palettes
npm test          # 620 contrast assertions + manifest wiring + stale-CSS guard
npm run check     # parse check for themes.js, content.js, popup.js
npm run e2e       # loads the unpacked extension in a throwaway Chrome and checks it

# offline fixture with the real captured Shiki markup + live ratio table
start demo\demo.html
```

`npm run e2e` starts Chrome with `--enable-unsafe-extension-debugging` and uses CDP
`Extensions.loadUnpacked` on **this directory** — the same thing "Load unpacked" does, so it
catches packaging mistakes. It then loads a second copy whose only change is `matches`, points it
at `test/fixtures/fixture.html` (the captured Indus markup), and asserts the content script ran,
the generated stylesheet resolved, tokens were remapped to the theme palette, contrast passes
AA, the picker mounted, `Alt`+`Shift`+`D` works, and the choice survives a reload.

`demo/demo.html` is the same fixture with a theme switcher and a live contrast table; it also
accepts `?theme=<id>`.

```
manifest.json              MV3 manifest
src/themes.js              palette catalogue + token/var generator + contrast fit
src/themes.generated.css   built stylesheet, applied at document_start
src/theme.css              structural overrides (code surfaces, Shiki remap, wrap/size)
src/content.js             theme lock, storage sync, contrast fallback, floating picker
src/popup.html|css|js
scripts/build-themes.mjs
test/contrast.test.mjs
test/manifest.test.mjs
test/fixtures/fixture.html
tools/e2e.mjs              Chrome load test (CDP)
tools/verify-live.js       storage shim used when probing the real chat
demo/demo.html
icons/
```

> Keep the extension folder free of `_`-prefixed files or directories at the top level — Chrome
> refuses to load an unpacked extension that contains them ("Filenames starting with `_` are
> reserved for use by the system").

## Screenshots

`docs/screenshots/` — `dark-before.webp` / `dark-after.webp` (the bug and the fix on the live
chat), `indus-dark-full.png`, `indus-light-full.png`, `thumb-live-*.jpg` (live page across
themes), `e2e-loaded.png` (extension loaded by Chrome), `popup-thumb.png`.

## What was actually tested against the live app

| form | result |
|---|---|
| 15 languages in one answer (python/js/ts/java/cpp/go/rust/bash/sql/json/yaml/html/css/md/diff) | 9 distinct token colours, all remapped, min 6.15:1 |
| Markdown forms (h2, ordered list, blockquote, table, inline code, link, hr) | all AA, worst 4.80:1 |
| 800-character line, wrap off | horizontal scroll (6252 px vs 684 px box) |
| 800-character line, wrap on | no scroll, 10 wrapped rows |
| 16 code blocks streaming in | token scan 3.4 ms / 1793 spans — no jank |
| Viewports 480 / 768 / 1100 / 1536 px | FAB never covers the send button, no document h-scroll |
| Settings page, profile menu, Token Factory modal | themed, worst 6.15:1 |
| Appearance setting in the app | **none exists** — the extension is the only mechanism |

## Developing it

No dependencies — every test is plain Node 18+ and one PowerShell script.

```powershell
npm test                       # 665 contrast/CSS assertions + 34 manifest-wiring checks
node scripts/build-themes.mjs  # regenerate src/themes.generated.css (required after editing palettes)
npm run e2e                    # optional: load the unpacked extension in a throwaway Chrome
powershell -File tools/build-icons.ps1 -Source <path-to-artwork>   # rebuild icons/
```

`tools/e2e.mjs` starts Chrome with `--enable-unsafe-extension-debugging` and uses CDP
`Extensions.loadUnpacked` — the same code path as "Load unpacked", so it catches packaging
mistakes. Set `SVE_EXT_DIR=<folder>` to point it at a pre-built copy.

## Limitations

- Indus is a moving target: if Sarvam renames the `--tatva-*` tokens or the Shiki inline
  variables, the mapping needs updating (the demo fixture and `npm test` make that visible fast).
- Themes re-skin tokens; app illustrations, product logos and brand gradients keep their own
  colours on purpose.
- The floating button is positioned bottom-right; it can overlap other floating UI on very
  narrow windows — turn it off in the popup if it gets in the way.
- Tested on Chrome 156 (Windows). Requires Chrome 111+.
