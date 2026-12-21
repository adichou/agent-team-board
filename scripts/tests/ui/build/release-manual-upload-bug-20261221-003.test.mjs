// BUG-20261221-003 第⑬步「等待人工上传」的服务契约与页面用例：上架目标为 NPM 时，看板不再执行
// npm publish——第⑬步停在「等待人工上传」（新运行状态 manual-upload、新步骤状态 manual），页面
// 展示上传命令（安装包完整路径 + --registry 仓库地址，元素带 data-rel-upload-cmd）与复制按钮；
// 「查询版本」保留为唯一收口出口（查到即完成并落包页面链接；查不到 / 查询失败如实提示并保持
// 等待）；两步验证面板、验证码、网页验证、补传 npm 包随自动上传一并下线，历史 otpRequired 失败
// 运行只保留「查询版本」；新增文案在 scripts/web/i18n.js 同步英文词条。
// 环境边界：npm 命令（view / test / publish）在命令边界打桩——publish 记录调用账本（新流程应零
// 调用），view 按「带 --registry 的精确查询」与「第③步远端冲突检查」分流回包；git 推送挂测试
// 远端（scripts/tests/lib/publish-remote.mjs）；剪贴板经 lite-browser 门面内存世界读取。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_clipboard, i_item, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { ...i_VERSION, version: '2.0.2', name: '示例版本', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_REGISTRY = 'https://registry.example.test/';
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
// 历史运行编号（改动前形态：两步验证被拒的失败运行）
const f_LEGACY_RUN_ID = 'BPUB-22222222-2222-4222-8222-222222222222';
// npm view 的三类回包：精确查询（带 --registry）按序列回放；第③步远端冲突检查恒回不存在。
const f_MISS = { status: 1, stdout: '', stderr: 'npm error code E404\nnpm error 404 Not Found - PUT https://registry.example.test/release-demo - Not found' };
const f_TIMEOUT = { status: 1, stdout: '', stderr: 'npm error code ETIMEDOUT\nnpm error Registry request timed out' };
const f_FOUND = { status: 0, stdout: '2.0.2\n', stderr: '' };
// npm test 全部通过时的 TAP 输出
const f_TAP_PASS = [
  'TAP version 13',
  ...Array.from({ length: 4 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..4',
  '# tests 4',
  '# pass 4',
  '# fail 0',
].join('\n');
// 历史运行（改动前形态）：两步验证被拒的失败运行，面板按现行口径显示验证码与网页验证入口。
const f_LEGACY_RUN = {
  id: f_LEGACY_RUN_ID,
  productId: 'project', bldId: f_VERSION.id, bldName: f_VERSION.name, version: '2.0.2',
  status: 'failed', createdAt: '2026-12-20T08:00:00.000Z', logs: [],
  npm: { name: 'release-demo', version: '2.0.2', registry: f_REGISTRY, tarball: `${f_RUNS_ROOT}/${f_LEGACY_RUN_ID}/release-demo-2.0.2.tgz` },
  error: { message: 'npm 发布需要两步验证：This operation requires a one-time password.' },
  steps: [
    { key: 'released', label: '版本计划置为已发布', status: 'done', detail: '版本计划已置为已发布（v2.0.2）' },
    { key: 'publish', label: '发布到上架目标（NPM）', status: 'failed', error: 'npm 发布需要两步验证：This operation requires a one-time password.', otpRequired: true },
  ],
};

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, publishConfig: { registry: f_REGISTRY }, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm 按脚本回包（publish 记账后回成功，供现行实现
// 走完流程以对照红灯）；git 推送挂测试远端。返回值附带两个命令账本：publishCalls（npm publish
// 调用，新流程应为零）与 registryQueries（带 --registry 的精确查询，按序列回放 viewReplies）。
async function f_openManualUpload(t, { viewReplies = null } = {}) {
  const replies = viewReplies || [f_MISS];
  const ledger = { publishCalls: [], registryQueries: [] };
  const fixture = await i_openBuild(t, {
    versions: [{ ...f_VERSION }],
    git: false,
    seed(fs) {
      fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' } }));
      for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
      fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
    },
    async setup(env) {
      const remote = i_createPublishRemote();
      t.after(i_installPublishRemote(remote));
      const npm = mgr.command('npm');
      t.after(() => npm.t_onRun(null));
      npm.t_onRun(async (call) => {
        const [action] = call.argv;
        if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
        if (action === 'view') {
          const target = String(call.argv[1] || '');
          if (!target.includes(`@${f_VERSION.version}`)) return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
          if (call.argv.includes('--registry')) { // 查询版本出口的精确查询，按序列回放
            ledger.registryQueries.push([...call.argv]);
            return replies[Math.min(ledger.registryQueries.length - 1, replies.length - 1)];
          }
          return f_MISS; // 第③步远端版本冲突检查：仓库无该版本
        }
        if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
        if (action === 'publish') { ledger.publishCalls.push([...call.argv]); return { status: 0, stdout: '+ release-demo@2.0.2', stderr: '' }; }
        return undefined;
      });
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, f_manifest(f_VERSION.version));
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/package-lock.json`, f_lock(f_VERSION.version));
      assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
      const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
      assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    },
  });
  return { ...fixture, ...ledger };
}

// 装配（历史运行形态）：种子一条两步验证被拒的失败运行（不启动新发布），打开发布页签。
async function f_openLegacyRun(t) {
  const fixture = await i_openBuild(t, {
    versions: [{ ...f_VERSION, status: 'published' }],
    seed(fs) {
      fs.mkdirSync(`${f_RUNS_ROOT}/${f_LEGACY_RUN_ID}`, { recursive: true });
      fs.writeFileSync(`${f_RUNS_ROOT}/${f_LEGACY_RUN_ID}/run.json`, JSON.stringify(f_LEGACY_RUN));
      fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' } }));
    },
  });
  await f_openReleasePane(fixture);
  return fixture;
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

// 创建发布运行草稿并直接启动（一键发布契约：不再有预检与二次确认）。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

// 打开发布页签（构建视图未开时先点顶栏「发布」，再选版本与发布分区，等第⑬步行渲染落定）。
async function f_openReleasePane(f) {
  if (!(await f.page.locator('#buildView').isVisible())) {
    await f.page.getByRole('button', { name: '发布', exact: true }).click();
    await f.page.locator('#buildView').waitFor();
  }
  await f.page.locator(`[data-ver-id="${f_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await f.page.locator('[data-rel-step="publish"]').waitFor();
}

/**
 * 场景：上架目标为 NPM 的发布走到第⑬步时，看板不再执行 npm publish——运行停在「等待人工上传」
 *（manual-upload / manual），页面显示上传命令与复制按钮，复制内容与显示一致，且不出现失败红条
 * 与「从失败步骤重试」。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 打桩记账（新流程应零调用）。
 * 【操作】创建发布运行并直接启动，等运行停下后打开发布页签，点「复制」。
 * 预期：运行状态 manual-upload、第⑬步 manual、前十二步全部完成；npm publish 零调用；第⑬步行
 * 徽标「等待人工上传」并显示含安装包完整路径与 --registry 仓库地址的命令；剪贴板内容与显示一致；
 * 无「发布失败」提示与重试按钮。
 * 单号：BUG-20261221-003
 */
test('SC-01 第⑬步不自动上传停在等待人工上传并展示可复制命令', async function testNpmStopsAtManualUpload(t) {
  // 输入：创建并直接启动发布，等运行停下
  const f = await f_openManualUpload(t);
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1：运行停在等待人工上传（manual-upload），第⑬步 manual、前十二步全部完成
  assert.equal(run.status, 'manual-upload', `第⑬步应停在等待人工上传而不是自动上传，实得：${run.status}（${run.error?.message || ''}）`);
  const publishStep = (run.steps || []).find((s) => s.key === 'publish');
  assert.equal(publishStep?.status, 'manual', `第⑬步应落为 manual（等待人工上传），实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  assert.equal((run.steps || []).filter((s) => s.key !== 'publish').every((s) => s.status === 'done'), true,
    `前十二步应全部完成，实得：${JSON.stringify((run.steps || []).map((s) => [s.key, s.status]))}`);
  // 预期 2（命令账本独立观测）：看板零上传调用
  assert.equal(f.publishCalls.length, 0, `看板不得执行 npm publish，实得：${JSON.stringify(f.publishCalls)}`);
  // 预期 3：页面第⑬步行显示「等待人工上传」徽标与上传命令（完整安装包路径 + --registry 仓库地址）
  await f_openReleasePane(f);
  const row = f.page.locator('[data-rel-step="publish"]');
  await expect(row, '第⑬步应显示等待人工上传徽标').toContainText('等待人工上传');
  const cmd = row.locator('[data-rel-upload-cmd]');
  await expect(cmd, '第⑬步应展示上传命令').toBeVisible();
  const displayed = (await cmd.textContent() || '').trim();
  assert.ok(displayed.includes('npm publish'), `上传命令应以 npm publish 开头，实得：${displayed.slice(0, 200)}`);
  assert.ok(displayed.includes('release-demo-2.0.2.tgz'), `上传命令应带安装包完整路径，实得：${displayed.slice(0, 200)}`);
  assert.ok(displayed.includes(`--registry ${f_REGISTRY}`), `上传命令应带 --registry 仓库地址，实得：${displayed.slice(0, 200)}`);
  // 预期 4：复制按钮写入剪贴板的内容与显示命令逐字一致
  await f.page.getByRole('button', { name: '复制', exact: true }).click();
  await expect(f.page.locator('#toast'), '复制成功应有反馈').toContainText('已复制');
  assert.equal(await i_clipboard(f), displayed, '剪贴板内容应与显示的上传命令逐字一致');
  // 预期 5：等待人工上传不是失败——无失败红条、无「从失败步骤重试」
  assert.equal(await f.page.locator('.rel-form-err[role="alert"]').count(), 0, '等待人工上传的运行不应显示发布失败红条');
  assert.equal(await f.page.getByRole('button', { name: '从失败步骤重试', exact: true }).count(), 0, '等待人工上传的运行不应提供从失败步骤重试');
});

/**
 * 场景：人工在终端上传后点「查询版本」，仓库查到该精确版本——第⑬步记为完成（包名@版本 + 包页面
 * 链接），发布运行记为成功；全程零上传调用，查询恰好一次且带原仓库与精确版本。
 * 输入：【边界】精确查询回包「版本存在」。【操作】启动发布到等待人工上传，打开发布页签点
 * 「查询版本」。
 * 预期：toast 提示已确认；运行 succeeded；第⑬步 done、说明为 包名@版本、links 落包页面地址；
 * npm publish 零调用；精确查询恰好一次。
 * 单号：BUG-20261221-003
 */
test('SC-02 人工上传后查询版本命中即收口成功', async function testManualUploadQueryFoundClosesRun(t) {
  // 输入：启动发布到等待人工上传，再点查询版本（仓库回「已存在」）
  const f = await f_openManualUpload(t, { viewReplies: [f_FOUND] });
  const runId = await f_startPublish(f);
  const stopped = await f_waitRunFinished(f, runId);
  assert.equal(stopped.status, 'manual-upload', `查询前运行应停在等待人工上传，实得：${stopped.status}`);
  await f_openReleasePane(f);
  await f.page.getByRole('button', { name: '查询版本', exact: true }).click();
  // 预期 1：页面提示已确认完成
  await expect(f.page.locator('#toast'), '查询命中应提示确认完成').toContainText('已确认');
  // 预期 2（独立落盘事实）：运行 succeeded，第⑬步完成并带包名@版本说明与包页面链接
  await expect.poll(() => f_readRun(runId)?.status, { message: '查询命中后运行应记为成功' }).toBe('succeeded');
  const run = f_readRun(runId);
  const publishStep = (run.steps || []).find((s) => s.key === 'publish');
  assert.equal(publishStep?.status, 'done', `第⑬步应记为完成，实得：${publishStep?.status}`);
  assert.equal(publishStep?.detail, 'release-demo@2.0.2', `第⑬步完成说明应为 包名@版本，实得：${publishStep?.detail}`);
  assert.deepEqual(publishStep?.links, [
    { label: 'release-demo@2.0.2', url: `${f_REGISTRY}release-demo` },
  ], `第⑬步应落包页面链接（非官方仓库按仓库地址拼接包名），实得：${JSON.stringify(publishStep?.links)}`);
  // 预期 3（命令账本独立观测）：查询恰好一次且带原仓库与精确版本，全程零上传调用
  assert.deepEqual(f.registryQueries, [['view', 'release-demo@2.0.2', 'version', '--registry', f_REGISTRY]], `应恰好一次精确查询，实得：${JSON.stringify(f.registryQueries)}`);
  assert.equal(f.publishCalls.length, 0, `查询收口不得触发 npm publish，实得：${JSON.stringify(f.publishCalls)}`);
});

/**
 * 场景：查询无定论时如实提示并保持等待——未命中（仓库无该版本）提示「仓库里还没有这个版本」、
 * 运行保持等待且不触发上传；查询失败（超时）提示查询失败、仍保持等待；随后再次查询命中，正常
 * 收口成功。
 * 输入：【边界】精确查询依次回「不存在」「超时」「存在」。【操作】启动发布到等待人工上传后连点
 * 三次「查询版本」。
 * 预期：前两次查询后运行保持 manual-upload、第⑬步保持 manual、零上传调用；提示分别如实；第三次
 * 查询后运行 succeeded；精确查询共三次。
 * 单号：BUG-20261221-003
 */
test('SC-03 查询未命中或失败保持等待可再次查询', async function testManualUploadQueryMissKeepsWaiting(t) {
  // 输入：启动发布到等待人工上传，精确查询依次回不存在 / 超时 / 存在
  const f = await f_openManualUpload(t, { viewReplies: [f_MISS, f_TIMEOUT, f_FOUND] });
  const runId = await f_startPublish(f);
  const stopped = await f_waitRunFinished(f, runId);
  assert.equal(stopped.status, 'manual-upload', `查询前运行应停在等待人工上传，实得：${stopped.status}`);
  await f_openReleasePane(f);
  const queryBtn = f.page.getByRole('button', { name: '查询版本', exact: true });
  // 预期 1：未命中——如实提示查不到，运行保持等待，零上传调用
  await queryBtn.click();
  await expect(f.page.locator('#toast'), '查询未命中应提示仓库里还没有这个版本').toContainText('仓库里还没有这个版本');
  assert.equal(f_readRun(runId)?.status, 'manual-upload', '查询未命中后运行应保持等待人工上传');
  assert.equal((f_readRun(runId).steps || []).find((s) => s.key === 'publish')?.status, 'manual', '查询未命中后第⑬步应保持等待人工上传');
  assert.equal(f.publishCalls.length, 0, `未命中不得触发上传，实得：${JSON.stringify(f.publishCalls)}`);
  // 预期 2：查询失败——如实提示查询失败，仍保持等待
  await queryBtn.click();
  await expect(f.page.locator('#toast'), '查询失败应如实提示').toContainText('查询失败');
  assert.equal(f_readRun(runId)?.status, 'manual-upload', '查询失败后运行应保持等待人工上传');
  // 预期 3：再次查询命中——正常收口成功
  await queryBtn.click();
  await expect.poll(() => f_readRun(runId)?.status, { message: '查询命中后运行应记为成功' }).toBe('succeeded');
  assert.equal(f.publishCalls.length, 0, `收口不得触发上传，实得：${JSON.stringify(f.publishCalls)}`);
  assert.equal(f.registryQueries.length, 3, `三次查询应恰好三次精确查询，实得：${f.registryQueries.length}`);
});

/**
 * 场景：围绕自动上传的入口随本单一并去掉——等待人工上传的运行页面上不再出现验证码、提交验证码、
 * 网页验证、补传 npm 包入口，对应接口出口（upload / verify-otp / web-auth）按未知操作拒绝，只剩
 * 「查询版本」。
 * 输入：【操作】启动发布到等待人工上传，打开发布页签；随后直接请求三个下线出口。
 * 预期：下线入口零出现、查询版本保留；三个下线接口返回 4xx 拒绝。
 * 单号：BUG-20261221-003
 */
test('SC-04 自动上传相关入口与接口出口一并下线', async function testAutoUploadExitsRemoved(t) {
  // 输入：启动发布到等待人工上传，打开发布页签
  const f = await f_openManualUpload(t);
  const runId = await f_startPublish(f);
  const stopped = await f_waitRunFinished(f, runId);
  assert.equal(stopped.status, 'manual-upload', `入口核对前运行应停在等待人工上传，实得：${stopped.status}`);
  await f_openReleasePane(f);
  // 预期 1：下线入口零出现，查询版本保留
  for (const name of ['提交验证码', '网页验证', '补传 npm 包', '取消等待']) {
    assert.equal(await f.page.getByRole('button', { name, exact: true }).count(), 0, `下线入口「${name}」不应再出现`);
  }
  assert.equal(await f.page.locator('#bldRelOtp').count(), 0, '验证码输入框不应再出现');
  assert.equal(await f.page.getByRole('button', { name: '查询版本', exact: true }).count(), 1, '查询版本入口应保留');
  // 预期 2：三个下线接口出口按未知操作拒绝（改动前 upload 会真实执行上传，此处为红灯点）
  for (const action of ['upload', 'verify-otp', 'web-auth']) {
    const reply = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/${action}`, {});
    assert.ok(reply.status >= 400, `下线出口 ${action} 应被拒绝，实得：${reply.status} ${JSON.stringify(reply.json)}`);
  }
});

/**
 * 场景：改动前的历史运行（两步验证被拒的失败运行，publish 步带 otpRequired）在入口下线后面板只
 * 保留「查询版本」——不再出现验证码输入、提交验证码、网页验证与补传入口。
 * 输入：【数据】种子一条 publish 步 failed 且 otpRequired 的历史运行；打开发布页签。
 * 预期：查询版本保留；下线入口零出现。
 * 单号：BUG-20261221-003
 */
test('SC-05 历史两步验证失败运行只保留查询版本', async function testHistoricalOtpRunKeepsQueryOnly(t) {
  // 输入：种子历史失败运行并打开发布页签
  const f = await f_openLegacyRun(t);
  // 预期 1：查询版本保留
  assert.equal(await f.page.getByRole('button', { name: '查询版本', exact: true }).count(), 1, '历史运行应保留查询版本入口');
  // 预期 2：下线入口零出现（改动前该运行显示提交验证码 / 网页验证，此处为红灯点）
  for (const name of ['提交验证码', '网页验证', '补传 npm 包']) {
    assert.equal(await f.page.getByRole('button', { name, exact: true }).count(), 0, `历史运行的下线入口「${name}」不应再出现`);
  }
  assert.equal(await f.page.locator('#bldRelOtp').count(), 0, '历史运行的验证码输入框不应再出现');
});

/**
 * 场景：新增界面文案中英文同步——页面真实加载的 i18n.js 带两处新文案的英文词条；点语言切换按钮
 * 切到英文后，等待人工上传的运行第⑬步显示英文徽标，不泄漏中文。
 * 输入：【操作】启动发布到等待人工上传并打开发布页签；读取页面发布的 /i18n.js 源文核对词条；
 * 点顶栏语言切换按钮切英文。
 * 预期：源文含两处钉死的英文词条；英文界面第⑬步显示 Waiting for manual upload 且无中文泄漏。
 * 单号：BUG-20261221-003
 */
test('SC-06 等待人工上传文案中英文同步', async function testManualUploadEnglishCopy(t) {
  // 输入：启动发布到等待人工上传，打开发布页签
  const f = await f_openManualUpload(t);
  const runId = await f_startPublish(f);
  const stopped = await f_waitRunFinished(f, runId);
  assert.equal(stopped.status, 'manual-upload', `文案核对前运行应停在等待人工上传，实得：${stopped.status}`);
  await f_openReleasePane(f);
  // 预期 1（页面真实发布的翻译脚本）：两处新增文案有英文词条
  const response = await f.page.request.get(new URL('/i18n.js', f.page.url()).href);
  assert.equal(response.status(), 200, '页面使用的翻译脚本应正常提供');
  const src = await response.text();
  assert.match(src, /['"]等待人工上传['"]\s*:\s*['"]Waiting for manual upload['"]/, '「等待人工上传」应有英文词条');
  assert.match(src, /['"]仓库里还没有这个版本['"]\s*:\s*['"]The registry does not have this version yet['"]/, '「仓库里还没有这个版本」应有英文词条');
  // 预期 2：切到英文后第⑬步显示英文徽标，不泄漏中文
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#btnLang'), '语言切换按钮应切到英文态（显示「中」）').toHaveText('中');
  const row = f.page.locator('[data-rel-step="publish"]');
  await expect(row, '英文界面第⑬步应显示英文等待徽标').toContainText('Waiting for manual upload');
  assert.equal((await row.textContent() || '').includes('等待人工上传'), false, '英文界面第⑬步不应泄漏中文文案');
});
