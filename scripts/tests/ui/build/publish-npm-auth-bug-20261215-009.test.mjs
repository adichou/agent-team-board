// BUG-20261215-009 发布到 npm 时登录凭证失效只报 404：登录态预检、失败分类与看板内登录入口
// 浏览器功能用例（分析阶段登记的新行为红灯用例）：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。npm 仓库行为在「npm 命令」边界模拟（mgr.command('npm') 钩子 +
// t_after 复位）：publish 回包、whoami 按登录态剧本回包；看板内登录的「终端内 npm login」在
// OS 命令 script 边界模拟（mgr.t_defineUserCommand：流式输出 + 闸门控制完成时机，输出形态按
// design.md 实测记录——npm 10.9 打印「Login at: <网址>」后等待回车）。错误输出按真实 npm /
// 真实事故形态构造（条目 README 复现现场）：发布被 404 拒绝时前置几千字符的 Tarball Contents
// 清单噪声、报错在末尾（BUG-20261210-004 同因）。用例注释格式：用例上方「场景/输入/预期/单号」
// 四要素；用例体内「输入：」标记操作，断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_registry = 'https://registry.example.test/';
const f_account = 'demo-user';
// npm login 在伪终端下交出的登录网址（design.md 风险 2 实测记录的「Login at:」形态）
const f_loginUrl = 'https://www.npmjs.com/login?next=%2Fauth%2Fcli%2Fbug-20261215-009';
// 真实事故形态：本机 token 失效时，发布请求被官方源以 404 拒绝（条目 README 复现现场原样——
// 报错前置 Tarball Contents 清单噪声，404 行在末尾；单看 404 与「包不存在」不可区分）
const f_publish404Stderr = [
  'npm notice Tarball Contents',
  ...Array.from({ length: 30 }, (_, n) => `npm notice ${n + 1}.9kB scripts/lib/module-${n + 1}.mjs`),
  'npm notice Tarball Details',
  'npm error code E404',
  'npm error 404 Not Found - PUT https://registry.npmjs.org/agent-team-board - Not found',
  'npm error 404 \'agent-team-board@2.0.1\' is not in this registry.',
  'npm error 404',
  'npm error 404 A complete log of this run can be found in: /Users/demo/.npm/_logs/2026-12-14T23_52_27_852Z-debug-0.log',
].join('\n');
// 完全不带 token 时 npm 对发布直接回 ENEEDAUTH（明确的「未登录」形态）
const f_publishNeedAuthStderr = [
  'npm error code ENEEDAUTH',
  'npm error need auth auth and email required for publishing',
  'npm error You need to authorize this machine using `npm adduser`',
  'npm error A complete log of this run can be found in: /Users/demo/.npm/_logs/2026-12-15T00_06_38_360Z-debug-0.log',
].join('\n');
// 凭证失效时 npm whoami 的答复（E401 Unauthorized——「配合登录态查询定性」的查询形态）
const f_whoamiE401Stderr = [
  'npm error code E401',
  'npm error 401 Unauthorized - GET https://registry.npmjs.org/-/user?orgkey=npm.user',
  'npm error Invalid or revoked token',
  'npm error A complete log of this run can be found in: /Users/demo/.npm/_logs/2026-12-15T00_10_11_120Z-debug-0.log',
].join('\n');
// 网络类失败时 npm whoami 的答复（既非已登录也非未登录——查询无明确答复的形态）
const f_whoamiNetworkStderr = [
  'npm error code EAI_AGAIN',
  'npm error Getaddrinfo EAI_AGAIN registry.npmjs.org',
  'npm error A complete log of this run can be found in: /Users/demo/.npm/_logs/2026-12-15T00_10_11_120Z-debug-0.log',
].join('\n');
// npm login 非零退出时的报错输出（经伪终端合并输出，未交出登录网址的形态）
const f_loginFailOutput = [
  'npm error code EAUTH',
  'npm error Two factor authentication in app is required for this account.',
  'npm error A complete log of this run can be found in: /Users/demo/.npm/_logs/2026-12-15T00_12_00_000Z-debug-0.log',
].join('\n');

const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

