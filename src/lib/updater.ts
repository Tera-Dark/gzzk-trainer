import { Capacitor } from '@capacitor/core';
import { LiveUpdate } from '@capawesome/capacitor-live-update';

export const APP_VERSION = '2.0.0';
export const REPO_SLUG = 'Tera-Dark/gzzk-trainer';

const FASTEST_MIRROR_KEY = 'suikao.fastest.mirror';

/**
 * 国内可访问的 GitHub Release / Raw 加速代理池（按稳定性排序）
 * 用户还可在「学情设置 → 更新源」自定义腾讯云 COS / 阿里云 OSS / 私有反代前缀。
 */
export const CHINA_GITHUB_PROXIES = [
  'https://ghfast.top/',
  'https://gh-proxy.com/',
  'https://ghproxy.net/',
];

/**
 * 读取版本清单（bundle.json / app-update.json）的多路并发 CDN 源
 * 优先走国内友好的 jsdmirror / Fastly / Gcore / GitHub Pages，外加 raw 加速代理兜底。
 */
export const MANIFEST_CDN_BASES = [
  `https://cdn.jsdmirror.com/gh/${REPO_SLUG}@main/public/`,
  `https://fastly.jsdelivr.net/gh/${REPO_SLUG}@main/public/`,
  `https://gcore.jsdelivr.net/gh/${REPO_SLUG}@main/public/`,
  'https://tera-dark.github.io/gzzk-trainer/',
  `https://raw.githubusercontent.com/${REPO_SLUG}/main/public/`,
];

const GITHUB_HOST_RE = /^https:\/\/(?:github\.com|raw\.githubusercontent\.com|objects\.githubusercontent\.com)\//;

export function isNewerVersion(remote: string, local: string): boolean {
  const a = String(remote || '')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const b = String(local || '')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export function dedupeUrls(urls: string[]): string[] {
  return [...new Set(urls.map((u) => u.trim()).filter(Boolean))];
}

/** 为 GitHub 直链生成国内多路加速下载地址 */
export function buildProxiedUrls(url: string, customPrefix = ''): string[] {
  if (!url) return [];
  const cleanCustom = customPrefix.trim();
  const out: string[] = [];

  if (cleanCustom) {
    const normalized = cleanCustom.endsWith('/') ? cleanCustom : `${cleanCustom}/`;
    if (GITHUB_HOST_RE.test(url)) {
      out.push(`${normalized}${url}`);
    }
  }

  if (GITHUB_HOST_RE.test(url)) {
    for (const proxy of CHINA_GITHUB_PROXIES) {
      out.push(`${proxy}${url}`);
    }
  }

  out.push(url);
  return dedupeUrls(out);
}

/** 构造读取清单文件（如 bundle.json / app-update.json）的全部并发线路 */
export function buildManifestFeedUrls(fileName: string, customBase = ''): string[] {
  const cleanCustom = customBase.trim();
  const bases: string[] = [];

  if (cleanCustom) {
    bases.push(cleanCustom.endsWith('/') ? cleanCustom : `${cleanCustom}/`);
  }
  bases.push(...MANIFEST_CDN_BASES);

  const directUrls = bases.map((b) => `${b}${fileName}`);
  const proxiedRaw = directUrls.flatMap((u) => (GITHUB_HOST_RE.test(u) ? buildProxiedUrls(u) : [u]));
  return dedupeUrls(proxiedRaw);
}

export interface BundleManifest {
  version: string;
  url?: string;
  urls?: string[];
  notes?: string;
  releasedAt?: string;
}

export interface AppApkManifest {
  version: string;
  url: string;
  urls?: string[];
  notes?: string;
  releasedAt?: string;
}

/** 生成热更新 zip 包下载候选队列：上次成功节点最优先 -> 国内代理 -> 直链兜底 */
export function rankDownloadCandidates(
  info: BundleManifest,
  rememberedUrl = '',
  customBase = ''
): string[] {
  const rawPool = dedupeUrls([...(info.urls ?? []), info.url ?? '']);
  const expanded = dedupeUrls(rawPool.flatMap((u) => buildProxiedUrls(u, customBase)));

  if (rememberedUrl && expanded.includes(rememberedUrl)) {
    return [rememberedUrl, ...expanded.filter((u) => u !== rememberedUrl)];
  }
  return expanded;
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getPlatformLabel(): string {
  try {
    if (Capacitor.isNativePlatform()) {
      return `原生 ${Capacitor.getPlatform().toUpperCase()} 客户端`;
    }
  } catch {
    // ignore
  }
  return '浏览器预览版（打包 APK 后启用原生热更新）';
}

function withCacheBust(url: string, ts = Date.now()): string {
  return `${url}${url.includes('?') ? '&' : '?'}t=${ts}`;
}

async function fetchWithTimeout(url: string, ms = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { cache: 'no-store', signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchJsonRaceAll<T>(urls: string[], ms = 6000): Promise<{ data: T; source: string }[]> {
  const ts = Date.now();
  const results = await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetchWithTimeout(withCacheBust(url, ts), ms);
        if (!res.ok) return null;
        const data = (await res.json()) as T;
        return { data, source: url };
      } catch {
        return null;
      }
    })
  );
  return results.filter((x): x is { data: T; source: string } => x !== null);
}

