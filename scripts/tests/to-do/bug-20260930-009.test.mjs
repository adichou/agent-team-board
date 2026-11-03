// 【已退役】原 scripts/tests/bug-20260930-009.test.mjs —— ASC / Xcode 内测链 lib 级语义（updateBetaInfo 适配器），无浏览器承载点，后续处理
#!/usr/bin/env node
import { functionSource, viewAndActions } from './view-action-source.mjs';
// BUG-20260930-009 内测 What's New 同步 ASC 失败后无重试且界面无提示 —— 测试：
//   G0 根因修正（主因 REQ-20260929-004）：真实适配器 updateBetaInfo 改走
//      betaBuildLocalizations（What to Test 的正确存放资源；ASC Build 资源上不存在
//      betaBuildDetails relationship，旧实现按其取 id 必然失败——2026-09-30 实测证据见
//      条目 design.md 根因分析）；模拟 ASC Build 按实测形态建模（不含 betaBuildDetails），
//      并加防回归断言（旧缺陷端点三形态不复现、模拟 Build 无该 relationship）；
//   G1 瞬时失败判定与自动重试（transientWhatsNewFailure / autoSyncWhatsNew：瞬时失败延迟
//      补写并在等待期落 syncing+retry 进度；非瞬时失败 / missing 不重试；参数可注入）。
//      瞬时集合按根因更正改写：「未在 ASC 查到构建」（构建刚上传索引延迟）与网络 / 5xx 类；
//      旧缺陷错误「构建无 TestFlight 明细资源」随端点修正消除、不列入（重试无益）；
//   G2 runBetaPush 接线：VALID 后自动同步升级为带重试链路（瞬时失败自动补写至 synced）；
//   G3 界面失败可见与手动重试入口（build.js 状态行 + data-beta-wn-retry + doBetaWnSync；
//      不回退 BUG-20260930-008 删除断言）；
//   G4 i18n 中英同步（新增词条入 EN / EN_DYNAMIC，值无中文；BUG-20260930-008 清理的词条
//      不复活）。
// 引入来源：REQ-20260929-004（主因：updateBetaInfo 按不存在的 Build relationship
// betaBuildDetails 写 What's New，必然失败）、REQ-20260930-003（fire-and-forget 一次性同步，
// 失败不重试）、BUG-20260930-008（删除 What's New 展示区与手动同步按钮，失败不可见、无重试
// 入口）——均经 atb list 核验存在。
// 用法：node scripts/tests/bug-20260930-009.test.mjs

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as buildStore from '../lib/build-store.mjs';
import * as betaFlow from '../lib/beta-flow.mjs';
import '../web/i18n.js';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const buildJs = fs.readFileSync(path.join(webRoot, 'build.js'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(webRoot, 'i18n.js'), 'utf8');
const betaFlowSrc = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'beta-flow.mjs'), 'utf8');
const I18N = globalThis.ATBI18N;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-30009-'));

/* ---------- 模拟适配器与工程脚手架 ---------- */

// updateBetaInfo 按脚本逐次返回（script 为 { ok, issues } 数组，用尽后复用末项）。
function makeRetryAdapter({ infoScript = [{ ok: true, issues: [] }] } = {}) {
  const calls = { info: 0 };
  const infoArgs = [];
  const sleeps = [];
  const ad = {
    real: false, calls, infoArgs, sleeps,
    async checkCredentials() { return { configured: true, issues: [] }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app' }; },
    async pushBetaBuild() { return { uploadId: 'sim-upload-1', ascEntry: 'https://asc.example/apps/1', testFlightUrl: 'https://asc.example/apps/1/testflight' }; },
    async queryBetaProcessing() { return { state: 'VALID' }; },
    async updateBetaInfo(args) {
      calls.info += 1;
      infoArgs.push(args);
      const step = infoScript[Math.min(calls.info, infoScript.length) - 1];
      return step || { ok: true, issues: [] };
    },
  };
  return ad;
}

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeBetaProject(name, { changelog = null, version = '1.0.1' } = {}) {
  const project = path.join(root, name);
  fs.mkdirSync(project, { recursive: true });
  if (changelog != null) fs.writeFileSync(path.join(project, 'CHANGELOG.md'), changelog);
  const db = path.join(project, 'agent-team-board');
  const v = buildStore.createVersion(db, {
    name: '内测版本', version,
    items: [{ itemId: 'BUG-20260930-009', commits: ['a'.repeat(40)] }],
  });
  return { db, v, project };
}

const SAMPLE_CHANGELOG = `# 更新日志

## 1.0.1 测试版本

- 修复 What's New 同步失败无重试的问题

## 1.0.0

- 首个版本
`;

async function waitInfoState(db, verId, states, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const info = buildStore.readVersion(db, verId).beta?.infoSync;
    if (info && states.includes(info.state)) return info;
    if (Date.now() >= deadline) throw new Error(`等待 infoSync 落定超时（${states.join('/')}）：${JSON.stringify(info)}`);
    await realSleep(10);
  }
}

