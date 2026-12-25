// BUG-20261221-005 发布自动完成因条目文档未提交而跳过的条目补做完成入口：黑盒用例经 lite 链
// 驱动生产前后端（atb serve + 共享浏览器 / 直调请求面），读条目状态文件、发布运行记录与版本
// 固化清单 items.json 做独立观测。覆盖：发布页展示被跳过条目与原因（README EXPECT-01）、残留
// 收口后经发布页补做完成且历史留痕带版本号（EXPECT-02 / EXPECT-05）、补做范围严格限定固化清单
// 且跳过保守（EXPECT-03 / EXPECT-07）、补做零发布动作（EXPECT-04）、未成功运行拒绝补做
//（EXPECT-05 拒绝路径）、新增文案中英文同步（EXPECT-06）。
// 实现前红灯：发布页不渲染 autoDone 跳过信息（SC-01）；「补做完成」入口与 complete-skipped
// 接口不存在（SC-02 / SC-03 / SC-04 请求落空回「未知构建发布操作」）；跳过原因仍指引不存在的
// 「重试完成」（SC-02 / SC-03 原因断言）；未成功运行拒绝文案不说明「发布成功」前提（SC-05）；
// i18n 词典无新词条（SC-06）。
// 环境边界：npm test / view / publish 在命令边界打桩（publish 调用记账用于 EXPECT-04 零上传
// 断言），git 推送挂测试远端（scripts/tests/lib/publish-remote.mjs，pushes 记账），pack 交给
// 环境内建实现（本地版本包模式）；内存 Git 与内存文件系统由 lite 链装配；被改入口的既有用例
// 反查与逐条核查表见条目 design.md「用例影响与既有用例反查」。
// 分区 ui/build，入口 atb serve；helper 链 i_openBoard / i_openBuild → i_createPublishRemote /
// i_installPublishRemote → mgr.command('npm') 沿真实调用装配。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_boardData, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_pageI18n } from '../../lib/i18n-page-script.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION_ID = 'BLD-20261008-001';
const f_VERSION_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}/version.json`;
const f_ITEMS_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}/items.json`;
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_ITEM_DATA_ROOT = `${i_BOARD_ROOT}/data/requirements`;
const f_STATUS_ROOT = `${i_BOARD_ROOT}/runtime/status`;
// git add 用仓库根相对路径（内存 git 以项目根为工作目录，不收绝对路径）
const f_ITEM_DATA_REL = 'agent-team-board/data/requirements';
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
const f_VERSION_JSON = (items) => JSON.stringify({ id: f_VERSION_ID, name: '示例版本', status: 'draft', version: '2.0.2', items });

const f_manifest = (version, registry = null) => `${JSON.stringify({
  name: 'release-demo', version, private: true,
  ...(registry ? { publishConfig: { registry } } : {}),
  scripts: { test: 'node --test "tests/**/*.test.mjs"' },
}, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出（与既有发布夹具同款）
const f_TAP_PASS = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# pass 12',
  '# fail 0',
].join('\n');

// 准备：条目文档与状态文件写进内存卷（状态允许直接种「已合入」，提交随后才进 git）。
function f_seedItem(fs, number, { status, title }) {
  const item = i_item(number, { status, ...(title ? { title } : {}) });
  const dir = `${f_ITEM_DATA_ROOT}/${item.id}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/README.md`, `# ${item.id} ${item.title}\n\n## 描述\n\n示例条目。\n`);
  fs.writeFileSync(`${f_STATUS_ROOT}/${item.id}.json`, JSON.stringify(item));
  return item;
}

// 准备：往条目目录写一份不提交的文档（残留触发源；条目路径在 dev-clean 检查豁免清单内，不挡发布）。
function f_writeResidue(id, name, content) {
  liteFs.writeFileSync(`${f_ITEM_DATA_ROOT}/${id}/${name}`, content);
}