// 装配到「已合并版本 + 发布页签」：九份发布文档落盘、package.json 配置 publishConfig.registry、
// 对应条目提交与 dev 分支、测试远端（发布先推送 main、dev 再置为已发布、再发 npm）。
async function f_openPublishTab(t, pkgExtra = {}) {
  let remote;
  const pkg = { name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_registry }, ...pkgExtra };
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(i_PROJECT_ROOT + '/package.json', JSON.stringify(pkg));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_names, 'package.json']).status, 0, '发布文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  f.remote = remote;
  return f;
}

// 在 npm 命令边界挂钩子（t_after 复位）：publish 按次数由 publishOf 回包（返回 undefined 回落
// 内置模拟仓库——上传成功）；whoami 由 whoamiOf 按当前进度回包（实现登录态查询的登录态剧本）；
// 其余子命令一律回落内置模拟。
function f_hookNpmAuth(t, { publishOf, whoamiOf }) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  const publishes = [];
  const whoamis = [];
  npm.t_onRun(call => {
    if (call.argv[0] === 'publish') {
      publishes.push([...call.argv]);
      return publishOf ? publishOf(publishes.length) : undefined;
    }
    if (call.argv[0] === 'whoami') {
      whoamis.push([...call.argv]);
      return whoamiOf ? whoamiOf({ publishes: publishes.length }) : undefined;
    }
    return undefined;
  });
  return { publishes, whoamis };
}

// 已登录 / 未登录两个状态的 whoami 回包（登录前按 publish 进度分派；loginDone 后已登录）
const f_whoamiOf = loginDone => ({ publishes }) => {
  if (loginDone()) return { status: 0, stdout: `${f_account}\n`, stderr: '' };
  return publishes >= 1
    ? { status: 1, stdout: '', stderr: f_whoamiE401Stderr }
    : { status: 0, stdout: `${f_account}\n`, stderr: '' };
};

// 看板内登录的「终端内 npm login」夹具：在 script 命令边界注册用户级命令。i_run 流式输出登录
// 网址、挂起等待闸门（模拟用户在浏览器完成登录），放行后按 exitCode 退出；ctx.onSignal 把终止
// 信号转成进程退出（取消 / 超时终止登录进程的可观测路径）。url=null 时输出无网址的失败形态。
function f_installNpmLogin(t, { url = f_loginUrl, exitCode = 0, hang = true } = {}) {
  const scriptCalls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      scriptCalls.push([...argv]);
      if (url) proc.stdout.write(`Login at: ${url}\nPress ENTER to open in the browser...\n`);
      ctx.onSignal(name => {
        proc.emit('exit', null, name);
        proc.emit('close', null, name);
        return true;
      });
      if (!hang) {
        if (!url) proc.stdout.write(`${f_loginFailOutput}\n`);
        proc.emit('exit', exitCode, null);
        proc.emit('close', exitCode, null);
        return;
      }
      await gate;
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
  t.after(() => release());
  return { scriptCalls, release };
}

// 打开发布检查弹窗：点「发布」后等弹窗出现（检查通过进二次确认、不通过进检查未通过，
// 两个形态共用同一弹窗容器）
async function f_clickPublish(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'visible' });
}

// 等检查落定（纯等待原语）：二次确认入口出现，或检查未通过标题出现——两个终态任一可见即继续，
// 避免读到「正在按检查规则检查…」的过渡态
async function f_waitCheckSettled(f) {
  await f.page.locator('#bldRelGo, #bldPublishWrap h3:has-text("检查未通过")').first().waitFor({ state: 'visible' });
}

// 从检查弹窗确认发布（检查通过路径：确认入口已可见）
async function f_confirmPublish(f) {
  const go = f.page.locator('#bldRelGo');
  await go.waitFor({ state: 'visible' });
  await go.click();
}

// 等发布动作失败出结果（失败区 alert 可见——普通失败与凭证失效形态共用）
async function f_waitFailure(f) {
  await f.page.locator('[data-rel-ver] [role="alert"]').waitFor({ state: 'visible' });
}

function f_runId(f) {
  return f.requests('POST', '/api/build-publish/from-build')[0].serverResponse.json.run.id;
}

const f_runsRoot = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_runJsonPath = runId => `${f_runsRoot}/${runId}/run.json`;
const f_runJson = (f, runId) => JSON.parse(f.environment.fs.readTextFile(f_runJsonPath(runId)));
const f_runJsonText = (f, runId) => f.environment.fs.readTextFile(f_runJsonPath(runId));
const f_status = f => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));