/* ---------- G0 根因修正：updateBetaInfo 走 betaBuildLocalizations ---------- */

// 模拟 ASC（经 createBetaAdapter 的 ascHttp 注入）：Build 按 2026-09-30 实测的真实形态建模
//（relationships 为 betaBuildLocalizations / buildBetaDetail 等，**不含 betaBuildDetails**——
// 该 relationship 在 ASC Build 资源上不存在，证据见条目 design.md 根因分析）；
// betaBuildLocalizations 集合与写操作按入参脚本应答。
function makeAscStub({ buildFound = true, existingLocs = [], writeStatus = 201 } = {}) {
  const calls = [];
  const buildId = 'bd-1234';
  const buildResource = {
    type: 'builds',
    id: buildId,
    attributes: { version: '179', processingState: 'VALID' },
    relationships: {
      preReleaseVersion: { data: { type: 'preReleaseVersions', id: 'prv-1' } },
      individualTesters: { data: [] },
      betaGroups: { data: [] },
      betaBuildLocalizations: { data: existingLocs.map((l) => ({ type: 'betaBuildLocalizations', id: l.id })) },
      app: { data: { type: 'apps', id: 'app-1' } },
      buildBetaDetail: { data: { type: 'buildBetaDetails', id: 'bbd-1' } },
      appStoreVersion: { data: null },
    },
  };
  const http = {
    calls,
    buildResource,
    async get(p) {
      calls.push({ method: 'GET', path: p });
      if (p.startsWith('/v1/builds?filter')) {
        return buildFound ? { status: 200, json: { data: [buildResource] } } : { status: 200, json: { data: [] } };
      }
      if (p === `/v1/builds/${buildId}/betaBuildLocalizations`) {
        return { status: 200, json: { data: existingLocs } };
      }
      return { status: 404, json: {} };
    },
    async request(p, method, body) {
      calls.push({ method, path: p, body });
      return { status: writeStatus, json: { data: { type: 'betaBuildLocalizations', id: 'loc-new' } } };
    },
  };
  return http;
}

function makeRealAdapter(http) {
  return betaFlow.createBetaAdapter({
    appleAdapter: { real: true },
    ascJwtProvider: () => 'jwt-test-stub',
    ascHttp: http,
  });
}

t('G0a 无 localization → POST /v1/betaBuildLocalizations 创建（locale zh-Hans + build 关系）；全程不请求旧缺陷端点', async () => {
  const http = makeAscStub({ existingLocs: [] });
  const ad = makeRealAdapter(http);
  const r = await ad.updateBetaInfo({ sku: 'com.example.app', version: '1.1.0', build: '179', whatsNew: '- 新增内测 What to Test' });
  assert.equal(r.ok, true, JSON.stringify(r.issues));
  const post = http.calls.find((c) => c.method === 'POST' && c.path === '/v1/betaBuildLocalizations');
  assert.ok(post, `应 POST /v1/betaBuildLocalizations：${JSON.stringify(http.calls.map((c) => `${c.method} ${c.path}`))}`);
  assert.equal(post.body.data.attributes.locale, 'zh-Hans', '内容来自中文 CHANGELOG → locale 取 zh-Hans');
  assert.equal(post.body.data.attributes.whatsNew, '- 新增内测 What to Test');
  assert.equal(post.body.data.relationships.build.data.id, 'bd-1234', '创建需携带 build 关系');
  assert.ok(!http.calls.some((c) => String(c.path).includes('betaBuildDetails/')), '全程不请求旧缺陷明细端点');
});

