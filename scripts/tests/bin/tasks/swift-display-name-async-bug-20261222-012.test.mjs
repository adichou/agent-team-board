// BUG-20261222-012 的异步合回面（EXPECT-04）：看板「确认并继续」重试合回时，服务端后台经
// i_mergeBackAsync → i_runCloseoutChecksAsync（spawn 后台执行）做合回前验证——零匹配判定查
// Swift Testing 展示名同样必须按登记方法自己所在的文件（code-ref-swift 的 path）查，不能用
// 目标分组首条登记路径；同一目标其他文件里带 @Test 标题的用例输出只有「✔ Test "<标题>" passed」，
// 按首文件查不到展示名即被误判零匹配、合回重试失败。修复前本用例的确认任务以合回重试失败告终
//（任务非 done，首个失败断言为 expect.poll 超时的 node:assert 断言失败）。
// 业务真实执行：真实 atb serve 起服务（不开浏览器页面，经 HTTP 接口驱动）；上报与回执经 mock
// agent 走真实 CLI；确认并继续是人工的真实接口操作（POST /api/confirms/<id>/continue）；swift
// 命令在外部命令边界按 --filter 实参查表装配输出与退出码（命令账本作观测面）。环境边界走
// litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）；首轮 lint 装配
// 失败让上报收口真实挂起「待人工确认提交」，放行后确认重试合回走异步体。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_ensureServer } from '../../lib/lite-board.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/agent 的虚拟子进程、
// git 供夹具仓库与工作区/合回的内存 Git。
t_installNodeCommands();
t_installOsCommands();
t_installGit();

const f_EPOCH = Date.parse('2026-12-22T10:00:00.000Z');
const f_ITEM_ID = 'REQ-20261222-902';
const f_OWNER = 'display-name-async';
// 复刻 litenvi-swift BUG-20261221-001 现场：目标 LiteUITests 下两文件，登记顺序 LiteAppTests.swift
// 在前（分组首文件），带 @Test 标题的方法在 ViewEndpointHubTests.swift。
const f_TARGET = 'LiteUITests';
const f_TARGET_PATH = 'Tests/Library/LiteUITests';
const f_METHOD_A = 'testLaunchWithoutTasksAllowsOmittingAssertion';
const f_FILE_A = `${f_TARGET_PATH}/LiteAppTests.swift`;
const f_METHOD_B = 'testUpdateMountAcceptsOnlyCurrentSession';
const f_TITLE_B = '挂载更新仅接受当前会话';
const f_FILE_B = `${f_TARGET_PATH}/ViewEndpointHubTests.swift`;
const f_ARG_A = `${f_TARGET}.LiteAppTests/${f_METHOD_A}`;
const f_ARG_B = `${f_TARGET}.ViewEndpointHubTests/${f_METHOD_B}`;

const f_PACKAGE = [
  '// swift-tools-version: 6.0',
  'import PackageDescription',
  'let package = Package(',
  '    name: "DemoSwift",',
  '    dependencies: [',
  '        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")',
  '    ],',
  '    targets: [',
  `        .testTarget(name: "${f_TARGET}", dependencies: [], path: "${f_TARGET_PATH}")`,
  '    ]',
  ')',
].join('\n');

const f_SOURCE_A = [
  'import Testing',
  '',
  '@Suite("样例套件显示名", .serialized)',
  'struct LiteAppTests {',
  '    /// 场景：BUG-20261222-012 样例 Swift 用例（登记顺序在前、无 @Test 标题），供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行，swift 命令经边界承接）。',
  '    /// 预期：核验按 swift test --filter 装配执行并按方法名确认记录。',
  '    /// 单号：BUG-20261222-012。',
  `    @Test func ${f_METHOD_A}() {`,
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

const f_SOURCE_B = [
  'import Testing',
  '',
  'struct ViewEndpointHubTests {',
  '    /// 场景：BUG-20261222-012 样例 Swift 用例（同目标其他文件、带 @Test 标题），供引用定位。',
  '    /// 输入：必然失败的断言（红灯输入，样例内容不真实执行）。',
  '    /// 预期：核验按 swift test --filter 装配执行并按展示名确认记录。',
  '    /// 单号：BUG-20261222-012。',
  `    @Test("${f_TITLE_B}") func ${f_METHOD_B}() {`,
  '        #expect(Bool(false), "ATB-SAMPLE-ASSERT-FAIL")',
  '    }',
  '}',
].join('\n');

// 私有：经 HTTP 门面向看板发 JSON 请求，返回状态码与解析后的 JSON。
function f_request(port, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const headers = payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {};
    const request = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch (error) { json = { parseError: String(error), text }; }
        resolve({ status: response.statusCode, json, text });
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });
}