/**
 * 场景：发布前自动检查发现未登录（whoami 在发布仓库回 E401），检查应拦住发布并给出登录入口。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】进入发布页签点「发布」；【边界】
 * npm whoami 恒回 E401（凭证失效答复）。
 * 预期：检查弹窗列「npm 登录态」不通过项（提示含仓库地址）；不进入二次确认、动作清单零执行；
 * 检查行提供「去登录」入口；登录态查询恰好指向发布仓库。
 * 单号：BUG-20261215-009（EXPECT-01）。
 */
test('SC-02 未登录时自动检查拦住发布并给出登录入口', async function testAuthCheckBlocksWhenLoggedOut(t) {
  // 输入：whoami 恒回 E401；点「发布」走自动检查。
  const f = await f_openPublishTab(t);
  const { publishes, whoamis } = f_hookNpmAuth(t, { whoamiOf: () => ({ status: 1, stdout: '', stderr: f_whoamiE401Stderr }) });
  await f_clickPublish(f);
  await f_waitCheckSettled(f);
  const wrapText = await f.page.locator('#bldPublishWrap').innerText();
  // 预期 1：检查弹窗列出「npm 登录态」检查项，提示凭证失效并点名发布仓库
  assert.ok(wrapText.includes('npm 登录态'), '自动检查应新增「npm 登录态」检查项（EXPECT-01）');
  assert.ok(wrapText.includes('npm 未登录或登录凭证已失效'), '未登录应显示凭证失效提示（EXPECT-01）');
  assert.ok(wrapText.includes(f_registry), '未登录提示应点名发布仓库地址（EXPECT-01）');
  // 预期 2：检查不通过不进入二次确认，动作清单一步都不执行
  assert.equal(await f.page.locator('#bldRelGo').count(), 0, '检查不通过不得出现「确认发布」入口（EXPECT-01）');
  assert.equal(publishes.length, 0, '未登录时动作清单一步都不执行（EXPECT-01）');
  // 预期 3：检查行提供「去登录」入口（EXPECT-01 指向 EXPECT-03 的登录入口）
  assert.equal(await f.page.getByRole('button', { name: '去登录' }).count(), 1, '检查行应提供「去登录」入口（EXPECT-01）');
  // 预期 4：登录态查询指向发布仓库，不是本机默认仓库
  assert.ok(whoamis.length >= 1, '自动检查应执行 npm whoami 查询登录态（EXPECT-01）');
  assert.ok(whoamis.every(args => args.includes('--registry') && args.includes(f_registry)), 'whoami 应带 --registry 指向发布仓库（EXPECT-01 不可改变）');
});

/**
 * 场景：已登录（whoami 回账号名）时自动检查通过，二次确认窗展示账号且流程与现状一致。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】点「发布」走自动检查；【边界】
 * npm whoami 回 demo-user。
 * 预期：检查通过进入二次确认；确认窗检查项含「npm 登录态」与账号名；登录态查询指向发布仓库。
 * 单号：BUG-20261215-009（EXPECT-01 正常流程）。
 */
test('SC-01 已登录时检查通过且确认窗展示账号名', async function testAuthCheckShowsAccountInConfirm(t) {
  // 输入：whoami 回已登录账号；点「发布」走自动检查。
  const f = await f_openPublishTab(t);
  const { whoamis } = f_hookNpmAuth(t, { whoamiOf: () => ({ status: 0, stdout: `${f_account}\n`, stderr: '' }) });
  await f_clickPublish(f);
  await f.page.locator('#bldRelGo').waitFor({ state: 'visible' });
  const wrapText = await f.page.locator('#bldPublishWrap').innerText();
  // 预期 1：确认窗检查项含「npm 登录态」且展示账号名
  assert.ok(wrapText.includes('npm 登录态'), '确认窗应列「npm 登录态」检查项（EXPECT-01 正常）');
  assert.ok(wrapText.includes(f_account), '已登录检查项应展示账号名（EXPECT-01 正常）');
  // 预期 2：登录态查询指向发布仓库
  assert.ok(whoamis.length >= 1, '自动检查应执行 npm whoami（EXPECT-01 正常）');
  assert.ok(whoamis.every(args => args.includes('--registry') && args.includes(f_registry)), 'whoami 应带 --registry 指向发布仓库（EXPECT-01 不可改变）');
});

