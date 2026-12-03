# Sarvam Indus Enhancer

Sarvam Indus renders code with a single light theme while painting the code block
near-black, so in dark mode keywords come out dark red and ordinary code text sits at
**1.28:1** — effectively invisible. The app ships no appearance setting of any kind.

This extension fixes the code colours and adds 16 themes plus a light/dark system switch,
applied to the whole UI — chat, sidebar, composer, buttons and code — by overriding the
app's own design tokens.

Chrome 111 or newer. No build step, no dependencies, no network access.

<img src="docs/preview.png" alt="Sarvam Indus Enhancer — Indus Light, the theme picker, Indus Dark, Catppuccin Mocha, Tokyo Night, Gruvbox Dark and Nord on the live app" width="720">

---

## Install

1. Clone or download this repo (`git clone https://github.com/AlokRepo/Sarvam-Enhancer.git`,
   or **Code → Download ZIP**). Keep the folder — Chrome loads the extension from it.
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top-right).
4. **Load unpacked** → select the folder containing `manifest.json`.
5. Pin the extension from the puzzle-piece toolbar menu.
6. Reload <https://indus.sarvam.ai/indus>. Already themed.

If nothing changes: reload the tab again (`Ctrl+R`) and confirm the extension card is
**Enabled** — a stale tab is the usual cause.

### Using it

- **Toolbar popup** — theme grid, code font size (11–18px), soft-wrap, line numbers, floating button.
- **Reading section** — text size (13–22px), text font (Matter / Sarvam Indic / System UI / Serif /
  Monospace) and reading width (narrow 640px / default 720px / wide 1200px / full).
- **Code font** — Matter Mono (the app default), Menlo, Monaco, Consolas, Cascadia Code,
  JetBrains Mono or Sarvam Indic. The choice reaches **every** code surface in the app: code
  blocks, inline code chips, the composer and the Token Factory playground.
- **Text font** — the same reach for prose: chat answers, headings, the sidebar, buttons and the
  composer all follow it.
- **Text size** — applies to the whole app, not only the answers: prose, paragraphs, the
  sidebar and its labels, disclaimers, chat titles, the inline code chips, the code-block
  headers and the composer. The app's UI type runs on its own scale
  (`calc(--tatva-font-size-base + Npx)`), so the setting drives that scale too.
- **Line numbers** — one number per visible line, on Indus' own line elements, so the numbering
  matches the code exactly. New code blocks get numbered as they arrive.