t('G0b 已有 zh-Hans localization → PATCH 其 whatsNew（不重复创建）', async () => {
  const http = makeAscStub({ existingLocs: [{ type: 'betaBuildLocalizations', id: 'loc-1', attributes: { locale: 'zh-Hans', whatsNew: '旧内容' } }] });
  const ad = makeRealAdapter(http);
  const r = await ad.updateBetaInfo({ sku: 'com.example.app', version: '1.1.0', build: '179', whatsNew: '新内容' });
  assert.equal(r.ok, true, JSON.stringify(r.issues));
  const patch = http.calls.find((c) => c.method === 'PATCH' && c.path === '/v1/betaBuildLocalizations/loc-1');
  assert.ok(patch, 'PATCH 既有 localization');
  assert.equal(patch.body.data.attributes.whatsNew, '新内容');
  assert.ok(!http.calls.some((c) => c.method === 'POST'), '已有 localization 不再 POST 创建');
});

t('G0c 防回归：模拟 Build 按真实形态建模（无 betaBuildDetails relationship）；旧缺陷端点三形态不复现于 beta-flow', () => {
  const http = makeAscStub({});
  assert.ok(!('betaBuildDetails' in http.buildResource.relationships), '真实 Build relationship 清单不含 betaBuildDetails（2026-09-30 实测证据见 design.md）');
  assert.ok('betaBuildLocalizations' in http.buildResource.relationships, '真实 Build relationship 含 betaBuildLocalizations（What to Test 正确存放处）');
  for (const pattern of ['/v1/betaBuildDetails', 'relationships?.betaBuildDetails', "type: 'betaBuildDetails'"]) {
    assert.ok(!betaFlowSrc.includes(pattern), `beta-flow 不复现旧缺陷端点形态：${pattern}`);
  }
});

t('G0d 失败如实回报且分类正确：构建暂不可查 / 5xx → 瞬时可重试；4xx 写入拒绝 → 非瞬时', async () => {
  const notFound = makeAscStub({ buildFound: false });
  const r1 = await makeRealAdapter(notFound).updateBetaInfo({ sku: 'com.example.app', version: '1.1.0', build: '179', whatsNew: 'x' });
  assert.equal(r1.ok, false);
  assert.match(r1.issues[0], /未在 ASC 查到构建/, '构建刚上传索引延迟 → 可重试错误');
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: `同步失败：${r1.issues[0]}` }), true);
  const serverErr = makeAscStub({ writeStatus: 500 });
  const r2 = await makeRealAdapter(serverErr).updateBetaInfo({ sku: 'com.example.app', version: '1.1.0', build: '179', whatsNew: 'x' });
  assert.equal(r2.ok, false);
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: `同步失败：${r2.issues[0]}` }), true, '5xx 属瞬时型（网络 / 服务端暂不可用）');
  const denied = makeAscStub({ writeStatus: 403 });
  const r3 = await makeRealAdapter(denied).updateBetaInfo({ sku: 'com.example.app', version: '1.1.0', build: '179', whatsNew: 'x' });
  assert.equal(r3.ok, false);
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: `同步失败：${r3.issues[0]}` }), false, '4xx 写入拒绝非瞬时（重试无益）');
});

/* ---------- G1 瞬时失败判定与自动重试 ---------- */