/**
 * 场景：登录态查询因网络原因无明确答复（EAI_AGAIN），按「未能确认」处理且不阻断用户继续。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】点「发布」走自动检查；【边界】
 * npm whoami 回网络类错误（既非已登录也非未登录）。
 * 预期：确认窗仍出现（知情后可继续）；「npm 登录态」行标注「登录态未知」，不误报未登录。
 * 单号：BUG-20261215-009（EXPECT-01 异常—查询失败）。
 */
test('SC-03 登录态查询未能确认时标注结果且不阻断确认', async function testAuthCheckUnknownKeepsConfirm(t) {
  // 输入：whoami 回网络类错误；点「发布」走自动检查。
  const f = await f_openPublishTab(t);
  f_hookNpmAuth(t, { whoamiOf: () => ({ status: 1, stdout: '', stderr: f_whoamiNetworkStderr }) });
  await f_clickPublish(f);
  await f.page.locator('#bldRelGo').waitFor({ state: 'visible' });
  const wrapText = await f.page.locator('#bldPublishWrap').innerText();
  // 预期 1：「npm 登录态」行标注未能确认，不误报未登录
  assert.ok(wrapText.includes('登录态未知'), '查询无明确答复应标注「登录态未知」（EXPECT-01 异常）');
  assert.ok(!wrapText.includes('npm 未登录或登录凭证已失效'), '查询无明确答复不得误报未登录（EXPECT-01 异常）');
  // 预期 2：不阻断用户知情后继续——二次确认入口仍出现
  assert.equal(await f.page.locator('#bldRelGo').count(), 1, '未能确认不阻断用户继续（EXPECT-01 异常）');
});

/**
 * 场景：本机 token 已失效时发布被官方源以 404 拒绝（真实事故形态），且随后的登录态查询答复
 * 未登录——失败应定性为凭证失效并提供登录入口，而非透出误导性的 404 原文。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查、确认发布；【边界】首次 publish
 * 回真实事故 404 形态（清单噪声前置、报错在末尾），其后的 whoami 回 E401。
 * 预期：失败文案为「未登录或登录凭证已失效」并点名仓库；失败区提供「登录 npm」入口；版本保持
 * 已发布、运行失败终态可重试；运行记录保留完整原始 stderr。
 * 单号：BUG-20261215-009（EXPECT-02）。
 */
test('SC-04 失效token的404被拒定性为凭证失效并给出登录入口', async function testRevokedToken404ClassifiedAsAuth(t) {
  // 输入：检查通过（此时已登录）→ 确认发布；publish 回 404（token 失效被拒）、随后 whoami 回 E401。
  const f = await f_openPublishTab(t);
  f_hookNpmAuth(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_publish404Stderr }), whoamiOf: f_whoamiOf(() => false) });
  await f_clickPublish(f);
  await f_confirmPublish(f);
  await f_waitFailure(f);
  const alertText = await f.page.locator('[data-rel-ver] [role="alert"]').innerText();
  // 预期 1：失败文案定性为凭证失效并点名仓库，不再是误导性的 404 原文
  assert.ok(alertText.includes('未登录或登录凭证已失效'), '404 加登录态未登录应定性为凭证失效（EXPECT-02）');
  assert.ok(alertText.includes(f_registry), '凭证失效文案应点名仓库地址（EXPECT-02）');
  // 预期 2：失败区提供「登录 npm」入口（EXPECT-02 → EXPECT-03）
  assert.equal(await f.page.getByRole('button', { name: '登录 npm' }).count(), 1, '凭证失效失败区应提供「登录 npm」入口（EXPECT-02/03）');
  // 预期 3：版本保持已发布、运行失败终态可重试；原始 stderr 留痕不丢
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.steps.find(step => step.key === 'released').status, 'done', '版本计划置为已发布一步保持完成（EXPECT-02 不可改变）');
  assert.equal(run.status, 'failed', '运行保持失败终态、重试资格不变（EXPECT-02 不可改变）');
  assert.ok(f_status(f).release?.confirmedAt, '版本保持已发布（EXPECT-02 不可改变）');
  assert.ok(String(run.error?.stderr || '').includes('is not in this registry'), '运行记录保留完整原始 stderr（EXPECT-02 不可改变）');
});

