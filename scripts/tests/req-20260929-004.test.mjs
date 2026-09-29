// REQ-20260929-004：针对 Apple 系应用，在发布模块中支持内测和上架流程——
// 设置「上架目标」（App Store / 不涉及，默认不涉及，按项目保存）→ 版本计划六步页签
//（文档合并后插入「内测」）→ 内测页签对接 ASC（推送 TestFlight 等 VALID、版本信息同步、
// ASC 链接、内测完成落账）→ 发布页上架区域（ASC 可自动化配置项逐项执行，重试只跑未完成项）
// → 发布检查追加「ASC 上架状态」检测项（已上线才通过）；「不涉及」时全部行为与现状一致
//（零回归）。外部系统经适配器隔离；模拟运行显式 simulated；凭据只引用不落盘。
// 用法：node scripts/tests/req-20260929-004.test.mjs
const cases = [];
const t = (name, fn) => cases.push([name, fn]);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from '../lib/build-publish-store.mjs';
import * as buildStore from '../lib/build-store.mjs';
import * as flow from '../lib/publish-flow.mjs';
import * as betaFlow from '../lib/beta-flow.mjs';
import * as publish from '../lib/build-publish.mjs';
import { buildPublishApi } from '../lib/build-publish-api.mjs';
import { makeProject, makeVersion } from './lib/build-publish-fixture.mjs';
import '../web/i18n.js';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const buildJs = fs.readFileSync(path.join(webRoot, 'build.js'), 'utf8');
const appJs = fs.readFileSync(path.join(webRoot, 'app.js'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(webRoot, 'i18n.js'), 'utf8');
const I18N = globalThis.ATBI18N;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-29004-'));
process.env.ATB_BUILD_PUBLISH_CONFIG = path.join(root, 'global.json'); // 全局配置指向临时文件

/* ---------- 模拟适配器（外部系统隔离；显式 simulated） ---------- */

function makeSimAdapter({
  processing = { state: 'VALID' },
  processingSeq = null,
  released = 'released',
  uploadOk = true,
  credConfigured = true,
  failItemKey = null,
} = {}) {
  const calls = { push: 0, query: 0, info: 0, storefront: {}, fetch: 0 };
  const cfg = { processing, processingSeq, released, uploadOk, credConfigured, failItemKey };
  let seqIdx = 0;
  const ad = {
    real: false, calls,
    async checkCredentials() { return { configured: cfg.credConfigured, issues: cfg.credConfigured ? [] : ['未找到 ~/.appstoreconnect/config.json'], reference: '~/.appstoreconnect/config.json' }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app' }; },
    async pushBetaBuild() {
      calls.push += 1;
      if (!cfg.uploadOk) throw new Error('上传失败：模拟（simulated）');
      return { uploadId: 'sim-upload-1' };
    },
    async queryBetaProcessing() {
      calls.query += 1;
      if (Array.isArray(cfg.processingSeq)) return cfg.processingSeq[Math.min(seqIdx++, cfg.processingSeq.length - 1)];
      return cfg.processing;
    },
    async updateBetaInfo() { calls.info += 1; return { ok: true, issues: [] }; },
    async runStorefrontItem({ key }) {
      calls.storefront[key] = (calls.storefront[key] || 0) + 1;
      if (key === cfg.failItemKey) throw new Error('该项需要人工处理：模拟失败（simulated）');
      return { ok: true, detail: '模拟完成（simulated）' };
    },
    async fetchReleaseStatus() {
      calls.fetch += 1;
      return { reviewState: cfg.released, reviewStateLabel: cfg.released === 'released' ? '已上线' : '审核中', ascEntry: 'https://appstoreconnect.apple.com/apps/1' };
    },
  };
  // 可变配置经 getter/setter 暴露（测试中途改写模拟行为）
  for (const k of ['processing', 'processingSeq', 'released', 'uploadOk', 'credConfigured', 'failItemKey']) {
    Object.defineProperty(ad, k, { get: () => cfg[k], set: (v) => { cfg[k] = v; } });
  }
  return ad;
}

/* ---------- G1 上架目标设置（读写 / 默认值 / API） ---------- */

t('G1a 上架目标缺省值 none：未配置 / 非法值 / 配置缺失均回退 none', () => {
  assert.equal(store.releaseTargetOf(store.readConfig(), 'proj-a'), 'none');
  assert.equal(store.releaseTargetOf(null, 'proj-a'), 'none');
  assert.equal(store.releaseTargetOf({ releaseTargets: { 'proj-a': 'google-play' } }, 'proj-a'), 'none', '非法取值不透出');
});

t('G1b 设置按项目保存：saveReleaseTarget 写入 app-store 并读回；非法值整体拒绝不改盘', () => {
  const cfg = store.saveReleaseTarget('proj-a', 'app-store');
  assert.equal(cfg.releaseTargets['proj-a'], 'app-store');
  assert.equal(store.releaseTargetOf(cfg, 'proj-a'), 'app-store');
  const before = JSON.stringify(store.readConfig());
  assert.throws(() => store.saveReleaseTarget('proj-a', 'dmg'), /上架目标位置非法/);
  assert.equal(JSON.stringify(store.readConfig()), before, '非法值整体拒绝，不产生半截配置');
  // 保存 none = 清除映射（回到默认）
  store.saveReleaseTarget('proj-a', 'none');
  assert.equal(store.releaseTargetOf(store.readConfig(), 'proj-a'), 'none');
});

t('G1c API 透出：config GET 返回 projectReleaseTarget / ascConfigured；POST releaseTarget 持久化并回显', async () => {
  const g = await buildPublishApi({ method: 'GET', pathname: '/api/build-publish/config', root: '/w/proj-a', body: {} });
  assert.equal(g.projectReleaseTarget, 'none');
  assert.equal(typeof g.ascConfigured, 'boolean');
  const saved = await buildPublishApi({ method: 'POST', pathname: '/api/build-publish/config', root: '/w/proj-a', body: { releaseTarget: 'app-store' } });
  assert.equal(saved.projectReleaseTarget, 'app-store');
  assert.equal(store.readConfig().releaseTargets['proj-a'], 'app-store');
});

/* ---------- G2 六步门禁（含「不涉及」零回归） ---------- */

const H1 = 'a'.repeat(40);
const mkV = (extra = {}) => ({
  id: 'BLD-20260929-001', status: 'draft',
  items: [{ itemId: 'REQ-20260929-099', commit: H1 }],
  ...extra,
});

t('G2a 六步常量：PUBLISH_STEPS_BETA 六步且 beta 在 docmerge 之后、release 之前；publishStepsFor 按目标取清单', () => {
  assert.deepEqual(flow.PUBLISH_STEPS_BETA.map((s) => s.key), ['plan', 'merge', 'docs', 'docmerge', 'beta', 'release']);
  assert.equal(flow.PUBLISH_STEPS_BETA.find((s) => s.key === 'beta').label, '内测');
  assert.deepEqual(flow.publishStepsFor('app-store').map((s) => s.key), ['plan', 'merge', 'docs', 'docmerge', 'beta', 'release']);
  assert.deepEqual(flow.publishStepsFor('none').map((s) => s.key), ['plan', 'merge', 'docs', 'docmerge', 'release']);
  // 既有五步常量不变（零回归）
  assert.deepEqual(flow.PUBLISH_STEPS.map((s) => s.key), ['plan', 'merge', 'docs', 'docmerge', 'release']);
});

t('G2b 零回归：releaseTarget 缺省 / none 时第四参输出与既有三参调用完全一致（五步）', () => {
  const forms = [
    mkV({ status: 'merged' }),
    mkV({ status: 'merged', docsMerge: { commitHash: H1, mergedAt: '2026-09-29T10:00:00.000Z' } }),
    mkV({ status: 'merging' }),
    mkV({ status: 'draft', items: [] }),
    mkV({ status: 'merged', release: { confirmedAt: '2026-09-29T11:00:00.000Z' } }),
  ];
  for (const v of forms) {
    for (const docsEval of [{ overall: 'committed' }, { overall: 'none' }]) {
      const base = flow.publishStepsState(v, docsEval);
      assert.deepEqual(flow.publishStepsState(v, docsEval, undefined, {}), base, '空 opts 应与缺省一致');
      assert.deepEqual(flow.publishStepsState(v, docsEval, undefined, { releaseTarget: 'none' }), base, 'none 应与缺省一致');
    }
  }
});

t('G2c beta 门禁：app-store + 文档合并未完成 → beta 锁定（原因含「文档合并」）；docsMerge 落账 → 解锁', () => {
  const committed = { overall: 'committed' };
  let steps = flow.publishStepsState(mkV({ status: 'merged' }), committed, false, { releaseTarget: 'app-store', betaDone: false });
  let beta = steps.find((s) => s.key === 'beta');
  assert.equal(beta.locked, true);
  assert.match(beta.reason, /文档合并/);
  steps = flow.publishStepsState(mkV({ status: 'merged', docsMerge: { commitHash: H1, mergedAt: '2026-09-29T10:00:00.000Z' } }), committed, false, { releaseTarget: 'app-store', betaDone: false });
  beta = steps.find((s) => s.key === 'beta');
  assert.equal(beta.locked, false);
  // merging / 已发布锁定（沿用既有锁定表达）
  for (const v of [mkV({ status: 'merging' }), mkV({ status: 'merged', release: { confirmedAt: '2026-09-29T11:00:00.000Z' }, docsMerge: { commitHash: H1 } })]) {
    const s = flow.publishStepsState(v, committed, v.release ? undefined : false, { releaseTarget: 'app-store', betaDone: true });
    assert.equal(s.find((x) => x.key === 'beta').locked, true, 'merging / 已发布时 beta 锁定');
  }
});

t('G2d release 门禁：app-store + 内测未完成 → release 锁定（原因含「内测」）；betaDone → 解锁；none 不受影响', () => {
  const committed = { overall: 'committed' };
  const merged = mkV({ status: 'merged', docsMerge: { commitHash: H1, mergedAt: '2026-09-29T10:00:00.000Z' } });
  let steps = flow.publishStepsState(merged, committed, false, { releaseTarget: 'app-store', betaDone: false });
  const rel = steps.find((s) => s.key === 'release');
  assert.equal(rel.locked, true);
  assert.match(rel.reason, /内测/);
  steps = flow.publishStepsState(merged, committed, false, { releaseTarget: 'app-store', betaDone: true });
  assert.equal(steps.find((s) => s.key === 'release').locked, false, '内测完成后 release 解锁');
  // none：同样形态 release 不因内测锁定（现状口径）
  const base = flow.publishStepsState(merged, committed);
  assert.equal(base.find((s) => s.key === 'release').locked, false);
  // betaDone 依据 v.beta.completedAt（服务端装配入参），此处直接验证求值纯函数口径
  steps = flow.publishStepsState(merged, committed, false, { releaseTarget: 'app-store', betaDone: !!(merged.beta && merged.beta.completedAt) });
  assert.equal(steps.find((s) => s.key === 'release').locked, true, '无 v.beta.completedAt 时仍锁定');
});

/* ---------- G3 内测任务状态机（模拟适配器） ---------- */

function makeBetaVersion(name = 'beta') {
  const project = path.join(root, name);
  fs.mkdirSync(project, { recursive: true });
  const db = path.join(project, 'agent-team-board');
  const v = buildStore.createVersion(db, {
    name: '内测版本', version: '1.0.1',
    items: [{ itemId: 'REQ-20260929-004', commits: [H1] }],
  });
  return { db, v };
}

t('G3a 内测推送 VALID 全程：idle → pushing → processing → testing，uploadId 落账，simulated 标注', async () => {
  const { db, v } = makeBetaVersion('beta-g3a');
  const ad = makeSimAdapter({ processingSeq: [{ state: 'PROCESSING' }, { state: 'VALID' }] });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3a'), version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing');
  assert.equal(final.beta.uploadId, 'sim-upload-1');
  assert.equal(final.beta.simulated, true, '模拟适配器运行显式标注 simulated');
  assert.equal(final.beta.sku, 'com.example.app');
  assert.equal(ad.calls.push, 1);
  assert.ok(ad.calls.query >= 2, '轮询等待 ASC 处理（PROCESSING → VALID）');
  // 视图求值：内测中 + 「内测完成」按钮可用
  const view = betaFlow.betaView(buildStore.readVersion(db, v.id));
  assert.equal(view.statusLabel, '内测中');
  assert.equal(view.button, 'complete');
  assert.equal(view.canComplete, true);
});

t('G3b INVALID 分支：ASC 处理 INVALID → failed 且错误含 INVALID 与原因，不误报成功；uploadId 保留', async () => {
  const { db, v } = makeBetaVersion('beta-g3b');
  const ad = makeSimAdapter({ processing: { state: 'INVALID', reason: '无效的二进制（模拟）' } });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3b'), version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, false);
  assert.equal(final.beta.status, 'failed');
  assert.match(final.beta.error.message, /INVALID/);
  assert.match(final.beta.error.message, /无效的二进制/);
  assert.equal(final.beta.uploadId, 'sim-upload-1', '失败保留上传标识（重试不重复上传）');
});

t('G3c 重试不重复上传：failed 后重跑（处理结果改 VALID）→ 上传调用次数不增加', async () => {
  const { db, v } = makeBetaVersion('beta-g3c');
  const ad = makeSimAdapter({ processing: { state: 'INVALID', reason: 'x' } });
  await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3c'), version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(ad.calls.push, 1);
  ad.processing = { state: 'VALID' };
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3c'), version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true);
  assert.equal(final.beta.status, 'testing');
  assert.equal(ad.calls.push, 1, '重试先查询已有上传，不重复上传');
});

t('G3d 凭据未配置：failed 并提示 ~/.appstoreconnect/config.json，不上传', async () => {
  const { db, v } = makeBetaVersion('beta-g3d');
  const ad = makeSimAdapter({ credConfigured: false });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3d'), version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 1000 } });
  assert.equal(final.ok, false);
  assert.equal(final.beta.status, 'failed');
  assert.match(final.beta.error.message, /appstoreconnect\/config\.json/);
  assert.equal(ad.calls.push, 0, '凭据未通过不上传');
});

t('G3e 防重复触发与完成后不可再推', async () => {
  const { db, v } = makeBetaVersion('beta-g3e');
  const ad = makeSimAdapter({ processingSeq: [{ state: 'PROCESSING' }, { state: 'VALID' }] });
  await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3e'), version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  betaFlow.completeBeta(db, v.id);
  assert.throws(() => { betaFlow.assertBetaIdle(db, v.id); }, /已完成/, 'completed 后不可再推（入参校验抛错）');
  await assert.rejects(
    () => betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: path.join(root, 'beta-g3e'), version: '1.0.1', adapter: makeSimAdapter(), wait: { pollMs: 5, maxMs: 500 } }),
    /已完成/,
  );
});