t('G1a transientWhatsNewFailure：构建暂不可查 / 网络·5xx 类 → true；旧缺陷错误·4xx·鉴权·synced·missing·空 → false', () => {
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: '同步失败：未在 ASC 查到构建 1.1.0 (179)：请先推送构建' }), true);
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: '同步失败：ASC 构建查询失败（HTTP 502）' }), true, '5xx 瞬时');
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: '同步失败：ASC API 超时' }), true, '超时瞬时');
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: '同步失败：getaddrinfo ENOTFOUND api.appstoreconnect.apple.com' }), true, '网络类瞬时');
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: "同步失败：写入 What's New 失败（HTTP 403）：可在 ASC TestFlight 页人工填写" }), false, '4xx 写入拒绝不重试');
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: '同步失败：ASC 凭据不可用（无法写入版本信息）' }), false);
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'failed', error: '同步失败：构建无 TestFlight 明细资源（稍后重试）' }), false, '旧缺陷错误已随端点修正消除、不列入瞬时集合（重试无益）');
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'synced', at: 'x' }), false);
  assert.equal(betaFlow.transientWhatsNewFailure({ state: 'missing', error: '未找到 CHANGELOG 对应版本小节' }), false, 'missing 不重试');
  assert.equal(betaFlow.transientWhatsNewFailure(null), false);
});

t('G1b 瞬时失败自动补写：前两次构建暂不可查、第三次成功 → synced；重试等待期落 syncing+retry（attempt/maxAttempts/lastError）；共调用 3 次', async () => {
  const { db, v, project } = makeBetaProject('g1b', { changelog: SAMPLE_CHANGELOG });
  buildStore.mutateVersion(db, v.id, (x) => {
    x.beta = { status: 'testing', version: '1.0.1', build: '179', sku: 'com.example.app' };
  });
  const ad = makeRetryAdapter({
    infoScript: [
      { ok: false, issues: ['未在 ASC 查到构建 1.0.1 (179)：请先推送构建'] },
      { ok: false, issues: ['未在 ASC 查到构建 1.0.1 (179)：请先推送构建'] },
      { ok: true, issues: [] },
    ],
  });
  const sleepMarks = [];
  const final = await betaFlow.autoSyncWhatsNew({
    dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad,
    attempts: 4, intervalMs: 5,
    sleep: async (ms) => {
      const info = buildStore.readVersion(db, v.id).beta?.infoSync;
      sleepMarks.push({ ms, info });
      await realSleep(ms);
    },
  });
  assert.equal(final.infoSync.state, 'synced', JSON.stringify(final.infoSync));
  assert.match(final.infoSync.source, /CHANGELOG · 1\.0\.1 小节/);
  assert.equal(ad.calls.info, 3, '瞬时失败重试至成功：updateBetaInfo 共 3 次');
  assert.equal(sleepMarks.length, 2, '两次重试等待');
  for (const [i, m] of sleepMarks.entries()) {
    assert.equal(m.info?.state, 'syncing', `等待期 ${i + 1} infoSync 保持 syncing（前端轮询不断）`);
    assert.equal(m.info?.retry?.attempt, i + 2, `等待期 ${i + 1} retry.attempt 记录下次尝试序号`);
    assert.equal(m.info?.retry?.maxAttempts, 4);
    assert.match(m.info?.retry?.lastError || '', /未在 ASC 查到构建/, 'lastError 留存上次失败原因');
  }
});

t('G1c 非瞬时失败不重试：4xx 写入拒绝只调用 1 次，终态 failed 不空转', async () => {
  const { db, v, project } = makeBetaProject('g1c', { changelog: SAMPLE_CHANGELOG });
  buildStore.mutateVersion(db, v.id, (x) => {
    x.beta = { status: 'testing', version: '1.0.1', build: '179', sku: 'com.example.app' };
  });
  const ad = makeRetryAdapter({ infoScript: [{ ok: false, issues: ["写入 What's New 失败（HTTP 403）：可在 ASC TestFlight 页人工填写"] }] });
  const final = await betaFlow.autoSyncWhatsNew({
    dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad,
    attempts: 4, intervalMs: 5, sleep: realSleep,
  });
  assert.equal(ad.calls.info, 1, '非瞬时失败不重试');
  assert.equal(final.infoSync.state, 'failed', JSON.stringify(final.infoSync));
});

