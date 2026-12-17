import { cp, mkdir, rm } from 'node:fs/promises';
import { context } from 'esbuild';

const outdir = 'dist',
  watch = process.argv.includes('--watch');

/** Files that are shipped as they are, without going through the bundler. */
const assets = [
  'manifest.json',
  'icons',
  'options/options.html',
  'options/options.css',
];

// Start from a clean folder so removed files never linger in the extension.
await rm(outdir, { recursive: true, force: true });
await mkdir(`${outdir}/options`, { recursive: true });

for (const asset of assets)
  await cp(`src/${asset}`, `${outdir}/${asset}`, { recursive: true });

const bundler = await context({
  entryPoints: {
    background: 'src/background/index.ts',
    content: 'src/content/index.ts',
    page: 'src/page/index.ts',
    'options/options': 'src/options/options.ts',
  },
  outdir,
  bundle: true,
  format: 'iife',
  target: 'chrome120',
  logLevel: 'info',
});

await bundler.rebuild();

if (watch) await bundler.watch();
else await bundler.dispose();
