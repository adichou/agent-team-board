// REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言：显式声明经语言路由生效后，读取语言
// 路由结果的下游里，条目覆盖率提取（SC-15）与发布栈解析（SC-16）随路由结果变化，本文件 2 个关联
// 用例逐一守住。定时任务下游（SC-13 / SC-14）见 manifest-language-cron-req-20261218-014。
// 红绿性质（如实登记，见条目 test-cases.md 用例统计）：这两处是按人工 u2 答复登记的专用回归用例——
// 覆盖率提取只把路由结果用于「是否识别出技术栈」这道门（选哪个栈跑由引用文件扩展名决定），发布栈
// 解析在 js / ts 两个栈上拿到的打包命令、上架目标、清单读取完全相同——「路由结果变了、用户可见结果
// 不变」，实现前后都应为绿，用来防止实现显式声明时把它们带坏。
// 业务真实执行：真实页面 + 生产前后端（i_openBoard 经 atb serve 入口与 lite-browser）；项目文件落
// lite 内存卷；npm 命令与 git 推送在命令边界打桩（scripts/tests/lib/publish-remote.mjs）。
// 说明：本文件扩展名为 .test.ts（项目当前被识别为 TypeScript，分析回执拒绝新登记的 .mjs 用例），
// 内容按 tech/node.md 既有 node:test 形态书写，仅使用 JavaScript 语法。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_BOARD_ROOT, i_CONFIG_FILE, i_item, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';
import { i_npmViewReplies } from '../../lib/npm-view-replies.mjs';

// 真实形状的 TAP 与覆盖率表
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '# tests 2', '# pass 2', '# fail 0'].join('\n');
const f_COVERAGE_TABLE = [
  '# start of coverage report',
  '# -------------------------------------------------------------',
  '# file         | line % | branch % | funcs % | uncovered lines',
  '# -------------------------------------------------------------',
  '# one.test.mjs | 100.00 |    90.00 |  100.00 | ',
  '# -------------------------------------------------------------',
  '# all files    | 100.00 |    76.25 |  100.00 | ',
  '# -------------------------------------------------------------',
  '# end of coverage report',
  '',
].join('\n');
const f_TAP_WITH_COVERAGE = `${f_TAP_OK}\n${f_COVERAGE_TABLE}`;

// ---------- SPEC-08 条目覆盖率提取 ----------

const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_JS_TEST_FILE = 'scripts/tests/demo.test.mjs';
// 私有：JS 被引测试文件源码（沿用既有用例夹具——含具名用例 passCase，登记引用可解析到具名用例）
const f_JS_TEST_SOURCE = liteFs.readFileSync(new URL('../../lib/fixtures/case-execution.fixture.mjs', import.meta.url), 'utf8');

// node:test 覆盖率调用判定（实参含 --test 且带覆盖率参数）
const f_isCoverageCall = (argv) => argv.includes('--test') && argv.includes('--experimental-test-coverage');

/**
 * 场景：SC-15 清单显式声明 js、同时声明 typescript 与 tsx 依赖的项目，给只登记 code-ref-js（.mjs 文件）
 * 引用的条目生成覆盖率。
 * 输入：【文件】package.json 声明 typescript、tsx 依赖与 atb.language 为 "js"，被引 .mjs 测试文件真实存在；
 * 【引用】条目 test-cases.md 只登记一个 code-ref-js 引用；【接口】POST /api/testing/case-coverage；
 * 【命令】node:test 形态的覆盖率调用装配为通过输出（TAP + 覆盖率表）。
 * 预期：接口 200、coverage.ok 为 true——显式声明的项目照常识别出技术栈，不判「本栈不支持覆盖率」。
 * 预期 2：node 账本恰一条覆盖率调用，显式包含被引 .mjs 文件，且不带 --import tsx（选栈按引用文件扩展名，与声明无关）。
 * 预期 3：coverage-report.md 落盘并保留覆盖率起止标记之间的表格。
 * 单号：REQ-20261218-014（SPEC-08；回归用例，实现前后都应为绿）。
 */
