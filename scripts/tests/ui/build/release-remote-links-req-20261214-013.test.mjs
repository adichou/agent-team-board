// REQ-20261214-013 发布页签远端地址链接：黑盒用例经 lite 链驱动生产前后端。
// SC-01 ～ SC-03 直接请求发布运行接口并读运行记录观察（不开页面），验证 push / publish 步骤
// 落盘 links（SPEC-01 / SPEC-02 / SPEC-04）；SC-04 经真实页面验证发布页签把地址渲染成
// 可点击链接（SPEC-03）。
// BUG-20261221-003 随动修订：第⑬步不再由看板自动上传 npm——SC-01 / SC-02 的收口驱动改为
// 「启动到等待人工上传 → 请求查询出口（精确查询回「已存在」）」，publish 步的包页面 links 断言
// 不变（查询收口沿用包页面链接落账，REQ-20261214-013 能力不回退）；SC-03 的运行收尾断言改为
// 停在等待人工上传，push 降级断言不变；SC-04 为种子运行渲染，不受影响。
// 环境边界：npm 命令（view / test / publish）在命令边界打桩（精确查询带 --registry 时回「已存在」）；
// git 推送挂测试远端（scripts/tests/lib/publish-remote.mjs，本单扩展 get-url 应答与 url 选项）；
// pack 交给环境内建实现。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';
import { i_npmViewReplies } from '../../lib/npm-view-replies.mjs';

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

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm view / test / publish 按脚本回包（publish 成功）；
// git 推送挂测试远端并按 originUrl 应答 get-url 查询。
async function f_openPublish(t, { originUrl, registry = 'https://registry.npmjs.org/' } = {}) {
  let remote = null;
  const manifest = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', private: true, publishConfig: { registry }, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
  const lock = `${JSON.stringify({ name: 'release-demo', version: '2.0.2', lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version: '2.0.2' } } }, null, 2)}\n`;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    // 上架目标 npm（项目级配置）：publish 步按 npm 目标执行上传
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' } }));
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote({ url: originUrl });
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
        if (target.includes('@2.0.2') && call.argv.includes('--registry')) return { status: 0, stdout: '2.0.2\n', stderr: '' }; // 查询版本收口：人工上传后仓库已有该版本
        if (target.includes('@2.0.2')) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'publish') return { status: 0, stdout: '+ release-demo@2.0.2', stderr: '' };
      return undefined;
    });
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, manifest);
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package-lock.json`, lock);
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  f.remote = remote;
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

// 查询版本收口（BUG-20261221-003：人工在终端上传后经查询出口核对；仓库按打桩回「已存在」）。
async function f_queryRun(f, runId) {
  return f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/query`, {});
}

// 创建发布运行草稿并直接启动。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

/**
 * 场景：人工上传并查询收口后，push 步骤带 dev、main 与版本标签的远端地址链接，publish 步骤带
 * npm 官方仓库的包页面地址（SPEC-01 / SPEC-02；BUG-20261221-003 起收口经查询出口）。从运行记录
 * 落盘事实观察。
 * 输入：【文件】package.json 配置发布仓库 https://registry.npmjs.org/；【边界】origin 远端地址为
 * https://github.com/acme/demo.git（get-url 应答），精确查询回「已存在」（人工已上传）。【操作】
 * 创建发布运行直接启动，等运行停在等待人工上传后请求查询出口，读运行记录。
 * 预期 1：启动后运行停在等待人工上传（零上传调用）；查询收口后运行成功，push 步骤已完成且
 * links 恰三条：dev、main、v2.0.2 的网页地址（origin 去 .git 得网页基址，再拼 /tree/<名称>）。
 * 预期 2：publish 步骤已完成且 links 恰一条：release-demo@2.0.2 → https://www.npmjs.com/package/release-demo。
 * 预期 3：push 步骤原说明文字保留（仍含「已推送到 origin」），链接是新增信息不是替换。
 * 单号：REQ-20261214-013（随 BUG-20261221-003 修订）
 */
