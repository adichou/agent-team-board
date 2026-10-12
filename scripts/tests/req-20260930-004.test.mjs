#!/usr/bin/env node
import { functionSource, viewAndActions } from './view-action-source.mjs';
// REQ-20260930-004 内测任务支持重新上传（新构建号）—— 测试 G1~G4：
//   G1 状态机：testing 态重新上传全程 / failed（INVALID）出新构建 / 双入口分叉 /
//      构建号必异 / 构建失败不错位 / 并发防重复 / 留痕多轮累积 / 前置校验 / 恢复语义；
//   G2 视图与既有能力：betaView.rebuildable / buildHistory / nextStep 与 What's New、
//      上架自动化随最新构建；
//   G3 服务端与前端装配：/beta/rebuild 路由、双入口按钮与二次确认、构建历史展示、i18n；
//   G4 零回归由 npm test 全量覆盖（req-20260929-004 / req-20260930-003 等不在本地重复）。
// 用法：node scripts/tests/req-20260930-004.test.mjs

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
const serverSrc = fs.readFileSync(path.join(webRoot, '..', 'server.mjs'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(webRoot, 'i18n.js'), 'utf8');
const I18N = globalThis.ATBI18N;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-30004-'));

/* ---------- 模拟适配器（外部系统隔离；显式 simulated） ---------- */

// 在 REQ-20260929-004 模拟适配器基础上补本条目断言所需记录：
//   pushArgs（每次构建上传收到的 build 号）、uploadId 递增（每次上传新标识）、
//   infoArgs（updateBetaInfo 收到的 build / whatsNew）、storefrontArgs（收到的 build）、
//   pushGate（挂起构建上传，供并发 / 中间态用例）。
function makeSimAdapter({ processing = { state: 'VALID' }, uploadOk = true, infoOk = true } = {}) {
  const calls = { push: 0, query: 0, info: 0, storefront: {} };
  const pushArgs = [];
  const infoArgs = [];
  const storefrontArgs = [];
  let pushGate = null; // 置为 promise 时构建上传挂起，供并发用例
  const ad = {
    real: false, calls, pushArgs, infoArgs, storefrontArgs,
    processing, uploadOk, infoOk, // 可变配置（测试中途改写模拟行为，经属性赋值生效）
    set pushGateOverride(g) { pushGate = g; },
    async checkCredentials() { return { configured: true, issues: [] }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app' }; },
    async pushBetaBuild(args) {
      calls.push += 1;
      pushArgs.push(args);
      if (pushGate) await pushGate;
      if (!ad.uploadOk) throw new Error('构建失败：模拟（simulated）');
      return { uploadId: `sim-upload-${calls.push}`, ascEntry: 'https://asc.example/apps/1', testFlightUrl: 'https://asc.example/apps/1/testflight' };
    },
    async queryBetaProcessing() { calls.query += 1; return ad.processing; },
    async updateBetaInfo(args) {
      calls.info += 1;
      infoArgs.push(args);
      return ad.infoOk ? { ok: true, issues: [] } : { ok: false, issues: ['写入失败：模拟（simulated）'] };
    },
    async runStorefrontItem(args) {
      calls.storefront[args.key] = (calls.storefront[args.key] || 0) + 1;
      storefrontArgs.push(args);
      return { ok: true, detail: '模拟完成（simulated）' };
    },
    async fetchReleaseStatus() { return { reviewState: 'ready', reviewStateLabel: '待提审', ascEntry: 'https://asc.example/apps/1' }; },
  };
  return ad;
}

const H1 = 'a'.repeat(40);

function makeBetaProject(name, { changelog = null, version = '1.0.1' } = {}) {
  const project = path.join(root, name);
  fs.mkdirSync(project, { recursive: true });
  if (changelog != null) fs.writeFileSync(path.join(project, 'CHANGELOG.md'), changelog);
  const db = path.join(project, 'agent-team-board');
  const v = buildStore.createVersion(db, {
    name: '内测版本', version,
    items: [{ itemId: 'REQ-20260930-004', commits: [H1] }],
  });
  return { db, v, project };
}

const SAMPLE_CHANGELOG = `# 更新日志

## 1.0.1 内测修复补丁

- 修复全屏浏览滑动方向

[1.0.1]: https://example.com/compare/1.0.0...1.0.1
`;

function makeGate() {
  let open = null;
  const promise = new Promise((r) => { open = r; });
  return { promise, open: () => open() };
}

// 通用轮询等待（fire-and-forget 异步落账断言用）。
async function waitFor(fn, timeoutMs = 3000, what = '条件') {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    let r;
    try { r = fn(); } catch { r = false; }
    if (r) return r;
    if (Date.now() >= deadline) throw new Error(`等待${what}超时`);
    await new Promise((r2) => setTimeout(r2, 10));
  }
}

// 推送一次到 testing（可控构建号，供重新上传用例准备旧构建）。
async function pushToTesting(p, { build = '1001', adapter = null } = {}) {
  const ad = adapter || makeSimAdapter();
  const final = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', build,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing', JSON.stringify(final.beta));
  return { final, ad };
}

