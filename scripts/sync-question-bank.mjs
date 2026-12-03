// 校验或一键补齐广州中考 66 套真题数据（public/data）与原卷图片资源（public/assets/papers）
// 用法：npm run sync:bank
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const ASSETS_DIR = path.join(ROOT, 'public', 'assets', 'papers');

const REPO_URLS = [
  'https://github.com/Tera-Dark/gzzk-trainer.git',
  'https://ghfast.top/https://github.com/Tera-Dark/gzzk-trainer.git',
  'https://gh-proxy.com/https://github.com/Tera-Dark/gzzk-trainer.git',
];

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += countFiles(full);
    else total += 1;
  }
  return total;
}

const existingJson = fs.existsSync(DATA_DIR)
  ? fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json')).length
  : 0;
const existingAssets = countFiles(ASSETS_DIR);

if (existingJson >= 69 && existingAssets >= 4000 && !process.argv.includes('--force')) {
  console.log(`题库完整：已就绪 ${existingJson} 份 JSON 数据文件与 ${existingAssets} 张试卷资源图片。`);
  process.exit(0);
}

console.log(`检测到题库不完整（JSON: ${existingJson}/69，图片: ${existingAssets}），正在从上游仓库补齐...`);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gzzk-bank-'));

let cloned = false;
for (const url of REPO_URLS) {
  try {
    console.log(`尝试拉取：${url}`);
    execFileSync('git', ['clone', '--depth=1', url, tmpDir], { stdio: 'inherit' });
    cloned = true;
    break;
  } catch {
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
  }
}

if (!cloned) {
  console.error('拉取失败，请检查网络连接或手动复制上游 app/public/data 与 app/public/assets/papers。');
  process.exit(1);
}

const srcData = path.join(tmpDir, 'app', 'public', 'data');
const srcAssets = path.join(tmpDir, 'app', 'public', 'assets', 'papers');

if (fs.existsSync(srcData)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.cpSync(srcData, DATA_DIR, { recursive: true, force: true });
}
if (fs.existsSync(srcAssets)) {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.cpSync(srcAssets, ASSETS_DIR, { recursive: true, force: true });
}

fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(
  `同步完成：JSON ${fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json')).length} 份，图片 ${countFiles(ASSETS_DIR)} 张。`
);