/**
 * 场景：完全未登录时发布被回 ENEEDAUTH（明确的未登录形态，无需登录态查询佐证）——失败同样
 * 定性为凭证失效并提供登录入口。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查、确认发布；【边界】publish 回
 * ENEEDAUTH 形态，whoami 在其后的分类查询回 E401。
 * 预期：失败文案为「未登录或登录凭证已失效」并点名仓库；失败区提供「登录 npm」入口；恰好一次
 * 上传、不转待核对。
 * 单号：BUG-20261215-009（EXPECT-02）。
 */
test('SC-05 未登录的ENEEDAUTH被拒同样定性为凭证失效', async function testNeedAuthPublishClassifiedAsAuth(t) {
  // 输入：检查通过 → 确认发布；publish 回 ENEEDAUTH。
  const f = await f_openPublishTab(t);
  f_hookNpmAuth(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_publishNeedAuthStderr }), whoamiOf: f_whoamiOf(() => false) });
  await f_clickPublish(f);
  await f_confirmPublish(f);
  await f_waitFailure(f);
  const alertText = await f.page.locator('[data-rel-ver] [role="alert"]').innerText();
  // 预期 1：失败文案定性为凭证失效并点名仓库
  assert.ok(alertText.includes('未登录或登录凭证已失效'), 'ENEEDAUTH 应定性为凭证失效（EXPECT-02）');
  assert.ok(alertText.includes(f_registry), '凭证失效文案应点名仓库地址（EXPECT-02）');
  // 预期 2：失败区提供「登录 npm」入口；不转「待核对」对账
  assert.equal(await f.page.getByRole('button', { name: '登录 npm' }).count(), 1, '凭证失效失败区应提供「登录 npm」入口（EXPECT-02/03）');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.npmPending, false, '明确失败不转待核对（EXPECT-02）');
});

/**
 * 场景：凭证失效失败区点「登录 npm」——看板以终端方式执行 npm 登录，面板展示登录网址与取消
 * 入口；用户在浏览器完成登录（npm 退出 0）后面板展示账号；网址全程不落盘。
 * 输入：【文件】release-demo@1.2.3；【界面】检查、确认发布（404 + 未登录定性）后点「登录 npm」；
 * 【边界】script 内 npm login 流式交出登录网址后挂起，放行闸门模拟浏览器登录完成、退出 0，
 * 随后 whoami 回 demo-user。
 * 预期：面板含「请在浏览器打开」说明、登录网址与「取消」按钮；登录命令经伪终端指向发布仓库；
 * 等待期间与登录成功后运行记录都不含网址；登录成功展示账号；npm 一步保持失败待重试。
 * 单号：BUG-20261215-009（EXPECT-03 正常流程与隐私边界）。
 */