/* ---------- G1 状态机与重新上传核心 ---------- */

t('G1a testing 态重新上传全程：testing → pushing(stage=build) → processing → testing；重新走构建上传；新构建号必异于旧值；版本号保持；uploadId 更新', async () => {
  const p = makeBetaProject('g1a');
  const { ad } = await pushToTesting(p, { build: '1001' });
  assert.equal(ad.calls.push, 1);
  // 重新上传：构建上传挂起，读取中间态（阶段进度回退重走）
  const gate = makeGate();
  ad.pushGateOverride = gate.promise;
  const rebuilding = betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  const mid = await waitFor(() => {
    const b = buildStore.readVersion(p.db, p.v.id).beta;
    return b.status === 'pushing' && b.stage === 'build' ? b : null;
  }, 2000, 'pushing(stage=build) 中间态');
  assert.equal(mid.build, '1001', '构建未成功前当前构建号保持旧值（不错位）');
  gate.open();
  const final = await rebuilding;
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing');
  assert.equal(ad.calls.push, 2, '重新上传重新走构建上传');
  const newBuild = final.beta.build;
  assert.notEqual(newBuild, '1001', '新构建号必异于上一构建号');
  assert.match(newBuild, /^\d+$/, '时间戳口径自动生成');
  assert.equal(final.beta.version, '1.0.1', '版本号保持版本计划值不变');
  assert.equal(final.beta.uploadId, 'sim-upload-2', 'uploadId 更新为新上传');
  assert.equal(final.beta.simulated, true, '模拟运行显式标注 simulated');
});

t('G1b failed（INVALID）态重新上传：不再死循环查询失效上传——rebuild 重新构建出新构建继续流程到 testing，旧构建号 / uploadId 落 buildHistory 留痕', async () => {
  const p = makeBetaProject('g1b');
  const ad = makeSimAdapter({ processing: { state: 'INVALID', reason: '无效的二进制（模拟）' } });
  const first = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', build: '1001',
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(first.ok, false);
  assert.equal(first.beta.status, 'failed');
  assert.equal(ad.calls.push, 1);
  // 重新构建上传：出新构建，处理结果改 VALID → testing
  ad.processing = { state: 'VALID' };
  const final = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing');
  assert.equal(ad.calls.push, 2, '重新构建（不再反复查询失效上传）');
  assert.notEqual(final.beta.build, '1001');
  const b = buildStore.readVersion(p.db, p.v.id).beta;
  assert.ok(Array.isArray(b.buildHistory) && b.buildHistory.length === 1, JSON.stringify(b.buildHistory));
  assert.equal(b.buildHistory[0].build, '1001', '上一构建号留痕');
  assert.equal(b.buildHistory[0].uploadId, 'sim-upload-1', '上一 uploadId 留痕（不静默丢弃）');
  assert.ok(b.buildHistory[0].replacedAt, '记录轮替时点');
});

