// BUG-20261219-006 发布页面的上架目标描述要根据设置的结果显示：黑盒用例（分析阶段红灯登记，
// 实现前应失败）。核心行为：发布运行开始时动作清单第⑬步名称按项目「有效上架目标」写进运行
// 记录，与设置页显示同一口径（BUG-20261219-004 的 i_effectiveReleaseTargetOf 判定）——npm 发布
// 配置有效显示 NPM（SC-01）；未配置 npm 时按存量保存映射显示 App Store（SC-02）或 NPM；都
// 没有显示 不涉及（SC-03）；npm 配置有效但存量保存目标不同（历史保存过 App Store）时以设置页
// 锁定显示值 NPM 为准（SC-04，EXPECT-02）。已结束历史运行保留原文案（EXPECT-03）是既有行为
// 护栏：运行记录写后不改、无迁移逻辑，不在本文件登记（见条目 test-cases.md 统计说明）。
// 入口：ui 分区——经 i_openBoard 装配 lite 链驱动生产前后端（spawn `atb serve` + 浏览器导航首页）；
// 发布经 POST /api/build-publish/from-build + start 创建并启动十三步动作清单，第⑬步名称读运行
// 记录（run.json，发布页逐字渲染的字段）独立观测，不开发布页面（写法沿用
// release-npm-effective-target-bug-20261219-004.test.mjs 的发布夹具）。本单只断言显示口径，
// 第⑬步执行行为（是否真实上传）由 BUG-20261219-004 的用例承接，这里不断言。
// 环境边界：npm 命令（view / test / publish）在命令边界打桩（publish 打桩成功保证修复后上传
// 路径确定性收尾），pack 交给环境内建实现（本地版本包模式生成包快照）；git 推送挂测试远端
// （scripts/tests/lib/publish-remote.mjs）。等待一律 expect.poll 等可观察完成信号，断言一律
// node assert——红灯即有效断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';
import { i_npmViewReplies } from '../../lib/npm-view-replies.mjs';

const f_NPM_REGISTRY = 'https://registry.npmjs.org/';
const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
// npm test 全部通过时的 TAP 输出
const f_TAP_PASS = [
  'TAP version 13',
  ...Array.from({ length: 4 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..4',
  '# tests 4',
  '# pass 4',
  '# fail 0',
].join('\n');
// npm 已配置发布的 package.json（name + publishConfig.registry，REQ-20261127-003 的识别口径）
const f_NPM_MANIFEST = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', private: true, publishConfig: { registry: f_NPM_REGISTRY }, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
// 未配置 npm 发布的 package.json（有 name 供打包与版本检查，无 publishConfig.registry）
const f_PLAIN_MANIFEST = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_LOCK = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version: '2.0.2' } } }, null, 2)}\n`;
// 全局发布配置：releaseTargets 由用例给形（SC-01 / SC-03 无当前项目键 = 从未保存；SC-02 / SC-04 有存量值）
const f_CONFIG_WITH_TARGETS = (releaseTargets) => JSON.stringify({ version: 1, revision: 1, releaseTargets });
// 修复后第⑬步名称：按「有效上架目标」取设置页选项名（EXPECT-01 / EXPECT-02 的验收文案）
const f_TARGET_LABELS = { npm: '发布到上架目标（NPM）', 'app-store': '发布到上架目标（App Store）', none: '发布到上架目标（不涉及）' };
// BUG-20261221-003 随动修订：第⑬步不再由看板自动上传 npm，npm 配置有效的项目（SC-01 / SC-04）
// 运行收尾从「发布成功」改为「停在等待人工上传（manual-upload）」；第⑬步名称断言（本单被测行为）
// 不变。SC-02 / SC-03 无 npm 仓库、第⑬步照旧跳过，运行收尾不变。

// 发布夹具：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 按 npmManifest 形态真实
// 提交进 main（dev 指向同一提交并检出）；npm view / test / publish 按脚本回包（publish 成功）；
// git 推送挂测试远端。releaseTargetsSeed 写入全局配置的 releaseTargets 映射（不传则当前项目无键）。
async function f_openTargetPublish(t, { npmManifest, releaseTargetsSeed = {} } = {}) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    fs.writeFileSync(i_CONFIG_FILE, f_CONFIG_WITH_TARGETS(releaseTargetsSeed));
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_BOARD_ROOT}/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote({ url: 'https://github.com/acme/demo.git' });
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    // BUG-20261220-006：发布后仓库核对的应答句柄（发布前冲突检查仍回 E404；发布后核对回版本可见
    // 与运行产物一致的真实摘要）。
    const viewReplies = i_npmViewReplies({ name: 'release-demo', version: '2.0.2', runsRoot: f_RUNS_ROOT });
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        // BUG-20261220-006：发布后仓库核对查询由共用助手应答（发布后核对回版本可见与真实产物摘要）；
        // 其余依赖版本查询沿用既有回包。
        const verifyReply = viewReplies.view(call);
        if (verifyReply) return verifyReply;
        const target = String(call.argv[1] || '');
        if (target.includes('@2.0.2')) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'publish') return { status: 0, stdout: '+ release-demo@2.0.2', stderr: '' };
      return undefined;
    });
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, npmManifest);
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package-lock.json`, f_LOCK);
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  return f;
}

