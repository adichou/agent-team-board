// REQ-20261215-004 清单对比（服务端契约）：黑盒用例经 lite 链驱动生产前后端，直接请求生产
// HTTP 接口观察，不开页面。覆盖：以 main 为基准列出 dev 上随构建发布的文件差异（SPEC-17）、
// 按配置变更 / 公开接口变更 / 产品文档变更三类分组、内部实现与开发用测试不列入三组（SPEC-18）。
// 实现前红灯：创建接口仍要求手选条目（400）、清单对比接口尚不存在（404）。
// 2026-12-16 按 REQ-20261216-018 已确认规格修订（SPEC-01 / SPEC-05 / SPEC-09）：分类改由
// 「技术栈默认规则 + 手动补充」两来源合并，写死路径表删除——commands/ 等旧白名单不再默认归类
// （落 extra 候选）；未归类文件如实出现在响应 extra 字段（「添加文件」面板候选），三组不再含它们。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';

// 双分支共有基线：配置、产品文档、公开接口与内部实现各一枚（写入 seed，随基线提交进 main 与 dev）。
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'release-demo', version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/tests/inner.test.mjs`, 'import { test } from "node:test";\ntest("inner", function testInner() {});\n');
}

// 创建版本计划：只传版本号（新契约）。
async function f_createVersion(f, version) {
  return f.environment.http.request('POST', '/api/build/version', { version });
}

// 读取版本清单，取指定版本号的计划编号。
async function f_versionId(f, version) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  const found = (res.json.versions || []).find((v) => v.version === version);
  assert.ok(found, `应存在版本号为 ${version} 的版本计划`);
  return found.id;
}

// 读取清单对比（GET /api/build/release-diff）。
async function f_releaseDiff(f, id) {
  return f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(id)}`);
}

// extra 断言过滤看板自身数据目录：创建版本计划会自动创建「发布检查需求」，其条目文档随
// 系统提交进入 dev（REQ-20260927-001），这些路径默认未归类、如实出现在 extra 候选里；
// 与本单无关，断言前过滤（生产界面上它们就是普通候选，不影响三类分组）。
const f_extraOf = (data) => (data.extra || []).map((x) => `${x.status || ''} ${x.path || ''}`).filter((s) => !s.split(' ', 2)[1].startsWith('agent-team-board/'));

/** 场景：清单对比按三类分组列出随构建发布的差异（SPEC-17 / SPEC-18；分类口径按
 * REQ-20261216-018 SPEC-01 / SPEC-05 / SPEC-09 修订）。
 * 输入：【数据】dev 相对 main：改 package.json（配置）、新增 commands/release.md（旧白名单
 * 路径，现不再默认归类）、改 README.md（产品文档）、删 CHANGELOG.md（产品文档）、改
 * scripts/lib/inner.mjs（内部实现）、改 scripts/tests/inner.test.mjs（开发用测试，基线已有）；
 * 【操作】创建版本计划后请求清单对比接口。
 * 预期 1：配置变更 = package.json（M）；公开接口变更为空（commands/ 随写死路径表删除不再
 * 默认归类）；产品文档变更 = README.md（M）与 CHANGELOG.md（D）。
 * 预期 2：内部实现与开发用测试不出现在三组里；它们与 commands/release.md 作为未归类文件
 * 如实留在 extra 候选（「添加文件」面板数据源）。
 * 单号：REQ-20261215-004
 */
