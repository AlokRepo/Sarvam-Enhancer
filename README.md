# Sarvam Indus Enhancer

![Sarvam Indus Enhancer — Indus Light, theme picker, Indus Dark, Catppuccin Mocha, Tokyo Night, Gruvbox Dark and Nord on the live app](docs/preview.png)

A small Chrome (Manifest V3) extension for **https://indus.sarvam.ai** that does two things:

1. **Fixes code blocks.** Indus renders chat code with Shiki using a *single* (GitHub Light)
   theme, then paints the block container near-black in dark mode. Token colours stay
   light-theme, so keywords turn dark red, comments turn grey, and normal code text goes
   almost invisible.

2. **Adds a real theme switcher.** 15 themes (Indus Light/Dark, Catppuccin, Tokyo Night, Nord,
   Gruvbox, Rosé Pine Moon, Solarized Light, One Dark, Dracula, GitHub Light/Dark, Kanagawa,
   Everforest) plus *Auto (System)*, applied to the whole UI — chat, sidebar, composer, buttons,
   code blocks.

---

## Install (2 minutes, no build step)

**Requirements:** Chrome 111 or newer. Nothing else — no `npm install`, no build, no Node.

1. **Download this repo.**
   - Either clone it: `git clone https://github.com/AlokRepo/Sarvam-Enhancer.git`
   - or click **Code → Download ZIP** on GitHub, then unzip it anywhere
     (e.g. `C:\Extensions\Sarvam-Enhancer`). Keep the folder — Chrome loads the extension *from* it.
2. **Open `chrome://extensions`** in your Chrome.
3. Turn on **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked**, then select the folder that contains `manifest.json`.
5. If Chrome asks, confirm. You should now see **Sarvam Indus Enhancer** with an orange-to-purple icon.
   Click the puzzle-piece icon in the toolbar and **pin** it.
6. **Open or reload Indus** — https://indus.sarvam.ai/indus — and it is already themed.

[Troubleshooting](#troubleshooting) ▶

---

## Use

- **Toolbar popup** (click the icon) — pick a theme, adjust **font size** (11–18px), toggle **soft-wrap**
  and **floating button**. Changes apply instantly to all open Indus tabs.
- **Floating button** (bottom-right of the chat) — same theme list without leaving the page.
- **`Alt` + `Shift` + `D`** — quick flip between a theme and its light/dark twin.
- **Auto (System)** is the default: follows your OS light/dark setting, including live changes.
- **Settings sync:** stored in `chrome.storage.sync` — follows your Google account across devices.

### Removing it

`chrome://extensions` → **Remove** on the Sarvam Indus Enhancer card. No other files are touched.

---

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

Also repaired: code-header language label, copy buttons, timestamps (`2.82` → `4.80`) and
the composer disclaimer (`1.66` → `4.99`).

---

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
runtime `<style>` injection or CSP dependency.

**Contrast by construction.** `src/themes.js` runs a `fit()` pass that nudges each palette's text
and code colours until they clear WCAG AA against *every* surface they can land on.

---

## Verify

```powershell
npm run build                       # regenerate src/themes.generated.css after editing palettes
npm test                            # 665+ contrast/CSS assertions + manifest weaving checks
npm run check                       # lint-style parse check for themes.js, content.js, popup.js
npm run e2e                         # loads the unpacked extension in Chrome via CDP
start demo\demo.html                # offline fixture with live contrast table
```

`npm run e2e` starts Chrome with `--enable-unsafe-extension-debugging` and uses CDP
`Extensions.loadUnpacked` — the same path as "Load unpacked" — to catch packaging mistakes.

---

## Architecture

```
manifest.json               MV3 manifest
src/themes.js               palette catalogue + token/var generator + contrast fit
src/themes.generated.css    built stylesheet, applied at document_start
src/theme.css               structural overrides (code surfaces, Shiki remap)
src/content.js              theme lock, storage sync, contrast fallback, floating picker
src/popup.html|css|js       toolbar UI
scripts/build-themes.mjs
test/contrast.test.mjs      550+ colour/contrast assertions
test/manifest.test.mjs      34 wiring checks
tools/e2e.mjs               Chrome CDP integration test
tools/verify-live.js          storage shim for live probing
demo/demo.html              fixture with theme switcher
icons/                      16/32/48/128px
```

<!--
  Chrome restriction: Filenames starting with `_` are reserved for the system.
  Keep any `_`-prefixed items out of the extension root.
-->

---

## Contributing

Thanks for your interest! This extension is built for the Sarvam community and welcomes contributions.

### How to contribute

1. **Fork** the repo on GitHub, then clone your fork.
2. **Install Chrome** (111+) and test manually via `chrome://extensions` → **Load unpacked**.
3. **Make your changes** — no build system is required; the extension loads directly.
4. **Run the tests:**
   ```bash
   npm test        # contrast/unit tests
   npm run e2e     # end-to-end load test
   ```
   Both must pass before changes are merged.
5. **Push** to your fork and open a **Pull Request**.

### Areas where help is welcome

| Area | What to look at |
|---|---|
| **Theme requests** | `src/themes.js` — each theme is a 6-tuple `(bg, fg, kw, num, str, com)` |
| **New features** | `src/content.js` (runtime) or `src/popup.js` (UI) |
| **Bug fixes** | Start with `npm run e2e` — it loads the extension in Chrome |
| **Documentation** | This README + any inline comments |

### Before submitting

- Run `npm test` and `npm run e2e` — both must pass.
- If you changed a palette, run `npm run build` to regenerate `src/themes.generated.css`.
- Keep the extension folder free of `_`-prefixed files (Chrome won't load it).

### Getting help

- Open an issue for bug reports or feature requests.
- Tag me (@alok8) in discussions — I'm happy to pair-debug.

---

## Tested against the live app

| test case | result |
|---|---|
| 15 languages in one answer (python/js/ts/java/cpp/go/rust/bash/sql/json/yaml/html/css/md/diff) | 9 distinct token colours, all remapped, min 6.15:1 contrast |
| Markdown forms (h2, ordered list, blockquote, table, inline code, link) | all AA, worst 4.80:1 |
| 800-char line, wrap off | horizontal scroll (6252 px vs 684 px box) |
| 800-char line, wrap on | no scroll, 10 wrapped rows |
| 16 code blocks streaming in | 3.4 ms / 1793 spans — no jank |
| Viewports 480 / 768 / 1100 / 1536 px | FAB never covers send button |
| Settings page, profile menu, Token Factory modal | themed, worst 6.15:1 contrast |
| Appearance setting in the app | **none exists** — the extension is the only mechanism |

---

## Limitations

- **Moving target:** if Sarvam renames `--tatva-*` tokens, the mapping may need updating
  (the demo fixture and `npm test` detect breaks quickly).
- **App illustrations** keep their own colours — the extension only re-skins the theme tokens.
- **Floating button** position: can overlap narrow windows; toggle it off in the popup if needed.
- **Tested on Chrome 156 (Windows)**, requires Chrome 111+.

---

## MIT License

Copyright (c) 2026 Sarvam Indus Enhancer contributors.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software
and associated documentation files (the "Software"), to deal in the Software without restriction,
including rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies,
and to permit persons to whom the Software is furnished to do so, subject to the following
conditions: the above copyright notice and this permission notice shall be included in all copies
or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL AUTHORS OR COPYRIGHT
HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
OTHER DEALINGS IN THE SOFTWARE.