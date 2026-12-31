/**
 * Idempotently patches generated AndroidManifest.xml with camera permissions/features
 * and updates adaptive launcher icon background color.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.log('android/ project not found — run `npx cap add android` first.');
  process.exit(0);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const REQUIRED_LINES = [
  '    <uses-permission android:name="android.permission.CAMERA" />',
  '    <uses-feature android:name="android.hardware.camera" android:required="false" />',
  '    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />',
  '    <uses-feature android:name="android.hardware.camera.flash" android:required="false" />'
];

const missing = REQUIRED_LINES.filter((line) => !xml.includes(line.trim()));
if (missing.length > 0) {
  xml = xml.replace('<application', `${missing.join('\n')}\n\n    <application`);
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log(`Patched AndroidManifest.xml with ${missing.length} camera entries.`);
} else {
  console.log('AndroidManifest.xml already contains camera permissions/features.');
}

// Match Android splash/adaptive icon background to the app's dark body color
const icBgPath = path.join(
  rootDir,
  'android',
  'app',
  'src',
  'main',
  'res',
  'values',
  'ic_launcher_background.xml'
);
if (fs.existsSync(icBgPath)) {
  const bgXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#121116</color>
</resources>
`;
  fs.writeFileSync(icBgPath, bgXml, 'utf8');
  console.log('Updated ic_launcher_background.xml to #121116.');
}
