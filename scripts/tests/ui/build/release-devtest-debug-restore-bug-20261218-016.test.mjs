// 覆盖面：BUG-20261218-016 发布流程 dev 全量测试步（scripts/lib/build-publish.mjs f_devTestStep）
// 在项目根 npm ci / npm install 重装依赖，把本地调试链接换回 npm 版本且不恢复。期望行为：安装前
// 记录处于调试模式的库清单（Node 栈磁盘链接形态为准），本步全部 npm 命令（安装、测试、失败用例
// 重跑）结束后经 dep-debug.mjs 统一应用通道自动恢复（单条 npm install --no-save 带全部开发目录 +
// 回读校验）；安装或测试失败时同样恢复；恢复失败点名库且该步不当作通过、发布停在这一步。
// 环境边界：发布流程经 lite 链驱动生产前后端（真实 serve + HTTP 发布接口），npm 在命令边界打桩并
// 按真实 npm 行为落效果（每条 install 都按清单重整 node_modules——只有本条 --no-save 参数里的库
// 是链接，其余一律 npm 版本；npm ci 先删 node_modules 再装，失败也已删；替身钩子为同步函数——
// 恢复命令经统一通道 spawnSync 同步入口派发，同步入口拒绝 Promise 回包）；链接态从内存卷独立观测，
// 恢复命令与执行顺序从 lite-child_process 调用账本独立观测（顺序断言在同一次 t_calls() 快照内
// 取索引，跨快照按对象身份查找恒不命中）；git 推送挂测试远端，pack / publish 交
// 环境内建实现（本地版本包模式）。实现前红灯：dev-test 步没有任何恢复动作（链接被换回且静默）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_LIBS_DIR = `${i_PROJECT_ROOT}-libs`; // 三方库父目录（任务设置 depDebug.parentDir 指向这里）
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];

const f_manifest = (version, libs) => `${JSON.stringify({
  name: 'release-demo', version, private: true,
  scripts: { test: 'node --test "tests/**/*.test.mjs"' },
  dependencies: Object.fromEntries(libs.map((n) => [n, '^1.0.0'])),
}, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出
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
// npm test 有一个失败用例时的 TAP 输出（失败用例名带 RERUN-DEMO 标记；重跑按名匹配仍回它，模拟重跑仍失败）
const f_TAP_FAIL = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  'ok 2 - 用例 2',
  'not ok 3 - SC-RERUN-DEMO 失败示例用例',
  '  ---',
  "  error: 'Expected values to be strictly equal:'",
  '  ...',
  'ok 4 - 用例 4',
  '1..4',
  '# tests 4',
  '# pass 3',
  '# fail 1',
].join('\n');

// 私有：按真实 npm 行为模拟一次 install / ci 在 cwd 的 node_modules 落效——每条命令执行后，只有
// 「本条 --no-save 参数里出现的库」是链接，其余库一律换成 npm 版本的普通目录（BUG-20261217-022
// 实测口径）；无参数 install / ci（含失败回包前的清场）把全部库换回 npm 版本。
function f_emulateNpmInstall(cwd, libs, wanted) {
  liteFs.mkdirSync(`${cwd}/node_modules`, { recursive: true });
  for (const name of libs) {
    const p = `${cwd}/node_modules/${name}`;
    liteFs.rmSync(p, { recursive: true, force: true });
    if (wanted.includes(name)) liteFs.symlinkSync(`${f_LIBS_DIR}/${name}`, p, 'dir');
    else {
      liteFs.mkdirSync(p, { recursive: true });
      liteFs.writeFileSync(`${p}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
    }
  }
}

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 为
// pkgVersion 并真实提交进 main（dev 指向同一提交并检出，清单声明 libs 依赖）；依赖调试夹具：任务
// 设置 depDebug.parentDir 指向三方库父目录，node_modules/<库名> 为指向开发目录的本地链接（dropDevDir
// 时删除开发目录制造残链——lstat 仍是链接、恢复必然失败）；npm 命令边界打桩：install / ci 按真实
// 行为落效果（failInstall 时项目根安装回非零并已清掉链接）、view 区分精确版本不存在与历史版本、
// test 按脚本回包；git 推送挂测试远端；pack / publish 不打桩（本地版本包模式生成包快照）。
// testScript(n) 返回第 n 次 npm test 的回包（null 时默认全部通过）。
async function f_openPublish(t, { pkgVersion = '2.0.2', libs = ['demo-lib-a', 'demo-lib-b'], testScript = null, failInstall = false, dropDevDir = false } = {}) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
    // 依赖调试夹具：任务设置父目录 + 父目录下的开发目录 + node_modules 本地调试链接
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: {} } }));
    for (const name of libs) {
      fs.writeFileSync(`${f_LIBS_DIR}/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
      liteFs.mkdirSync(`${i_PROJECT_ROOT}/node_modules`, { recursive: true });
      liteFs.symlinkSync(`${f_LIBS_DIR}/${name}`, `${i_PROJECT_ROOT}/node_modules/${name}`, 'dir');
    }
    if (dropDevDir) liteFs.rmSync(`${f_LIBS_DIR}/${libs[0]}`, { recursive: true, force: true });
  }, async setup(env) {
    remote = i_createPublishRemote({});
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    let testCalls = 0;
    // 替身钩子必须是同步函数（不能写 async）：调试链接的恢复经 dep-debug.mjs 统一应用通道的
    // spawnSync 同步入口派发，同步入口拒绝 Promise 回包（回 TypeError、状态恒 1），恢复会被
    // 误判为「恢复失败」；同步函数对安装 / 测试 / view 走的异步入口（exec / spawn）同样有效。
    npm.t_onRun((call) => {
      const argv = [...call.argv];
      const cwd = String(call.options?.cwd || '');
      const [action, name] = argv;
      if (action === 'view') {
        const target = String(argv[1] || '');
        if (target.includes(`@${pkgVersion}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) {
        testCalls += 1;
        const outcome = testScript ? testScript(testCalls) : null;
        if (outcome) return outcome;
        return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      }
      if (action === 'install' || action === 'ci') {
        const isRestore = argv.includes('--no-save');
        if (!isRestore && failInstall && cwd === i_PROJECT_ROOT) {
          f_emulateNpmInstall(cwd, libs, []); // npm ci 失败前也已把 node_modules 换回 npm 版本
          return { status: 1, stdout: '', stderr: 'npm error code EAI\nnpm error command failed\n' };
        }
        const wanted = isRestore ? argv.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => a.split('/').pop()) : [];
        f_emulateNpmInstall(cwd, libs, wanted);
        return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      }
      return undefined; // pack / publish 等其余形态回落内置命令集（本地版本包模式）
    });
    // 输入：main 提交（发布文档 + 依赖清单与锁文件），dev 指向同一提交并检出
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(pkgVersion, libs));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(pkgVersion));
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

