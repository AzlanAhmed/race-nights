// Copies the web app into www/ so Capacitor always bundles the latest files.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dest = join(root, 'www');

const files = [
  'index.html',
  'reset.html',
  'styles.css',
  'app.js',
  'auth.js',
  'store.js',
  'config.js',
  'manifest.webmanifest',
  'sw.js',
  'favicon.png'
];

mkdirSync(join(dest, 'icons'), { recursive: true });
mkdirSync(join(dest, 'vendor'), { recursive: true });

for (const file of files) {
  cpSync(join(root, file), join(dest, file));
}
cpSync(join(root, 'icons'), join(dest, 'icons'), { recursive: true });
cpSync(join(root, 'vendor'), join(dest, 'vendor'), { recursive: true });

console.log(`Copied ${files.length} files + icons/ + vendor/ to www/`);
