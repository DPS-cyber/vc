/**
 * Copies the zero-build static web app into ./dist for Capacitor & clean static deploys.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

const ENTRIES = [
  'index.html',
  'styles.css',
  'manifest.json',
  'sw.js',
  'LICENSE',
  'js',
  'icons'
];

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

for (const entry of ENTRIES) {
  const src = path.join(rootDir, entry);
  const dst = path.join(distDir, entry);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required asset: ${entry}`);
  }
  fs.cpSync(src, dst, { recursive: true });
}

console.log('Built clean web bundle into dist/');