test('SC-06 登录npm面板展示网址登录成功展示账号且网址不落盘', async function testLoginPanelShowsUrlAndAccountWithoutPersisting(t) {
  // 输入：先到「凭证失效」失败区，再点「登录 npm」；登录先挂起（网址已交出）。
  const f = await f_openPublishTab(t);
  let loginDone = false;
  f_hookNpmAuth(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_publish404Stderr }), whoamiOf: f_whoamiOf(() => loginDone) });
  const login = f_installNpmLogin(t);
  await f_clickPublish(f);
  await f_confirmPublish(f);
  await f_waitFailure(f);
  // 预期 1：失败区提供「登录 npm」主入口
  const loginBtn = f.page.getByRole('button', { name: '登录 npm' });
  assert.equal(await loginBtn.count(), 1, '失败区应提供「登录 npm」主入口（EXPECT-03）');
  await loginBtn.click();
  // 预期 2：登录面板出现——「请在浏览器打开」说明、登录网址、「取消」按钮
  await f.page.locator('[data-rel-ver]').getByText('npmjs.com/login').waitFor({ state: 'visible' });
  const paneText = await f.page.locator('[data-rel-ver]').innerText();
  assert.ok(paneText.includes('请在浏览器打开'), '登录面板应提示在浏览器打开网址（EXPECT-03）');
  assert.ok(paneText.includes(f_loginUrl), '登录面板应展示登录网址（EXPECT-03）');
  assert.equal(await f.page.getByRole('button', { name: '取消' }).count(), 1, '登录面板应有「取消」按钮（EXPECT-03）');
  // 预期 3：等待期间登录网址不写入运行记录（隐私边界）
  assert.ok(!f_runJsonText(f, f_runId(f)).includes(f_loginUrl), '等待期间登录网址不得写入运行记录（EXPECT-03）');
  // 预期 4：登录命令以终端方式执行恰好一次，且针对发布仓库
  assert.equal(login.scriptCalls.length, 1, '登录应经伪终端执行恰好一次（EXPECT-03）');
  assert.ok(login.scriptCalls[0].some(arg => arg === 'login'), '终端命令应是 npm login（EXPECT-03）');
  assert.ok(login.scriptCalls[0].includes('--registry') && login.scriptCalls[0].includes(f_registry), '登录应针对发布仓库（EXPECT-03）');
  // 输入：放行闸门（模拟用户在浏览器完成登录），npm login 退出 0。
  login.release();
  loginDone = true;
  await f.page.locator('[data-rel-ver]').getByText('登录成功').waitFor({ state: 'visible' });
  // 预期 5：登录成功展示账号（npm whoami 结果），npm 一步保持失败待重试
  const doneText = await f.page.locator('[data-rel-ver]').innerText();
  assert.ok(doneText.includes(f_account), '登录成功应展示 npm whoami 账号（EXPECT-03）');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', '登录成功不自动上传，npm 一步保持失败待重试（EXPECT-03）');
  // 预期 6：登录成功后网址同样不落盘
  assert.ok(!f_runJsonText(f, f_runId(f)).includes(f_loginUrl), '登录成功后登录网址不得写入运行记录（EXPECT-03）');
});

/**
 * 场景：登录成功后点「重试」——沿用既有规则，已成功步骤不重做，只执行 npm 一步；上传成功即
 * 运行成功，版本计划保持已发布。
 * 输入：【文件】release-demo@1.2.3；【界面】到凭证失效失败区 → 登录 npm → 浏览器完成登录 →
 * 点「重试」→ 重新检查与二次确认；【边界】首次 publish 回 404，重试 publish 回落内置模拟仓库
 * （上传成功）；登录后 whoami 恢复已登录。
 * 预期：恰好第二次上传（不重复打包推送）；推送恰好 main、dev 各一次；运行置为发布成功；版本
 * 保持已发布。
 * 单号：BUG-20261215-009（EXPECT-03 登录后重试）。
 */
test('SC-07 登录成功后重试只补npm一步并发布成功', async function testRetryAfterLoginRunsNpmStepOnly(t) {
  // 输入：到凭证失效失败区 → 登录 npm → 放行闸门完成登录 → 点「重试」→ 二次确认。
  const f = await f_openPublishTab(t);
  let loginDone = false;
  const { publishes } = f_hookNpmAuth(t, {
    publishOf: count => count === 1 ? { status: 1, stdout: '', stderr: f_publish404Stderr } : undefined,
    whoamiOf: f_whoamiOf(() => loginDone),
  });
  const login = f_installNpmLogin(t);
  await f_clickPublish(f);
  await f_confirmPublish(f);
  await f_waitFailure(f);
  const loginBtn = f.page.getByRole('button', { name: '登录 npm' });
  assert.equal(await loginBtn.count(), 1, '失败区应提供「登录 npm」主入口（EXPECT-03）');
  await loginBtn.click();
  await f.page.locator('[data-rel-ver]').getByText('npmjs.com/login').waitFor({ state: 'visible' });
  login.release();
  loginDone = true;
  // 预期 1：登录成功后面板收起，失败区回到「重试」入口
  await f.page.locator('[data-rel-retry-publish]').waitFor({ state: 'visible' });
  await f.page.locator('[data-rel-retry-publish]').click();
  await f_confirmPublish(f);
  // 预期 2：只补 npm 一步——上传成功后运行置为发布成功
  await f.page.locator('[data-rel-publish]:has-text("已发布")').first().waitFor({ state: 'visible' });
  assert.equal(publishes.length, 2, '重试只补做 npm 一步：恰好第二次上传（EXPECT-03 登录后重试）');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '已成功的推送步骤不重做（EXPECT-03 沿用既有规则）');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', '上传成功即运行成功（EXPECT-03 登录后重试）');
  assert.ok(f_status(f).release?.confirmedAt, '版本计划保持已发布（EXPECT-03 不可改变）');
});