t('G3f 内测完成：仅 testing 可完成并落 completedAt；done 幂等；idle 拒绝', () => {
  const { db, v } = makeBetaVersion('beta-g3f');
  assert.throws(() => betaFlow.completeBeta(db, v.id), /VALID/, 'idle（未推送）不可完成');
  buildStore.mutateVersion(db, v.id, (r) => {
    r.beta = { status: 'testing', version: '1.0.1', sku: 'com.example.app' };
  });
  const done = betaFlow.completeBeta(db, v.id);
  assert.equal(done.beta.status, 'done');
  assert.ok(done.beta.completedAt, '记录完成时点');
  // 幂等：再次调用不抛错不重复改写
  const again = betaFlow.completeBeta(db, v.id);
  assert.equal(again.beta.completedAt, done.beta.completedAt);
  const view = betaFlow.betaView(done);
  assert.equal(view.statusLabel, '已完成');
  assert.equal(view.button, 'none', '完成后按钮转为完成态不可重复提交');
});

t('G3g 中断恢复：pushing / processing 且无内存活动 → recoverBeta 置 failed（服务中断可重试），不自动重跑', () => {
  const { db, v } = makeBetaVersion('beta-g3g');
  buildStore.mutateVersion(db, v.id, (r) => {
    r.beta = { status: 'processing', stage: 'wait', uploadId: 'sim-upload-1', sku: 'com.example.app', version: '1.0.1' };
  });
  betaFlow.recoverBeta(db);
  const b = buildStore.readVersion(db, v.id).beta;
  assert.equal(b.status, 'failed');
  assert.match(b.error.message, /服务中断/);
  assert.equal(b.uploadId, 'sim-upload-1', '中断不清除上传标识');
});

