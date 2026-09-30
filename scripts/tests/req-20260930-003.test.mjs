#!/usr/bin/env node
// REQ-20260930-003 内测任务流程收敛 —— 测试 G1~G5：
//   G1 CHANGELOG 小节解析（命中 / 未命中与边界 / 格式变体）；
//   G2 版本号锁定版本计划（planVersionOf / assertPlanVersion / 服务端接线）；
//   G3 What's New 自动取 CHANGELOG 同步（命中自动写 ASC、未命中不写空文本不阻塞、
//      失败可重试、CHANGELOG 缺失与未推送指引、syncBetaInfo source 落账）；
//   G4 下一步指引与界面装配（betaView.nextStep / 前端源断言 / i18n 中英同步）；
//   G5 回归由 npm test 全量覆盖（req-20260929-004 / req-20260930-002 不在本地重复）。
// 用法：node scripts/tests/req-20260930-003.test.mjs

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

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-req-30003-'));

/* ---------- 模拟适配器（外部系统隔离；显式 simulated） ---------- */

function makeSimAdapter({ infoOk = true, infoIssues = [] } = {}) {
  const calls = { push: 0, query: 0, info: 0 };
  const infoArgs = [];
  const ad = {
    real: false, calls, infoArgs,
    async checkCredentials() { return { configured: true, issues: [] }; },
    async locateApp() { return { targets: [{ name: 'App', bundleId: 'com.example.app' }], matchedSku: 'com.example.app' }; },
    async pushBetaBuild() { calls.push += 1; return { uploadId: 'sim-upload-1', ascEntry: 'https://asc.example/apps/1', testFlightUrl: 'https://asc.example/apps/1/testflight' }; },
    async queryBetaProcessing() { calls.query += 1; return { state: 'VALID' }; },
    async updateBetaInfo(args) {
      calls.info += 1;
      infoArgs.push(args);
      return infoOk ? { ok: true, issues: [] } : { ok: false, issues: infoIssues.length ? infoIssues : ['写入失败：模拟（simulated）'] };
    },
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
    items: [{ itemId: 'REQ-20260930-003', commits: [H1] }],
  });
  return { db, v, project };
}

const SAMPLE_CHANGELOG = `# 更新日志

## 1.0.1 发布模块修复补丁

- 修复照片全屏浏览横屏切换滑动方向
- 优化内测推送链路

### 缺陷修复

- 修复构建号回退问题

## [1.0.0] - 2026-08-01

- 首个版本

[1.0.1]: https://example.com/compare/1.0.0...1.0.1
[1.0.0]: https://example.com/compare/...1.0.0
`;