- **Em dash in answers** — Sarvam writes an em dash in nearly every answer ("Understood —
  a short reply it is"), which reads as a machine tell. **Reading → Em dash in answers**
  rewrites it as a comma, a colon or just a space, on screen only: prompts, code, the
  composer and the Markdown export keep the model's own text.
- **Message rail** — one dash per prompt down the right edge, evenly stacked in the middle of
  the viewport (answers are not marked); click to jump to that prompt (with a highlight), hover
  for a preview, and the prompt you are reading stays marked. **Hold a dash** to bookmark the
  prompt.
- **Keep my place** — Indus pins the thread to the bottom while an answer streams (and again
  when it lands), so scrolling up to re-read pulls you back down. This optional switch holds
  your position instead. The scroll pill adds ↑/↓ buttons and a **← Back** chip after any
  jump; `’` `’` (two apostrophes) does the same from the keyboard.
- **Find in this chat** — `Ctrl`+`Shift`+`F` opens a search box over the whole thread: a match
  count, `Enter`/`Shift`+`Enter` to step through hits, and `Esc` to close. Matches are CSS
  Custom Highlights over ranges in the app's own text, so no answer is rewritten and a
  streaming response is never disturbed.
- **Rail preview and position** — hover a dash to peek the whole prompt and the opening of its
  answer; any jump briefly shows `3/5` for where you are. The outline is a keyboard dialog:
  arrows move between entries, `Tab` stays inside, `Esc` closes.
- **Conversation outline** — `Alt`+`Shift`+`O` (or the rail's list button) opens a panel listing
  every prompt with the headings under its answer; click to jump, type to filter. Bookmarks
  from the rail appear here too, and in the popup under **Navigation → Bookmarks** with Jump and
  Remove.
- **Keyboard** — `j`/`k` move between prompts, `gg` jumps to the first, `G` to the last. The keys
  stay out of the way while you type: they only work once you have clicked in the transcript.
- **Draft auto-save** — whatever you type stays put. Reload the page, close the tab, come back
  tomorrow: the composer is where you left it, per chat. An emptied composer clears its draft,
  so sending clears it too. Stored in `chrome.storage.local` per browser — the sync quota is
  8 KB per item and a long prompt would fail to save silently there.
- **Snippets** — a local prompt library under **Snippets** in the popup: name, body with
  `{{placeholders}}`, and **Insert** into the composer of the open tab (placeholders are asked
  for first). No network, no account.
- **Quote reply** — select any passage of an answer and a small **Ask about this** chip appears;
  one click puts the quotation into the composer under what you had already written.
- **Right-to-left text** — Urdu, Kashmiri and Sindhi render correctly: each paragraph takes its
  direction from its own first strong character (`unicode-bidi: plaintext`), so an Urdu paragraph
  runs right-to-left while an English paragraph in the same answer stays left-to-right, and a
  mixed line orders its digits and Latin words correctly. Table cells follow their own direction
  too, which needed overriding the app's own `text-align: left !important`. Code blocks stay
  left-to-right: code is LTR by convention.
- **Conversation export** — one-click Markdown export (copies to clipboard + downloads `.md`).
- **Settings portability** — export/import all settings as JSON.
- **Floating button** — same theme list without leaving the page.
- **`Alt`+`Shift`+`D`** — flip a theme to its light/dark twin.
- **Auto (System)** is the default and follows your OS live. Settings persist in
  `chrome.storage.sync`, so they follow your account across devices.

### Already in Indus — nothing to install

Verified against the live app while researching what to add next:

- **Copy and edit a message on hover** — every one of *your* messages carries the app's own
  action row (**Copy message** / **Edit message**) that appears on hover, or when the row has
  keyboard focus. Edit opens a real in-place editor inside the turn, prefilled with the message,
  with **Cancel** and **Send**. This extension deliberately does not duplicate it.
- **Message timestamps** — the app renders them itself.

### Attempted and refused: a Ctrl+Enter-to-send setting

The draft/snippet/quote work above started from a sweep proving Indus saves nothing you type.
A fourth item — *Enter for a newline, Ctrl+Enter to send* — was built, verified in the test
fixture, and then **removed**, because on the live app the message went out anyway. Every
interception was tried: `preventDefault`, `stopPropagation` on the keydown and again on the
keyup (the live build sends on the **keyup** of Enter), a flag for the editor re-rendering
under the caret, and registering the listener before the storage await so the app's own window
listener could not run first. The send survived all of them, which means the app's send is not
on a key path a content script can reach. Rather than ship a control that works everywhere
except where it matters, it ships not at all. The evidence is in `.opencode/context.md`.

### Removing it

`chrome://extensions` → **Remove** on the extension card. Nothing else is touched.

---

## Themes

| Theme | Kind | Theme | Kind |
|:--|:--|:--|:--|
| **Auto (System)** | OS | **One Dark** | dark |
| **Indus Light** | light | **Dracula** | dark |
| **Indus Dark** | dark | **GitHub Light** | light |
| **Catppuccin Latte** | light | **GitHub Dark** | dark |
| **Catppuccin Mocha** | dark | **Kanagawa** | dark |
| **Tokyo Night** | dark | **Everforest** | dark |
| **Nord** | dark | **Gruvbox Dark** | dark |
| **Rosé Pine Moon** | dark | **Solarized Light** | light |
| **Winter Special** ❄ | dark | | |

**Winter Special** is a seasonal one-off: midnight-blue surfaces, ice cyan accent, and a
snowfall overlay — three composited layers falling at different speeds, drifting on a
wind gust, with snow piled along the top edge of the window. The fall is
deliberately sparse and softly focused so it reads as weather behind the text rather than
a starfield over it. Diffusion is drawn into the gradients rather than applied as a blur
filter: the two wide layers held at 60fps once their blur filters were replaced with
multi-stop gradients and their rasters were sized to one viewport instead of three. It
never intercepts clicks, freezes to a still dusting under `prefers-reduced-motion`,
pauses in a background tab, and disappears with the theme. Choose
**Off / Frost / Light / Heavy** under **Code → Snowfall** — *Frost* keeps the aurora, ice
rims and accent with no particles at all.

**Auto (System)** tracks your OS light/dark setting live, including changes while Indus is
open. Each other theme declares six code colours plus the three extra roles (`var`, `add`,
`del`) that keep Indus' nine Shiki colours apart. `demo/demo.html` previews any of them
offline with a live contrast table — `demo/demo.html?theme=nord`.

---

## The code-block bug

Indus writes the light colour into **both** `--sdm-c` and `--shiki-dark` for every Shiki
token, so its own dark mode has no effect on token colours. Measured on the live chat
against the block background:

| Token | Colour | Before | After |
|:--|:--|--:|--:|
| default code text | `#24292E` | **1.28** — invisible | 16.02 |
| string | `#032F62` | **1.42** | 12.31 |
| keyword | `#D73A49` | **4.10** — dark red | 7.51 |
| constant / number | `#005CC5` | **2.98** | 9.73 |
| class / entity | `#6F42C1` | **2.88** | 9.72 |
| comment | `#6A737D` | **3.89** | 6.15 |

Also repaired in the same pass: the code-header language label, copy buttons, message
timestamps (`2.82` → `4.80`) and the composer disclaimer (`1.66` → `4.99`).

### Nine token roles, not six

Indus's Shiki emits nine distinct colours, and three of them carry meaning that a coarse
red→pink map destroys. Generating 15 languages in a single answer and collecting every
emitted colour gives:

| Shiki colour | what it colours | role | GitHub Dark |
|:--|:--|:--|:--|
| `#24292E` | default text | fg | `#E6EDF3` |
| `#D73A49` | keyword | kw | `#FF7B72` |
| `#005CC5` | constant / number | num | `#79C0FF` |
| `#E36209` | **variable, property name** | var | `#FFA657` |
| `#6F42C1` | class / entity | ent | `#D2A8FF` |
| `#032F62` | string | str | `#A5D6FF` |
| `#6A737D` | comment | com | `#8B949E` |
| `#22863A` | **YAML key, tag, inserted diff** | add | `#7EE787` |
| `#B31D28` | **deleted diff line** | del | `#FFA198` |

Collapsing `#E36209` onto the constant colour makes JavaScript and TypeScript variable
names lose their colour; collapsing `#22863A` onto strings makes YAML keys read as values.
`src/theme.css` keeps all nine apart, and the e2e asserts they stay distinguishable.

---

## How it works

**Tokens, not screenshots.** Indus is fully token-driven — Tailwind/shadcn HSL variables
(`--background`, `--foreground`, `--card`, …) plus Sarvam's `--tatva-*` RGB triplets.
Setting those under `html[data-sve-theme="…"]` re-skins the entire app without touching
components.

**Typefaces, same idea.** Indus reads its two typefaces from custom properties too:
`--tatva-family-matter` (prose and the whole UI) and `--tatva-family-mono` (`pre`, `code`,
`kbd`, `samp` and the inline-code chips). The extension overrides those two variables, which
is why one font choice reaches every surface. A rule aimed only at `pre` does not: the `code`
element inside it carries its own `font-family` declaration and never inherits, so the block
reported the chosen font while the text stayed on the app's.

**Sizes, one mechanism further.** Indus sets its UI type on a scale of its own —
`.text-tatva-body-md { font-size: calc(var(--tatva-font-size-base) + 3px) }` — and the
sidebar, its labels, badges and headings all read it. Those are pixel calcs, not rem, so a
root font-size does nothing to them. The extension drives that scale from the text size,
and the root font-size carries the rem-based surfaces (the inline code chip, the code-block
header) with it. Measured on the live app: the sidebar keeps its width, the chat column keeps
its width, and nothing overflows at any size in the range.

**Finding your place in a long thread.** Indus marks each user turn
`data-indus-user-anchor` and each answer `[data-turn-block]` — both valueless, so a turn has no
id to lean on. The extension addresses a turn by its index plus a hash of its text (that is what
a bookmark stores), lists the prompts as an evenly spaced rail of dashes, and jumps with `scrollIntoView`, which
moves the container that actually scrolls — the messages live inside `.chat-scrollbar-overlay`,
the document itself never scrolls. The shortcuts listen on `window` in the capture phase,
because the app's own shortcut handling runs there and swallows unmodified keys before a
document listener would see them.

**Shiki remapping.** Six code colours per theme are mapped onto the known GitHub-Light
palette by overriding `--sdm-c` / `--shiki-dark` on inline-style-matched spans. A custom
property carrying `!important` beats the inline declaration, so no DOM rewriting is needed.
Any token colour outside the known palette is contrast-checked at runtime and, if it fails
AA, lifted toward white with its hue preserved.

**Contrast by construction.** `src/themes.js` runs a `fit()` pass that nudges each
palette's text and code colours until they clear WCAG AA against *every* surface they can
land on. A hand-picked palette like Solarized or Everforest cannot ship a 3.6:1 comment
colour — it gets adjusted instead of shipped.

**No flash of wrong theme.** Theme tokens ship as a generated stylesheet
(`src/themes.generated.css`) declared in the manifest, so Chromium parses them at
`document_start` — before the app paints, with no runtime `<style>` injection and no CSP
dependency. The chosen theme id is mirrored to `localStorage` and restored synchronously,
then reconciled with `chrome.storage.sync`. A `MutationObserver` re-asserts the
`light`/`dark` class if the SPA rewrites it after hydration.

---

## Verified against the live app

| Check | Result |
|:--|:--|
| 15 languages in one answer (python, js, ts, java, cpp, go, rust, bash, sql, json, yaml, html, css, md, diff) | 9 distinct token colours, all remapped, min **6.15:1** |
| Markdown forms — h2, ordered list, blockquote, table, inline code, link, hr | all AA, worst **4.80:1** |
| 800-character line, wrap off | horizontal scroll (6252px of content in a 684px box) |
| 800-character line, wrap on | no scroll, 10 wrapped rows |
| 16 code blocks streaming in | token scan 3.4ms across 1793 spans — no jank |
| Viewports 480 / 768 / 1100 / 1536px | floating button never covers the send button |
| Settings page, profile menu, Token Factory modal | themed, worst 6.15:1 |
| Appearance setting in the app | **none exists** — this extension is the only mechanism |
| Finding a phrase in a long thread | Ctrl+Shift+F found 84 matches live on a 10-prompt chat, Enter stepped to 2/84, Esc cleared them; the transcript DOM was unchanged |
| Keeping your place in a streaming chat | reader scrolls up mid-answer, stays at scrollTop 1866 while the thread grows to 4787; ↑/↓ and the return chip land where expected |
| Em dashes in a completed chat | answers read as commas on a 5-prompt thread; colon, space and off all switch live through the popup; the Python comment `# fast — each n is computed only once` keeps its dash in every mode, the inline chip `--remote-debugging-port` keeps its ASCII hyphens, and the Markdown export (clipboard + `.md`) carries the model's own dash with the reader view back on commas immediately |
| Long-thread navigation on a completed chat | 5 prompts → 5 dashes, evenly stacked (step 32px, centre offset 0.1px, every dash on screen), the current dash follows the reading position, `gg` lands the first prompt (scrollTop 10) and `G`/`j`/`k` step prompts once the composer is blurred, a 900ms hold turns the last dash into a 3px accent bar and stars the turn, a plain click jumps, and the outline lists all 5 prompts with the two headings under the memoisation answer |

The build and tests that back this:

```powershell
npm test        # 709 contrast/CSS assertions + 98 manifest-wiring checks + stale-CSS guard + snow performance guards
npm run e2e     # loads the unpacked extension in a real Chrome via CDP
npm run check
```

`npm run e2e` launches Chrome with `--enable-unsafe-extension-debugging` and issues
`Extensions.loadUnpacked` — the same path **Load unpacked** takes, so it catches packaging
mistakes a unit test cannot. It then loads a second copy whose only change is `matches`,
points it at the captured Indus markup in `test/fixtures/fixture.html`, and asserts the
content script ran, tokens were remapped to the theme palette, contrast passed AA, the
picker mounted, `Alt`+`Shift`+`D` works, and the choice survives a reload.

---

## Repository layout

```
manifest.json              MV3 manifest — one permission (storage), one host
src/themes.js              palettes, token generator, contrast fit
src/themes.generated.css   built stylesheet, parsed at document_start
src/theme.css              structural overrides: code surfaces, Shiki remap, wrap/size
src/content.js             theme lock, storage sync, runtime contrast fallback, picker
src/popup.html|css|js      toolbar UI
scripts/build-themes.mjs
test/contrast.test.mjs     709 assertions
test/manifest.test.mjs     92 wiring + perf checks
tools/e2e.mjs              Chrome CDP load test
tools/theme-audit.mjs      design-time audit: accent visibility, role separation
tools/build-icons.ps1      regenerates icons/ from artwork
demo/demo.html             offline fixture with a live contrast table
icons/                     16 / 32 / 48 / 128px
.opencode/skills/          agent skills: theme-craft (design) and theme-review (critique)
```

---

## Contributing

```
┌─────────────────────────────────────────────────────────────────┐
│                    👋 Welcome Contributors!                       │
│  This extension is a living project - your help keeps it alive  │
└────────────────────────┬──────────────────────────────────────┘
                         │
         ┌───────────────┼───────────────┐
         ▼               ▼               ▼
    ┌─────────┐    ┌──────────┐    ┌──────────┐
    │  Quick  │    │  Theme   │    │  Deeper  │
    │  Start  │    │  Dev     │    │  Changes │
    └────┬────┘    └────┬─────┘    └────┬─────┘
         │              │               │
         ▼              ▼               ▼
    npm run e2e    Add new theme    Modify src/*.js
    (load it!)     → see below      → build & test
```

### 🎨 Quick Start: Load & Test Locally

```powershell
npm run e2e                     # launches Chrome with extension
npm test                        # runs 700+ tests
npm run build                   # regenerate themes.generated.css
```

### 🎨 Adding a New Theme (Easiest!)

Append one object to `THEMES` in `src/themes.js`:

```js
{
  id: 'my-theme', name: 'My Theme', kind: 'dark',
  ui:   { bg:'#1e1e2e', surface:'#181825', card:'#313244', text:'#cdd6f4',
          muted:'#a6adc8', subtle:'#9399b2', border:'#45475a',
          accent:'#cba6f7', accentText:'#11111b', danger:'#f38ba8',
          success:'#a6e3a1', warning:'#f9e2af' },
  code: { bg:'#181825', card:'#1e1e2e', border:'#45475a',
          kw:'#cba6f7', num:'#fab387', str:'#a6e3a1',
          com:'#9399b2', ent:'#89b4fa' }
}
```

Then:
```bash
npm run build    # generates CSS
npm test         # checks contrast
npm run audit    # checks what the suite cannot: accent visibility, role separation
```

### 🧵 Theme Skills

`.opencode/skills/` ships two skills that encode this workflow for an agent:

- **`theme-craft`** — seven audited palette recipes, atmosphere techniques (aurora, grain,
  frost, rain, glow), and the add-a-theme checklist with the traps this repo has already paid
  for.
- **`theme-review`** — a scoring rubric and ranked-fix format for judging a theme or a
  screenshot without changing a palette on vibes.

They are plain Markdown, so they read as documentation too, and OpenCode discovers them
automatically in this repo. `tools/theme-audit.mjs` is the deterministic half: it reports
per-token contrast, the accent on each surface, and near-duplicate code roles.

```powershell
node tools/theme-audit.mjs winter-special
node tools/theme-audit.mjs cozy-ember --strict
```

### 📋 Pull Request Process

```
   fork → branch → edit → test → push → PR
      │        │              │
      │        │              └── npm test && npm run e2e must pass
      │        └── one change per branch (e.g. "add theme: kanagawa")
      └── keep it focused
```

| Check | Command | What it catches |
|---|---|---|
| Unit tests | `npm test` | 709+ contrast & manifest checks |
| Design audit | `npm run audit` | accent visibility, duplicate code roles |
| E2E test | `npm run e2e` | Chrome actually loads the extension |
| Build | `npm run build` | `themes.generated.css` stays fresh |

### 🐛 Bug Reports

When filing an issue:
- Open `demo/demo.html?theme=<theme-id>`
- Screenshot with the **live contrast table** visible
- Include the theme name and the buggy element

---

## Limitations

- Indus is a moving target. If the `--tatva-*` tokens or the Shiki inline variables are
  renamed, the mapping needs updating — the demo fixture and `npm test` surface it fast.
- Themes re-skin tokens only. App illustrations, product logos and brand gradients keep
  their own colours on purpose.
- The floating button sits bottom-right and can overlap other floating UI on narrow
  windows; turn it off in the popup.
- Tested on Chrome 156 (Windows). Requires Chrome 111+.
- Keep the extension folder free of top-level `_`-prefixed files or directories — Chrome
  refuses to load unpacked extensions containing them.

---

## License

[MIT](LICENSE).