// 装配：发布文档与条目种子就绪；npm test / view / publish 按脚本回包（publish 记入账本），
// git 推送挂测试远端（记账 pushes），pack 用环境内建实现；gitSetup(env) 由各场景提交条目并写
// 版本计划 version.json（提交后才有真实提交号）。返回夹具附带 remote / publishCalls 观测句柄。
async function f_openRelease(t, { withRegistry = false, seedExtra = () => {}, gitSetup } = {}) {
  const publishCalls = [];
  const remote = i_createPublishRemote();
  // REQ-20261219-004 修订：SC-02 收尾点「发布」页签查看跳过原因，单点显式开启发布模块保持各例原口径
  const f = await i_openBoard(t, { git: false, storageSeed: { 'atb.moduleFlags.build': 'on' }, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    seedExtra(fs);
  }, async setup(env) {
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes('@2.0.2')) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n', stderr: '' };
      }
      if (action === 'publish') {
        publishCalls.push([...call.argv]);
        return { status: 0, stdout: `+ release-demo@2.0.2\n`, stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      return undefined;
    });
    await gitSetup(env);
  } });
  return { ...f, remote, publishCalls };
}

// 观测：读发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 观测：等运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 操作：从版本计划创建发布运行草稿并直接启动（点发布两段接口）。
async function f_createAndStart(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION_ID, version: '2.0.2' });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

// 观测：读条目状态落盘事实。
function f_readStatus(id) {
  return JSON.parse(liteFs.readFileSync(`${f_STATUS_ROOT}/${id}.json`, 'utf8'));
}

// 操作：把残留文档提交进 dev（补做前置——残留收口）。
function f_commitResidue(env, id, name, message) {
  assert.equal(env.git.i_run(['add', '--', `${f_ITEM_DATA_REL}/${id}/${name}`]).status, 0, '夹具应暂存待收口的残留文档');
  assert.equal(env.git.i_run(['commit', '-m', message]).status, 0, '夹具应实际提交残留文档');
}

/** 场景：发布成功且自动完成有跳过时，发布页直接列出被跳过条目与原因（EXPECT-01）。
 * 输入：【文件】已发布版本 BLD-20261008-001 的成功运行记录，autoDone.skipped 含条目 001
 * （原因点名残留文档 notes-late.md）与已完成条目 002。【操作】打开构建页发布页签。
 * 预期：发布页在成功提示附近直接显示条目 001 编号与点名残留文件的原因，无需翻运行记录文件。
 * 单号：BUG-20261221-005
 */