t('G1d 重试上限：恒为瞬时失败 → 恰好 attempts 次后停在 failed（不无限循环；进度标注不超 maxAttempts）', async () => {
  const { db, v, project } = makeBetaProject('g1d', { changelog: SAMPLE_CHANGELOG });
  buildStore.mutateVersion(db, v.id, (x) => {
    x.beta = { status: 'testing', version: '1.0.1', build: '179', sku: 'com.example.app' };
  });
  const ad = makeRetryAdapter({ infoScript: [{ ok: false, issues: ['未在 ASC 查到构建 1.0.1 (179)：请先推送构建'] }] });
  const waitLabels = [];
  const final = await betaFlow.autoSyncWhatsNew({
    dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad,
    attempts: 3, intervalMs: 1,
    sleep: async (ms) => {
      const info = buildStore.readVersion(db, v.id).beta?.infoSync;
      if (info?.retry) waitLabels.push(info.retry.attempt);
      await realSleep(ms);
    },
  });
  assert.equal(ad.calls.info, 3, 'attempt 总数 = attempts');
  assert.deepEqual(waitLabels, [2, 3], '等待期标注即将进行的第 2/3 次尝试（初始为第 1 次），不超 maxAttempts');
  assert.equal(final.infoSync.state, 'failed');
  assert.match(final.infoSync.error, /未在 ASC 查到构建/);
});

t('G1e missing 不重试：无对应 CHANGELOG 小节 → 直接 missing（updateBetaInfo 0 次）', async () => {
  const { db, v, project } = makeBetaProject('g1e', { changelog: SAMPLE_CHANGELOG });
  buildStore.mutateVersion(db, v.id, (x) => {
    x.beta = { status: 'testing', version: '9.9.9', build: '179', sku: 'com.example.app' };
  });
  const ad = makeRetryAdapter({});
  const final = await betaFlow.autoSyncWhatsNew({
    dataDir: db, verId: v.id, projectRoot: project, version: '9.9.9', adapter: ad,
    attempts: 4, intervalMs: 1, sleep: realSleep,
  });
  assert.equal(final.infoSync.state, 'missing', JSON.stringify(final.infoSync));
  assert.equal(ad.calls.info, 0);
});

/* ---------- G2 runBetaPush 接线 ---------- */