// 等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(http, runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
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

// 私有：调用账本单次快照——litenvi 的 t_calls() 每次调用返回全新浅拷贝数组，跨两次快照按对象
// 身份查找恒不命中（BUG-20261218-016 分析轮修订）；「恢复 vs 测试」的顺序断言要在同一次快照里
// 取索引，需要跨组比对位置的用例先取一次快照，再把它分别传进下面三个过滤 helper。
function f_rootCalls() {
  return liteChildProcess.t_calls();
}

// 私有：项目根的 dev-test 安装调用（npm ci / npm install，不带 --no-save）。
function f_rootInstalls(ledger = f_rootCalls()) {
  return ledger.filter((c) => c.command === 'npm'
    && ['install', 'ci'].includes(String(c.args[0])) && !c.args.includes('--no-save')
    && c.options?.cwd === i_PROJECT_ROOT);
}

// 私有：项目根的调试恢复调用（统一应用通道形态 npm install --no-save <开发目录…>）。
function f_rootRestores(ledger = f_rootCalls()) {
  return ledger.filter((c) => c.command === 'npm'
    && c.args[0] === 'install' && c.args.includes('--no-save') && c.options?.cwd === i_PROJECT_ROOT);
}

// 私有：项目根的 npm test 调用（npm test / npm run test 两种形态；失败重跑也在此形态内）。
function f_rootTestCalls(ledger = f_rootCalls()) {
  return ledger.filter((c) => c.command === 'npm' && c.options?.cwd === i_PROJECT_ROOT
    && (c.args[0] === 'test' || (c.args[0] === 'run' && c.args[1] === 'test')));
}

// 私有：某个库在项目根 node_modules 下是否为指向开发目录的本地链接（是符号链接、链接可解析到
// 开发目录且其内 package.json 在位才算；litenvi 内存卷的 existsSync 不解析中间符号链接，解析半边
// 经 statSync 穿链接观测，残链 statSync 抛 ENOENT 按未恢复处理，BUG-20261218-005 同口径）。
function f_isDebugLinked(name) {
  try {
    return liteFs.lstatSync(`${i_PROJECT_ROOT}/node_modules/${name}`).isSymbolicLink()
      && liteFs.statSync(`${i_PROJECT_ROOT}/node_modules/${name}/package.json`).isFile();
  } catch {
    return false;
  }
}

