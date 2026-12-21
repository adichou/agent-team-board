// BUG-20261219-004 设置页已识别 NPM 但发布仍要求手动保存上架目标：黑盒用例（分析阶段红灯登记，
// 实现前应失败）。核心行为：设置页查询接口按 package.json 的 npm 发布配置返回有效上架目标
//（EXPECT-01）；发布执行复用同一有效目标判定——npm 配置有效的项目即使从未保存 releaseTargets
//（SC-02）或存量保存目标与之不同（SC-03），第⑬步也应进入 npm 形态而不是按「未配置上架目标 /
// App Store」跳过（EXPECT-02 / EXPECT-04）；未配置 npm 的项目沿用既有行为（EXPECT-03，由既有
// 用例承接：release-run-steps-req-20261215-004 与 settings-release-target-npm-req-20261210-009，
// 本文件不重复登记护栏）。
// BUG-20261221-003 随动修订：第⑬步不再由看板自动上传 npm，「进入 npm 形态」的落点改为「等待
// 人工上传」（运行 manual-upload、第⑬步 manual、上传命令携带产物路径与仓库地址、零上传调用），
// SC-02 / SC-03 的运行收尾断言随新规格修订；SC-01 与「不得跳过」的被测判定不变。
// 入口：ui 分区——经 i_openBoard 装配 lite 链驱动生产前后端（spawn `atb serve` + 浏览器导航首页）；
// 查询直接请求 GET /api/build-publish/config，发布经 POST /api/build-publish/from-build + start
// 创建并启动十三步动作清单，结果读运行记录（run.json）与命令账本独立观测，不开发布页面（写法
// 沿用 release-remote-links-req-20261214-013.test.mjs 的发布夹具）。三例全程不调用保存接口。
// 环境边界：npm 命令（view / test / publish）在命令边界打桩，pack 交给环境内建实现（本地版本包
// 模式生成包快照）；git 推送挂测试远端（scripts/tests/lib/publish-remote.mjs）。等待一律
// expect.poll 等可观察完成信号，断言一律 node assert——红灯即有效断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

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
const f_LOCK = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version: '2.0.2' } } }, null, 2)}\n`;
// 全局发布配置：releaseTargets 由用例给形（SC-01 / SC-02 无当前项目键 = 从未保存；SC-03 存量 app-store）
const f_CONFIG_WITH_TARGETS = (releaseTargets) => JSON.stringify({ version: 1, revision: 1, releaseTargets });

// 发布夹具：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm view / test / publish 按脚本回包（publish 成功）；
// git 推送挂测试远端。releaseTargetsSeed 写入全局配置的 releaseTargets 映射（不传则当前项目无键）。
async function f_openNpmPublish(t, { releaseTargetsSeed = {} } = {}) {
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
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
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

// 命令账本里的 npm publish 调用（上传是否真实发生的独立观测面）。
function f_npmPublishCalls() {
  return liteChildProcess.t_calls().filter((call) => call.command === 'npm' && call.args[0] === 'publish');
}

/** 场景：SC-01 已配置 npm 发布但从未保存上架目标的项目，设置页查询接口直接返回有效目标 NPM（API 黑盒）。
 * 输入：【文件】全局发布配置 releaseTargets 无当前项目键（从未保存）+ 项目根 package.json 配置 name 与 publishConfig.registry；【接口】GET /api/build-publish/config。
 * 预期：查询响应 projectReleaseTarget 为 npm（与页面锁定显示一致）；npmPublishConfigured 照旧 true；查询不落盘（配置文件仍无当前项目键）且零保存请求。单号：BUG-20261219-004。 */
test('SC-01 已配置npm未保存目标时查询返回有效NPM目标', async function testQueryReturnsEffectiveNpmWithoutSavedTarget(t) {
  // 输入：全局配置无当前项目键 + 已配置 npm 发布的 package.json；打开看板装配生产前后端
  const f = await i_openBoard(t, { git: false, seed(fs) {
    fs.writeFileSync(i_CONFIG_FILE, f_CONFIG_WITH_TARGETS({ other: 'none' }));
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_NPM_MANIFEST);
  } });
  // 输入：直接请求设置页查询接口（页面显示口径的服务端事实源）
  const res = await f.environment.http.request('GET', '/api/build-publish/config');
  assert.equal(res.status, 200, `设置页查询接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  // 预期 1（本单新行为；未实现时此断言红灯）：查询返回有效目标 npm，与页面锁定显示一致
  assert.equal(res.json.projectReleaseTarget, 'npm', `npm 配置有效的项目查询应直接返回 npm，实得：${JSON.stringify(res.json)}`);
  // 预期 2：npm 发布配置识别照旧为已配置（既有基线不回归）
  assert.equal(res.json.npmPublishConfigured, true, `package.json 已配置 npm 发布时应识别为已配置，实得：${JSON.stringify(res.json)}`);
  // 预期 3（独立落盘事实）：查询不创建持久化映射、不调用保存接口
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.equal(Object.hasOwn(saved.releaseTargets, 'project'), false, `查询不得为当前项目创建持久化映射，实得：${JSON.stringify(saved.releaseTargets)}`);
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '查询流程不得调用保存接口');
});

