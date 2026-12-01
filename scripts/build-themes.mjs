/**
 * Builds src/themes.generated.css from the palette catalogue in src/themes.js.
 *
 * The stylesheet is listed in the manifest, so Chromium applies it at
 * document_start — before the app paints and without any runtime <style>
 * injection (no dependency on the page's CSP).
 *
 *   node scripts/build-themes.mjs          # write the file
 *   node scripts/build-themes.mjs --check  # fail if the file is stale
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

export const HEADER = `/* GENERATED FILE — do not edit.
 * Source: src/themes.js   Build: node scripts/build-themes.mjs
 * One block per theme, keyed by html[data-sve-theme].
 */
`;

export function buildCss(root) {
  const sandbox = { window: {}, console };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(join(root, 'src/themes.js'), 'utf8'), sandbox, { filename: 'themes.js' });
  return HEADER + sandbox.window.SVE_THEME_CSS + '\n';
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const target = join(root, 'src/themes.generated.css');
  const next = buildCss(root);
  const check = process.argv.includes('--check');

  if (check) {
    const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (current !== next) {
      console.error('src/themes.generated.css is stale — run: npm run build');
      process.exit(1);
    }
    console.log('src/themes.generated.css is up to date.');
  } else {
    writeFileSync(target, next, 'utf8');
    console.log(`wrote src/themes.generated.css (${next.length} bytes)`);
  }
}