t('G3h 版本信息同步：成功 synced / 失败带原因；未推送（无 sku）→ 失败指引先推送', async () => {
  const { db, v } = makeBetaVersion('beta-g3h');
  // 未推送：无 sku
  let r = await betaFlow.syncBetaInfo({ dataDir: db, verId: v.id, version: '1.0.1', whatsNew: '修复若干问题', adapter: makeSimAdapter() });
  assert.equal(r.infoSync.state, 'failed');
  assert.match(r.infoSync.error, /推送/);
  // 已推送（testing）
  buildStore.mutateVersion(db, v.id, (x) => {
    x.beta = { status: 'testing', version: '1.0.1', sku: 'com.example.app' };
  });
  const ad = makeSimAdapter();
  r = await betaFlow.syncBetaInfo({ dataDir: db, verId: v.id, version: '1.0.1', whatsNew: '修复若干问题', adapter: ad });
  assert.equal(r.infoSync.state, 'synced');
  assert.equal(ad.calls.info, 1);
  // 失败反馈
  const ad2 = makeSimAdapter();
  ad2.updateBetaInfo = async () => ({ ok: false, issues: ['写入 What\x27s New 失败：模拟'] });
  r = await betaFlow.syncBetaInfo({ dataDir: db, verId: v.id, version: '1.0.1', whatsNew: 'x', adapter: ad2 });
  assert.equal(r.infoSync.state, 'failed');
  assert.match(r.infoSync.error, /失败/);
});

