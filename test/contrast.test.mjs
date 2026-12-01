/**
 * Sarvam Indus Enhancer — palette contrast test.
 *
 * Loads src/themes.js in a sandbox and asserts every theme is WCAG AA
 * readable for code tokens and for the app's UI text tokens, on every
 * surface those tokens can land on.
 *
 * Run: npm test   (or: node test/contrast.test.mjs)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const { buildCss } = await import(pathToFileURL(join(root, 'scripts/build-themes.mjs')).href);

const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, 'src/themes.js'), 'utf8'), sandbox, { filename: 'themes.js' });

const { SVE_THEMES, SVE_vars, SVE_contrast, SVE_THEME_CSS } = sandbox.window;

/* ---------- colour parsing ---------- */

const hex = c => {
  let h = c.trim().replace('#', '');
  if (h.length === 3) h = [...h].map(x => x + x).join('');
  return '#' + h.toLowerCase();
};

const fromTriplet = v => {
  const [r, g, b] = v.trim().split(/\s+/).map(Number);
  return '#' + [r, g, b].map(n => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0')).join('');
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

/* ---------- assertions ---------- */

let checks = 0;
const failures = [];

const AA_TEXT = 4.5;
const AA_CODE = 4.5;

function expect(label, ratio, target = AA_TEXT) {
  checks++;
  if (ratio + 1e-9 < target) failures.push({ label, ratio: +ratio.toFixed(2), target });
}

/* App UI text tokens and the surfaces they are painted on. */
const UI_TEXT_TOKENS = [
  ['--foreground', '--background'],
  ['--foreground', '--background-secondary'],
  ['--foreground', '--card'],
  ['--foreground', '--popover'],
  ['--muted-foreground', '--background'],
  ['--muted-foreground', '--background-secondary'],
  ['--muted-foreground', '--card'],
  ['--sidebar-foreground', '--sidebar-background'],
  ['--sidebar-accent-foreground', '--sidebar-accent'],
  ['--secondary-foreground', '--secondary'],
  ['--card-foreground', '--card'],
  ['--popover-foreground', '--popover'],
  ['--accent-foreground', '--accent'],
  ['--hover-foreground', '--hover'],
  ['--selected-foreground', '--selected'],
  ['--primary-foreground', '--primary'],
  ['--destructive', '--background'],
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

const CODE_TOKENS = ['--sve-tok-fg', '--sve-tok-kw', '--sve-tok-num', '--sve-tok-str', '--sve-tok-com', '--sve-tok-ent', '--sve-tok-var', '--sve-tok-add', '--sve-tok-del'];

const themes = SVE_THEMES.filter(t => t.kind !== 'system');

console.log(`\nSarvam Indus Enhancer — contrast test (${themes.length} themes)\n`);

for (const theme of themes) {
  const v = SVE_vars(theme);
  const themeFailures = failures.length;

  const value = name => {
    if (!(name in v)) throw new Error(`${theme.id}: missing token ${name}`);
    return v[name];
  };
  const resolve = name => {
    const raw = value(name);
    return raw.trim().startsWith('#') ? hex(raw) : fromHsl(raw);
  };
  const resolveTri = name => {
    const raw = value(name);
    return raw.trim().startsWith('#') ? hex(raw) : fromTriplet(raw);
  };

  for (const [fg, bg] of UI_TEXT_TOKENS) {
    expect(`${theme.id} ${fg} on ${bg}`, SVE_contrast(resolve(fg), resolve(bg)), AA_TEXT);
  }
  for (const [fg, bg] of TATVA_TEXT_TOKENS) {
    expect(`${theme.id} ${fg} on ${bg}`, SVE_contrast(resolveTri(fg), resolveTri(bg)), AA_TEXT);
  }

  const codeBg = value('--sve-code-bg');
  for (const tok of CODE_TOKENS) {
    expect(`${theme.id} ${tok} on code bg`, SVE_contrast(value(tok), codeBg), AA_CODE);
  }
  /* code header / copy buttons use the comment colour on the card */
  expect(`${theme.id} code header on card`, SVE_contrast(value('--sve-tok-com'), value('--sve-code-card')), AA_TEXT);

  const bad = failures.length - themeFailures;
  const minRatio = Math.min(
    ...UI_TEXT_TOKENS.map(([f, b]) => SVE_contrast(resolve(f), resolve(b))),
    ...TATVA_TEXT_TOKENS.map(([f, b]) => SVE_contrast(resolveTri(f), resolveTri(b))),
    ...CODE_TOKENS.map(t => SVE_contrast(value(t), codeBg))
  );
  console.log(
    `${bad === 0 ? 'PASS' : 'FAIL'}  ${theme.id.padEnd(20)} min ${minRatio.toFixed(2)}` +
    (bad ? `  (${bad} failing pair${bad > 1 ? 's' : ''})` : '')
  );
}

/* ---------- generated CSS sanity ---------- */

const cssChecks = [
  [/html\[data-sve-theme="auto"\]\.light\{/, 'auto/light block'],
  [/html\[data-sve-theme="auto"\]\.dark\{/, 'auto/dark block'],
  [/html\[data-sve-theme="github-dark"\]\{/, 'explicit theme block']
];
for (const [re, label] of cssChecks) {
  checks++;
  if (!re.test(SVE_THEME_CSS)) failures.push({ label: `generated css: ${label}`, ratio: 'missing', target: 'present' });
}
checks++;
if (/undefined|NaN/.test(SVE_THEME_CSS)) failures.push({ label: 'generated css contains undefined/NaN', ratio: 'bad', target: 'clean' });

/* every theme must have a matching block */
for (const theme of themes) {
  checks++;
  if (!SVE_THEME_CSS.includes(`html[data-sve-theme="${theme.id}"]{`)) {
    failures.push({ label: `generated css missing block for ${theme.id}`, ratio: 'missing', target: 'present' });
  }
}

/* the file shipped in the manifest must match the catalogue */
checks++;
const onDisk = readFileSync(join(root, 'src/themes.generated.css'), 'utf8');
if (onDisk !== buildCss(root)) {
  failures.push({ label: 'src/themes.generated.css is stale (run: npm run build)', ratio: 'stale', target: 'fresh' });
}

/* ---------- report ---------- */

console.log('');

if (failures.length) {
  for (const f of failures.slice(0, 40)) {
    console.log(`  ✗ ${f.label}: ${f.ratio} (need ${f.target})`);
  }
  console.log(`\n${failures.length} failure(s) across ${checks} checks\n`);
  process.exit(1);
}

console.log(`All ${checks} contrast/CSS checks passed.\n`);
