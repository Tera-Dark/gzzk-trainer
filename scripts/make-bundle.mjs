// 将 dist/ 打包为 Capacitor LiveUpdate 原生热更新 zip，并自动生成带国内 GitHub 加速线路的 bundle.json
// 用法：node scripts/make-bundle.mjs 2.0.1 "修复某题解析并优化手写手感"
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'release');
const REPO = 'Tera-Dark/gzzk-trainer';

const version = process.argv[2];
const notes = process.argv[3] ?? '常规优化与题库更新';

if (!version) {
  console.error('用法: node scripts/make-bundle.mjs <版本号> [更新说明]');
  process.exit(1);
}

if (!fs.existsSync(DIST)) {
  console.error('找不到 dist 目录，请先执行 npm run build');
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
const zipName = `gzzk-bundle-${version}.zip`;
const zipPath = path.join(OUT, zipName);
if (fs.existsSync(zipPath)) fs.rmSync(zipPath);

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    ['-NoProfile', '-Command', `Compress-Archive -Path '${DIST}\\*' -DestinationPath '${zipPath}' -Force`],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: DIST, stdio: 'inherit' });
}

const rawUrl = `https://github.com/${REPO}/releases/download/v${version}/${zipName}`;
const urls = [
  `https://ghfast.top/${rawUrl}`,
  `https://gh-proxy.com/${rawUrl}`,
  `https://ghproxy.net/${rawUrl}`,
  rawUrl,
];

const manifest = {
  version,
  releasedAt: new Date().toISOString().slice(0, 10),
  url: rawUrl,
  urls,
  notes,
};

const json = `${JSON.stringify(manifest, null, 2)}\n`;
fs.writeFileSync(path.join(ROOT, 'public', 'bundle.json'), json);
fs.writeFileSync(path.join(ROOT, 'bundle.json'), json);

const sizeMb = (fs.statSync(zipPath).size / 1048576).toFixed(2);
console.log(`\n热更新包已生成: ${zipPath} (${sizeMb} MB)`);
console.log('接下来执行发布：');
console.log(`  1) gh release create v${version} "${zipPath}" --title "v${version}" --notes "${notes}"`);
console.log('  2) git add bundle.json public/bundle.json src/lib/updater.ts && git commit -m "release: v' + version + '" && git push');