t('G1c failed 态双入口分叉：「重试推送」不重复上传（查询既有上传）、「重新构建上传」push 次数 +1 出新构建', async () => {
  const p = makeBetaProject('g1c');
  const ad = makeSimAdapter({ processing: { state: 'INVALID', reason: 'x' } });
  await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', build: '1001',
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(ad.calls.push, 1);
  // 入口一：重试推送（既有恢复语义不变）——只查询既有上传，push 次数不增加，仍 INVALID → failed
  const retry = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1',
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(retry.ok, false);
  assert.equal(retry.beta.status, 'failed');
  assert.equal(ad.calls.push, 1, '重试推送不重复上传');
  assert.equal(ad.calls.query >= 2, true, '重试推送查询既有上传');
  // 入口二：重新构建上传——push +1，出新构建
  ad.processing = { state: 'VALID' };
  const rebuild = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(rebuild.ok, true, JSON.stringify(rebuild.beta));
  assert.equal(ad.calls.push, 2, '重新构建上传重新构建');
  assert.notEqual(rebuild.beta.build, '1001');
  assert.equal(rebuild.beta.status, 'testing');
});

t('G1d 构建号必异于旧值：nextBuildNoOf 常规时间戳口径；与 prevBuild 相同（同秒）数字 +1 递增；非数字 prevBuild 也保证不同；连续两次调用必不同', () => {
  const tsNow = String(Math.floor(Date.now() / 1000));
  const r1 = betaFlow.nextBuildNoOf('1001');
  assert.notEqual(r1, '1001');
  assert.match(r1, /^\d+$/, '时间戳口径');
  // 同秒：prev 恰为当前时间戳 → 结果 +1
  const rSame = betaFlow.nextBuildNoOf(tsNow);
  assert.notEqual(rSame, tsNow, '同秒重传构建号必异');
  const n = Number(rSame);
  assert.ok(n === Number(tsNow) + 1 || n > Number(tsNow), '同秒场景数字递增（或已跨秒取新时间戳）');
  // 非数字 prevBuild：结果为时间戳（必然不同）
  assert.notEqual(betaFlow.nextBuildNoOf('abc'), 'abc');
  assert.match(betaFlow.nextBuildNoOf('abc'), /^\d+$/);
  // 连续两次调用必不同（多轮轮替不回退）
  const a = betaFlow.nextBuildNoOf('1001');
  const b = betaFlow.nextBuildNoOf(a);
  assert.notEqual(a, b);
});

t('G1e rebuild 构建失败不错位：上传失败 → failed 且 build / uploadId 仍为旧构建、buildHistory 未写；「重试推送」仍查询旧上传', async () => {
  const p = makeBetaProject('g1e');
  const ad = makeSimAdapter();
  await pushToTesting(p, { build: '1001', adapter: ad });
  // 重新上传但构建失败
  ad.uploadOk = false;
  const failed = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.beta.status, 'failed');
  assert.match(failed.beta.error.message, /构建失败/);
  const b = buildStore.readVersion(p.db, p.v.id).beta;
  assert.equal(b.build, '1001', '构建失败不写新构建号（界面不展示未上 ASC 的构建号）');
  assert.equal(b.uploadId, 'sim-upload-1', 'uploadId 保持旧上传');
  assert.ok(!Array.isArray(b.buildHistory) || b.buildHistory.length === 0, '未成功轮替不留痕');
  // 「重试推送」查询既有上传（VALID）→ testing 且构建号不变
  ad.uploadOk = true;
  ad.processing = { state: 'VALID' };
  const pushCountBeforeRetry = ad.calls.push;
  const retry = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1',
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(retry.ok, true, JSON.stringify(retry.beta));
  assert.equal(retry.beta.build, '1001', '重试查询旧上传，当前构建号与上传一致');
  assert.equal(ad.calls.push, pushCountBeforeRetry, '重试不重复上传');
});