test('SC-15 显式 js 的项目条目覆盖率照常生成且按引用文件选栈', async function testCoverageExtractionFollowsDeclaredProject(t) {
  const nodeCalls = [];
  const item = i_item(1, { docs: { 'test-cases.md': ['```code-ref-js', JSON.stringify({ path: f_JS_TEST_FILE, method: 'passCase' }), '```', ''].join('\n') } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'declared-js', version: '1.0.0', private: true, devDependencies: { typescript: '^5.0.0', tsx: '^4.0.0' }, atb: { language: 'js' } }));
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_JS_TEST_FILE}`, f_JS_TEST_SOURCE);
    },
  }));
  const entry = mgr.command('node');
  entry.t_onRun(async (call) => {
    if (f_isCoverageCall(call.argv)) {
      nodeCalls.push([...call.argv]);
      return { status: 0, stderr: '', stdout: f_TAP_WITH_COVERAGE };
    }
    return undefined;
  });
  t.after(() => { entry.t_onRun(null); });
  // 输入：条目详情「代码检视」同一接口
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: item.id });
  // 预期 1：显式声明的项目不判不支持
  assert.equal(r.status, 200, `接口应成功：${JSON.stringify(r.json)}`);
  assert.equal(r.json.coverage?.ok, true, `显式声明 js 的项目覆盖率应生成成功：${JSON.stringify(r.json.coverage)}`);
  // 预期 2：恰一次覆盖率调用，指向被引 .mjs 文件，不经 tsx
  assert.equal(nodeCalls.length, 1, `应恰发起一次覆盖率调用：${JSON.stringify(nodeCalls)}`);
  assert.ok(nodeCalls[0].some((a) => String(a).endsWith(f_JS_TEST_FILE)), `覆盖率调用应显式包含被引文件：${JSON.stringify(nodeCalls[0])}`);
  assert.equal(nodeCalls[0].includes('tsx'), false, `.mjs 引用按 JS 栈运行，不应带 tsx：${JSON.stringify(nodeCalls[0])}`);
  // 预期 3：报告落盘并保留覆盖率表
  let report = null;
  try { report = liteFs.readFileSync(`${i_BOARD_ROOT}/data/requirements/${item.id}/coverage-report.md`, 'utf8'); } catch { report = null; }
  assert.ok(report, 'coverage-report.md 应落盘');
  assert.ok(report.includes('# start of coverage report') && report.includes('# end of coverage report'), `报告覆盖率节应保留起止标记之间的表格：\n${String(report).slice(0, 400)}`);
});

// ---------- SPEC-10 发布栈解析 ----------

const f_NPM_REGISTRY = 'https://registry.npmjs.org/';
const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
const f_TAP_PASS = ['TAP version 13', ...Array.from({ length: 4 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`), '1..4', '# tests 4', '# pass 4', '# fail 0'].join('\n');
// 显式声明 ts、没有 typescript 依赖、已配置 npm 发布的清单
const f_NPM_MANIFEST = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', private: true, publishConfig: { registry: f_NPM_REGISTRY }, scripts: { test: 'node --test "tests/**/*.test.mjs"' }, atb: { language: 'ts' } }, null, 2)}\n`;
const f_LOCK = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version: '2.0.2' } } }, null, 2)}\n`;

// 读发布运行记录（run.json 落盘事实；缺失返回 null）
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 等发布运行停到停态（succeeded / failed / canceled / manual-upload 任一；BUG-20261221-003 起
// npm 目标第⑬步等待人工上传，manual-upload 属正常停态而非失败）
async function f_waitPublishFinished(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled / manual-upload）' }).toMatch(/^(succeeded|failed|canceled|manual-upload)$/);
  return f_readRun(runId);
}

/**
 * 场景：SC-16 清单显式声明 ts 且没有 typescript 依赖、已配置 npm 发布的项目，从版本计划一键发布
 * （BUG-20261221-003 起第⑬步为「等待人工上传」：npm 目标运行停 manual-upload、上传命令持久化在
 * 步骤上，人工上传后经「查询版本」收口）。
 * 输入：【文件】package.json 带 publishConfig.registry 与 atb.language 为 "ts"（无 typescript 依赖）并提交进
 * main / dev，发布文档、版本计划草稿与已合入条目齐备；npm view / test / publish 与 git 推送在命令边界打桩；
 * 【接口】创建发布运行并启动，等运行停到停态，打开发布页签点「查询版本」（精确查询打桩回「版本已可见」）。
 * 预期：发布栈解析拿得到栈——运行不被拦在「当前技术栈未配置发布，无法发布」，走到第⑬步等待人工上传。
 * 预期 2：十三步至少执行了一步（不是流程开始前拦阻的全未执行）。
 * 预期 3：第⑬步落为等待人工上传并持久化上传命令（npm publish <安装包完整路径> --registry <仓库地址>）；
 * 查询命中后运行收口 succeeded（显式 ts 与自动识别的项目走同一条 npm 通道）。
 * 单号：REQ-20261218-014（SPEC-10；回归用例，实现前后都应为绿；断言经 BUG-20261221-003 按
 * 「等待人工上传」流程修订：运行停 manual-upload 不再判为失败）。
 */
test('SC-16 显式 ts 的项目发布栈解析照常走 npm 通道', async function testReleaseStackResolvesForDeclaredProject(t) {
  let remote = null;
  // REQ-20261219-004 修订：本例收尾点「发布」页签进入发布模块查询版本，显式开启发布模块保持原口径
  const f = await i_openBoard(t, { git: false, storageSeed: { 'atb.moduleFlags.build': 'on' }, seed(fs) {
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: {} }));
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
    // BUG-20261220-006：发布后仓库核对查询（带 --registry 的精确版本、裸包名元数据、校验值字段）
    // 由共用助手应答——发布前冲突检查仍回 E404，发布后核对回版本可见与运行产物一致的真实摘要。
    const viewReplies = i_npmViewReplies({ name: 'release-demo', version: '2.0.2', runsRoot: f_RUNS_ROOT });
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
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
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, f_NPM_MANIFEST);
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package-lock.json`, f_LOCK);
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  // 输入：创建发布运行并直接启动
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `启动发布应被接受，实得：${started.status} ${JSON.stringify(started.json)}`);
  const run = await f_waitPublishFinished(runId);
  // 预期 1：不得被「当前技术栈未配置发布」拦下——npm 目标应走到第⑬步等待人工上传
  assert.equal(run?.status, 'manual-upload', `显式声明 ts 的项目发布应走到第⑬步等待人工上传（栈解析成功），实得：${run?.status} ${JSON.stringify(run?.error)}`);
  // 预期 2：至少执行了一步
  const stepStatuses = (run?.steps || []).map((s) => s.status);
  assert.ok(stepStatuses.some((status) => status !== 'pending'), `发布动作清单应有已执行的步骤，实得：${JSON.stringify((run?.steps || []).map((s) => [s.key, s.status]))}`);
  // 预期 3：第⑬步落为等待人工上传，上传命令含安装包完整路径与 --registry 仓库地址
  const publishStep = (run?.steps || []).find((s) => s.key === 'publish');
  assert.equal(publishStep?.status, 'manual', `第⑬步应落为等待人工上传，实得：${JSON.stringify(publishStep)}`);
  assert.match(String(publishStep?.uploadCommand || ''), /^npm publish .+ --registry /, `第⑬步应持久化上传命令（npm publish <安装包> --registry <仓库地址>），实得：${JSON.stringify(publishStep?.uploadCommand)}`);
  // 输入：人工上传后点「查询版本」（查询打桩回「版本已可见」）——经查询核对收口
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  await f.page.locator('#buildView').waitFor();
  await f.page.locator(`[data-ver-id="${f_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await f.page.locator('[data-rel-step="publish"]').waitFor();
  await f.page.getByRole('button', { name: '查询版本', exact: true }).click();
  await expect.poll(() => f_readRun(runId)?.status, { timeout: 30_000, message: '查询命中后发布运行应记为成功' }).toBe('succeeded');
  // 预期 4：查询收口后运行成功（显式 ts 与自动识别的项目走同一条 npm 通道）
  assert.equal(f_readRun(runId)?.status, 'succeeded', '显式声明 ts 的项目发布经查询核对应成功');
});