// 读取发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 等待运行收尾（succeeded / failed / canceled / manual-upload 任一停态）。
async function f_waitRunFinished(f, runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled / manual-upload）' }).toMatch(/^(succeeded|failed|canceled|manual-upload)$/);
  return f_readRun(runId);
}

// 创建发布运行草稿并直接启动（一键发布新契约：不再要求预检令牌与二次确认）。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

/** 场景：SC-01 已配置 npm 发布、从未保存上架目标的项目，发布第⑬步名称按设置页锁定显示值显示 NPM（EXPECT-01；BUG-20261221-003 起运行停在等待人工上传）。
 * 输入：【文件】全局发布配置 releaseTargets 无当前项目键（从未保存）+ 项目根 package.json 配置 name 与 publishConfig.registry 并提交进 main/dev。【接口】创建发布运行并直接启动，等运行停下。
 * 预期：运行停在 manual-upload；动作清单十三步齐全且其他步骤名称不变；第⑬步名称为「发布到上架目标（NPM）」。单号：BUG-20261219-006（随 BUG-20261221-003 修订）。 */
test('SC-01 npm配置有效时发布第⑬步显示NPM', async function testNpmProjectPublishStepShowsNpmLabel(t) {
  // 输入：无当前项目上架目标键 + 已配置 npm 发布的发布夹具
  const f = await f_openTargetPublish(t, { npmManifest: f_NPM_MANIFEST, releaseTargetsSeed: { other: 'none' } });
  // 输入：创建发布运行并直接启动，等运行停下
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1（夹具基线；随 BUG-20261221-003 修订）：运行停在等待人工上传、动作清单十三步齐全（记录第⑬步名称已写进运行记录）
  assert.ok(run, '运行记录应落盘');
  assert.equal(run.status, 'manual-upload', `npm 配置有效的项目应停在等待人工上传，实得：${run.status} ${JSON.stringify(run.error)}`);
  assert.equal((run.steps || []).length, 13, `动作清单应十三步齐全，实得：${(run.steps || []).length}`);
  // 预期 2（基线）：其余步骤名称不随本单变化（第①步仍为版本检查原文案）
  assert.equal(run.steps[0].label, '检查版本号已写入 dev', `第①步名称应保持原文案，实得：${run.steps[0].label}`);
  // 预期 3（本单新行为；未实现时此断言红灯）：第⑬步名称按设置页锁定显示值显示 NPM
  const publish = run.steps.find((s) => s.key === 'publish');
  assert.equal(publish.label, f_TARGET_LABELS.npm, `npm 配置有效的项目第⑬步应显示「${f_TARGET_LABELS.npm}」，实得：${publish.label}`);
});

/** 场景：SC-02 未配置 npm 发布、存量保存 App Store 的项目，发布第⑬步名称显示 App Store（EXPECT-01）。
 * 输入：【文件】全局发布配置当前项目存量 app-store + package.json 只有 name（无 publishConfig.registry）并提交进 main/dev。【接口】创建发布运行并直接启动，等运行收尾。
 * 预期：运行成功；第⑬步按存量目标跳过（说明现状保留）；名称为「发布到上架目标（App Store）」。单号：BUG-20261219-006。 */