t('G1f 并发防重复：rebuild 执行中再次 rebuild / push 均拒绝（「执行中，请勿重复触发」）；完成后可再次发起', async () => {
  const p = makeBetaProject('g1f');
  const ad = makeSimAdapter();
  await pushToTesting(p, { build: '1001', adapter: ad });
  const gate = makeGate();
  ad.pushGateOverride = gate.promise;
  const first = betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  await waitFor(() => buildStore.readVersion(p.db, p.v.id).beta.status === 'pushing', 2000, 'pushing 中间态');
  await assert.rejects(
    () => betaFlow.runBetaPush({ dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true, adapter: ad, wait: { pollMs: 5, maxMs: 500 } }),
    /执行中/,
    '执行中再次 rebuild 拒绝',
  );
  await assert.rejects(
    () => betaFlow.runBetaPush({ dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 500 } }),
    /执行中/,
    '执行中 push 拒绝（同一把锁互斥）',
  );
  assert.throws(() => betaFlow.assertBetaRebuildable(p.db, p.v.id), /执行中/, '前置校验同样拒绝并发');
  gate.open();
  const done1 = await first;
  assert.equal(done1.ok, true);
  // 完成后可再次发起（多轮）
  const done2 = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(done2.ok, true, JSON.stringify(done2.beta));
  assert.equal(done2.beta.status, 'testing');
});

t('G1g 留痕多轮累积：两次 rebuild → buildHistory 两条（各自含上一构建号 / uploadId / replacedAt），当前 build 为最新构建号', async () => {
  const p = makeBetaProject('g1g');
  const ad = makeSimAdapter();
  await pushToTesting(p, { build: '1001', adapter: ad });
  const r1 = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(r1.ok, true);
  const r2 = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(r2.ok, true, JSON.stringify(r2.beta));
  const b = buildStore.readVersion(p.db, p.v.id).beta;
  assert.equal(b.buildHistory.length, 2, '两轮留痕');
  assert.deepEqual(b.buildHistory.map((h) => h.build), ['1001', r1.beta.build], '按轮替顺序记录旧构建号');
  assert.deepEqual(b.buildHistory.map((h) => h.uploadId), ['sim-upload-1', 'sim-upload-2']);
  assert.ok(b.buildHistory.every((h) => h.replacedAt), '每轮记录轮替时点');
  assert.equal(b.build, r2.beta.build, '当前有效构建号为最新');
  assert.notEqual(b.build, r1.beta.build);
});

t('G1h 前置校验 assertBetaRebuildable：未推送过拒绝并指引先推送；已完成拒绝；校验通过不抛错', async () => {
  const p = makeBetaProject('g1h');
  // 未推送过（无 beta 记录）
  assert.throws(() => betaFlow.assertBetaRebuildable(p.db, p.v.id), /尚未推送过构建.*推送到 TestFlight/);
  // failed 但从未上传成功（无 build / uploadId）
  buildStore.mutateVersion(p.db, p.v.id, (r) => {
    r.beta = { status: 'failed', version: '1.0.1', error: { message: '凭据未配置' } };
  });
  assert.throws(() => betaFlow.assertBetaRebuildable(p.db, p.v.id), /尚未推送过构建/);
  // 已完成（done）
  buildStore.mutateVersion(p.db, p.v.id, (r) => {
    r.beta = { status: 'done', build: '1001', uploadId: 'sim-upload-1', completedAt: '2026-09-30T10:00:00.000Z' };
  });
  assert.throws(() => betaFlow.assertBetaRebuildable(p.db, p.v.id), /已完成/);
  // testing 且推送过 → 通过；runBetaPush rebuild 路径同样放行
  buildStore.mutateVersion(p.db, p.v.id, (r) => {
    r.beta = { status: 'testing', build: '1001', uploadId: 'sim-upload-1', sku: 'com.example.app', version: '1.0.1' };
  });
  betaFlow.assertBetaRebuildable(p.db, p.v.id);
  const r = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: makeSimAdapter(), wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(r.ok, true, JSON.stringify(r.beta));
});