/** 场景：SC-02 已配置 npm 发布且从未保存上架目标的项目，一键发布进入 npm 等待人工上传而不是跳过（运行记录 + 命令账本独立观测；BUG-20261221-003 起第⑬步不再自动上传）。
 * 输入：【文件】全局发布配置无当前项目键 + package.json 已配置 npm 发布并提交进 main/dev。【接口】创建发布运行并直接启动，等运行停下。
 * 预期：运行停在 manual-upload；第⑬步为 manual（等待人工上传）而不是按「未配置上架目标」跳过，上传命令为「npm publish <打包产物> --registry <清单声明仓库>」（安装包在前，BUG-20261221-003 EXPECT-02 钉死形态）；npm publish 零调用；全程零保存请求、配置文件仍无当前项目键。单号：BUG-20261219-004（随 BUG-20261221-003 修订）。 */
test('SC-02 已配置npm未保存目标时发布进入npm等待人工上传', async function testPublishUploadsNpmWithoutSavedTarget(t) {
  // 输入：无当前项目上架目标键 + 已配置 npm 发布的发布夹具
  const f = await f_openNpmPublish(t, { releaseTargetsSeed: { other: 'none' } });
  // 输入：创建发布运行并直接启动，等运行停下
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1（有效目标判定仍生效）：运行停在等待人工上传——第⑬步不再按「未配置上架目标」跳过
  assert.equal(run.status, 'manual-upload', `npm 配置有效的项目发布应停在等待人工上传，实得：${run.status} ${JSON.stringify(run.error)}`);
  const publish = (run.steps || []).find((s) => s.key === 'publish');
  assert.equal(publish.status, 'manual', `第⑬步应进入 npm 等待人工上传而不是跳过，实得：${JSON.stringify(publish)}`);
  // 预期 1b（上传命令逐参精确解析，BUG-20261221-003 第 2 轮分析裁定：形态以 EXPECT-02 为准——
  // npm publish <安装包完整路径> --registry <仓库地址>，安装包在前、与原自动上传一致；旧例对参数
  // 数组的 some(endsWith) 本就不关心参数位置，整串 endsWith 的「安装包在后」是修订失误）：
  // 前缀 npm publish、中间整段为本次运行第⑨步打包产物、结尾 --registry 指向 package.json 声明仓库，
  // 有效目标判定逐字落到命令实参上（比整串 includes / endsWith 更严）。
  const uploadCmd = String(publish.uploadCommand || '');
  const registryFlag = ` --registry ${f_NPM_REGISTRY}`;
  assert.ok(uploadCmd.startsWith('npm publish ') && uploadCmd.endsWith(registryFlag), `上传命令应为「npm publish <安装包完整路径> --registry <仓库地址>」形态且安装包在 --registry 之前，实得：${uploadCmd}`);
  const tarballArg = uploadCmd.slice('npm publish '.length, uploadCmd.length - registryFlag.length);
  assert.ok(tarballArg.startsWith(`${f_RUNS_ROOT}/`) && tarballArg.endsWith('/release-demo-2.0.2.tgz'), `上传命令应携带本次运行第⑨步 main 打包产物，实得：${uploadCmd}`);
  // 预期 2（命令账本独立观测）：看板零上传调用
  assert.equal(f_npmPublishCalls().length, 0, `看板不得执行 npm publish，实得：${JSON.stringify(f_npmPublishCalls().map((c) => c.args))}`);
  // 预期 3：全程不调用保存接口，releaseTargets 仍未保存当前项目键
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '发布流程不得调用保存接口');
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.equal(Object.hasOwn(saved.releaseTargets, 'project'), false, `发布不得为当前项目创建持久化映射，实得：${JSON.stringify(saved.releaseTargets)}`);
});