// 等待 fire-and-forget 的 What's New 自动同步落定（synced / failed / missing 任一终态）。
async function waitInfoSettled(db, verId, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const info = buildStore.readVersion(db, verId).beta?.infoSync;
    if (info && ['synced', 'failed', 'missing'].includes(info.state)) return info;
    if (Date.now() >= deadline) throw new Error(`等待 What's New 同步落定超时：${JSON.stringify(info)}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

/* ---------- G1 CHANGELOG 小节解析（纯函数） ---------- */

t('G1a 命中基础格式：裸版本 / 方括号+日期 / v 前缀+标题 / 版本号+标题随行 / compare 链接，均取小节文本且到下一版本标题截止', () => {
  const text = betaFlow.parseChangelogSection(SAMPLE_CHANGELOG, '1.0.1');
  assert.equal(text.found, true);
  assert.match(text.text, /修复照片全屏浏览横屏切换滑动方向/);
  assert.match(text.text, /### 缺陷修复/, '更深层子标题属小节内容');
  assert.ok(!text.text.includes('1.0.0'), '到下一版本标题截止');
  assert.ok(!/\[1\.0\.1\]:/.test(text.text), '尾部链接引用定义不混入（本例属下一小节尾部）');
  // 方括号 + 日期（Keep a Changelog）
  const t2 = betaFlow.parseChangelogSection(SAMPLE_CHANGELOG, '1.0.0');
  assert.equal(t2.found, true);
  assert.match(t2.text, /首个版本/);
  assert.ok(!/\[1\.0\.1\]:/.test(t2.text), '尾部链接引用定义剥离');
  assert.ok(!/\[1\.0\.0\]:/.test(t2.text), '尾部链接引用定义剥离');
  // v 前缀 + 标题随行
  const t3 = betaFlow.parseChangelogSection('# 更新日志\n\n## v2.0.0 重大更新\n\n- 重写内核\n', '2.0.0');
  assert.equal(t3.found, true);
  assert.equal(t3.text, '- 重写内核');
  // compare 链接形态
  const t4 = betaFlow.parseChangelogSection('## [3.0.0](https://example/3.0.0)\n\n- 三版\n', '3.0.0');
  assert.equal(t4.found, true);
  assert.equal(t4.text, '- 三版');
});

t('G1b 未命中与边界：无该版本 / 空文件 → found:false；1.1.0 不误命中 11.1.0、1.1.0-beta.1、1.1.01；空小节视为未命中', () => {
  const md = `# 更新日志

## 11.1.0

- 大版本

## 1.1.0-beta.1

- 预发布

## 1.1.01

- 变体

## 1.2.0

- 其他版本
`;
  for (const [src, ver] of [[md, '1.1.0'], ['', '1.1.0'], ['# 更新日志\n', '1.1.0'], [null, '1.1.0']]) {
    const r = betaFlow.parseChangelogSection(src, ver);
    assert.equal(r.found, false, `不应命中：${ver}`);
    assert.equal(r.text, null);
  }
  // 命中标题但小节为空（紧接下一标题）→ 未命中
  const empty = betaFlow.parseChangelogSection('## 4.0.0\n\n## 3.0.0\n\n- 三版\n', '4.0.0');
  assert.equal(empty.found, false, '空小节视为未命中');
  // 版本号缺省 → 未命中
  assert.equal(betaFlow.parseChangelogSection(md, '').found, false);
});

t('G1c 格式变体：# 与 ### 层级参与切分；多处命中取首个；超 4000 字符截断', () => {
  // 一级标题承载版本（切分边界为下一个 #/##）
  const md1 = '# 5.0.0\n\n- 五版内容\n\n# 其他\n\n- 不含\n';
  assert.equal(betaFlow.parseChangelogSection(md1, '5.0.0').text, '- 五版内容');
  // ### 层级命中：切分边界为下一个 ≤3 级标题；#### 更深保留
  const md2 = '### 6.0.0\n\n- 六版\n\n#### 深层\n\n- 深层内容\n\n### 6.0.0-旧\n\n- 旧\n';
  const r2 = betaFlow.parseChangelogSection(md2, '6.0.0');
  assert.equal(r2.found, true);
  assert.match(r2.text, /深层内容/);
  assert.ok(!r2.text.includes('6.0.0-旧'), '到下一 ### 标题截止');
  // 多处命中取首个
  const md3 = '## 7.0.0\n\n- 第一处\n\n## 7.0.0\n\n- 第二处\n';
  assert.equal(betaFlow.parseChangelogSection(md3, '7.0.0').text, '- 第一处');
  // 超长截断（ASC whatsNew 上限 4000）
  const long = `## 8.0.0\n\n${'x'.repeat(5000)}\n`;
  const r4 = betaFlow.parseChangelogSection(long, '8.0.0');
  assert.equal(r4.found, true);
  assert.ok(r4.text.length <= 4000, `截断后不超上限：${r4.text.length}`);
  assert.ok(r4.text.endsWith('…'), '截断加省略号');
});

/* ---------- G2 版本号锁定版本计划 ---------- */

t('G2a planVersionOf：x.y.z 优先，回退计划编号派生，均无 → null', () => {
  assert.equal(betaFlow.planVersionOf({ version: '1.2.3', id: 'BLD-20260920-001' }), '1.2.3');
  assert.equal(betaFlow.planVersionOf({ id: 'BLD-20260920-001' }), '20260920-001', '存量计划回退计划编号派生（与 publish-plan versionNumber 同链）');
  assert.equal(betaFlow.planVersionOf({ id: 'X-非法' }), null);
  assert.equal(betaFlow.planVersionOf(null), null);
});

t('G2b assertPlanVersion：携带不同 version → AtbError 拒改；一致 / 缺省 / 空串放行', () => {
  assert.throws(() => betaFlow.assertPlanVersion({ given: '1.0.2', plan: '1.0.1' }), /版本计划|锁定|不一致/);
  betaFlow.assertPlanVersion({ given: '1.0.1', plan: '1.0.1' });
  betaFlow.assertPlanVersion({ given: null, plan: '1.0.1' });
  betaFlow.assertPlanVersion({ given: '', plan: '1.0.1' });
  betaFlow.assertPlanVersion({ given: undefined, plan: '1.0.1' });
});