// 私有：npm / swift 命令替身——lint 的退出码可切换（首轮失败让上报收口真实挂起确认，放行后通过
// 让确认重试合回）；swift 按 --filter 实参查表（A 方法回方法名 ✔、B 方法回只含展示名的 ✔，均退出
// 码 0——现场输出形态），i_runSync 与 i_run 两种形态都装配。调用本体（argv / cwd）随 litenvi
// spawn 账本独立观测。
function f_installCommandStubs(t, state) {
  mgr.command('npm').t_onRun((call) => {
    if (call.argv.includes('lint') && call.argv.includes('run')) {
      return state.lintFails
        ? { status: 1, stdout: '', stderr: '首轮装配：示例 lint 失败（BUG-20261222-012）\n' }
        : { status: 0, stdout: '', stderr: '' };
    }
    return undefined;
  });
  t.after(() => { mgr.command('npm').t_onRun(null); });
  const handle = (argv, ctx) => {
    state.swiftCalls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
    if (argv[0] !== 'test' || !argv.includes('--filter')) return { status: 1, stdout: '', stderr: '样例世界只装配了 swift test --filter\n' };
    const arg = String(argv[argv.indexOf('--filter') + 1] ?? '');
    if (arg === f_ARG_A) return { status: 0, stdout: `${state.swiftLogPrefix ?? ''}✔ Test ${f_METHOD_A} passed (0.001 seconds)\n✔ Test run with 1 test passed\n`, stderr: '' };
    if (arg === f_ARG_B) return { status: 0, stdout: `✔ Test "${f_TITLE_B}" passed after 0.001 seconds.\n`, stderr: '' };
    return { status: 1, stdout: '', stderr: `未装配的过滤实参：${arg}\n` };
  };
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv, ctx) { return handle(argv, ctx); },
    i_run(argv, ctx, proc) {
      const r = handle(argv, ctx);
      if (r.stdout) proc.stdout.write(r.stdout);
      if (r.stderr) proc.stderr?.write(r.stderr);
      proc.emit('exit', r.status, null);
      proc.emit('close', r.status, null);
    },
  });
  return state;
}

