/**
 * Design-time audit for the theme catalogue.
 *
 * `npm test` proves the shipped CSS is readable. It does not answer the two
 * questions that decide whether a theme is any good to look at:
 *
 *   1. Is the accent actually visible on the surfaces it sits on? `vars()`
 *      only fits the accent against its own foreground (`accentText`), so a
 *      near-invisible accent can pass the suite untouched. Winter Special
 *      shipped that way once: the declared ice cyan only reached selection
 *      states, and the UI read as monochrome navy.
 *   2. Are the nine code roles perceptually apart? Exact duplicates exist in
 *      several shipped palettes (nord, gruvbox, dracula ...), where `add`
 *      simply reuses the string colour. That is fine for a quick port and
 *      wrong for a theme you are designing on purpose.
 *
 * It is deliberately not part of `npm test`; it is a design instrument, and
 * its extra checks are stricter than the project's gate.
 *
 *   node tools/theme-audit.mjs --all
 *   node tools/theme-audit.mjs winter-special
 *   node tools/theme-audit.mjs --root . --all
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';

/* ---------- find the repo ---------- */

function findRoot(start) {
  let dir = resolve(start);
  for (let i = 0; i < 8; i++) {
    try {
      readFileSync(join(dir, 'src/themes.js'));
      return dir;
    } catch (_) { /* keep walking */ }
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return null;
}

const argv = process.argv.slice(2);
const rootFlag = argv.indexOf('--root');
const rootArg = rootFlag >= 0 ? argv.splice(rootFlag, 2)[1] : null;
const all = argv.includes('--all');
const strict = argv.includes('--strict');
const ids = argv.filter(a => !a.startsWith('--'));

const ROOT = rootArg ? findRoot(rootArg) : findRoot(process.cwd());
if (!ROOT) {
  console.error('theme-audit: could not find src/themes.js (pass --root <dir>)');
  process.exit(2);
}

/* ---------- load the catalogue the same way the build does ---------- */

const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(ROOT, 'src/themes.js'), 'utf8'), sandbox, { filename: 'themes.js' });
const { SVE_THEMES, SVE_vars, SVE_contrast } = sandbox.window;

/* ---------- colour parsing (mirrors test/contrast.test.mjs) ---------- */

const hex = c => {
  let h = c.trim().replace('#', '');
  if (h.length === 3) h = [...h].map(x => x + x).join('');
  return '#' + h.toLowerCase();
};