t('G2c 服务端接线：push / info 路由强制取 planVersionOf 并过 assertPlanVersion；push 不再透传 body.whatsNew；fix-capabilities 续跑同口径', () => {
  const routeBlock = (marker) => {
    const i = serverSrc.indexOf(marker);
    assert.ok(i >= 0, `server.mjs 缺少路由 ${marker}`);
    const j = serverSrc.indexOf("if (req.method === 'POST'", i + 10);
    return serverSrc.slice(i, j > 0 ? j : undefined);
  };
  const pushBlock = routeBlock("pathname === '/api/build/version/beta/push'");
  assert.match(pushBlock, /planVersionOf/, 'push 版本号强制取版本计划值');
  assert.match(pushBlock, /assertPlanVersion/, 'push 拒绝外部传入不同 version');
  assert.doesNotMatch(pushBlock, /whatsNew:\s*body\.whatsNew/, 'push 不再接收外部 whatsNew');
  const infoBlock = routeBlock("pathname === '/api/build/version/beta/info'");
  assert.match(infoBlock, /planVersionOf/, 'info 版本号强制取版本计划值');
  assert.match(infoBlock, /assertPlanVersion/, 'info 拒绝外部传入不同 version');
  assert.match(infoBlock, /syncWhatsNewFromChangelog/, 'info 改为 CHANGELOG 驱动同步');
  const fixBlock = routeBlock("pathname === '/api/build/version/beta/fix-capabilities'");
  assert.match(fixBlock, /planVersionOf/, 'fix-capabilities 自动续跑版本号同取计划值');
});

/* ---------- G3 What's New 自动取 CHANGELOG 同步 ---------- */

t('G3a 命中自动同步：推送 VALID 后自动写 ASC——whatsNew=小节文本、infoSync synced、source 含「CHANGELOG · 1.0.1 小节」', async () => {
  const { db, v, project } = makeBetaProject('beta-g3a', { changelog: SAMPLE_CHANGELOG });
  const ad = makeSimAdapter();
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true, JSON.stringify(final.beta));
  assert.equal(final.beta.status, 'testing');
  const info = await waitInfoSettled(db, v.id);
  assert.equal(info.state, 'synced', JSON.stringify(info));
  assert.match(info.source, /CHANGELOG · 1\.0\.1 小节/);
  const b = buildStore.readVersion(db, v.id).beta;
  assert.match(b.whatsNew, /修复照片全屏浏览横屏切换滑动方向/);
  assert.equal(ad.calls.info, 1, 'updateBetaInfo 调用一次');
  assert.match(String(ad.infoArgs[0]?.whatsNew || ''), /修复照片全屏浏览横屏切换滑动方向/, '写入 ASC 的是 CHANGELOG 小节文本');
  assert.equal(ad.infoArgs[0]?.version, '1.0.1');
});

t('G3b 未命中不写空文本不阻塞：无对应小节 → missing（错误含「未找到 CHANGELOG 对应版本小节」）、不调用 ASC、推送仍到 testing', async () => {
  const { db, v, project } = makeBetaProject('beta-g3b', { changelog: SAMPLE_CHANGELOG, version: '9.9.9' });
  const ad = makeSimAdapter();
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '9.9.9', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true, '找不到小节不阻塞推送');
  assert.equal(final.beta.status, 'testing');
  const info = await waitInfoSettled(db, v.id);
  assert.equal(info.state, 'missing', JSON.stringify(info));
  assert.match(info.error, /未找到 CHANGELOG 对应版本小节/);
  assert.equal(ad.calls.info, 0, '不写空文本（未调用 updateBetaInfo）');
  assert.ok(!buildStore.readVersion(db, v.id).beta.whatsNew, '未落空文本');
});

t('G3c 同步失败可重试且不影响已推送构建：updateBetaInfo 失败 → failed 含错误摘要、testing 保持；重试成功 → synced', async () => {
  const { db, v, project } = makeBetaProject('beta-g3c', { changelog: SAMPLE_CHANGELOG });
  const ad = makeSimAdapter({ infoOk: false });
  const final = await betaFlow.runBetaPush({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: ad, wait: { pollMs: 5, maxMs: 2000 } });
  assert.equal(final.ok, true);
  const info = await waitInfoSettled(db, v.id);
  assert.equal(info.state, 'failed', JSON.stringify(info));
  assert.match(info.error, /失败/);
  assert.equal(buildStore.readVersion(db, v.id).beta.status, 'testing', '同步失败不影响已推送构建');
  // 重试（/beta/info 语义）：换成功适配器再同步
  const again = await betaFlow.syncWhatsNewFromChangelog({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: makeSimAdapter() });
  assert.equal(again.infoSync.state, 'synced');
  assert.match(again.infoSync.source, /CHANGELOG · 1\.0\.1 小节/);
});