export async function fetchLatestBundleManifest(
  customBase = ''
): Promise<{ manifest: BundleManifest; source: string } | null> {
  const urls = buildManifestFeedUrls('bundle.json', customBase);
  const hits = await fetchJsonRaceAll<BundleManifest>(urls, 6500);
  let best: { manifest: BundleManifest; source: string } | null = null;
  for (const h of hits) {
    if (!h.data?.version || (!h.data.url && !h.data.urls?.length)) continue;
    if (!best || isNewerVersion(h.data.version, best.manifest.version)) {
      best = { manifest: h.data, source: h.source };
    }
  }
  return best;
}

export async function fetchLatestApkManifest(
  customBase = ''
): Promise<{ manifest: AppApkManifest; source: string } | null> {
  const urls = buildManifestFeedUrls('app-update.json', customBase);
  const hits = await fetchJsonRaceAll<AppApkManifest>(urls, 6500);
  let best: { manifest: AppApkManifest; source: string } | null = null;
  for (const h of hits) {
    if (!h.data?.version) continue;
    if (!best || isNewerVersion(h.data.version, best.manifest.version)) {
      best = { manifest: h.data, source: h.source };
    }
  }
  return best;
}

export interface MirrorProbeResult {
  name: string;
  url: string;
  ok: boolean;
  latencyMs: number | null;
}

/** 实时检测国内加速更新线路可用性与延迟 */
export async function probeChinaMirrors(customBase = ''): Promise<MirrorProbeResult[]> {
  const targets: { name: string; url: string }[] = [];
  if (customBase.trim()) {
    const base = customBase.trim().endsWith('/') ? customBase.trim() : `${customBase.trim()}/`;
    targets.push({ name: '自定义国内源', url: `${base}bundle.json` });
  }
  targets.push(
    { name: 'jsdmirror 国内节点', url: `https://cdn.jsdmirror.com/gh/${REPO_SLUG}@main/public/bundle.json` },
    { name: 'Fastly CDN 节点', url: `https://fastly.jsdelivr.net/gh/${REPO_SLUG}@main/public/bundle.json` },
    { name: 'ghfast 国内代理', url: `https://ghfast.top/https://raw.githubusercontent.com/${REPO_SLUG}/main/public/bundle.json` },
    { name: 'gh-proxy 国内代理', url: `https://gh-proxy.com/https://raw.githubusercontent.com/${REPO_SLUG}/main/public/bundle.json` },
    { name: 'GitHub Pages 官方', url: 'https://tera-dark.github.io/gzzk-trainer/bundle.json' }
  );

  return Promise.all(
    targets.map(async (t) => {
      const start = performance.now();
      try {
        const res = await fetchWithTimeout(withCacheBust(t.url), 5000);
        const latencyMs = Math.round(performance.now() - start);
        return { ...t, ok: res.ok, latencyMs: res.ok ? latencyMs : null };
      } catch {
        return { ...t, ok: false, latencyMs: null };
      }
    })
  );
}

export type HotUpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'downloading'; version: string; progress: number; channel: string }
  | { kind: 'ready'; version: string; notes?: string; isNative: boolean; downloadUrl?: string }
  | { kind: 'latest'; version: string; source?: string }
  | { kind: 'error'; message: string };

function withPromiseTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        window.clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(timer);
        reject(e);
      }
    );
  });
}

/**
 * 执行完整热更新检查与国内加速下载：
 * - 在 Android APK 原生环境：并发探测国内节点 -> 自动经最优加速代理下载 zip 热更新包 -> setNextBundle
 * - 在浏览器环境：同样完成真实多路版本检测，若发现新版本给出国内加速包直链与状态提示
 */
export async function checkAndPrepareHotUpdate(
  customBase: string,
  onStatus?: (st: HotUpdateStatus) => void
): Promise<HotUpdateStatus> {
  onStatus?.({ kind: 'checking' });

  const hit = await fetchLatestBundleManifest(customBase);
  if (!hit) {
    const err: HotUpdateStatus = {
      kind: 'error',
      message: '未能连接到任何更新节点。请检查网络连接，或在下方填写你的国内对象存储（COS/OSS）地址。',
    };
    onStatus?.(err);
    return err;
  }

  const { manifest, source } = hit;
  if (!isNewerVersion(manifest.version, APP_VERSION)) {
    const latest: HotUpdateStatus = { kind: 'latest', version: APP_VERSION, source };
    onStatus?.(latest);
    return latest;
  }

  const remembered = (() => {
    try {
      return window.localStorage.getItem(FASTEST_MIRROR_KEY) ?? '';
    } catch {
      return '';
    }
  })();

  const candidates = rankDownloadCandidates(manifest, remembered, customBase);

  if (!isNativeAndroid()) {
    const webReady: HotUpdateStatus = {
      kind: 'ready',
      version: manifest.version,
      notes: manifest.notes,
      isNative: false,
      downloadUrl: candidates[0],
    };
    onStatus?.(webReady);
    return webReady;
  }

  try {
    const cur = await LiveUpdate.getCurrentBundle();
    if (cur.bundleId === manifest.version) {
      const latest: HotUpdateStatus = { kind: 'latest', version: manifest.version, source };
      onStatus?.(latest);
      return latest;
    }

    const downloaded = await LiveUpdate.getDownloadedBundles();
    if (!downloaded.bundleIds.includes(manifest.version)) {
      let listener: { remove: () => Promise<void> } | undefined;
      try {
        listener = await LiveUpdate.addListener('downloadBundleProgress', (ev) => {
          onStatus?.({
            kind: 'downloading',
            version: manifest.version,
            progress: Math.round((ev.progress ?? 0) * 100),
            channel: '国内加速通道',
          });
        });
      } catch {
        // Older plugin versions may omit progress events
      }

      let success = false;
      for (const url of candidates) {
        onStatus?.({
          kind: 'downloading',
          version: manifest.version,
          progress: 0,
          channel: new URL(url).hostname,
        });
        try {
          await withPromiseTimeout(LiveUpdate.downloadBundle({ bundleId: manifest.version, url }), 90_000);
          success = true;
          try {
            window.localStorage.setItem(FASTEST_MIRROR_KEY, url);
          } catch {
            // ignore
          }
          break;
        } catch {
          // Try next China mirror automatically
        }
      }

      await listener?.remove();
      if (!success) {
        const fail: HotUpdateStatus = {
          kind: 'error',
          message: '所有国内加速线路下载热更新包均超时，请切换 Wi-Fi 或稍后重试。',
        };
        onStatus?.(fail);
        return fail;
      }
    }

    await LiveUpdate.setNextBundle({ bundleId: manifest.version });
    const ready: HotUpdateStatus = {
      kind: 'ready',
      version: manifest.version,
      notes: manifest.notes,
      isNative: true,
    };
    onStatus?.(ready);
    return ready;
  } catch {
    const fail: HotUpdateStatus = {
      kind: 'error',
      message: '原生热更新引擎调用失败，请确认 APK 已同步 Capacitor LiveUpdate 插件。',
    };
    onStatus?.(fail);
    return fail;
  }
}

export async function applyHotUpdateNow(): Promise<void> {
  if (isNativeAndroid()) {
    await LiveUpdate.reload();
  } else {
    window.location.reload();
  }
}
