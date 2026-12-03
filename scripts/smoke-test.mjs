import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Compile temporary ES modules with esbuild? Better yet: use esbuild on the fly to test TS services cleanly under Node!
import * as esbuild from 'esbuild';

const tmpDir = path.resolve('.tmp-smoke');
fs.mkdirSync(tmpDir, { recursive: true });

await esbuild.build({
  entryPoints: [
    'electron/services/localScanner.ts',
    'electron/services/radarService.ts',
    'electron/services/updaterService.ts'
  ],
  outdir: tmpDir,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  external: ['electron', 'electron-updater'],
  outExtension: { '.js': '.mjs' }
});

// Provide tiny mock for 'electron' when running outside Electron binary
const scannerCode = fs
  .readFileSync(path.join(tmpDir, 'localScanner.mjs'), 'utf-8')
  .replace(/import\s+\{\s*shell\s*\}\s+from\s+["']electron["'];?/, 'const shell = { openPath: async () => "", openExternal: async () => {} };');
fs.writeFileSync(path.join(tmpDir, 'localScanner.mjs'), scannerCode);

const updaterCode = fs
  .readFileSync(path.join(tmpDir, 'updaterService.mjs'), 'utf-8')
  .replace(/import\s+\{\s*app\s*\}\s+from\s+["']electron["'];?/, 'const app = { isPackaged: false, getVersion: () => "1.0.0" };')
  .replace(/import\s+\{\s*autoUpdater\s*\}\s+from\s+["']electron-updater["'];?/, 'const autoUpdater = {};');
fs.writeFileSync(path.join(tmpDir, 'updaterService.mjs'), updaterCode);

const scanner = await import(pathToFileURL(path.join(tmpDir, 'localScanner.mjs')).href);
const radar = await import(pathToFileURL(path.join(tmpDir, 'radarService.mjs')).href);
const updater = await import(pathToFileURL(path.join(tmpDir, 'updaterService.mjs')).href);

const catalog = JSON.parse(fs.readFileSync(path.resolve('catalog/catalog.json'), 'utf-8'));

console.log('1) Testing Chrome & Profile detection...');
const chromeInfo = scanner.detectChromeAndProfiles();
console.log('   Chrome Path:', chromeInfo.chromePath || '(not found)');
console.log('   Profiles:', chromeInfo.profiles.map((p) => `${p.directory}:${p.name}`).join(', '));
assert.ok(chromeInfo.profiles.length >= 1, 'Expected at least 1 Chrome profile');

console.log('2) Testing Local App auto-detection...');
const detected = scanner.scanLocalApps(catalog.tools, {});
for (const [id, status] of Object.entries(detected)) {
  if (status.installed) {
    console.log(`   [READY] ${id} -> ${status.exePath} (${status.source})`);
  } else {
    console.log(`   [MISSING] ${id}`);
  }
}
assert.equal(detected['google-antigravity']?.installed, true, 'Antigravity should be detected on this PC');
assert.equal(detected['gemini-app']?.installed, true, 'Gemini desktop client should be detected on this PC');

console.log('3) Testing live RSS 2.0 + Atom fetching & parsing...');
const twoFeeds = [
  catalog.feeds.find((f) => f.id === 'blog-gemini'),
  catalog.feeds.find((f) => f.id === 'developers-blog')
].map((f) => ({ ...f, enabled: true }));

const { items, errors } = await radar.fetchAllFeeds(twoFeeds);
console.log(`   Fetched ${items.length} items, errors=${errors.length}`);
if (errors.length) console.log('   Errors:', errors);
assert.ok(items.length > 0, 'Expected live RSS + Atom items to be parsed');
const hasGeminiBlog = items.some((i) => i.sourceId === 'blog-gemini');
const hasDevBlog = items.some((i) => i.sourceId === 'developers-blog');
assert.ok(hasGeminiBlog, 'Expected RSS 2.0 items from blog-gemini');
assert.ok(hasDevBlog, 'Expected Atom items from developers-blog');
console.log('   Sample item:', items[0].sourceName, '|', items[0].title, '| tag=', items[0].tag);

console.log('4) Testing Catalog hot-update merge logic...');
const remoteCatalog = {
  ...catalog,
  catalogVersion: '2026.12.99',
  tools: [
    ...catalog.tools,
    {
      id: 'google-future-tool',
      name: 'Google Future Tool',
      subtitle: 'Test newly added tool',
      category: 'ai',
      launchKind: 'web',
      url: 'https://labs.google/',
      tier: 'ultra-included',
      icon: 'Sparkles',
      accentColor: '#4285F4'
    }
  ]
};
const mergedRes = updater.mergeCatalogPreservingUser(catalog, remoteCatalog);
assert.deepEqual(mergedRes.addedToolIds, ['google-future-tool']);
assert.equal(mergedRes.merged.catalogVersion, '2026.12.99');
console.log('   Merge detected added tool:', mergedRes.addedToolNames.join(', '));

console.log('5) Testing Gemini Thinking parts + wrapped/fenced JSON extraction...');
const thinkingMockResponse = {
  candidates: [
    {
      finishReason: 'STOP',
      content: {
        parts: [
          { thought: true, text: 'Let me think step by step about these articles...' },
          {
            text: '{"items":[{"id":"abc123","titleZh":"Gemini 新模型发布","summaryZh":"发布了更快更强的模型。","ultraRelevance":"Ultra 配额提升至 20 倍","actionHint":"打开 Gemini 体验","tag":"new-model","importance":"high"}]}'
          }
        ]
      }
    }
  ]
};
const ex1 = radar.extractBatchSummariesFromResponse(thinkingMockResponse);
assert.equal(ex1.items.length, 1);
assert.equal(ex1.items[0].id, 'abc123');
assert.equal(ex1.items[0].tag, 'new-model');

const fencedMockResponse = {
  candidates: [
    {
      finishReason: 'STOP',
      content: {
        parts: [
          {
            text: '```json\n[{"id":"xyz999","titleZh":"Flow 积分更新","summaryZh":"每月积分增加。","ultraRelevance":"直接增加每月额度","actionHint":"去 Flow 查看","tag":"ultra-perk","importance":"high"}]\n```'
          }
        ]
      }
    }
  ]
};
const ex2 = radar.extractBatchSummariesFromResponse(fencedMockResponse);
assert.equal(ex2.items.length, 1);
assert.equal(ex2.items[0].id, 'xyz999');
console.log('   Extracted thinking & fenced JSON responses cleanly.');

console.log('6) Testing cross-pool fallback model queue...');
const fbQueue = radar.buildFallbackModelQueue('gemini-3.5-flash', [
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-argon',
  'gemma-3-27b-it'
]);
assert.equal(fbQueue[0], 'gemini-3.5-flash');
assert.equal(new Set(fbQueue).size, fbQueue.length, 'Queue should not have duplicates');
assert.ok(fbQueue.includes('gemini-3.5-flash-lite'), 'Should include flash-lite pool');
assert.ok(fbQueue.includes('gemini-4-argon'), 'Should include higher-tier pool');
assert.ok(fbQueue.includes('gemma-3-27b-it'), 'Should include gemma pool');
console.log('   Fallback queue:', fbQueue.join(' -> '));

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('ALL SMOKE TESTS PASSED!');
