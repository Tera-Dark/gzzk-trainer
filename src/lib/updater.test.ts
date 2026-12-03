import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildManifestFeedUrls,
  buildProxiedUrls,
  isNewerVersion,
  rankDownloadCandidates,
} from './updater';

test('isNewerVersion compares semantic versions accurately with or without v prefix', () => {
  assert.equal(isNewerVersion('2.0.1', '2.0.0'), true);
  assert.equal(isNewerVersion('v2.1.0', '2.0.9'), true);
  assert.equal(isNewerVersion('2.0.0', '2.0.0'), false);
  assert.equal(isNewerVersion('1.9.9', '2.0.0'), false);
});

test('buildProxiedUrls expands GitHub release URLs through China acceleration proxies first', () => {
  const ghUrl = 'https://github.com/Tera-Dark/gzzk-trainer/releases/download/v2.0.1/gzzk-bundle-2.0.1.zip';
  const urls = buildProxiedUrls(ghUrl);
  assert.ok(urls[0].startsWith('https://ghfast.top/'));
  assert.ok(urls.some((u) => u.startsWith('https://gh-proxy.com/')));
  assert.equal(urls[urls.length - 1], ghUrl);
});

test('buildManifestFeedUrls puts user custom China mirror first and includes jsdmirror CDN', () => {
  const feeds = buildManifestFeedUrls('bundle.json', 'https://my-bucket.cos.ap-guangzhou.myqcloud.com/suikao');
  assert.equal(feeds[0], 'https://my-bucket.cos.ap-guangzhou.myqcloud.com/suikao/bundle.json');
  assert.ok(feeds.some((u) => u.includes('cdn.jsdmirror.com')));
  assert.ok(feeds.some((u) => u.includes('ghfast.top')));
});

test('rankDownloadCandidates prioritizes remembered fastest mirror', () => {
  const url = 'https://github.com/Tera-Dark/gzzk-trainer/releases/download/v2.0.1/gzzk-bundle-2.0.1.zip';
  const remembered = `https://gh-proxy.com/${url}`;
  const ranked = rankDownloadCandidates({ version: '2.0.1', url }, remembered);
  assert.equal(ranked[0], remembered);
  assert.ok(ranked.length >= 4);
});