test('SC-02 存量AppStore目标时发布第⑬步显示AppStore', async function testAppStoreTargetPublishStepShowsAppStoreLabel(t) {
  // 输入：存量保存目标 app-store + 未配置 npm 发布的发布夹具
  const f = await f_openTargetPublish(t, { npmManifest: f_PLAIN_MANIFEST, releaseTargetsSeed: { project: 'app-store' } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1（夹具基线）：发布成功，第⑬步按 App Store 目标跳过（跳过说明为既有文案）
  assert.equal(run.status, 'succeeded', `存量 App Store 目标的发布应按本地版本包成功收尾，实得：${run.status} ${JSON.stringify(run.error)}`);
  const publish = run.steps.find((s) => s.key === 'publish');
  assert.equal(publish.status, 'skipped', `未配置 npm 时第⑬步应按存量目标跳过上传，实得：${JSON.stringify(publish)}`);
  assert.ok(String(publish.detail || '').includes('App Store'), `跳过说明应沿用 App Store 分支原文案，实得：${publish.detail}`);
  // 预期 2（本单新行为；未实现时此断言红灯）：第⑬步名称按存量保存目标显示 App Store
  assert.equal(publish.label, f_TARGET_LABELS['app-store'], `存量 App Store 目标的第⑬步应显示「${f_TARGET_LABELS['app-store']}」，实得：${publish.label}`);
});

/** 场景：SC-03 未配置 npm 发布且从未保存目标（不涉及）的项目，发布第⑬步名称显示 不涉及（EXPECT-01）。
 * 输入：【文件】全局发布配置无当前项目键 + package.json 只有 name（无 publishConfig.registry）并提交进 main/dev。【接口】创建发布运行并直接启动，等运行收尾。
 * 预期：运行成功；第⑬步按未配置跳过；名称为「发布到上架目标（不涉及）」。单号：BUG-20261219-006。 */
test('SC-03 未配置目标时发布第⑬步显示不涉及', async function testNoneTargetPublishStepShowsNoneLabel(t) {
  // 输入：无当前项目上架目标键 + 未配置 npm 发布的发布夹具
  const f = await f_openTargetPublish(t, { npmManifest: f_PLAIN_MANIFEST, releaseTargetsSeed: { other: 'none' } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1（夹具基线）：发布成功，第⑬步按未配置跳过（跳过说明为既有文案）
  assert.equal(run.status, 'succeeded', `未配置上架目标的发布应按本地版本包成功收尾，实得：${run.status} ${JSON.stringify(run.error)}`);
  const publish = run.steps.find((s) => s.key === 'publish');
  assert.equal(publish.status, 'skipped', `未配置上架目标时第⑬步应跳过上传，实得：${JSON.stringify(publish)}`);
  assert.ok(String(publish.detail || '').includes('未配置上架目标'), `跳过说明应沿用未配置分支原文案，实得：${publish.detail}`);
  // 预期 2（本单新行为；未实现时此断言红灯）：第⑬步名称显示 不涉及（设置页缺省选项名）
  assert.equal(publish.label, f_TARGET_LABELS.none, `未配置上架目标的第⑬步应显示「${f_TARGET_LABELS.none}」，实得：${publish.label}`);
});

/** 场景：SC-04 npm 配置有效但存量保存目标不同（历史保存过 App Store）的项目，第⑬步名称以设置页锁定显示值 NPM 为准（EXPECT-02；BUG-20261221-003 起运行停在等待人工上传）。
 * 输入：【文件】全局发布配置当前项目存量 app-store + package.json 配置 name 与 publishConfig.registry 并提交进 main/dev。【接口】创建发布运行并直接启动，等运行停下。
 * 预期：运行停在 manual-upload；第⑬步名称为「发布到上架目标（NPM）」（不按存量 app-store 显示）；存量映射原样保留。单号：BUG-20261219-006（随 BUG-20261221-003 修订）。 */
test('SC-04 存量目标与npm配置不同时第⑬步以设置页显示值为准', async function testDivergentStoredTargetShowsSettingsDisplayValue(t) {
  // 输入：存量保存目标 app-store + 已配置 npm 发布的发布夹具
  const f = await f_openTargetPublish(t, { npmManifest: f_NPM_MANIFEST, releaseTargetsSeed: { project: 'app-store' } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1（夹具基线；随 BUG-20261221-003 修订）：运行停在等待人工上传
  assert.equal(run.status, 'manual-upload', `npm 配置有效的项目应停在等待人工上传，实得：${run.status} ${JSON.stringify(run.error)}`);
  // 预期 2（本单新行为；未实现时此断言红灯）：第⑬步名称以设置页锁定显示值 NPM 为准，不按存量 app-store 显示
  const publish = run.steps.find((s) => s.key === 'publish');
  assert.equal(publish.label, f_TARGET_LABELS.npm, `npm 配置有效时第⑬步应以设置页显示值为准显示「${f_TARGET_LABELS.npm}」，实得：${publish.label}`);
  // 预期 3（独立落盘事实）：存量映射原样保留，不被发布流程改写
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.equal(saved.releaseTargets.project, 'app-store', `存量映射应原样保留不被改写，实得：${JSON.stringify(saved.releaseTargets)}`);
});