/* ---------- G4 上架自动化 ---------- */

function makeStorefrontVersion(name) {
  const { db, v } = makeBetaVersion(name);
  buildStore.mutateVersion(db, v.id, (r) => {
    r.beta = { status: 'done', completedAt: '2026-09-29T12:00:00.000Z', version: '1.0.1', build: '2026093001', sku: 'com.example.app', uploadId: 'sim-upload-1' };
  });
  return { db, v };
}

t('G4a 上架自动化全成功：四项全部 done、simulated 标注、released → 状态已上线', async () => {
  const { db, v } = makeStorefrontVersion('sf-g4a');
  const ad = makeSimAdapter({ released: 'released' });
  const sf = await betaFlow.runStorefront({ dataDir: db, verId: v.id, adapter: ad });
  assert.equal(sf.simulated, true);
  assert.ok(sf.items.every((x) => x.state === 'done'), JSON.stringify(sf.items));
  assert.equal(sf.status, 'released');
  assert.equal(sf.reviewStateLabel, '已上线');
  assert.ok(sf.ascEntry, '提供 ASC 版本页链接');
  const view = betaFlow.storefrontView(buildStore.readVersion(db, v.id));
  assert.equal(view.statusLabel, '已上线');
  assert.deepEqual(view.items.map((x) => x.key), betaFlow.STOREFRONT_ITEMS.map((x) => x.key));
});

