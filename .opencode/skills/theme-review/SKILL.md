---
name: Theme Review
description: Critique, score, or judge an Indus Enhancer theme — including from a screenshot — and return a ranked, evidence-based set of fixes. Use when the user asks to rate, review, judge, critique, or sanity-check a theme or its atmosphere, says a theme looks wrong/cheap/too much, or asks "does this look good?" before shipping. Complements Theme Craft, which builds themes; this one evaluates them without editing unless asked.
---

# Theme Review

A theme review that is only opinion is not useful, and a review that is only numbers
misses the point. Do both, keep them separate, and say which is which.

## Measure first

```powershell
node tools/theme-audit.mjs <id>        # per-token contrast, accent visibility, role separation
npm test                               # the gate: min ratio per theme
```

Read the minimum ratio, then read the **accent on bg/surface/card** line specifically.
Those are different questions:

- A high minimum says the palette is readable.
- The accent line says the palette has a colour in it. Winter Special once passed
  every gate while rendering as monochrome navy, because its ice cyan only reached
  selection states. The suite does not check this; the audit does.
- Duplicate code roles say the syntax will look flatter than it is.

If the theme is in the catalogue and the numbers fail, that is a defect, not a
preference. Report it first.

Then look at the theme, ideally in the real app, otherwise a screenshot. The eye
catches things the numbers cannot: contrast *noise* over text, a cold accent that
never appears, an effect that is stronger than the content, three surfaces that read
as one.

## What the numbers cannot see

- **Particles over text.** A near-white dot at 0.95 opacity over near-black is
  roughly 19:1 noise on 5:1 text. Every token pair still measures fine. This was the
  real flaw in Winter Special, and no assertion would have caught it.
- **Whether the accent is placed.** `--sve-accent` can be a beautiful colour and
  never be rendered outside `::selection`.
- **Surface separation.** Three greys that differ by 4% lightness pass contrast and
  still look flat. Convert to HSL and compare; do not trust the hex.
- **Restraint.** Would you leave this on for a week, or is it a novelty for a day?
  That is the judgement a review exists to make.

## Rubric

Score each axis 1–10. Use the anchors; an 8 is "a designer would ship this", not
"nothing is broken".

| Axis | 5 | 8 |
|---|---|---|
| Concept & identity | a mood you could name after seeing it | a mood you could name *and* a signature move that sells it |
| Colour | coherent, but reads as one family | accent present and used, one deliberate signal colour |
| Contrast | passes at 4.5 | 5:1+ minimum, 7:1 prose, accent ≥ 3 on surfaces |
| Craft | effect works, nothing over text | compositor-only, reduced-motion, scoped, seams invisible |
| Restraint | fine for a screenshot | fine for a work week |

Overall is not the mean. A 5 in restraint caps the theme: the thing people do with a
theme they cannot live in is turn it off.

## The single-problem rule

Find the **one** flaw that most explains why the theme is not good yet, and lead
with it. A ranked list of nine nits reads as thoroughness but is a way of avoiding
the judgement. Usually the dominant flaw is one of:

1. an effect crossing text,
2. an accent that never appears,
3. no surface ladder (everything one flat colour),
4. a palette that is technically fine and emotionally nothing (no warm signal, no
   contrast between the room and the thing you click).

Then give 2–4 secondary fixes, ranked by value per unit of risk.

## Fix format

For each fix: **symptom → cause → change → expected effect → risk**. The cause should
be arithmetic or structural where possible, because those are the arguments that
survive disagreement.

```css
/* near layer: opacity .95 on 3.8px near-white dots over #0d1b2a */
opacity: .5;
filter: blur(2px);   /* bokeh: correct depth cue, and a soft dot damages a glyph less */
```

Good causes read like: "the near layer runs .95 on near-white over near-black";
"the accent only reaches `::selection`"; "`bg`, `surface` and `card` are within 4
lightness points". Bad causes read like: "the vibe is off".

## Rules

- **Do not change a palette because a number feels low.** Measure it. Winter was
  once called the weakest theme on contrast while actually having the highest minimum
  in the catalogue; the mistaken claim nearly drove a change to the one thing that
  should have been left alone.
- **Do not fix an effect by adding an effect.** If snow is too strong, retreat and
  blur it; do not add a vignette to compensate.
- **Do not propose geometry hit-testing** (excluding overlays from code panes by
  measuring element rectangles). It turns a visual tuning problem into a
  mutation-observed layout engine, and it is the classic clever fix that costs more
  than the bug.
- **Do not propose `backdrop-filter`** per pane. Translucent gradients read the same
  and do not jank a long chat.
- **Do not edit while reviewing** unless the user asked for fixes. A review that
  silently changes files is a surprise.
- **Separate measurement from perception in the report.** "Measured 5.10:1" and
  "the snow sits on the sidebar labels" are different kinds of claim, and the user
  needs to know which is which.

## Output shape

```
## Verdict: 7/10 — one flaw is holding it back

| Axis | Score | Note |
...

### The real problem
<one flaw, with arithmetic>

### Fixes, ranked
1. <change> — <expected effect>, risk <...>
...

### Deliberately not doing
- <tempting fix and why it is wrong>

### What I could not verify
- <live app vs replica; perception vs measurement>
```

The last section is not boilerplate. If the review came from a screenshot of a
replica, say so, and name the selectors or behaviours you inferred.