test('SC-01 发布页展示被跳过条目与原因', async function testReleasePaneShowsSkippedItems(t) {
  const RUN = 'BPUB-3f2b7c1a-5d4e-4f6a-8b9c-1e2d3f4a5b6c';
  const f = await i_openBuild(t, {
    versions: [{ id: f_VERSION_ID, name: '示例版本', status: 'published', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', title: '示例计划条目', commits: [] }] }],
    seed(fs) {
      const runDir = `${f_RUNS_ROOT}/${RUN}`;
      fs.mkdirSync(runDir, { recursive: true });
      fs.writeFileSync(`${runDir}/run.json`, JSON.stringify({
        id: RUN, bldId: f_VERSION_ID, status: 'succeeded', version: '2.0.2', finishedAt: '2026-12-21T11:00:00Z',
        steps: [
          { key: 'tag', status: 'done', label: '给 main 打版本标签' },
          { key: 'push', status: 'done', label: '推送 main、dev 与标签' },
          { key: 'released', status: 'done', label: '版本计划置为已发布' },
          { key: 'publish', status: 'skipped', label: '发布到上架目标', detail: '未配置上架目标（npm / App Store），跳过发布' },
        ],
        autoDone: {
          at: '2026-12-21T11:00:00Z',
          completed: ['REQ-20261001-002'],
          skipped: [{ itemId: 'REQ-20261001-001', reason: 'REQ-20261001-001 看板目录里有本条目条目目录的未提交文档：agent-team-board/data/requirements/REQ-20261001-001/notes-late.md。残留不会随完成提交带走，发布自动完成按保守口径跳过；请先收口提交或人工核对移除后重试完成' }],
        },
      }));
    },
  });
  // 输入：进入发布页签，等发布数据就绪（成功提示为既有渲染，出现即数据已加载）。
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('.bld-release-pane'), '发布数据就绪后应显示发布成功提示（既有行为）').toContainText('发布成功：', { timeout: 15_000 });
  // 预期：跳过条目与原因直接出现在发布页（红灯点：当前发布页不渲染 autoDone 跳过信息）。
  const paneText = await f.page.locator('.bld-release-pane').innerText();
  assert.ok(paneText.includes('REQ-20261001-001'), `发布页应直接列出被跳过的条目编号，不必翻运行记录文件（EXPECT-01）；实得：${paneText.slice(0, 400)}`);
  assert.ok(paneText.includes('notes-late.md'), `发布页应显示跳过原因并点名残留文件（EXPECT-01）；实得：${paneText.slice(0, 400)}`);
});

/** 场景：被跳过条目的残留文档收口提交后，经发布页「补做完成」补做（EXPECT-02 / EXPECT-05）。
 * 输入：【文件】条目 001 已合入且条目目录有未提交文档 notes-late.md；走完整发布（发布成功、
 * 条目被跳过）；随后提交残留文档。【操作】打开发布页签，确认跳过原因可见后点「补做完成」。
 * 预期：条目 001 变为已完成，历史留痕「发布成功自动完成」并带版本号 v2.0.2；运行记录补做结果
 * autoDoneRedo.completed 含 001、原发布跳过记录 autoDone 原样保留；跳过面板收起。
 * 单号：BUG-20261221-005
 */
test('SC-02 残留收口后经发布页补做完成', async function testResidueCommittedRedoCompletesItem(t) {
  const f = await f_openRelease(t, {
    seedExtra(fs) { f_seedItem(fs, 1, { status: 'merged', title: '示例计划条目' }); },
    async gitSetup(env) {
      env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
      env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
      assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json', `${f_ITEM_DATA_REL}/REQ-20261001-001`]).status, 0, '夹具文件应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交计划条目 001');
      assert.equal(env.git.i_run(['branch', 'dev', 'HEAD']).status, 0, 'dev 应指向发布提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
      env.fs.writeTextFile(f_VERSION_FILE, f_VERSION_JSON([{ itemId: 'REQ-20261001-001', title: '示例计划条目', commits: [] }]));
    },
  });
  // 输入：条目 001 目录留一份未提交文档，走完整发布，等收尾。
  f_writeResidue('REQ-20261001-001', 'notes-late.md', '# 迟到的说明\n\n发布后才补写的条目说明。\n');
  const runId = await f_createAndStart(f);
  const run = await f_waitRunFinished(runId);
  // 基线（复现本 Bug 的场景）：发布成功、条目停在已合入、跳过原因点名残留文件。
  assert.equal(run?.status, 'succeeded', `发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  assert.equal(f_readStatus('REQ-20261001-001').status, 'merged', '有残留的条目发布后应停在已合入（复现基线）');
  const releaseSkip = (Array.isArray(run?.autoDone?.skipped) ? run.autoDone.skipped : []).find((s) => s.itemId === 'REQ-20261001-001');
  assert.ok(releaseSkip && String(releaseSkip.reason).includes('notes-late.md'), `autoDone.skipped 应含条目 001 且原因点名残留文件，实得：${JSON.stringify(run?.autoDone)}`);
  // 输入：收口提交残留文档，打开发布页签（数据就绪后跳过原因与入口同屏可见）。
  f_commitResidue(f.environment, 'REQ-20261001-001', 'notes-late.md', 'docs: 补交条目说明 REQ-20261001-001');
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  await f.page.locator('#buildView').waitFor();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('.bld-release-pane'), '发布页应显示发布成功提示（数据已加载）').toContainText('发布成功：', { timeout: 15_000 });
  // 预期 1：发布页提供「补做完成」入口（红灯点：当前发布页没有该按钮）。
  const redoBtn = f.page.getByRole('button', { name: '补做完成' });
  assert.ok(await redoBtn.count() > 0, '发布成功且自动完成有跳过时，发布页应提供「补做完成」入口（EXPECT-02 / EXPECT-05）');
  await redoBtn.click();
  // 预期 2：补做后条目已完成，历史留痕「发布成功自动完成」并带版本号。
  await expect.poll(() => f_readStatus('REQ-20261001-001').status, { timeout: 15_000, message: '补做后条目 001 应变为已完成' }).toBe('done');
  const history = f_readStatus('REQ-20261001-001').history || [];
  const doneEntry = [...history].reverse().find((h) => h.to === 'done');
  assert.ok(doneEntry, `条目历史应有完成留痕，实得：${JSON.stringify(history)}`);
  assert.ok(String(doneEntry.note).includes('发布成功自动完成'), `完成留痕应写明「发布成功自动完成」，实得：${doneEntry?.note}`);
  assert.ok(String(doneEntry.note).includes('v2.0.2'), `完成留痕应带版本号 v2.0.2，实得：${doneEntry?.note}`);
  // 预期 3：运行记录补做结果单独留痕，原发布跳过记录原样保留。
  const after = f_readRun(runId);
  assert.ok((Array.isArray(after?.autoDoneRedo?.completed) ? after.autoDoneRedo.completed : []).includes('REQ-20261001-001'),
    `autoDoneRedo.completed 应含条目 001，实得：${JSON.stringify(after?.autoDoneRedo)}`);
  assert.ok((Array.isArray(after?.autoDone?.skipped) ? after.autoDone.skipped : []).some((s) => s.itemId === 'REQ-20261001-001'),
    `原发布时的跳过记录 autoDone 应保持不变，实得：${JSON.stringify(after?.autoDone)}`);
  // 预期 4：补做后跳过清单清空，面板收起（展示读最新补做结果）。
  await expect(f.page.locator('.bld-release-pane'), '补做完成后跳过面板应收起').not.toContainText('发布自动完成跳过的条目', { timeout: 10_000 });
});

/** 场景：补做范围严格限定本次固化清单，跳过仍然保守（EXPECT-03 / EXPECT-07）。
 * 输入：【文件】计划条目 001（无残留）、002 与 003（各有未提交文档）；005 在计划里但发布时
 * 仍是待接受（不进固化清单）；004 计划外、发布后才合入。发布成功后 002/003 被跳过；提交 002
 * 的残留，005 与 004 相继翻成已合入。【操作】调补做接口，再重复调一次。
 * 预期：002 完成且历史带版本号；003 残留仍在继续跳过且原因点名文件并指引「补做完成」；001
 * 幂等跳过；005 与 004 不在固化清单内不动；原 autoDone 不被改写；重复补做无副作用。
 * 单号：BUG-20261221-005
 */
test('SC-03 补做范围限定固化清单且跳过保守', async function testRedoScopeLimitedToFixedItems(t) {
  const f = await f_openRelease(t, {
    seedExtra(fs) {
      f_seedItem(fs, 1, { status: 'merged', title: '示例无残留条目' });
      f_seedItem(fs, 2, { status: 'merged', title: '示例待收口条目' });
      f_seedItem(fs, 3, { status: 'merged', title: '示例仍残留条目' });
      f_seedItem(fs, 5, { status: 'submitted', title: '发布时未合入的计划条目' });
      fs.mkdirSync(`${f_ITEM_DATA_ROOT}/REQ-20261001-004`, { recursive: true });
      fs.writeFileSync(`${f_ITEM_DATA_ROOT}/REQ-20261001-004/README.md`, '# REQ-20261001-004 发布后才合入的条目\n\n## 描述\n\n下一版本的条目。\n');
    },
    async gitSetup(env) {
      env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
      env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
      assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json', `${f_ITEM_DATA_REL}/REQ-20261001-001`, `${f_ITEM_DATA_REL}/REQ-20261001-002`, `${f_ITEM_DATA_REL}/REQ-20261001-003`, `${f_ITEM_DATA_REL}/REQ-20261001-005`]).status, 0, '夹具文件应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 版本 2.0.2 发布条目']).status, 0, '夹具应实际提交发布条目');
      assert.equal(env.git.i_run(['branch', 'dev', 'HEAD']).status, 0, 'dev 应指向发布提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
      env.fs.writeTextFile(f_VERSION_FILE, f_VERSION_JSON([
        { itemId: 'REQ-20261001-001', title: '示例无残留条目', commits: [] },
        { itemId: 'REQ-20261001-002', title: '示例待收口条目', commits: [] },
        { itemId: 'REQ-20261001-003', title: '示例仍残留条目', commits: [] },
        { itemId: 'REQ-20261001-005', title: '发布时未合入的计划条目', commits: [] },
      ]));
    },
  });
  // 输入：002 与 003 各留一份未提交文档，走完整发布。
  f_writeResidue('REQ-20261001-002', 'notes-b.md', '# 条目 002 待收口文档\n');
  f_writeResidue('REQ-20261001-003', 'notes-c.md', '# 条目 003 仍残留文档\n');
  const runId = await f_createAndStart(f);
  const run = await f_waitRunFinished(runId);
  // 基线：发布成功；001 完成，002/003 跳过（原因点名残留文件），005 不参与；固化清单不含 005。
  assert.equal(run?.status, 'succeeded', `发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  assert.equal(f_readStatus('REQ-20261001-001').status, 'done', '无残留条目 001 应随发布自动完成（基线）');
  assert.equal(f_readStatus('REQ-20261001-005').status, 'submitted', '发布时未合入的计划条目 005 应保持待接受（基线）');
  const releaseSkipped = (Array.isArray(run?.autoDone?.skipped) ? run.autoDone.skipped : []).map((s) => s.itemId).sort();
  assert.deepEqual(releaseSkipped, ['REQ-20261001-002', 'REQ-20261001-003'], `发布跳过应恰为 002 与 003，实得：${JSON.stringify(run?.autoDone)}`);
  const fixed = JSON.parse(liteFs.readFileSync(f_ITEMS_FILE, 'utf8'));
  const fixedIds = (Array.isArray(fixed.items) ? fixed.items : []).map((it) => it?.itemId).filter(Boolean).sort();
  assert.deepEqual(fixedIds, ['REQ-20261001-001', 'REQ-20261001-002', 'REQ-20261001-003'], `固化清单应恰为 001/002/003（不含发布时未合入的 005），实得：${JSON.stringify(fixed.items)}`);
  assert.ok(fixed.items.some((it) => it?.itemId === 'REQ-20261001-003'), '固化清单应含仍残留的 003（范围固化与是否完成相互独立）');
  // 预期 7 基线：发布时跳过原因已按新文案指引「补做完成」，不再只说「重试完成」。
  const releaseSkip003 = (Array.isArray(run?.autoDone?.skipped) ? run.autoDone.skipped : []).find((s) => s.itemId === 'REQ-20261001-003');
  assert.ok(String(releaseSkip003?.reason).includes('补做完成'), `发布跳过原因应指引发布页「补做完成」（EXPECT-07），实得：${releaseSkip003?.reason}`);
  // 输入：提交 002 的残留（003 保留）；005 与 004 在发布后相继翻成已合入（下一版本的在途形态）。
  f_commitResidue(f.environment, 'REQ-20261001-002', 'notes-b.md', 'docs: 补交条目 002 文档 REQ-20261001-002');
  liteFs.writeFileSync(`${f_STATUS_ROOT}/REQ-20261001-005.json`, JSON.stringify(i_item(5, { status: 'merged', title: '发布后才合入的已计划条目' })));
  assert.equal(f.environment.git.i_run(['add', '--', `${f_ITEM_DATA_REL}/REQ-20261001-004`]).status, 0, '夹具应暂存条目 004 文档');
  assert.equal(f.environment.git.i_run(['commit', '-m', 'feat: 下一版本条目 REQ-20261001-004']).status, 0, '夹具应实际提交条目 004');
  liteFs.writeFileSync(`${f_STATUS_ROOT}/REQ-20261001-004.json`, JSON.stringify(i_item(4, { status: 'merged', title: '发布后才合入的条目' })));
  // 操作：调补做接口（红灯点：接口不存在，请求回「未知构建发布操作」）。
  const redo = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/complete-skipped`, {});
  assert.equal(redo.status, 200, `补做接口应受理（EXPECT-03），实得：${redo.status} ${JSON.stringify(redo.json)}`);
  const after = f_readRun(runId);
  const redoDone = (Array.isArray(after?.autoDoneRedo?.completed) ? after.autoDoneRedo.completed : []).sort();
  assert.deepEqual(redoDone, ['REQ-20261001-002'], `补做应只完成已收口的 002，实得：${JSON.stringify(after?.autoDoneRedo)}`);
  // 预期 1：002 完成且历史留痕带版本号。
  assert.equal(f_readStatus('REQ-20261001-002').status, 'done', '已收口的 002 应补做完成');
  const doneNote = [...(f_readStatus('REQ-20261001-002').history || [])].reverse().find((h) => h.to === 'done')?.note || '';
  assert.ok(doneNote.includes('发布成功自动完成') && doneNote.includes('v2.0.2'), `002 完成留痕应带「发布成功自动完成」与版本号，实得：${doneNote}`);
  // 预期 2：003 残留仍在继续跳过，原因点名残留文件并指引「补做完成」。
  assert.equal(f_readStatus('REQ-20261001-003').status, 'merged', '残留仍在的 003 应保持已合入，不强行完成');
  const redoSkip003 = (Array.isArray(after?.autoDoneRedo?.skipped) ? after.autoDoneRedo.skipped : []).find((s) => s.itemId === 'REQ-20261001-003');
  assert.ok(redoSkip003 && String(redoSkip003.reason).includes('notes-c.md'), `补做跳过原因应点名 003 的残留文件，实得：${JSON.stringify(redoSkip003)}`);
  assert.ok(String(redoSkip003?.reason).includes('补做完成'), `补做跳过原因应指引发布页「补做完成」（EXPECT-07），实得：${redoSkip003?.reason}`);
  // 预期 3：001 幂等跳过；固化范围外的 005 / 004 不动。
  assert.ok((Array.isArray(after?.autoDoneRedo?.skipped) ? after.autoDoneRedo.skipped : []).some((s) => s.itemId === 'REQ-20261001-001' && String(s.reason).includes('幂等')),
    `已完成的 001 应幂等跳过，实得：${JSON.stringify(after?.autoDoneRedo)}`);
  assert.equal(f_readStatus('REQ-20261001-005').status, 'merged', '固化范围外的 005 保持已合入（不随补做流转）');
  assert.equal(f_readStatus('REQ-20261001-004').status, 'merged', '固化范围外的 004 保持已合入（不随补做流转）');
  // 预期 4：原发布跳过记录不被补做改写。
  assert.deepEqual((Array.isArray(after?.autoDone?.skipped) ? after.autoDone.skipped : []).map((s) => s.itemId).sort(), ['REQ-20261001-002', 'REQ-20261001-003'],
    `原发布 autoDone.skipped 应保持不变，实得：${JSON.stringify(after?.autoDone)}`);
  // 预期 5：重复补做无副作用（002 已完成转幂等跳过，无重复完成）。
  const again = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/complete-skipped`, {});
  assert.equal(again.status, 200, `重复补做应幂等受理，实得：${again.status} ${JSON.stringify(again.json)}`);
  const second = f_readRun(runId);
  assert.deepEqual(Array.isArray(second?.autoDoneRedo?.completed) ? second.autoDoneRedo.completed : [], [], '重复补做不应再完成任何条目');
  assert.equal(f_readStatus('REQ-20261001-002').status, 'done', '重复补做后 002 保持已完成');
});

/** 场景：补做不重新执行任何发布动作（EXPECT-04）。
 * 输入：【文件】条目 001 已合入且带未提交文档；未配置 npm 仓库（BUG-20261221-003 起看板不再
 * 代上传 npm，npm 目标发布停在等待人工上传、无法作为自动收尾夹具，故按本地版本包口径让第⑬步
 * 跳过、发布自行成功收尾）；发布成功后提交残留。【操作】记录远端推送、npm 上传、标签与 main
 * 指向、动作清单快照，调补做接口后逐一比对。
 * 预期：补做后条目完成；推送次数、上传次数、标签与 main 指向、动作清单（含时间戳）全部不变，
 * 运行状态仍为成功。
 * 单号：BUG-20261221-005
 */
test('SC-04 补做零发布动作', async function testRedoPerformsNoReleaseActions(t) {
  const f = await f_openRelease(t, {
    seedExtra(fs) { f_seedItem(fs, 1, { status: 'merged', title: '示例计划条目' }); },
    async gitSetup(env) {
      env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
      env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
      assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json', `${f_ITEM_DATA_REL}/REQ-20261001-001`]).status, 0, '夹具文件应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交计划条目 001');
      assert.equal(env.git.i_run(['branch', 'dev', 'HEAD']).status, 0, 'dev 应指向发布提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
      env.fs.writeTextFile(f_VERSION_FILE, f_VERSION_JSON([{ itemId: 'REQ-20261001-001', title: '示例计划条目', commits: [] }]));
    },
  });
  // 输入：残留 + 完整发布（未配置仓库，第⑬步按本地版本包口径跳过），等收尾。
  f_writeResidue('REQ-20261001-001', 'notes-late.md', '# 迟到的说明\n');
  const runId = await f_createAndStart(f);
  const run = await f_waitRunFinished(runId);
  assert.equal(run?.status, 'succeeded', `发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  assert.equal(f.publishCalls.length, 0, `基线：未配置 npm 仓库且看板不再代上传，发布全程零上传，实得：${JSON.stringify(f.publishCalls)}`);
  assert.ok(f.remote.pushes.length > 0, '基线：发布应产生远端推送');
  // 输入：收口残留；记录发布动作基线（推送 / 上传 / 标签 / main / 动作清单）。
  f_commitResidue(f.environment, 'REQ-20261001-001', 'notes-late.md', 'docs: 补交条目说明 REQ-20261001-001');
  const git = f.environment.git;
  const pushesBefore = f.remote.pushes.length;
  const publishBefore = f.publishCalls.length;
  const tagBefore = git.i_run(['rev-parse', 'v2.0.2']).stdout.trim();
  const mainBefore = git.i_run(['rev-parse', 'main']).stdout.trim();
  const runBefore = f_readRun(runId);
  assert.ok(tagBefore && mainBefore, '基线：标签与 main 应有真实指向');
  // 操作：调补做接口（红灯点：接口不存在，请求回「未知构建发布操作」）。
  const redo = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/complete-skipped`, {});
  assert.equal(redo.status, 200, `补做接口应受理（EXPECT-04），实得：${redo.status} ${JSON.stringify(redo.json)}`);
  // 预期：条目完成；全部发布动作观测面保持不变。
  assert.equal(f_readStatus('REQ-20261001-001').status, 'done', '已收口的 001 应补做完成');
  assert.equal(f.remote.pushes.length, pushesBefore, `补做不得重新推送（EXPECT-04），实得：${JSON.stringify(f.remote.pushes)}`);
  assert.equal(f.publishCalls.length, publishBefore, `补做不得重新上传 npm 包（EXPECT-04），实得：${JSON.stringify(f.publishCalls)}`);
  assert.equal(git.i_run(['rev-parse', 'v2.0.2']).stdout.trim(), tagBefore, '补做不得重新打标签（EXPECT-04）');
  assert.equal(git.i_run(['rev-parse', 'main']).stdout.trim(), mainBefore, '补做不得重新合并（EXPECT-04）');
  const runAfter = f_readRun(runId);
  assert.equal(runAfter?.status, 'succeeded', '补做后运行记录仍为发布成功');
  assert.deepEqual(runAfter?.steps, runBefore?.steps, `补做不得改写发布动作清单（步骤与时间戳原样），实得：${JSON.stringify(runAfter?.steps)}`);
});

/** 场景：发布运行未成功时请求补做被明确拒绝（EXPECT-05 拒绝路径）。
 * 输入：【文件】失败收尾的发布运行记录（dev 全量测试失败）挂在草稿版本计划下。
 * 【操作】直接调补做接口。
 * 预期：请求被拒绝（非成功响应），拒绝原因说明「只有发布成功的运行才能补做完成」。
 * 单号：BUG-20261221-005
 */
test('SC-05 未成功的运行拒绝补做', async function testRedoRejectedForUnsuccessfulRun(t) {
  const RUN = 'BPUB-9c8d7e6f-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
  const f = await i_openBuild(t, {
    versions: [{ id: f_VERSION_ID, name: '示例版本', status: 'draft', version: '2.0.2', items: [] }],
    seed(fs) {
      const runDir = `${f_RUNS_ROOT}/${RUN}`;
      fs.mkdirSync(runDir, { recursive: true });
      fs.writeFileSync(`${runDir}/run.json`, JSON.stringify({
        id: RUN, bldId: f_VERSION_ID, status: 'failed', version: '2.0.2', finishedAt: '2026-12-21T11:00:00Z',
        error: { message: 'dev 全量测试未通过' },
        steps: [{ key: 'dev-test', status: 'failed', label: 'dev 全量测试', error: 'dev 全量测试未通过' }],
      }));
    },
  });
  // 操作：对失败运行请求补做。
  const redo = await f.environment.http.request('POST', `/api/build-publish/run/${RUN}/complete-skipped`, {});
  // 预期：拒绝且说明「发布成功」前提（红灯点：当前接口未知，拒绝原因不含该前提）。
  assert.equal(redo.status, 400, `未成功的运行请求补做应被拒绝，实得：${redo.status} ${JSON.stringify(redo.json)}`);
  assert.match(String(redo.json?.error || ''), /发布成功/, `拒绝原因应说明只有发布成功的运行才能补做（EXPECT-05），实得：${redo.json?.error}`);
  assert.equal(f_readRun(RUN)?.status, 'failed', '被拒后运行记录保持失败，不被误改');
});

/** 场景：新增界面文案中英文同步（EXPECT-06）。
 * 输入：真实页面 i18n 层词典（经 Node 显式契约导入）。
 * 预期：跳过面板标题、说明句、「补做完成」按钮都有非空且不等于原文的英文词条；补做结果提示
 * 有带两个插值的英文词条。
 * 单号：BUG-20261221-005
 */
test('SC-06 新增界面文案中英文同步', async function testNewCopyHasEnglishEntries(t) {
  // 输入：打开真实看板首页（ui 分区入口；词典随页面脚本加载）。
  await i_openBoard(t, i_boardData());
  const dict = i_pageI18n()._dict;
  // 预期 1：静态词条齐全且为真实英文（红灯点：词典尚无这些新词条）。
  const staticKeys = [
    '发布自动完成跳过的条目',
    '以下条目发布成功时未能自动完成，原因见各条说明；文档收口提交后可点「补做完成」。',
    '补做完成',
  ];
  for (const key of staticKeys) {
    const en = dict.EN[key];
    assert.ok(typeof en === 'string' && en.trim().length > 0, `界面词典应有词条「${key}」的非空英文翻译（EXPECT-06）`);
    assert.notEqual(en, key, `词条「${key}」的英文不应照抄中文原文（EXPECT-06）`);
  }
  // 预期 2：补做结果提示带两个插值的英文词条。
  const dyn = dict.EN_DYNAMIC['补做完成：完成 ◇ 个，仍跳过 ◇ 个'];
  assert.ok(typeof dyn === 'string' && dyn.includes('$1') && dyn.includes('$2'), `补做结果提示应有带两个插值的英文词条（EXPECT-06），实得：${JSON.stringify(dyn)}`);
});