t('G3d CHANGELOG 缺失 → missing 如实提示；未推送（无 sku）→ failed 指引先推送', async () => {
  const { db, v, project } = makeBetaProject('beta-g3d');
  let r = await betaFlow.syncWhatsNewFromChangelog({ dataDir: db, verId: v.id, projectRoot: project, version: '1.0.1', adapter: makeSimAdapter() });
  assert.equal(r.infoSync.state, 'failed');
  assert.match(r.infoSync.error, /推送/);
  // 有 CHANGELOG 但未推送：同样先指引推送（sku 缺失优先于解析）
  const p2 = makeBetaProject('beta-g3d2', { changelog: SAMPLE_CHANGELOG });
  r = await betaFlow.syncWhatsNewFromChangelog({ dataDir: p2.db, verId: p2.v.id, projectRoot: p2.project, version: '1.0.1', adapter: makeSimAdapter() });
  assert.equal(r.infoSync.state, 'failed');
  assert.match(r.infoSync.error, /推送/);
  // 已推送但项目根无 CHANGELOG.md
  const p3 = makeBetaProject('beta-g3d3');
  buildStore.mutateVersion(p3.db, p3.v.id, (x) => {
    x.beta = { status: 'testing', version: '1.0.1', build: '20260930001', sku: 'com.example.app' };
  });
  r = await betaFlow.syncWhatsNewFromChangelog({ dataDir: p3.db, verId: p3.v.id, projectRoot: p3.project, version: '1.0.1', adapter: makeSimAdapter() });
  assert.equal(r.infoSync.state, 'missing', JSON.stringify(r.infoSync));
  assert.match(r.infoSync.error, /CHANGELOG\.md/);
});

t('G3e syncBetaInfo source 参数：synced 落 infoSync.source，未传不落字段', async () => {
  const { db, v } = makeBetaProject('beta-g3e');
  buildStore.mutateVersion(db, v.id, (x) => {
    x.beta = { status: 'testing', version: '1.0.1', sku: 'com.example.app' };
  });
  let r = await betaFlow.syncBetaInfo({ dataDir: db, verId: v.id, version: '1.0.1', whatsNew: 'x', source: 'CHANGELOG · 1.0.1 小节', adapter: makeSimAdapter() });
  assert.equal(r.infoSync.state, 'synced');
  assert.equal(r.infoSync.source, 'CHANGELOG · 1.0.1 小节');
  r = await betaFlow.syncBetaInfo({ dataDir: db, verId: v.id, version: '1.0.1', whatsNew: 'y', adapter: makeSimAdapter() });
  assert.equal(r.infoSync.state, 'synced');
  assert.ok(!('source' in r.infoSync), '未传 source 不落字段');
});

/* ---------- G4 下一步指引与界面装配 ---------- */

t('G4a betaView.nextStep：processing/testing 且有 build → 指引数据；其余状态或无 build → null', () => {
  const mk = (beta) => betaFlow.betaView({ beta });
  const ns = mk({ status: 'testing', build: '1790731970', testFlightUrl: 'https://asc.example/tf', ascEntry: 'https://asc.example/apps/1' }).nextStep;
  assert.deepEqual(ns, { build: '1790731970', testFlightUrl: 'https://asc.example/tf', ascEntry: 'https://asc.example/apps/1' });
  assert.deepEqual(
    mk({ status: 'processing', build: '1790731970' }).nextStep,
    { build: '1790731970', testFlightUrl: null, ascEntry: null },
    'processing（构建已上传）同样透出指引（原始记录值不做兜底拼接）',
  );
  for (const bad of [
    mk(null).nextStep,
    mk({ status: 'idle' }).nextStep,
    mk({ status: 'pushing', build: '1' }).nextStep,
    mk({ status: 'failed', build: '1' }).nextStep,
    mk({ status: 'testing' }).nextStep, // 无 build
    mk({ status: 'done', completedAt: '2026-09-30T00:00:00.000Z', build: '1' }).nextStep, // done 隐藏
  ]) {
    assert.equal(bad, null);
  }
});