t('G4b 部分失败与重试：单项失败 → partial；重试只执行未完成项（成功项调用次数不增加）', async () => {
  const { db, v } = makeStorefrontVersion('sf-g4b');
  const ad = makeSimAdapter({ failItemKey: 'privacy' });
  let sf = await betaFlow.runStorefront({ dataDir: db, verId: v.id, adapter: ad });
  assert.equal(sf.status, 'partial');
  assert.equal(sf.items.find((x) => x.key === 'privacy').state, 'failed');
  assert.match(sf.items.find((x) => x.key === 'privacy').detail, /人工处理|失败/);
  assert.equal(ad.calls.storefront['version-create'], 1);
  assert.equal(ad.calls.storefront['privacy'], 1);
  // 重试：privacy 修复，只重跑失败项
  ad.failItemKey = null;
  sf = await betaFlow.runStorefront({ dataDir: db, verId: v.id, adapter: ad });
  assert.equal(ad.calls.storefront['version-create'], 1, '已成功项不重复执行');
  assert.equal(ad.calls.storefront['encryption'], 1, '已成功项不重复执行');
  assert.equal(ad.calls.storefront['privacy'], 2, '失败项重试一次');
  assert.ok(sf.items.every((x) => x.state === 'done'));
});

t('G4c 未内测先上架：无 sku 时 runStorefront 明确指引先完成内测', async () => {
  const { db, v } = makeBetaVersion('sf-g4c');
  await assert.rejects(
    () => betaFlow.runStorefront({ dataDir: db, verId: v.id, adapter: makeSimAdapter() }),
    /内测/,
  );
});