/**
 * 场景：登录等待中点「取消」——运行回到失败终态（不是已取消），版本保持已发布，可再次登录
 * 或重试。
 * 输入：【文件】release-demo@1.2.3；【界面】到凭证失效失败区 → 登录 npm（挂起等待）→ 点面板
 * 「取消」；【边界】script 内 npm login 挂起在闸门，取消经终止信号结束进程。
 * 预期：运行状态为 failed；版本保持已发布；「登录 npm」入口重新可用。
 * 单号：BUG-20261215-009（EXPECT-03 异常—用户取消）。
 */
test('SC-08 登录等待中取消回到失败终态且可再次登录', async function testLoginCancelReturnsToFailedTerminal(t) {
  // 输入：到凭证失效失败区 → 登录 npm（挂起等待）→ 点「取消」。
  const f = await f_openPublishTab(t);
  f_hookNpmAuth(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_publish404Stderr }), whoamiOf: f_whoamiOf(() => false) });
  f_installNpmLogin(t);
  await f_clickPublish(f);
  await f_confirmPublish(f);
  await f_waitFailure(f);
  const loginBtn = f.page.getByRole('button', { name: '登录 npm' });
  assert.equal(await loginBtn.count(), 1, '失败区应提供「登录 npm」主入口（EXPECT-03）');
  await loginBtn.click();
  await f.page.locator('[data-rel-ver]').getByText('npmjs.com/login').waitFor({ state: 'visible' });
  await f.page.getByRole('button', { name: '取消' }).click();
  await f_waitFailure(f);
  // 预期 1：运行回到失败终态（不是已取消），版本保持已发布
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', '取消后运行回到失败终态（EXPECT-03 异常—用户取消）');
  assert.ok(f_status(f).release?.confirmedAt, '版本保持已发布（EXPECT-03 异常—用户取消）');
  // 预期 2：可再次登录——「登录 npm」入口重新可用
  assert.equal(await f.page.getByRole('button', { name: '登录 npm' }).count(), 1, '取消后可再次登录（EXPECT-03 异常—用户取消）');
});

/**
 * 场景：npm 登录命令非零退出且未交出登录网址——如实展示 npm 报错行，并提示改在终端执行
 * npm login。
 * 输入：【文件】release-demo@1.2.3；【界面】到凭证失效失败区 → 点「登录 npm」；【边界】script
 * 内 npm login 无网址、输出 npm 报错行后非零退出。
 * 预期：面板展示 npm 报错原文与「npm login」终端登录指引。
 * 单号：BUG-20261215-009（EXPECT-03 异常—登录失败）。
 */
test('SC-09 登录命令失败如实展示报错并提示终端登录', async function testLoginFailureShowsNpmErrorAndTerminalHint(t) {
  // 输入：到凭证失效失败区 → 点「登录 npm」；登录命令非零退出且无网址。
  const f = await f_openPublishTab(t);
  f_hookNpmAuth(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_publish404Stderr }), whoamiOf: f_whoamiOf(() => false) });
  f_installNpmLogin(t, { url: null, exitCode: 1, hang: false });
  await f_clickPublish(f);
  await f_confirmPublish(f);
  await f_waitFailure(f);
  const loginBtn = f.page.getByRole('button', { name: '登录 npm' });
  assert.equal(await loginBtn.count(), 1, '失败区应提供「登录 npm」主入口（EXPECT-03）');
  await loginBtn.click();
  // 预期 1：如实展示 npm 报错行（面板可见 EAUTH 报错原文）
  await f.page.locator('[data-rel-ver]').getByText('npm error code EAUTH').waitFor({ state: 'visible' });
  const paneText = await f.page.locator('[data-rel-ver]').innerText();
  assert.ok(paneText.includes('npm error code EAUTH'), '登录失败应如实展示 npm 报错行（EXPECT-03 异常—登录失败）');
  // 预期 2：没有登录网址时提示改在终端执行 npm login
  assert.ok(paneText.includes('npm login'), '无登录网址时应提示终端执行 npm login（EXPECT-03 异常—登录失败）');
});