t('G1i 服务重启恢复语义保持：rebuild 中断（pushing 无内存活动）→ recoverBeta 置 failed、uploadId 保留（旧值），重试不重复上传', async () => {
  const p = makeBetaProject('g1i');
  const ad = makeSimAdapter();
  await pushToTesting(p, { build: '1001', adapter: ad });
  // 模拟 rebuild 进行中服务重启：直接落 pushing 中断态（build 阶段，新上传未成功）
  buildStore.mutateVersion(p.db, p.v.id, (r) => {
    r.beta = { ...r.beta, status: 'pushing', stage: 'build', error: null };
  });
  betaFlow.recoverBeta(p.db);
  const b = buildStore.readVersion(p.db, p.v.id).beta;
  assert.equal(b.status, 'failed', '中断置 failed（可重试）');
  assert.match(b.error.message, /服务中断/);
  assert.equal(b.uploadId, 'sim-upload-1', '中断不清除上传标识');
  assert.equal(b.build, '1001', '当前构建号与保留的上传一致');
  // 重试（既有恢复语义）：查询既有上传，不重复上传
  ad.processing = { state: 'VALID' };
  const retry = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1',
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(retry.ok, true, JSON.stringify(retry.beta));
  assert.equal(ad.calls.push, 1, '重试不重复上传');
});

/* ---------- G2 视图与既有能力对新构建生效 ---------- */

t('G2a betaView.rebuildable：testing / failed（且推送过、未完成）→ true；idle / pushing / processing / done / 未推送过的 failed → false；既有 button 口径不变', () => {
  const mk = (beta) => betaFlow.betaView({ beta });
  assert.equal(mk({ status: 'testing', build: '1001' }).rebuildable, true, 'testing 可重新上传');
  assert.equal(mk({ status: 'failed', build: '1001', uploadId: 'u1' }).rebuildable, true, 'failed 可重新上传');
  assert.equal(mk(null).rebuildable, false, 'idle 不可');
  assert.equal(mk({ status: 'pushing', build: '1001' }).rebuildable, false, '推送中不可（防重复）');
  assert.equal(mk({ status: 'processing', build: '1001' }).rebuildable, false, '等待处理不可');
  assert.equal(mk({ status: 'done', build: '1001', completedAt: '2026-09-30T00:00:00.000Z' }).rebuildable, false, 'done 不可（默认口径）');
  assert.equal(mk({ status: 'failed' }).rebuildable, false, '未推送过的 failed 不可（指引直接推送）');
  // 既有 button / canComplete 口径不变
  assert.equal(mk({ status: 'testing', build: '1001' }).button, 'complete');
  assert.equal(mk({ status: 'failed', build: '1001' }).button, 'push');
  assert.equal(mk({ status: 'testing' }).canComplete, true);
});

t('G2b betaView.buildHistory 透出：原始记录透传；无记录 → 空数组', () => {
  const mk = (beta) => betaFlow.betaView({ beta });
  assert.deepEqual(mk(null).buildHistory, []);
  assert.deepEqual(mk({ status: 'testing' }).buildHistory, []);
  const hist = [{ build: '1001', uploadId: 'sim-upload-1', replacedAt: '2026-09-30T09:00:00.000Z' }];
  assert.deepEqual(mk({ status: 'testing', build: '1002', buildHistory: hist }).buildHistory, hist);
});