/** 场景：dev 全量测试通过后，安装前记录的调试库自动恢复为本地链接（EXPECT-01）。
 * 输入：【文件】dev / main 的 package.json 声明 demo-lib-a / demo-lib-b（版本 2.0.2，有锁文件），
 * 两库均为本地调试链接（node_modules 符号链接 → 三方库父目录开发目录，任务设置已配置父目录）；
 * npm 按真实行为落效果——安装（npm ci）把两库换回 npm 版本，恢复命令只把本条参数里的库链回；
 * npm test 全过。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后（下列各项逐条成立）。
 * 预期 1（基线）：发布成功，dev-test 步已完成，安装恰好一条 npm ci 在项目根执行。
 * 预期 2（红灯断言）：运行收尾后两库自动恢复为本地链接（符号链接且可解析到开发目录）。
 * 预期 3（红灯断言）：恢复走统一应用通道——恰好一条 npm install --no-save 同时带两个开发目录。
 * 预期 4（红灯断言）：恢复在测试之后——恢复命令在账本中晚于项目根最后一次 npm test（正式依赖先跑测试）。
 * 单号：BUG-20261218-016（EXPECT-01）
 */
test('SC-01 dev 全量测试通过后自动恢复调试链接且恢复在测试之后', async function testDevTestRestoresDebugLinksAfterPass(t) {
  const libs = ['demo-lib-a', 'demo-lib-b'];
  const f = await f_openPublish(t, { libs });
  // 输入：基线——发布前两库均为本地调试链接
  for (const name of libs) assert.ok(f_isDebugLinked(name), `装配基线：发布前 ${name} 应为本地调试链接`);
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1（基线）：发布成功、dev-test 完成、项目根恰好一条安装（npm ci）
  assert.equal(run?.status, 'succeeded', `基线：四项检查就绪的版本应发布成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const devTest = (run?.steps || []).find((s) => s.key === 'dev-test');
  assert.equal(devTest?.status, 'done', `dev 全量测试步应为已完成，实得：${JSON.stringify(devTest)}`);
  const installs = f_rootInstalls();
  assert.equal(installs.length, 1, `dev 全量测试步应在项目根恰好执行一次依赖安装，实际 ${JSON.stringify(liteChildProcess.t_calls().filter((c) => c.command === 'npm').map((c) => [c.args[0], c.options?.cwd]))}`);
  // 预期 2（红灯断言）：两库自动恢复为本地链接——修复前被安装换回 npm 版本普通目录且无任何恢复
  for (const name of libs) {
    assert.ok(f_isDebugLinked(name),
      `dev 全量测试步结束后应自动恢复 ${name} 的本地调试链接（node_modules/${name} 应是指向开发目录且可解析的符号链接），实际不是链接`);
  }
  // 预期 3（红灯断言）：恢复经统一应用通道——恰好一条 npm install --no-save 同时带两个开发目录
  // （预期 3、4 共用同一次账本快照：跨快照对象身份定位恒不命中，分析轮修订说明见 f_rootCalls）
  const ledger = f_rootCalls();
  const restores = f_rootRestores(ledger);
  assert.equal(restores.length, 1, `调试链接恢复应经统一应用通道恰好执行一条 npm install --no-save，实际 ${JSON.stringify(liteChildProcess.t_calls().filter((c) => c.command === 'npm').map((c) => c.args))}`);
  const restoredLibs = restores[0].args.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => a.split('/').pop()).sort();
  assert.deepEqual(restoredLibs, [...libs].sort(), `恢复命令应同时带全部调试库的开发目录（单条命令，避免逐库互相冲掉），实际 ${JSON.stringify(restores[0].args)}`);
  // 预期 4（红灯断言）：恢复在测试之后——先用正式依赖跑完测试，再恢复链接
  const tests = f_rootTestCalls(ledger);
  assert.ok(tests.length >= 1, '装配基线：dev 全量测试应在项目根执行 npm test');
  const restoreIdx = ledger.findIndex((c) => c === restores[0]);
  const lastTestIdx = ledger.findIndex((c) => c === tests[tests.length - 1]);
  assert.ok(restoreIdx > lastTestIdx, `恢复应发生在 dev 全量测试结束之后（正式依赖先跑测试），实际账本顺序 ${JSON.stringify(liteChildProcess.t_calls().filter((c) => c.command === 'npm').map((c) => c.args))}`);
});

/** 场景：dev 全量测试失败（重跑仍失败）时同样恢复调试链接，失败结论不变（EXPECT-02）。
 * 输入：【文件】同 SC-01；npm test 每次都回同一个失败用例（SC-RERUN-DEMO），失败重跑仍失败。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：SC-02 测试失败时同样恢复调试链接（下列各项逐条成立）。
 * 预期 1（基线）：发布以失败收尾，dev-test 步失败且原因点名失败用例；项目根执行过一次安装。
 * 预期 2（红灯断言）：失败收尾后两库仍被自动恢复为本地链接（环境不停在损坏状态）。
 * 预期 3（红灯断言）：恢复发生在最后一次测试调用（失败重跑）之后。
 * 单号：BUG-20261218-016（EXPECT-02）
 */
test('SC-02 测试失败时同样恢复调试链接', async function testRestoresDebugLinksWhenTestFails(t) {
  const libs = ['demo-lib-a', 'demo-lib-b'];
  const f = await f_openPublish(t, { libs, testScript: () => ({ status: 1, stdout: f_TAP_FAIL, stderr: '' }) });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1（基线）：dev-test 失败收尾，原因点名失败用例；项目根执行过一次安装
  assert.equal(run?.status, 'failed', `全量测试失败时发布应以失败收尾，实得：${run?.status}`);
  const devTest = (run?.steps || []).find((s) => s.key === 'dev-test');
  assert.equal(devTest?.status, 'failed', `dev 全量测试步应为失败，实得：${JSON.stringify(devTest)}`);
  assert.ok(String(devTest?.error || '').includes('SC-RERUN-DEMO'), `失败原因应点名失败用例，实得：${devTest?.error}`);
  assert.equal(f_rootInstalls().length, 1, '装配基线：dev 全量测试步应在项目根执行一次依赖安装');
  // 预期 2（红灯断言）：失败收尾后两库仍被恢复为本地链接——修复前安装冲掉链接后无人恢复
  for (const name of libs) {
    assert.ok(f_isDebugLinked(name),
      `dev 全量测试失败时也应在收尾前自动恢复 ${name} 的本地调试链接（不能让本地开发环境停在损坏状态），实际不是链接`);
  }
  // 预期 3（红灯断言）：恢复发生在最后一次测试调用（失败重跑）之后
  //（同一次账本快照内取两侧索引：跨快照对象身份定位恒不命中，分析轮修订说明见 f_rootCalls）
  const ledger = f_rootCalls();
  const restores = f_rootRestores(ledger);
  assert.ok(restores.length >= 1, `测试失败路径也应执行统一通道恢复（npm install --no-save），实际 ${JSON.stringify(liteChildProcess.t_calls().filter((c) => c.command === 'npm').map((c) => c.args))}`);
  const tests = f_rootTestCalls(ledger);
  const restoreIdx = ledger.findIndex((c) => c === restores[restores.length - 1]);
  const lastTestIdx = ledger.findIndex((c) => c === tests[tests.length - 1]);
  assert.ok(restoreIdx > lastTestIdx, `恢复应发生在失败重跑结束之后，实际账本顺序 ${JSON.stringify(liteChildProcess.t_calls().filter((c) => c.command === 'npm').map((c) => c.args))}`);
});

/** 场景：恢复失败时点名库且该步不当作通过、发布停在 dev-test（EXPECT-03）。
 * 输入：【文件】同 SC-01 但只声明 demo-lib-a，且其开发目录已删除（node_modules 链接为残链，
 * lstat 仍识别为链接、统一通道识别不到开发目录，恢复必然失败并点名）；npm test 全过。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：SC-03 恢复失败时点名库且该步不当作通过（下列各项逐条成立）。
 * 预期 1（基线）：dev-test 步的安装与测试都执行过（安装恰好一条、npm test 至少一次）。
 * 预期 2（红灯断言）：运行以失败收尾，dev-test 步失败且原因点名 demo-lib-a（测试通过但恢复失败，
 * 该步不当作通过）。
 * 预期 3（红灯断言）：dev-test 之后的步骤保持未执行（发布停在这一步）。
 * 预期 4：demo-lib-a 不留半截恢复（残链无法恢复，node_modules 下不是可解析的调试链接）。
 * 单号：BUG-20261218-016（EXPECT-03）
 */
test('SC-03 恢复失败时点名库且该步不当作通过', async function testRestoreFailureFailsStepAndStopsPublish(t) {
  const libs = ['demo-lib-a'];
  const f = await f_openPublish(t, { libs, dropDevDir: true });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1（基线）：dev-test 步的安装与测试都执行过
  assert.equal(f_rootInstalls().length, 1, '装配基线：dev 全量测试步应在项目根执行一次依赖安装');
  assert.ok(f_rootTestCalls().length >= 1, '装配基线：dev 全量测试应在项目根执行 npm test');
  // 预期 2（红灯断言）：恢复失败不静默——运行失败收尾，dev-test 失败且点名库
  assert.equal(run?.status, 'failed', `恢复失败时发布应停在该步以失败收尾（测试通过但恢复失败，该步不当作通过），实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const stepKeys = (run?.steps || []).map((s) => s.key);
  const devTestIdx = stepKeys.indexOf('dev-test');
  const devTest = (run?.steps || [])[devTestIdx];
  assert.equal(devTest?.status, 'failed', `dev 全量测试步应为失败，实得：${JSON.stringify(devTest)}`);
  assert.ok(String(devTest?.error || '').includes('demo-lib-a'), `失败原因应点名 demo-lib-a 并带恢复指引，实得：${devTest?.error}`);
  // 预期 3（红灯断言）：dev-test 之后的步骤保持未执行
  const laterPending = (run?.steps || []).slice(devTestIdx + 1).every((s) => s.status === 'pending');
  assert.ok(laterPending, `恢复失败时 dev-test 之后的步骤应保持未执行，实得：${JSON.stringify((run?.steps || []).map((s) => [s.key, s.status]))}`);
  // 预期 4：残链无法恢复，不留半截恢复（node_modules 下不是可解析的调试链接）
  assert.equal(f_isDebugLinked('demo-lib-a'), false, '开发目录缺失时恢复必然失败，node_modules 下不应残留可解析的调试链接（不留半截状态）');
});

/** 场景：dev 依赖安装失败时同样恢复调试链接（EXPECT-02）。
 * 输入：【文件】同 SC-01；项目根的安装命令（npm ci）回非零（真实 npm ci 失败前也已清掉链接）。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：SC-04 安装失败时同样恢复调试链接（下列各项逐条成立）。
 * 预期 1（基线）：发布以失败收尾，dev-test 步失败且原因含「dev 安装依赖失败」；测试未执行。
 * 预期 2（红灯断言）：失败收尾后两库仍被自动恢复为本地链接（环境不停在损坏状态）。
 * 预期 3（红灯断言）：恢复走统一应用通道（npm install --no-save）且先于运行收尾。
 * 单号：BUG-20261218-016（EXPECT-02）
 */
test('SC-04 安装失败时同样恢复调试链接', async function testRestoresDebugLinksWhenInstallFails(t) {
  const libs = ['demo-lib-a', 'demo-lib-b'];
  const f = await f_openPublish(t, { libs, failInstall: true });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1（基线）：dev-test 因安装失败收尾，测试未执行
  assert.equal(run?.status, 'failed', `安装失败时发布应以失败收尾，实得：${run?.status}`);
  const devTest = (run?.steps || []).find((s) => s.key === 'dev-test');
  assert.equal(devTest?.status, 'failed', `dev 全量测试步应为失败，实得：${JSON.stringify(devTest)}`);
  assert.ok(String(devTest?.error || '').includes('dev 安装依赖失败'), `失败原因应含「dev 安装依赖失败」，实得：${devTest?.error}`);
  assert.equal(f_rootTestCalls().length, 0, '装配基线：安装失败时不应执行 npm test');
  // 预期 2（红灯断言）：安装失败后两库仍被恢复为本地链接——修复前安装冲掉链接后直接抛失败、无人恢复
  for (const name of libs) {
    assert.ok(f_isDebugLinked(name),
      `依赖安装失败时也应在收尾前自动恢复 ${name} 的本地调试链接（不能让本地开发环境停在损坏状态），实际不是链接`);
  }
  // 预期 3（红灯断言）：恢复经统一应用通道
  const restores = f_rootRestores();
  assert.ok(restores.length >= 1, `安装失败路径也应执行统一通道恢复（npm install --no-save），实际 ${JSON.stringify(liteChildProcess.t_calls().filter((c) => c.command === 'npm').map((c) => c.args))}`);
  const restoredLibs = restores[restores.length - 1].args.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => a.split('/').pop()).sort();
  assert.deepEqual(restoredLibs, [...libs].sort(), `恢复命令应带全部调试库的开发目录，实际 ${JSON.stringify(restores[restores.length - 1].args)}`);
});