/** 场景：SC-03 已配置 npm 发布但存量保存目标与之不同（历史保存过 App Store）的项目，查询与发布都以有效目标 npm 为准（API + 运行记录 + 命令账本独立观测；BUG-20261221-003 起第⑬步不再自动上传）。
 * 输入：【文件】全局发布配置当前项目存量 app-store + package.json 已配置 npm 发布并提交进 main/dev。【接口】查询配置后创建发布运行并直接启动，等运行停下。
 * 预期：查询返回 npm（存量 app-store 不回显为有效目标）；发布停在等待人工上传且第⑬步进入 npm 形态而不是按存量目标跳过；npm publish 零调用；存量映射原样保留、全程零保存请求。单号：BUG-20261219-004（随 BUG-20261221-003 修订）。 */
test('SC-03 存量目标与npm配置不同时查询与发布都以npm为准', async function testStoredDivergentTargetYieldsToNpm(t) {
  // 输入：存量保存目标 app-store + 已配置 npm 发布的发布夹具
  const f = await f_openNpmPublish(t, { releaseTargetsSeed: { project: 'app-store' } });
  // 输入：先查询设置页配置接口
  const res = await f.environment.http.request('GET', '/api/build-publish/config');
  assert.equal(res.status, 200, `设置页查询接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  // 预期 1（本单新行为；未实现时此断言红灯）：查询返回有效目标 npm，存量 app-store 不回显
  assert.equal(res.json.projectReleaseTarget, 'npm', `已配置 npm 的项目查询应以 npm 为准，实得：${JSON.stringify(res.json)}`);
  // 输入：创建发布运行并直接启动，等运行停下
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 2（未实现时按存量目标跳过，此断言红灯）：发布停在等待人工上传，第⑬步进入 npm 形态
  assert.equal(run.status, 'manual-upload', `查询返回 npm 且发布条件就绪时应停在等待人工上传，实得：${run.status} ${JSON.stringify(run.error)}`);
  const publish = (run.steps || []).find((s) => s.key === 'publish');
  assert.equal(publish.status, 'manual', `第⑬步应与查询一致进入 npm 等待人工上传而不是按存量目标跳过，实得：${JSON.stringify(publish)}`);
  // 预期 3（命令账本独立观测）：看板零上传调用
  assert.equal(f_npmPublishCalls().length, 0, `看板不得执行 npm publish，实得：${JSON.stringify(f_npmPublishCalls().map((c) => c.args))}`);
  // 预期 4：存量映射原样保留、全程不调用保存接口
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.equal(saved.releaseTargets.project, 'app-store', `存量映射应原样保留不被改写，实得：${JSON.stringify(saved.releaseTargets)}`);
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '发布流程不得调用保存接口');
});