test('SC-01 清单对比按三类分组列出发布文件', async function testReleaseDiffGroupsShippedChanges(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedBaseFiles,
    async setup(env) {
      const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
      // dev 相对 main 的变更：发布相关三类 + 不应列入的内部实现 / 测试
      w('package.json', `${JSON.stringify({ name: 'release-demo', version: '2.0.2' }, null, 2)}\n`);
      w('commands/release.md', '# release 命令\n');
      w('README.md', '# demo\n\n新版说明\n');
      w('scripts/lib/inner.mjs', 'export const inner = 2;\n');
      w('scripts/tests/inner.test.mjs', 'import { test } from "node:test";\ntest("inner2", function testInner2() {});\n');
      assert.equal(env.git.i_run(['rm', '--', 'CHANGELOG.md']).status, 0, '夹具应实际删除产品文档');
      assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'commands/release.md', 'scripts']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261215-004']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionId(f, f_VERSION);
  // 输入：请求清单对比
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  const f_pathsOf = (rows) => (rows || []).map((row) => `${row.status || ''} ${row.path || ''}`);
  // 预期 1：三类各自列出的文件与变更类型（commands/ 不再默认进公开接口，见 REQ-20261216-018 SPEC-09）
  assert.deepEqual(f_pathsOf(groups.config), ['M package.json'], `配置变更应只含 package.json，实得：${JSON.stringify(groups.config)}`);
  assert.deepEqual(f_pathsOf(groups.api), [], `commands/ 随写死路径表删除不再默认归类，公开接口变更应为空，实得：${JSON.stringify(groups.api)}`);
  assert.deepEqual(f_pathsOf(groups.docs).sort(), ['D CHANGELOG.md', 'M README.md'], `产品文档变更应含 README 与 CHANGELOG，实得：${JSON.stringify(groups.docs)}`);
  // 预期 2：内部实现与开发用测试不进三组；未归类文件（含 commands/release.md）留在 extra 候选（REQ-20261216-018 SPEC-05）
  const grouped = JSON.stringify(groups);
  assert.ok(!grouped.includes('scripts/lib/inner.mjs'), '内部实现改动不得列入三组');
  assert.ok(!grouped.includes('scripts/tests/inner.test.mjs'), '开发用测试不得列入三组');
  assert.deepEqual(f_extraOf(res.json).sort(), [
    'A commands/release.md', 'M scripts/lib/inner.mjs', 'M scripts/tests/inner.test.mjs',
  ], `未归类文件应如实留在 extra 候选，实得：${JSON.stringify(res.json.extra)}`);
});

/** 场景：只有内部实现改动时三组均为空（SPEC-18 内部改动不列；extra 口径按 REQ-20261216-018 SPEC-05 修订）。
 * 输入：【数据】dev 相对 main 只改 scripts/lib/inner.mjs；【操作】创建版本计划后请求清单对比接口。
 * 预期 1：config / api / docs 三组均为空数组（界面据此显示「无变更」）。
 * 预期 2：该内部实现作为未归类文件如实出现在 extra 候选（「添加文件」面板数据源），不因未归类而在响应中不可见。
 * 单号：REQ-20261215-004
 */
test('SC-02 仅内部实现改动时三类均为空', async function testReleaseDiffEmptyWhenOnlyInternalChanges(t) {
  const f = await i_openBoard(t, i_boardData({
    seed: f_seedBaseFiles,
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 3;\n');
      assert.equal(env.git.i_run(['add', '--', 'scripts']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'chore: 内部实现调整 REQ-20261215-004']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const id = await f_versionId(f, f_VERSION);
  const res = await f_releaseDiff(f, id);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const groups = res.json?.groups || {};
  // 预期 1：三组均为空
  assert.deepEqual(groups.config || [], [], `配置变更应为空，实得：${JSON.stringify(groups.config)}`);
  assert.deepEqual(groups.api || [], [], `公开接口变更应为空，实得：${JSON.stringify(groups.api)}`);
  assert.deepEqual(groups.docs || [], [], `产品文档变更应为空，实得：${JSON.stringify(groups.docs)}`);
  // 预期 2：未归类文件留在 extra 候选，不因未归类而在响应中不可见（REQ-20261216-018 SPEC-05）
  assert.deepEqual(f_extraOf(res.json), ['M scripts/lib/inner.mjs'], `内部实现应作为未归类候选留在 extra，实得：${JSON.stringify(res.json.extra)}`);
});