t('G2 runBetaPush VALID 后自动同步带重试：首次瞬时失败 → 等待后自动补写 synced（构建保持 testing）', async () => {
  const { db, v, project } = makeBetaProject('g2', { changelog: SAMPLE_CHANGELOG });
  const ad = makeRetryAdapter({
    infoScript: [
      { ok: false, issues: ['未在 ASC 查到构建 1.0.1 (179)：请先推送构建'] },
      { ok: true, issues: [] },
    ],
  });
  const final = await betaFlow.runBetaPush({
    dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad,
    wait: { pollMs: 5, maxMs: 2000 },
    syncRetry: { attempts: 3, intervalMs: 5, sleep: realSleep },
  });
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing');
  const info = await waitInfoState(db, v.id, ['synced', 'failed']);
  assert.equal(info.state, 'synced', JSON.stringify(info), '瞬时失败后自动补写成功');
  assert.equal(ad.calls.info, 2, '自动重试恰好补写一次');
  assert.match(String(ad.infoArgs[1]?.whatsNew || ''), /修复 What's New 同步失败无重试的问题/);
});

/* ---------- G3 界面失败可见与手动重试入口 ---------- */

t('G3a build.js 失败状态行与重试入口：failed 提示 + data-beta-wn-retry 按钮渲染；syncing+retry 进度行；doBetaWnSync 动作与事件绑定恢复', () => {
  assert.match(viewAndActions(buildJs, "build"), /renderBetaWnSync/, '同步状态行渲染函数');
  assert.match(viewAndActions(buildJs, "build"), /What's New 自动同步未完成：/, 'failed 提示文案');
  assert.match(viewAndActions(buildJs, "build"), /data-beta-wn-retry/, '手动重试按钮（全新标识，不复用已删除的 data-beta-info）');
  assert.match(viewAndActions(buildJs, "build"), /What's New 自动同步重试中（第/, '自动重试进度行');
  assert.match(viewAndActions(buildJs, "build"), /doBetaWnSync/, '重试动作函数');
  assert.match(viewAndActions(buildJs, "build"), /\/api\/build\/version\/beta\/info/, '复用服务端 /beta/info 路由（界面入口恢复）');
  assert.match(viewAndActions(buildJs, "build"), /\[data-beta-wn-retry\]/, '事件绑定接线');
});

t('G3b BUG-20260930-008 删除断言不回退：旧容器 / 旧动作 / 旧文案不复活', () => {
  assert.ok(!viewAndActions(buildJs, "build").includes('bld-beta-wn'), 'bld-beta-wn 容器不复活');
  assert.ok(!viewAndActions(buildJs, "build").includes('data-beta-info'), 'data-beta-info 不复活');
  assert.ok(!viewAndActions(buildJs, "build").includes('doBetaInfoSync'), 'doBetaInfoSync 不复活');
  assert.ok(!viewAndActions(buildJs, "build").includes("同步 What's New 到 ASC"), '旧按钮文案不复活');
  assert.ok(!viewAndActions(buildJs, "build").includes('已同步（来源：'), '常态 synced 展示不复活（BUG-20260930-008 口径：常态不上界面）');
  assert.ok(!viewAndActions(buildJs, "build").includes('版本信息同步失败'), '旧 toast 文案不复活');
});

t('G3c betaView 透传 infoSync.retry（进度字段原样透出前端）', () => {
  const view = betaFlow.betaView({ beta: { status: 'testing', build: '179', infoSync: { state: 'syncing', at: 'x', retry: { attempt: 2, maxAttempts: 6, lastError: '明细资源' } } } });
  assert.deepEqual(view.infoSync?.retry, { attempt: 2, maxAttempts: 6, lastError: '明细资源' });
});

/* ---------- G4 i18n 中英同步 ---------- */

t('G4a 新增词条入 EN / EN_DYNAMIC 且值无中文；「重试同步」沿用既有词条', () => {
  const { EN, EN_DYNAMIC } = I18N._dict;
  const needEN = ['重试同步', "✓ What's New 已重新写入 ASC（内容取自 CHANGELOG 当前版本小节）"];
  const needDyn = [
    "✕ What's New 自动同步未完成：◇",
    "△ What's New 自动同步重试中（第 ◇/◇ 次）：上次失败：◇",
    "△ What's New 未写入：◇",
    "✕ What's New 重试未成功：◇（可稍后重试）",
    "✕ What's New 重试请求失败：◇",
  ];
  const missing = [...needEN.filter((k) => !(k in EN)), ...needDyn.filter((k) => !(k in EN_DYNAMIC))];
  assert.deepEqual(missing, [], `缺少词条：${missing.join('、')}`);
  for (const k of needEN) assert.ok(!/[\u4e00-\u9fff]/.test(EN[k]), `EN 值不含中文：${k}`);
  for (const k of needDyn) assert.ok(!/[\u4e00-\u9fff]/.test(EN_DYNAMIC[k]), `EN_DYNAMIC 值不含中文：${k}`);
});

t('G4b BUG-20260930-008 清理的词条不复活；i18n 注释含本单锚点', () => {
  const { EN, EN_DYNAMIC } = I18N._dict;
  for (const gone of ["What's New（自动取 CHANGELOG 同步到 TestFlight）", "同步 What's New 到 ASC", "✓ What's New 已同步到 ASC", '△ 未找到 CHANGELOG 对应版本小节（不写空文本）']) {
    assert.ok(!(gone in EN), `已清理词条不复活：${gone}`);
  }
  for (const gone of ["✕ What's New 同步失败：◇", '✕ 版本信息同步失败：◇', '✓ 已同步（来源：◇）']) {
    assert.ok(!(gone in EN_DYNAMIC), `已清理动态词条不复活：${gone}`);
  }
  assert.ok(i18nSrc.includes('BUG-20260930-009'), 'i18n 有本条目注释锚点');
});

/* ---------- 运行 ---------- */

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✕ ${name}\n  ${e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n  ') : e}`);
  }
}
console.log(`\n共 ${cases.length} 例${failed ? `，失败 ${failed} 例` : '，全部通过'}`);
process.exit(failed ? 1 : 0);