t('G4b 前端装配：指引与 TestFlight 入口（缺失回退 ASC）；版本号只读无输入控件；手填 textarea 移除；BUG-20260930-008 What\'s New 展示区与手动同步入口移除', () => {
  assert.match(buildJs, /到 TestFlight 把构建/, '下一步指引文案');
  assert.match(buildJs, /nextStep/, '渲染 nextStep 数据');
  assert.match(buildJs, /data-beta-nextstep/, '指引块容器标注');
  assert.match(buildJs, /打开 TestFlight/, 'TestFlight 入口按钮');
  assert.match(buildJs, /ascEntry/, '缺失回退 ASC 入口');
  assert.match(buildJs, /取自版本计划，只读/, '版本号只读标注');
  assert.doesNotMatch(buildJs, /bldBetaVersion/, '版本号输入控件已移除');
  assert.doesNotMatch(buildJs, /bldBetaWhatsNew/, 'What\'s New 手填 textarea 已移除');
  // BUG-20260930-008：What's New 状态展示、摘要与手动同步 / 重试入口随界面删除。
  assert.doesNotMatch(buildJs, /已同步（来源：/, 'BUG-20260930-008 已同步展示删除');
  assert.doesNotMatch(buildJs, /未找到 CHANGELOG 对应版本小节/, 'BUG-20260930-008 未命中提示删除');
  assert.doesNotMatch(buildJs, /data-beta-info/, 'BUG-20260930-008 同步 / 重试入口删除');
  assert.doesNotMatch(buildJs, /同步 What's New 到 ASC/, 'BUG-20260930-008 按钮文案删除');
  assert.doesNotMatch(buildJs, /默认带入发行版本号，可编辑/, '旧可编辑文案清理');
  assert.doesNotMatch(buildJs, />\s*同步到 ASC</, '旧「同步到 ASC」按钮文案清理');
});

t('G4c i18n 中英同步：新增词条入 EN / EN_DYNAMIC（◇ 句走动态词典）；移除词条不再被引用；BUG-20260930-008 展示区词条清理', async () => {
  const { EN, EN_DYNAMIC } = I18N._dict;
  const needEN = [
    '（取自版本计划，只读）', '（推送时自动生成）', '（自动生成，只读）', '构建号', '版本号',
    '打开 TestFlight ↗', '打开 App Store Connect ↗',
  ];
  const needDyn = [
    '▶ 下一步：到 TestFlight 把构建 ◇ 加入相应测试组',
  ];
  const missing = [...needEN.filter((k) => !(k in EN)), ...needDyn.filter((k) => !(k in EN_DYNAMIC))];
  assert.deepEqual(missing, [], `缺少词条：${missing.join('、')}`);
  for (const k of needEN) assert.ok(!/[\u4e00-\u9fff]/.test(EN[k]), `EN 值不含中文：${k}`);
  for (const k of needDyn) assert.ok(!/[\u4e00-\u9fff]/.test(EN_DYNAMIC[k]), `EN_DYNAMIC 值不含中文：${k}`);
  // 随界面移除的旧词条清理（词典不再保留；界面不再以原形态引用）
  for (const gone of ['版本号（默认带入发行版本号，可编辑）', "What's New（本次更新说明，同步到 TestFlight）", '同步到 ASC', '✓ 版本信息已同步到 ASC', '✕ 请填写内测版本号（默认带入发行版本号）', '✕ 请填写内测版本号']) {
    assert.ok(!(gone in EN), `旧词条应随界面移除清理：${gone}`);
  }
  // BUG-20260930-008：What's New 展示区与手动同步按钮删除，相关词条随界面清理。
  const gone308EN = [
    "What's New（自动取 CHANGELOG 同步到 TestFlight）", "同步 What's New 到 ASC",
    "What's New 将在构建处理完成后自动取 CHANGELOG 同步", "✓ What's New 已同步到 ASC",
    '△ 未找到 CHANGELOG 对应版本小节（不写空文本）',
  ];
  const gone308Dyn = ['✓ 已同步（来源：◇）', "✕ What's New 同步失败：◇", '✕ 版本信息同步失败：◇'];
  for (const gone of gone308EN) assert.ok(!(gone in EN), `BUG-20260930-008 展示区词条应清理：${gone}`);
  for (const gone of gone308Dyn) assert.ok(!(gone in EN_DYNAMIC), `BUG-20260930-008 展示区动态词条应清理：${gone}`);
  assert.ok(!buildJs.includes('版本号（默认带入发行版本号，可编辑）'));
  assert.ok(!buildJs.includes("What's New（本次更新说明"));
  assert.ok(!buildJs.includes('✓ 版本信息已同步到 ASC'));
  assert.ok(!buildJs.includes('请填写内测版本号'));
  assert.ok(!buildJs.includes("What's New（自动取 CHANGELOG"), 'BUG-20260930-008 展示区标题行清理');
  assert.ok(i18nSrc.includes('REQ-20260930-003'), 'i18n 有本条目注释锚点');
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