t('G2c 既有能力对新构建生效：nextStep.build 为新构建号；What\'s New 自动同步对新构建触发（updateBetaInfo 收到新 build）；上架自动化使用最新构建号', async () => {
  const p = makeBetaProject('g2c', { changelog: SAMPLE_CHANGELOG });
  const ad = makeSimAdapter();
  await pushToTesting(p, { build: '1001', adapter: ad });
  await waitFor(() => ad.infoArgs.length >= 1, 3000, '首轮 What\'s New 自动同步');
  const r = await betaFlow.runBetaPush({
    dataDir: p.db, verId: p.v.id, projectRoot: p.project, version: '1.0.1', rebuild: true,
    adapter: ad, wait: { pollMs: 5, maxMs: 2000 },
  });
  assert.equal(r.ok, true, JSON.stringify(r.beta));
  const newBuild = r.beta.build;
  assert.notEqual(newBuild, '1001', '走重新上传出新构建号（用例本身须驱动 rebuild 路径）');
  // 下一步指引随新构建刷新
  const view = betaFlow.betaView(buildStore.readVersion(p.db, p.v.id));
  assert.equal(view.nextStep?.build, newBuild, '指引展示新构建号');
  // What's New 自动同步对新构建触发（fire-and-forget，等待第二次 infoArgs 落定）
  await waitFor(() => ad.infoArgs.length >= 2, 3000, '新构建 What\'s New 自动同步');
  assert.equal(ad.infoArgs[ad.infoArgs.length - 1].build, newBuild, 'updateBetaInfo 收到新构建号');
  assert.match(String(ad.infoArgs[ad.infoArgs.length - 1].whatsNew || ''), /修复全屏浏览滑动方向/, '仍取 CHANGELOG 小节');
  assert.equal(buildStore.readVersion(p.db, p.v.id).beta.whatsNew !== null, true);
  // 上架自动化随最新有效构建走
  const sf = await betaFlow.runStorefront({ dataDir: p.db, verId: p.v.id, adapter: ad });
  assert.ok(sf.items.every((x) => x.state === 'done'), JSON.stringify(sf.items));
  const enc = ad.storefrontArgs.filter((x) => x.key === 'encryption');
  const link = ad.storefrontArgs.filter((x) => x.key === 'build-link');
  assert.ok(enc.every((x) => x.build === newBuild), `加密声明用最新构建：${JSON.stringify(enc.map((x) => x.build))}`);
  assert.ok(link.every((x) => x.build === newBuild), `构建关联用最新构建：${JSON.stringify(link.map((x) => x.build))}`);
});

/* ---------- G3 服务端与前端装配 ---------- */

t('G3a 服务端接线：/api/build/version/beta/rebuild 路由——目标校验 / planVersionOf + assertPlanVersion / assertBetaRebuildable 先行校验 / rebuild: true / 不接收 body.build / fire-and-forget', () => {
  const i = serverSrc.indexOf("pathname === '/api/build/version/beta/rebuild'");
  assert.ok(i >= 0, 'server.mjs 缺少 /beta/rebuild 路由');
  const j = serverSrc.indexOf("if (req.method === 'POST'", i + 10);
  const block = serverSrc.slice(i, j > 0 ? j : undefined);
  assert.match(block, /app-store/, '上架目标校验');
  assert.match(block, /planVersionOf/, '版本号强制取版本计划值');
  assert.match(block, /assertPlanVersion/, '拒绝外部传入不同 version');
  assert.match(block, /assertBetaRebuildable/, '重新上传前置校验同步执行（4xx 明确反馈）');
  assert.match(block, /rebuild:\s*true/, '以 rebuild 语义执行');
  assert.doesNotMatch(block, /body\.build/, '不接收外部 build（构建号自动生成）');
  assert.match(block, /void betaFlow\.runBetaPush/, 'fire-and-forget（进度经轮询读取）');
});