// 私有：装配 serve 世界——内存卷夹具 Swift 项目（lint 脚本 + planned 条目 + dev 基线仓库含
// Package.swift 与两测试文件）。世界装配与启动等待由共享 i_ensureServer 承接，本文件只在 setup
// 里播种特有夹具（夹具项目不在 exclude 清单里，写入落在内存卷）。
async function f_startBoard(t, state) {
  // 同文件多个看板世界逐例装配（与 mergeback-depdebug-restore-bug-20261218-005 的 f_startBoard
  // 同一口径）：先交还上一世界的全部门面（未 mock 时为安全空操作）再建根——lite-fs 内存实现未覆盖
  // mkdtempSync，且上一世界的虚拟 serve 与门面 mock 态不交还会污染本世界装配；真实临时根用完即删。
  liteServer.t_unmock();
  liteHttp.t_unmock();
  child.t_unmock();
  liteProcess.t_unmock();
  liteFs.t_unmock();
  const root = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'swift-display-async-')));
  t.after(() => {
    child.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteFs.t_unmock();
    liteProcess.t_unmock();
    liteFs.rmSync(root, { recursive: true, force: true });
  });
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const registryFile = path.join(root, 'projects.json');
  const { port } = await i_ensureServer(t, {
    projectRoot: root,
    env: { ATB_REGISTRY: registryFile },
    setup() {
      const boardDir = path.join(root, 'agent-team-board');
      for (const dir of [path.join('data', 'requirements', f_ITEM_ID), 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
        liteFs.mkdirSync(path.join(boardDir, dir), { recursive: true });
      }
      liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'demo-swift', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js', test: 'node --test' } }));
      liteFs.writeFileSync(path.join(root, 'Package.swift'), f_PACKAGE);
      liteFs.mkdirSync(path.join(root, f_TARGET_PATH), { recursive: true });
      liteFs.writeFileSync(path.join(root, f_FILE_A), f_SOURCE_A);
      liteFs.writeFileSync(path.join(root, f_FILE_B), f_SOURCE_B);
      liteFs.writeFileSync(path.join(boardDir, 'data', 'requirements', f_ITEM_ID, 'README.md'), `# ${f_ITEM_ID} 展示名按登记文件查（异步面）\n\n## 描述\n\n同目标多文件登记的 Swift 用例，确认并继续重试合回时按登记文件查展示名的示例需求，说明文字足够长。\n\n## 验收标准\n\n- 确认并继续重试合回成功。\n`);
      liteFs.writeFileSync(path.join(boardDir, 'runtime', 'status', `${f_ITEM_ID}.json`), JSON.stringify({
        id: f_ITEM_ID, type: 'requirement', title: '展示名按登记文件查（异步面）', status: 'planned', parent: null, owner: null,
        createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z',
        agentCompletedAt: null, lastReport: null, history: [],
      }));
      liteFs.writeFileSync(registryFile, JSON.stringify({ version: 1, projects: [root] }));
      i_seedGitRepository(root);
    },
  });
  await expect.poll(async () => {
    try { return (await f_request(port, 'GET', '/api/health')).status; } catch (error) { return `health: ${String(error)}`; }
  }, { timeout: 20_000, message: '等待看板健康接口就绪' }).toBe(200);
  return {
    root, port, q: `?project=${encodeURIComponent(root)}`,
    git: i_gitFace(root),
    agent: i_createMockAgent({ projectRoot: root }),
    workspaceFile: path.join(root, 'agent-team-board', 'runtime', 'workspaces', `${f_ITEM_ID}.json`),
  };
}

// 私有：从 swift 命令账本提取全部 --filter 实参；只做观测提取，断言留在用例内。
function f_filterArgsOf(calls) {
  const args = [];
  for (const call of calls) {
    for (let i = 0; i < call.argv.length; i++) {
      if (call.argv[i] === '--filter' && i + 1 < call.argv.length) args.push(String(call.argv[i + 1]));
    }
  }
  return args;
}

/**
 * 场景：SC-02 看板「确认并继续」重试合回的服务端后台异步路径（i_mergeBackAsync →
 * i_runCloseoutChecksAsync）下，同目标多文件登记、带 @Test 标题的用例按登记文件确认执行；
 * 异步合回成功后的复验（同为异步体）同一口径。
 * 输入：【文件】内存 Git 世界的 Package.swift（目标 LiteUITests、path 指向嵌套目录）与两个测试
 * 文件（分组首文件 LiteAppTests.swift 无标题用例、ViewEndpointHubTests.swift 带标题用例），条目
 * 工作区登记两条 code-ref-swift（A 在前）；【命令】首轮 npm run lint 装配失败让上报收口挂起
 * 「待人工确认提交」，放行后人工经确认接口重试合回；swift 按 --filter 实参查表（B 方法只回展示名）。
 * 预期：SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行（下列各项逐条成立）。
 * 预期 1（红灯断言）：确认并继续真实重试合回成功——确认任务落 done、工作区记录删除、dev 前进
 * （修复前 B 方法展示名在分组首文件查不到，异步零匹配拦截判失败 → 合回重试失败，任务非 done）；
 * 预期 2：合回前验证与合回后复验两阶段的过滤实参均为逐方法带链形态（A、B 各两条）。
 * 单号：BUG-20261222-012（EXPECT-04）。
 */