/* ---------- G5 发布检测（ASC 上架状态项 + 零回归） ---------- */

async function precheckWith(fx, v, { adapter, releaseTarget }) {
  const run = await publish.create(fx.db, fx.project, v, '1.0.1');
  const checked = await publish.precheck(fx.db, fx.project, run.id, { adapter, releaseTarget });
  return { run, checked };
}

t('G5a 发布检测阻塞：app-store + 非 released → 「ASC 上架状态」不通过（含当前状态），precheck.ok=false', async () => {
  const fx = makeProject(root, 'pub-g5a');
  const v = makeVersion(fx, { itemId: 'REQ-20260929-004' });
  // 版本记录无内测数据（未定位应用）
  const ad = makeSimAdapter({ released: 'in_review' });
  const { checked } = await precheckWith(fx, v, { adapter: ad, releaseTarget: 'app-store' });
  const asc = checked.precheck.checks.find((c) => c.label === 'ASC 上架状态');
  assert.ok(asc, '检查项存在');
  assert.equal(asc.ok, false);
  assert.match(asc.detail, /内测/, '未内测时指引先完成内测');
  assert.equal(checked.precheck.ok, false, '阻塞发布');

  // 已内测但 ASC 未上线（审核中）
  buildStore.mutateVersion(fx.db, v.id, (r) => {
    r.beta = { status: 'done', completedAt: '2026-09-29T12:00:00.000Z', version: '1.0.1', sku: 'com.example.app' };
  });
  const ad2 = makeSimAdapter({ released: 'in_review' });
  const { checked: c2 } = await precheckWith(fx, v, { adapter: ad2, releaseTarget: 'app-store' });
  const asc2 = c2.precheck.checks.find((x) => x.label === 'ASC 上架状态');
  assert.equal(asc2.ok, false);
  assert.match(asc2.detail, /审核中/, '列出当前 ASC 状态');
  assert.equal(c2.precheck.ok, false);
});

