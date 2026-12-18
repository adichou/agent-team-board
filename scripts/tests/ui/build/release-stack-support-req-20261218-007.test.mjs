// REQ-20261218-007 技术栈单文件接入：release-info 统一打包命令与上架目标——分析轮红灯用例。
// 覆盖：纯 SwiftPM 项目点「发布」被拦在流程开始前、十三步不执行、版本计划不置为已发布
//（SPEC-04，SC-2；第⑫步不落账口径同 SPEC-05）。
// 断言口径（REQ-20261218-011 静态路由修订）：用例经发布页真实 HTTP 接口断言本单新行为，
// 不直接导入栈目录模块（契约导出为 i_ 前缀，测试禁访问生产 i_ 导出）；release-info 契约
//（SPEC-01）与行为等价接线（SPEC-02 / SPEC-03）无独立可观测新行为，由既有发布回归用例守护，
// 处置与豁免理由见条目 test-cases.md。
// 环境边界：npm 命令与 git 推送经命令边界打桩（scripts/tests/lib/publish-remote.mjs），
// 内存 Git 与内存文件系统由 lite 链装配。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_ITEMS_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/items.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
// 纯 SwiftPM 项目夹具：只有 Package.swift，没有 package.json（全部命中栈都没有 release-info）。
const f_PACKAGE_SWIFT = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "ReleaseSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  '        .testTarget(name: "ReleaseTests", dependencies: [])',
  '    ]',
  ')',
].join('\n');

// 准备：纯 SwiftPM 项目夹具——发布文档、版本计划草稿与已合入条目种子，Package.swift 真实提交
// 进 main（dev 指向同一提交并检出）；npm 命令打桩为通用通过（本场景不应走到任何一步）。
async function f_openSwiftPublish(t) {
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    const remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      return { status: 0, stdout: '', stderr: '' };
    });
    // 输入：main 提交（发布文档 + Package.swift，无 package.json），dev 指向同一提交并检出
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/Package.swift`, f_PACKAGE_SWIFT);
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'Package.swift']).status, 0, '夹具文件应实际暂存');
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

// 等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

/** 场景：纯 SwiftPM 项目点「发布」被拦在流程开始前（SPEC-04，SC-2）。
 * 输入：【文件】项目只有 Package.swift（无 package.json），发布文档与已合入条目齐备，
 * 版本计划 2.0.2 为草稿。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：运行失败，错误信息为「当前技术栈未配置发布，无法发布」。
 * 预期 2：十三步一步都不执行——动作清单全部保持未执行（pending）。
 * 预期 3：版本计划未置为已发布（保持 draft）、范围固化 items.json 未写入
 *（第⑫步不落账口径，SPEC-05 同一拦截路径共用）。
 * 单号：REQ-20261218-007
 */
test('SC-2 纯 SwiftPM 项目发布在流程开始前被拦', async function testSwiftStackBlockedBeforeSteps(t) {
  const f = await f_openSwiftPublish(t);
  // 输入：创建发布运行并直接启动
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应能启动（拦阻以运行失败呈现），实得：${started.status} ${JSON.stringify(started.json)}`);
  const run = await f_waitRunFinished(runId);
  // 预期 1：明确报「当前技术栈未配置发布，无法发布」，不是中途某一步的失败
  assert.equal(run?.status, 'failed', `发布运行应以失败收尾，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  assert.ok(String(run?.error?.message || '').includes('当前技术栈未配置发布'),
    `错误信息应点名「当前技术栈未配置发布」，实得：${JSON.stringify(run?.error)}`);
  // 预期 2：十三步全部未执行（不是第①步核对失败才停）
  const stepStatuses = (run?.steps || []).map((s) => s.status);
  assert.equal(stepStatuses.length, 13, `动作清单应有十三步，实得：${stepStatuses.length} 步`);
  assert.deepEqual([...new Set(stepStatuses)], ['pending'], `十三步应一步都不执行（全部未执行），实得：${JSON.stringify((run?.steps || []).map((s) => [s.key, s.status]))}`);
  // 预期 3：版本计划不置为已发布，items.json 未写入（第⑫步不落账）
  const itemsMissing = (() => { try { liteFs.readFileSync(f_ITEMS_FILE, 'utf8'); return false; } catch (error) { return error?.code === 'ENOENT'; } })();
  assert.ok(itemsMissing, '范围固化 items.json 不应写入（第⑫步不落账）');
  const state = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(state.status, 200, `版本清单接口应可用，实得：${state.status}`);
  const version = (state.json.versions || []).find((v) => v.id === f_VERSION.id);
  assert.equal(version?.status, 'draft', `版本计划应保持草稿（不置为已发布），实得：${String(version?.status)}`);
});