test('SC-02 确认并继续重试合回时带显示名用例按登记文件确认执行', async function testAsyncMergebackConfirmsDisplayNameViaRegisteredFile(t) {
  const state = { lintFails: true, swiftCalls: [] };
  // 命令替身在 i_ensureServer 完成 fs mock 之后注册（t_defineUserCommand 的用户命令文件落内存卷）。
  const board = await f_startBoard(t, state);
  f_installCommandStubs(t, state);
  // 输入：mock agent 真实认领建工作区，在工作区条目目录登记两条 Swift 用例引用（A 在前），
  // 带首轮 lint 失败装配上报——合回前验证失败，收口真实挂起「待人工确认提交」。
  await board.agent.call(['claim', f_ITEM_ID, '--by', f_OWNER]);
  const workspace = JSON.parse(liteFs.readFileSync(board.workspaceFile, 'utf8'));
  assert.ok(workspace.path, `装配：认领应登记工作区路径：${JSON.stringify(workspace).slice(0, 200)}`);
  const itemRel = path.join('agent-team-board', 'data', 'requirements', f_ITEM_ID);
  const refA = '```code-ref-swift\n' + JSON.stringify({ path: f_FILE_A, method: f_METHOD_A }) + '\n```';
  const refB = '```code-ref-swift\n' + JSON.stringify({ path: f_FILE_B, method: f_METHOD_B }) + '\n```';
  liteFs.writeFileSync(path.join(workspace.path, itemRel, 'test-cases.md'), `# 测试用例\n\n### EXPECT-01 展示名按登记方法自己所在的文件查\n\n##### SC-01 同目标多文件时带显示名用例按登记文件确认执行\n\n${refA}\n${refB}\n`);
  const devBefore = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  const report = await board.agent.call(['report', f_ITEM_ID, '--framework', 'swift test', '--summary', '完成', '--by', f_OWNER]);
  assert.match(String(report), /确认|失败|挂起/, `装配：首轮收口应因 lint 失败挂起确认：${String(report).slice(0, 300)}`);
  const pendingList = await f_request(board.port, 'GET', `/api/confirms${board.q}`);
  const pending = (pendingList.json?.items || []).find((it) => it.itemId === f_ITEM_ID);
  assert.ok(pending, `装配：应挂起待人工确认条目：${pendingList.text.slice(0, 300)}`);
  const detail = await f_request(board.port, 'GET', `/api/confirms/${encodeURIComponent(f_ITEM_ID)}${board.q}`);
  assert.ok(detail.json?.fingerprint, `装配：确认详情应带内容指纹：${detail.text.slice(0, 200)}`);

  // 输入：放行 lint，人工经确认接口「确认并继续」重试合回（服务端后台异步执行）。
  state.lintFails = false;
  const posted = await f_request(board.port, 'POST', `/api/confirms/${encodeURIComponent(f_ITEM_ID)}/continue${board.q}`,
    { fingerprint: detail.json.fingerprint, note: '', include: [] });
  assert.equal(posted.status, 200, `确认并继续应受理：HTTP ${posted.status} ${posted.text}`);
  assert.equal(posted.json?.ok, true, `确认并继续应成功受理：${posted.text}`);
  // 预期 1（红灯断言）：重试合回的合回前验证按登记文件查到展示名、带标题用例确认执行，确认闭环
  // 成功、工作区记录删除、dev 前进（任务终态 done 只表示执行完毕，合回成败看 result.ok；修复前
  // 异步零匹配拦截判失败 → result.ok false，reasons 带零匹配）
  await expect.poll(async () => {
    const task = await f_request(board.port, 'GET', `/api/confirms/${encodeURIComponent(f_ITEM_ID)}/task${board.q}`);
    return task.json?.task?.status;
  }, { timeout: 30_000, message: '确认并继续任务应真实完成' }).toBe('done');
  const taskAfter = await f_request(board.port, 'GET', `/api/confirms/${encodeURIComponent(f_ITEM_ID)}/task${board.q}`);
  const taskResult = taskAfter.json?.task?.result;
  assert.equal(taskResult?.ok, true, `确认并继续应合回成功（带显示名用例不应被异步零匹配拦截），实际 ${JSON.stringify(taskResult)}`);
  await expect.poll(() => liteFs.existsSync(board.workspaceFile), { timeout: 20_000, message: '合回成功后工作区记录应被清理' }).toBe(false);
  const devAfter = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  assert.notEqual(devAfter, devBefore, `合回后 dev 应前进，实际 dev 仍在 ${devBefore}`);
  assert.match(board.git.i_run(['show', `dev:${path.join(itemRel, 'test-cases.md').split(path.sep).join('/')}`]).stdout, /code-ref-swift/, '合回后 dev 应包含本单登记的用例文档');
  // 预期 2：合回前验证与合回后复验两阶段的过滤实参均为逐方法带链形态（异步体同样按登记文件推导）
  const filterArgs = f_filterArgsOf(state.swiftCalls);
  assert.deepEqual(filterArgs, [f_ARG_A, f_ARG_B, f_ARG_A, f_ARG_B], `两阶段过滤实参应为 ${f_ARG_A}、${f_ARG_B} 各两条，实际 ${JSON.stringify(filterArgs)}`);
});