test('SC-01 推送与发布步骤带远端地址链接', async function testPublishStepsCarryRemoteLinks(t) {
  // 输入：origin 为 https 仓库地址，创建并直接启动发布，等运行停在等待人工上传
  const f = await f_openPublish(t, { originUrl: 'https://github.com/acme/demo.git' });
  const runId = await f_startPublish(f);
  const stopped = await f_waitRunFinished(f, runId);
  assert.equal(stopped?.status, 'manual-upload', `npm 目标发布应停在等待人工上传，实得：${stopped?.status} ${JSON.stringify(stopped?.error)}`);
  // 输入：人工上传后查询收口
  const queried = await f_queryRun(f, runId);
  assert.equal(queried.status, 200, `查询收口应受理，实得：${queried.status} ${JSON.stringify(queried.json)}`);
  const run = await f_waitRunFinished(f, runId);
  assert.equal(run?.status, 'succeeded', `查询收口后运行应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const push = (run?.steps || []).find((s) => s.key === 'push');
  // 预期 1：push 步骤 links 恰三条，地址由 origin 网页基址推导
  assert.deepEqual(push?.links, [
    { label: 'dev', url: 'https://github.com/acme/demo/tree/dev' },
    { label: 'main', url: 'https://github.com/acme/demo/tree/main' },
    { label: 'v2.0.2', url: 'https://github.com/acme/demo/tree/v2.0.2' },
  ], `push 步骤应带 dev、main 与标签的远端地址链接，实得：${JSON.stringify(push)}`);
  // 预期 2：publish 步骤 links 恰一条，npm 官方仓库映射为 npmjs.com 包页面
  const publish = (run?.steps || []).find((s) => s.key === 'publish');
  assert.equal(publish?.status, 'done', `查询收口后第⑬步应完成，实得：${JSON.stringify(publish)}`);
  assert.deepEqual(publish?.links, [
    { label: 'release-demo@2.0.2', url: 'https://www.npmjs.com/package/release-demo' },
  ], `publish 步骤应带包页面地址链接，实得：${JSON.stringify(publish)}`);
  // 预期 3：原说明文字保留
  assert.ok(String(push?.detail || '').includes('已推送到 origin'), `push 步骤应保留原说明文字，实得：${push?.detail}`);
});

/**
 * 场景：origin 为 SSH 形态、发布仓库为非 npm 官方仓库时，推送链接仍按 https 网页地址推导，
 * 包地址用仓库地址拼接包名（SPEC-02 主验证；SPEC-01 的 ssh 推导为关联行为；BUG-20261221-003 起
 * 收口经查询出口）。
 * 输入：【文件】package.json 配置发布仓库 https://registry.example.test/；【边界】origin 为
 * git@git.example.test:acme/demo.git（get-url 应答），精确查询回「已存在」（人工已上传）。【操作】
 * 创建发布运行直接启动，等运行停在等待人工上传后请求查询出口，读运行记录。
 * 预期 1：查询收口后运行成功，push 步骤 links 三条地址按 https 推导（https://git.example.test/acme/demo/tree/<名称>）。
 * 预期 2：publish 步骤 links 恰一条：<仓库地址>/<包名>。
 * 单号：REQ-20261214-013（随 BUG-20261221-003 修订）
 */
test('SC-02 SSH远端与自建仓库的地址推导', async function testSshRemoteAndCustomRegistryLinks(t) {
  // 输入：origin 为 ssh 形态，发布仓库为自建地址，创建并直接启动发布
  const f = await f_openPublish(t, { originUrl: 'git@git.example.test:acme/demo.git', registry: 'https://registry.example.test/' });
  const runId = await f_startPublish(f);
  const stopped = await f_waitRunFinished(f, runId);
  assert.equal(stopped?.status, 'manual-upload', `npm 目标发布应停在等待人工上传，实得：${stopped?.status} ${JSON.stringify(stopped?.error)}`);
  // 输入：人工上传后查询收口
  const queried = await f_queryRun(f, runId);
  assert.equal(queried.status, 200, `查询收口应受理，实得：${queried.status} ${JSON.stringify(queried.json)}`);
  const run = await f_waitRunFinished(f, runId);
  assert.equal(run?.status, 'succeeded', `查询收口后运行应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const push = (run?.steps || []).find((s) => s.key === 'push');
  // 预期 1：ssh 形态 origin 推导为 https 网页地址
  assert.deepEqual(push?.links, [
    { label: 'dev', url: 'https://git.example.test/acme/demo/tree/dev' },
    { label: 'main', url: 'https://git.example.test/acme/demo/tree/main' },
    { label: 'v2.0.2', url: 'https://git.example.test/acme/demo/tree/v2.0.2' },
  ], `ssh 形态 origin 应推导为 https 网页地址链接，实得：${JSON.stringify(push)}`);
  // 预期 2：非官方仓库按 <仓库地址>/<包名> 生成包页面地址
  const publish = (run?.steps || []).find((s) => s.key === 'publish');
  assert.deepEqual(publish?.links, [
    { label: 'release-demo@2.0.2', url: 'https://registry.example.test/release-demo' },
  ], `自建仓库应按仓库地址拼接包名生成包页面链接，实得：${JSON.stringify(publish)}`);
});

/**
 * 场景：origin 远端存在但地址不是 https / ssh 形态（本地路径）时，Git 侧发布照常完成（运行停在
 * 等待人工上传，BUG-20261221-003 起第⑬步不再自动上传）且 push 步骤不带链接，步骤说明附上 origin
 * 原始地址文本（SPEC-04 降级，不阻断发布）。
 * 输入：【边界】origin 为 /tmp/mock-origin/demo（get-url 应答本地路径）。【操作】创建发布运行并
 * 直接启动，等运行停下后读运行记录。
 * 预期 1：运行停在等待人工上传（Git 侧十二步不受影响），push 步骤已完成且没有 links 字段。
 * 预期 2：push 步骤说明文字包含 origin 原始地址 /tmp/mock-origin/demo（用户仍能看到推到了哪里）。
 * 单号：REQ-20261214-013（随 BUG-20261221-003 修订）
 */
test('SC-03 本地路径远端降级不阻断发布', async function testLocalPathRemoteDegradesGracefully(t) {
  // 输入：origin 为本地路径远端，创建并直接启动发布
  const f = await f_openPublish(t, { originUrl: '/tmp/mock-origin/demo' });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1：Git 侧发布完成、运行停在等待人工上传，push 步骤不带 links
  assert.equal(run?.status, 'manual-upload', `本地路径远端不应阻断发布（运行停在等待人工上传），实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const push = (run?.steps || []).find((s) => s.key === 'push');
  assert.equal(push?.status, 'done', `push 步骤应已完成，实得：${push?.status}`);
  assert.equal(push?.links, undefined, `无法映射网页地址时 push 步骤不应带 links，实得：${JSON.stringify(push?.links)}`);
  // 预期 2：说明文字附上 origin 原始地址文本
  assert.ok(String(push?.detail || '').includes('/tmp/mock-origin/demo'), `push 步骤说明应附 origin 原始地址文本，实得：${push?.detail}`);
});

/**
 * 场景：发布页签把带远端地址的步骤渲染成可点击链接，新标签页打开，原说明文字保留（SPEC-03）。
 * 输入：【数据】版本计划 2.0.2 与一条 succeeded 发布运行（push 步骤带三条 links、publish 步骤带
 * 一条 links，均落盘）；【操作】打开发布模块，进入该版本的发布页签读动作清单。
 * 预期 1：push 步骤行内恰三条链接，href 分别为 dev / main / v2.0.2 的远端地址，且新标签页打开
 *（target=_blank）。
 * 预期 2：publish 步骤行内恰一条链接指向 npm 官方包页面，链接文字为包名@版本。
 * 预期 3：push 步骤行仍显示原说明文字「已推送到 origin」。
 * 单号：REQ-20261214-013
 */
test('SC-04 发布页签渲染远端地址链接', async function testReleasePaneRendersRemoteLinks(t) {
  // 输入：种子一条已成功、步骤带 links 的发布运行（模拟发布完成后的落盘记录）
  const run = {
    id: 'BPUB-11111111-1111-4111-8111-111111111111',
    productId: 'project', bldId: f_VERSION.id, bldName: f_VERSION.name, version: '2.0.2',
    status: 'succeeded', createdAt: '2026-12-14T08:00:00.000Z', logs: [],
    steps: [
      { key: 'version-check', label: '检查版本号已写入 dev', status: 'done', detail: 'package.json 与 package-lock.json 均为 2.0.2', at: '2026-12-14T08:00:01.000Z' },
      { key: 'push', label: '推送 dev、main 与版本标签', status: 'done', detail: 'dev（a1b2c3d4）、main（a1b2c3d4）与 v2.0.2 已推送到 origin', at: '2026-12-14T08:05:00.000Z',
        links: [
          { label: 'dev', url: 'https://github.com/acme/demo/tree/dev' },
          { label: 'main', url: 'https://github.com/acme/demo/tree/main' },
          { label: 'v2.0.2', url: 'https://github.com/acme/demo/tree/v2.0.2' },
        ] },
      { key: 'released', label: '版本计划置为已发布', status: 'done', detail: '版本计划 BLD-20261008-001 已置为已发布（v2.0.2）', at: '2026-12-14T08:05:01.000Z' },
      { key: 'publish', label: '发布到上架目标（npm / App Store）', status: 'done', detail: 'release-demo@2.0.2', at: '2026-12-14T08:06:00.000Z',
        links: [{ label: 'release-demo@2.0.2', url: 'https://www.npmjs.com/package/release-demo' }] },
    ],
  };
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }], seed(fs) {
    fs.mkdirSync(`${f_RUNS_ROOT}/${run.id}`, { recursive: true });
    fs.writeFileSync(`${f_RUNS_ROOT}/${run.id}/run.json`, JSON.stringify(run));
  } });
  // 进入该版本的发布页签（等详情区渲染落定，避开 loading 态竞争）
  await f.page.locator(`[data-ver-id="${f_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('[data-step="release"]').click();
  const pushRow = f.page.locator('[data-rel-step="push"]');
  await pushRow.waitFor();
  // 预期 1：push 步骤三条链接、href 指向远端地址、新标签页打开
  const devLink = pushRow.locator('a[href="https://github.com/acme/demo/tree/dev"]');
  assert.equal(await devLink.count(), 1, 'push 步骤应渲染 dev 远端地址链接');
  assert.equal(await pushRow.locator('a[href="https://github.com/acme/demo/tree/main"]').count(), 1, 'push 步骤应渲染 main 远端地址链接');
  assert.equal(await pushRow.locator('a[href="https://github.com/acme/demo/tree/v2.0.2"]').count(), 1, 'push 步骤应渲染版本标签远端地址链接');
  assert.equal(await devLink.getAttribute('target'), '_blank', '远端地址链接应在新标签页打开（target=_blank）');
  assert.ok(String(await devLink.getAttribute('rel') || '').includes('noopener'), '外链应带 rel=noopener');
  // 预期 2：publish 步骤一条链接指向包页面，链接文字为包名@版本
  const pkgLink = f.page.locator('[data-rel-step="publish"] a[href="https://www.npmjs.com/package/release-demo"]');
  assert.equal(await pkgLink.count(), 1, 'publish 步骤应渲染包页面地址链接');
  assert.ok((await pkgLink.textContent() || '').includes('release-demo@2.0.2'), '包链接文字应为包名@版本');
  // 预期 3：原说明文字保留
  assert.ok((await pushRow.textContent() || '').includes('已推送到 origin'), 'push 步骤应保留原说明文字');
});