t('G3b 前端装配：data-beta-rebuild 双入口按钮（testing「重新上传新构建」/ failed「重新构建上传」）、二次确认弹窗（新构建号预览 + 影响说明）、构建历史展示、busy 禁用', () => {
  assert.match(viewAndActions(buildJs, "build"), /data-beta-rebuild/, '重新上传按钮动作');
  assert.match(viewAndActions(buildJs, "build"), /重新上传新构建/, 'testing 态按钮文案');
  assert.match(viewAndActions(buildJs, "build"), /重新构建上传/, 'failed 态按钮文案');
  assert.match(viewAndActions(buildJs, "build"), /重试推送.*查询既有上传|查询既有上传/, '双入口区分说明（重试=查询既有上传）');
  assert.match(viewAndActions(buildJs, "build"), /renderBetaRebuildConfirm/, '二次确认弹窗渲染');
  assert.match(viewAndActions(buildJs, "build"), /bldBetaRebuildGo/, '确认按钮');
  assert.match(viewAndActions(buildJs, "build"), /bldBetaRebuildCancel/, '取消按钮');
  assert.match(viewAndActions(buildJs, "build"), /previewNextBuild/, '新构建号预览（前端同口径纯函数）');
  assert.match(viewAndActions(buildJs, "build"), /必不同于当前/, '预览注明必不同于当前构建号');
  assert.match(viewAndActions(buildJs, "build"), /构建耗时数分钟/, '影响说明（构建耗时）');
  assert.match(viewAndActions(buildJs, "build"), /版本号保持版本计划值不变/, '影响说明（版本号不变）');
  assert.match(viewAndActions(buildJs, "build"), /旧构建在 ASC 后台保留/, '影响说明（旧构建保留）');
  assert.match(viewAndActions(buildJs, "build"), /buildHistory/, '构建历史数据渲染');
  assert.match(viewAndActions(buildJs, "build"), /已轮替/, '已轮替标注');
  assert.match(viewAndActions(buildJs, "build"), /beta\/rebuild/, '提交到 /beta/rebuild 接口');
  assert.match(viewAndActions(buildJs, "build"), /betaRebuildConfirm/, '弹窗开关状态');
  // busy 禁用（rebuild 按钮随 busy 禁用防重复触发）
  const btnRe = /data-beta-rebuild="\$\{esc\(v\.id\)\}"\$\{busy \? ' disabled' : ''\}/;
  assert.ok(btnRe.test(buildJs), '重新上传按钮随 busy 禁用');
});

t('G3c i18n 中英同步：新增词条入 EN / EN_DYNAMIC（◇ 句走动态词典），EN 值不含中文', () => {
  const { EN, EN_DYNAMIC } = I18N._dict;
  const needEN = [
    '重新上传新构建', '重新构建上传', '确认重新上传', '构建历史', '（已轮替）', '（当前）',
    '✓ 重新上传已开始：将生成新构建号，阶段进度在本页轮询展示',
    '重试推送＝查询既有上传（不重复上传，适用等待超时 / 服务中断恢复）；重新构建上传＝生成新构建号（适用 ASC 处理失败 INVALID 等旧构建已失效场景）。',
  ];
  const needDyn = [
    '重新上传新构建确认（◇）',
    '将重新构建并生成新构建号（预览 ◇，以实际执行时自动生成为准，必不同于当前 ◇）；构建耗时数分钟，期间阶段进度将回退重走。',
    '版本号保持版本计划值不变（◇）；旧构建在 ASC 后台保留，构建历史会留痕。',
    '✕ 重新上传启动失败：◇',
  ];
  const missing = [...needEN.filter((k) => !(k in EN)), ...needDyn.filter((k) => !(k in EN_DYNAMIC))];
  assert.deepEqual(missing, [], `缺少词条：${missing.join('、')}`);
  for (const k of needEN) assert.ok(!/[\u4e00-\u9fff]/.test(EN[k]), `EN 值不含中文：${k}`);
  for (const k of needDyn) assert.ok(!/[\u4e00-\u9fff]/.test(EN_DYNAMIC[k]), `EN_DYNAMIC 值不含中文：${k}`);
  assert.ok(i18nSrc.includes('REQ-20260930-004'), 'i18n 有本条目注释锚点');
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