/**
 * 场景：看板确认继续的后台合回在验证和复验中识别 Swift 长输出末尾的登记用例。
 * 输入：【文件】工作区登记一个 Swift 方法；【命令】首轮 lint 失败形成确认任务，重试时 Swift 输出先打印长日志。
 * 预期：后台任务成功、dev 前进，两个阶段都按登记方法执行。
 * 单号：BUG-20261223-005。
 */
test('SC-03 后台重试合回识别长输出末尾的登记方法', async function testAsyncMergebackRecognizesLateSwiftEvidence(t) {
  const state = { lintFails: true, swiftCalls: [],
    swiftLogPrefix: '运行检查任务 macos（检查包源码和测试）…\n'
      + '/checkout/Sources/Checkers/CheckerRunner.swift:416:1: warning: File Length Violation (file_length)\n'.repeat(185) };
  const board = await f_startBoard(t, state);
  f_installCommandStubs(t, state);
  // 输入：上报登记方法，首轮 lint 失败后从人工确认入口重试。
  await board.agent.call(['claim', f_ITEM_ID, '--by', f_OWNER]);
  const workspace = JSON.parse(liteFs.readFileSync(board.workspaceFile, 'utf8'));
  const itemRel = path.join('agent-team-board', 'data', 'requirements', f_ITEM_ID);
  const ref = '\`\`\`code-ref-swift\n' + JSON.stringify({ path: f_FILE_A, method: f_METHOD_A }) + '\n\`\`\`';
  liteFs.writeFileSync(path.join(workspace.path, itemRel, 'test-cases.md'), `# 测试用例\n\n${ref}\n`);
  const devBefore = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  const report = await board.agent.call(['report', f_ITEM_ID, '--framework', 'swift test', '--summary', '完成', '--by', f_OWNER]);
  assert.match(String(report), /确认|失败|挂起/, '装配：首轮 lint 应触发人工确认');
  const confirmPath = `/api/confirms/${encodeURIComponent(f_ITEM_ID)}`;
  const detail = await f_request(board.port, 'GET', `${confirmPath}${board.q}`);
  state.lintFails = false;
  const posted = await f_request(board.port, 'POST', `${confirmPath}/continue${board.q}`,
    { fingerprint: detail.json.fingerprint, note: '', include: [] });
  assert.equal(posted.json?.ok, true, `确认并继续应受理：${posted.text}`);
  await expect.poll(async () => {
    const task = await f_request(board.port, 'GET', `${confirmPath}/task${board.q}`);
    return task.json?.task?.status;
  }, { timeout: 30_000, message: '等待后台核验及合回结束' }).toBe('done');
  // 预期 1：任务确认真实的执行证据，dev 前进。
  const finished = await f_request(board.port, 'GET', `${confirmPath}/task${board.q}`);
  assert.equal(finished.json?.task?.result?.ok, true, `后台合回应接受末尾用例执行记录：${finished.text.slice(-800)}`);
  assert.notEqual(board.git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '后台合回通过后 dev 应前进');
  // 预期 2：后台的合回前验证及合回后复验均执行登记方法。
  assert.deepEqual(f_filterArgsOf(state.swiftCalls), [f_ARG_A, f_ARG_A], '前置验证与合回后复验均应跑登记方法');
});
