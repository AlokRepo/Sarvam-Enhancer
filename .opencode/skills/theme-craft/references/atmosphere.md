# Atmosphere

Motion and texture are what make a theme a *vibe* rather than a palette, and they
are also where themes go wrong. Everything here is optional; most themes should
ship with none of it.

## Rules

1. **One signature move.** Snow, rain, aurora, grain, glow — pick one. Two effects
   compete, and the one over text wins in the wrong way.
2. **Nothing high-contrast over text.** A near-white dot at 0.95 opacity on a
   near-black surface is ~19:1 noise sitting on 5:1 content. It is legible in a
   screenshot and exhausting for a week. Low opacity plus blur if it must cross
   content at all.
3. **Animate `transform` and `opacity` only.** Not `background-position`, not
   `box-shadow`, not `filter`, not `top`/`left`. Those repaint the viewport every
   frame; transforms run on the compositor.
4. **No `backdrop-filter` on app panes.** One backdrop layer per visible pane is
   what turns a long chat's scroll into jank. Translucent gradients read the same.
5. **Scope every rule to the theme id.** `html[data-sve-theme="..."]` means the
   effect disappears when the user switches themes, with no teardown code. Only a
   runtime-created node needs `content.js` involvement.
6. **Respect `prefers-reduced-motion`.** Freeze the layer; keep the texture.
7. **The atmosphere is behind the work.** If a screenshot loses the text first and
   the effect second, it is too strong.

## The overlay contract (how winter does it)

The snowfall is the reference implementation, in `src/theme.css` and
`src/content.js`. Copy the shape when you need moving particles:

```css
#sve-snow {
  position: fixed;
  inset: 0;
  z-index: 2147482000;      /* under the picker host at 2147483000 */
  pointer-events: none;     /* never intercepts a click */
  contain: strict;          /* out of layout and paint containment */
  overflow: hidden;
}
.sve-gust {                 /* horizontal wind */
  position: absolute;
  inset: 0;
  animation: sve-snow-gust 9s ease-in-out infinite alternate;
}
.sve-layer {                /* vertical fall, one gradient tile */
  position: absolute;
  left: -30%; right: -30%;
  top: -50%; height: 200%;
  background-repeat: repeat;
  animation: sve-snow-fall 12s linear infinite;
}
@keyframes sve-snow-fall {
  from { transform: translate3d(0, 0, 0); }
  to   { transform: translate3d(0, var(--sve-shift), 0); }
}
```

Why two wrappers: the gust and the fall are separate transforms on separate
elements, so they compose without fighting, and the tile is oversized (`-30%`/`200%`)
so the horizontal drift never exposes an edge. The layer's `--sve-shift` equals its
`background-size` so the loop is seamless.

Build the tile from `radial-gradient(<r> <r> at <x> <y>, color, transparent)` with
6–10 dots per tile, not 12–15. Vary radii and offsets or the repeat reads as a lattice,
and diffuse **every** depth: sharp far/mid pinpoints are what turn a low-opacity field
into a starfield. A dense field can pass every contrast ratio and still be exhausting to
read under.

Diffuse with stops, not with `filter: blur()`. A multi-stop gradient
(`.21, .13 30%, .063 62%, .017 85%, 0`) is a gaussian dot that costs nothing to animate;
a blur on a viewport-sized moving layer is re-rastered as it moves. Measured on a fresh
document, blurring the two wide layers dropped 20 of 99 frames in 2.5s of scrolling
(p95 33ms); the same dots drawn with stops and no filter dropped 1. Keep one filter at
most — the near layer over text — and only after tightening its raster (below).

`pointer-events: none`, `aria-hidden="true"`, and `contain: strict` are not
optional; they are what keep the decoration from becoming a bug.

Density belongs in a setting, not in the CSS. Put `data-strength` on the overlay and
multiply each layer's base opacity by a custom property:

```css
#sve-snow { --sve-snow-scale: 1; }
#sve-snow[data-strength="heavy"] { --sve-snow-scale: 1.8; }
#sve-snow .sve-layer.far { opacity: calc(.28 * var(--sve-snow-scale)); }
#sve-snow.sve-paused .sve-layer,
#sve-snow.sve-paused .sve-gust { animation-play-state: paused; }
@media (max-width: 900px) { #sve-snow .sve-gust.far { display: none; } }
```

Toggle `sve-paused` from `visibilitychange`; a background tab should not keep three
compositor animations alive. Off/Frost/Light/Heavy is a better control than a checkbox:
"frost only" is the palette and rims with no particles, which is what most people
actually want after a week.

## Recipes

### Aurora wash

Two very large, very low-opacity radial gradients on the body, fixed so they behave
like sky rather than like a background image.

```css
html[data-sve-theme="fjord-frost"] body {
  background-image:
    radial-gradient(120% 60% at 16% -12%, rgba(95,208,200,.14), rgba(95,208,200,0) 60%),
    radial-gradient(95% 55% at 88% -8%, rgba(196,181,253,.10), rgba(196,181,253,0) 62%);
  background-attachment: fixed;
}
```

Cool-light themes only. On warm themes an aurora looks like a colour cast.

### Vignette

Pulls the eye to the content column and hides flat corners. Cheap and static.

