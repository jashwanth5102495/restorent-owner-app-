const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const appDir = __dirname;
const distDir = path.join(appDir, 'dist');
const metadataPath = path.join(distDir, 'metadata.json');
const appJson = JSON.parse(fs.readFileSync(path.join(appDir, 'app.json'), 'utf8'));
const runtimeVersion = String(appJson?.expo?.runtimeVersion || '1.0.0');

if (!fs.existsSync(metadataPath)) {
  console.error('Missing app/dist/metadata.json. Run "npx expo export --platform android" first.');
  process.exit(1);
}

function sha256Base64Url(filePath) {
  return crypto
    .createHash('sha256')
    .update(fs.readFileSync(filePath))
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function getContentType(ext) {
  const clean = String(ext || '').replace(/^\./, '').toLowerCase();
  if (clean === 'ttf') return 'font/ttf';
  if (clean === 'otf') return 'font/otf';
  if (clean === 'png') return 'image/png';
  if (clean === 'jpg' || clean === 'jpeg') return 'image/jpeg';
  if (clean === 'webp') return 'image/webp';
  return 'application/octet-stream';
}

const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
const androidMeta = metadata?.fileMetadata?.android;
if (!androidMeta || !androidMeta.bundle) {
  console.error('No android bundle entry found in metadata.json');
  process.exit(1);
}

const targetDir = path.resolve(appDir, '..', 'RestoPilot-backend', 'ota_releases', runtimeVersion, 'android');
fs.mkdirSync(targetDir, { recursive: true });

const bundleSrc = path.join(distDir, androidMeta.bundle);
const bundleFile = path.basename(bundleSrc);
const bundleDest = path.join(targetDir, bundleFile);
fs.copyFileSync(bundleSrc, bundleDest);

const assets = [];
for (const asset of androidMeta.assets || []) {
  const relPath = asset.path.replace(/\\/g, path.sep);
  const srcPath = path.join(distDir, relPath);
  if (!fs.existsSync(srcPath)) continue;
  const key = path.basename(srcPath);
  const ext = asset.ext ? `.${String(asset.ext).replace(/^\./, '')}` : '';
  const destFile = `${key}${ext}`;
  fs.copyFileSync(srcPath, path.join(targetDir, destFile));
  assets.push({
    key,
    hash: sha256Base64Url(srcPath),
    fileExtension: ext,
    contentType: getContentType(ext),
    file: destFile,
  });
}

const manifest = {
  id: crypto.randomUUID(),
  createdAt: new Date().toISOString(),
  runtimeVersion,
  launchAssetFile: bundleFile,
  launchAssetKey: bundleFile.replace(/\.[^.]+$/, ''),
  launchAssetHash: sha256Base64Url(bundleDest),
  assets,
  metadata: {},
  extra: {
    expoClient: appJson.expo,
  },
};

fs.writeFileSync(path.join(targetDir, 'ota-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Staged OTA update ${manifest.id} for runtime ${runtimeVersion} at ${targetDir} (${assets.length} assets).`);