t('G5b 发布检测通过：app-store + released → 检查项通过且 plan steps 含上架状态说明行', async () => {
  const fx = makeProject(root, 'pub-g5b');
  const v = makeVersion(fx, { itemId: 'REQ-20260929-004' });
  buildStore.mutateVersion(fx.db, v.id, (r) => {
    r.beta = { status: 'done', completedAt: '2026-09-29T12:00:00.000Z', version: '1.0.1', sku: 'com.example.app' };
  });
  const ad = makeSimAdapter({ released: 'released' });
  const { run, checked } = await precheckWith(fx, v, { adapter: ad, releaseTarget: 'app-store' });
  const asc = checked.precheck.checks.find((c) => c.label === 'ASC 上架状态');
  assert.equal(asc.ok, true);
  assert.equal(checked.precheck.ok, true, JSON.stringify(checked.precheck.checks));
  const plan = await publish.plan(fx.db, fx.project, run.id, { releaseTarget: 'app-store' });
  assert.ok(plan.steps.some((s) => /上架状态/.test(s) && /已上线|App Store/.test(s)), JSON.stringify(plan.steps));
});

t('G5c 零回归：none（缺省）→ checks 无 ASC 上架状态项、plan steps 无上架说明行', async () => {
  const fx = makeProject(root, 'pub-g5c');
  const v = makeVersion(fx, { itemId: 'REQ-20260929-004' });
  const { run, checked } = await precheckWith(fx, v, { adapter: makeSimAdapter(), releaseTarget: 'none' });
  assert.equal(checked.precheck.ok, true);
  assert.ok(!checked.precheck.checks.some((c) => c.label === 'ASC 上架状态'), '不涉及时不出现上架检测项');
  const plan = await publish.plan(fx.db, fx.project, run.id, {});
  assert.ok(!plan.steps.some((s) => /上架状态/.test(s)), JSON.stringify(plan.steps));
  assert.equal(plan.steps.length, 1, '与现状一致（仅 1 条状态更新计划）');
});

/* ---------- G6 前端与 i18n ---------- */

t('G6a 前端接线：build.js 支持六步（beta 内测）、内测页签渲染、发布页上架区域', () => {
  assert.match(buildJs, /beta:\s*'内测'/, 'STEP_LABEL 含 beta「内测」');
  assert.ok(buildJs.includes('renderBetaPane'), '存在内测页签渲染');
  assert.match(buildJs, /'plan',\s*'merge',\s*'docs',\s*'docmerge',\s*'beta',\s*'release'/, '导航合法键含 beta');
  assert.match(buildJs, /data-beta-push/, '内测推送按钮动作');
  assert.match(buildJs, /data-beta-complete/, '内测完成按钮动作');
  assert.match(buildJs, /data-sf-run/, '自动配置上架按钮动作');
  assert.match(buildJs, /renderStorefront|storefront-card|上架（App Store Connect）/, '发布页上架区域卡片');
});

t('G6b 设置界面：app.js 设置页存在「上架目标」分区（App Store / 不涉及 单选 + 保存）', () => {
  assert.match(appJs, /上架目标/, '设置页含上架目标分区');
  assert.match(appJs, /data-rt-(app-store|none)|name="releaseTarget"/, '单选控件');
  assert.match(appJs, /releaseTarget/, '保存接线');
});

t('G6c i18n 中英同步：新增词条在 EN 词典登记', () => {
  const EN = I18N._dict.EN;
  const need = ['内测', '推送到 TestFlight', '内测完成', '上架目标', '不涉及', 'ASC 上架状态', '自动配置上架', '重试失败项'];
  const missing = need.filter((k) => !(k in EN));
  assert.deepEqual(missing, [], `缺少词条：${missing.join('、')}`);
  assert.ok(i18nSrc.includes('REQ-20260929-004'), 'i18n 有本条目注释锚点');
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