```css
html[data-sve-theme="cozy-ember"] body::after {
  content: '';
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: radial-gradient(115% 85% at 50% 40%, transparent 55%, rgba(0,0,0,.30));
}
```

If a theme already uses `body::before`/`::after`, use a dedicated overlay element
instead. Do not stack three pseudo-elements on the body.

### Film grain

A tiny SVG turbulence tile, repeated. The most reliable way to make a flat surface
feel physical. Keep it under 5% or it looks like a bad JPEG.

```css
html[data-sve-theme="linen-tea"] body {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E");
  background-repeat: repeat;
  opacity: 1; /* lower the rect opacity in the SVG instead */
}
```

Prefer lowering opacity inside the SVG (`rect opacity`) over `body { opacity }`,
which would fade the whole app.

### Frost rim

Ice is an edge phenomenon: a bright top inset and a cold outer shadow read as
frost without any texture.

```css
html[data-sve-theme="winter-special"] [data-streamdown="code-block"] {
  box-shadow:
    inset 0 1px 0 rgba(232,241,251,.18),
    0 12px 36px rgba(2,8,20,.45);
}
html[data-sve-theme="winter-special"] [data-streamdown="code-block-header"] {
  background-image: linear-gradient(180deg, rgba(125,211,252,.12), rgba(125,211,252,0));
}
```

### Candle glow

One warm radial behind the composer, below the input, never on top of text.

```css
html[data-sve-theme="cozy-ember"] [data-testid="composer"],
html[data-sve-theme="cozy-ember"] form {
  background-image:
    radial-gradient(120% 160% at 50% 120%, rgba(240,163,94,.10), rgba(240,163,94,0) 70%);
}
```

If the app does not expose a composer hook, put the glow on `body` anchored low
instead of guessing selectors. A missed selector is a silent no-op.

### Rain streaks

Two fixed layers at a steep angle. Animate the transform of the layer, not the
gradient's position.

```css
html[data-sve-theme="rainy-window"] body::before {
  content: '';
  position: fixed;
  inset: -10%;
  pointer-events: none;
  opacity: .045;
  background-image:
    repeating-linear-gradient(102deg, rgba(219,230,228,.9) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(100deg, rgba(219,230,228,.7) 0 1px, transparent 1px 11px);
  animation: sve-rain 2.6s linear infinite;
}
@keyframes sve-rain {
  from { transform: translate3d(0, -6%, 0); }
  to   { transform: translate3d(-3%, 6%, 0); }
}
```

### Dappled light

Two soft radials, no blur filter. Gradients are already blurred; `filter: blur()`
would only cost rasterisation.

```css
html[data-sve-theme="forest-floor"] body {
  background-image:
    radial-gradient(40% 30% at 78% 8%, rgba(220,193,137,.07), transparent 70%),
    radial-gradient(50% 40% at 12% 88%, rgba(168,201,138,.06), transparent 70%);
  background-attachment: fixed;
}
```

### Focus ring and active state

Not motion, but the highest-value atmosphere in the whole file: it makes the accent
exist in normal use.

```css
html[data-sve-theme="winter-special"] :focus-visible {
  outline: 1.5px solid var(--sve-accent) !important;
  outline-offset: 2px !important;
}
html[data-sve-theme="winter-special"] [aria-current],
html[data-sve-theme="winter-special"] [data-active] {
  color: var(--sve-accent) !important;
}
```

Do this for any theme whose accent would otherwise only appear in `::selection`.

## Reduced motion

Freeze motion, keep texture. The theme must still look intentional when nothing
moves.

```css
@media (prefers-reduced-motion: reduce) {
  #sve-snow { animation: none; opacity: .5; }
  #sve-snow .sve-layer { animation: none; top: 0; height: 100%; }
  #sve-snow .sve-gust { animation: none; }
}
```

Adjust the selectors to your layer, but never ship a moving effect without a
matching block.

## Performance budget

- Three animated layers maximum. Each becomes a compositor layer.
- `will-change: transform` on animated layers only; it costs memory everywhere it
  is applied.
- **Size the layer to its motion, not to the screen.** A tile that falls one
  `background-size` needs `top: calc(var(--sve-shift) * -1)` and
  `height: calc(100% + var(--sve-shift))` — not `-100%`/`300%`. Three viewports of
  raster per layer is memory, and it is re-raster work whenever anything invalidates
  the layer.
- **At most one blurred layer, and only after the geometry above.** Two filtered
  full-width layers were the single biggest cost in this project: 20 of 99 frames
  dropped per 2.5s of scroll, p95 33ms, on a fresh document. Removing the two wide
  filters took it to 1 dropped frame. A blur is a per-frame raster cost on a moving
  layer; gradient stops are free.
- Never animate `filter`, `box-shadow`, `background-position`, `width`, `height`,
  `top`, or `left`.
- Prefer `position: fixed` over `background-attachment: fixed` if scrolling starts
  to jank; the fixed pseudo-element is usually cheaper to composite.
- Measure before and after: drive a real scroll with `requestAnimationFrame`,
  record the deltas, and compare p95 and the count of frames over 20ms against the
  same page with the effect switched off. A screenshot cannot show a dropped frame.