const fromHsl = v => {
  const m = v.trim().match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
  if (!m) throw new Error(`bad hsl triplet: ${v}`);
  const h = Number(m[1]) / 360, s = Number(m[2]) / 100, l = Number(m[3]) / 100;
  if (s === 0) {
    const n = Math.round(l * 255);
    return '#' + [n, n, n].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = t => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const rgb = [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map(x =>
    Math.round(x * 255).toString(16).padStart(2, '0'));
  return '#' + rgb.join('');
};

const fromTriplet = v => '#' + v.trim().split(/\s+/).map(Number)
  .map(n => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('');

const rgbOf = h => hex(h).slice(1).match(/../g).map(x => parseInt(x, 16));
const distance = (a, b) => {
  const A = rgbOf(a), B = rgbOf(b);
  return Math.round(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]));
};

/* ---------- the pairs the shipped suite already covers ---------- */

const UI_TEXT_TOKENS = [
  ['--foreground', '--background'], ['--foreground', '--background-secondary'],
  ['--foreground', '--card'], ['--foreground', '--popover'],
  ['--muted-foreground', '--background'], ['--muted-foreground', '--background-secondary'],
  ['--muted-foreground', '--card'], ['--sidebar-foreground', '--sidebar-background'],
  ['--sidebar-accent-foreground', '--sidebar-accent'],
  ['--secondary-foreground', '--secondary'], ['--card-foreground', '--card'],
  ['--popover-foreground', '--popover'], ['--accent-foreground', '--accent'],
  ['--hover-foreground', '--hover'], ['--selected-foreground', '--selected'],
  ['--primary-foreground', '--primary'], ['--destructive', '--background'],
  ['--destructive', '--card']
];

const TATVA_TEXT_TOKENS = [
  ['--tatva-content-primary', '--tatva-background-primary'],
  ['--tatva-content-primary', '--tatva-background-secondary'],
  ['--tatva-content-secondary', '--tatva-background-primary'],
  ['--tatva-content-tertiary', '--tatva-background-primary'],
  ['--tatva-content-quaternary', '--tatva-background-primary'],
  ['--tatva-content-secondary', '--tatva-surface-primary'],
  ['--tatva-content-tertiary', '--tatva-surface-primary'],
  ['--tatva-content-quaternary', '--tatva-surface-primary'],
  ['--tatva-brand-content-primary', '--tatva-brand-primary'],
  ['--tatva-brand-content-secondary', '--tatva-brand-primary'],
  ['--tatva-danger-content', '--tatva-danger-background'],
  ['--tatva-danger-content', '--tatva-background-primary'],
  ['--tatva-positive-content', '--tatva-positive-background'],
  ['--tatva-warning-content', '--tatva-warning-background'],
  ['--tatva-content-inverse', '--tatva-background-black']
];

const CODE_TOKENS = ['--sve-tok-fg', '--sve-tok-kw', '--sve-tok-num', '--sve-tok-str',
  '--sve-tok-com', '--sve-tok-ent', '--sve-tok-var', '--sve-tok-add', '--sve-tok-del'];

const CODE_LABEL = t => t.replace('--sve-tok-', '');

/* ---------- audit ---------- */

const themes = SVE_THEMES.filter(t => t.kind !== 'system');
const wanted = all || ids.length === 0 ? themes : themes.filter(t => ids.includes(t.id));

if (!wanted.length) {
  console.error(`theme-audit: no theme matched ${ids.join(', ')}`);
  process.exit(2);
}

let hard = 0, soft = 0;
const detail = [];

for (const theme of wanted) {
  const v = SVE_vars(theme);
  const value = n => {
    if (!(n in v)) throw new Error(`${theme.id}: missing token ${n}`);
    return v[n];
  };
  const resolve = n => {
    const raw = value(n).trim();
    return raw.startsWith('#') ? hex(raw) : fromHsl(raw);
  };
  const resolveTri = n => {
    const raw = value(n).trim();
    return raw.startsWith('#') ? hex(raw) : fromTriplet(raw);
  };

  const fails = [], warns = [];
  const check = (label, ratio, target) => {
    if (ratio + 1e-9 < target) fails.push(`${label} ${ratio.toFixed(2)} < ${target}`);
  };

  for (const [fg, bg] of UI_TEXT_TOKENS) check(`${fg} on ${bg}`, SVE_contrast(resolve(fg), resolve(bg)), 4.5);
  for (const [fg, bg] of TATVA_TEXT_TOKENS) check(`${fg} on ${bg}`, SVE_contrast(resolveTri(fg), resolveTri(bg)), 4.5);
  for (const tok of CODE_TOKENS) check(`${tok} on code bg`, SVE_contrast(resolve(tok), value('--sve-code-bg')), 4.5);
  check('code header on card', SVE_contrast(value('--sve-tok-com'), value('--sve-code-card')), 4.5);

  /* The gap in the shipped suite: is the accent visible as a UI colour?
   * 3:1 is the WCAG floor for non-text UI components. */
  const accent = value('--sve-accent');
  const accentOn = ['--background', '--background-secondary', '--card'].map(bg => {
    const r = SVE_contrast(accent, resolve(bg));
    check(`accent on ${bg}`, r, 3);
    return r;
  });

  /* Nine roles, pairwise. Shipped ports legitimately let the extra roles reuse the
   * string colour, so duplicates are advisory unless --strict is passed. */
  const roles = CODE_TOKENS.map(t => [t, resolve(t)]);
  for (let i = 0; i < roles.length; i++) {
    for (let j = i + 1; j < roles.length; j++) {
      const d = distance(roles[i][1], roles[j][1]);
      const msg = d === 0
        ? `${CODE_LABEL(roles[i][0])} = ${CODE_LABEL(roles[j][0])} (identical)`
        : d < 25 ? `${CODE_LABEL(roles[i][0])} ~ ${CODE_LABEL(roles[j][0])} (Δ${d})` : '';
      if (!msg) continue;
      if (d === 0 && strict) fails.push(msg); else warns.push(msg);
    }
  }

  const ratios = [
    ...UI_TEXT_TOKENS.map(([f, b]) => SVE_contrast(resolve(f), resolve(b))),
    ...TATVA_TEXT_TOKENS.map(([f, b]) => SVE_contrast(resolveTri(f), resolveTri(b))),
    ...CODE_TOKENS.map(t => SVE_contrast(resolve(t), value('--sve-code-bg')))
  ];
  const min = Math.min(...ratios);
  const mark = fails.length ? 'FAIL' : warns.length ? 'WARN' : 'PASS';

  hard += fails.length;
  soft += warns.length;

  if (all || wanted.length > 1) {
    console.log(
      `${mark}  ${theme.id.padEnd(20)} min ${min.toFixed(2)}  ` +
      `accent ${accentOn.map(r => r.toFixed(2)).join('/')}`
    );
  }
  detail.push({ theme, fails, warns, min, accentOn });
}

/* ---------- report ---------- */

if (all || wanted.length > 1) {
  console.log(`\n${wanted.length} theme(s) · ${hard} hard issue(s) · ${soft} warning(s)`);
  if (soft) console.log('  warnings: near-duplicate code roles (Δ < 25). Advisory, not a gate.');
} else {
  const { theme, min, accentOn } = detail[0];
  const u = theme.ui;
  const vt = SVE_vars(theme);
  console.log(`\n${theme.name}  [${theme.id}]  ${theme.kind}`);
  console.log(`  surfaces   bg ${u.bg}  surface ${u.surface}  card ${u.card}`);
  console.log(`  text       ${u.text}  (min ${min.toFixed(2)}:1 across all pairs)`);
  console.log(`  accent     ${u.accent}  on bg/surface/card ${accentOn.map(r => r.toFixed(2)).join(' / ')}`);
  console.log(`  code       bg ${theme.code.bg}  card ${theme.code.card}`);
  console.log('  roles');
  for (const t of CODE_TOKENS) console.log(`             ${CODE_LABEL(t).padEnd(4)} ${vt[t]}`);
}

for (const { theme, fails, warns } of detail) {
  if (!fails.length && !warns.length) continue;
  console.log(`\n${theme.id}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  for (const w of warns) console.log(`  ! ${w}`);
}

if (hard) {
  console.log('\nHard issues break the project gate, the accent rule, or --strict role separation.\n');
  process.exit(1);
}

console.log('\nNo hard issues. Warnings are judgement calls.\n');
