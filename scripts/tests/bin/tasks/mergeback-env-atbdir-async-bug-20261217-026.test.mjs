// 覆盖面：合回前验证的异步执行面（BUG-20261217-026）——看板面板「确认并继续」重试合回时，
// 看板服务后台执行（i_runCloseoutChecksAsync → f_closeoutCommandAsync → spawn）组装的验证
// 子进程环境不应继承 ATB_DIR；即使服务进程环境带了该变量（异常场景），组装出的子进程环境
// 也与同步面同一口径清理；其他环境变量照常继承、验证命令的参数与执行目录不变。
// 业务真实执行：真实 atb serve 起服务（不开浏览器页面，经 HTTP 接口驱动）；上报与回执经
// mock agent 走真实 CLI；确认并继续是人工的真实接口操作（POST /api/confirms/<id>/continue）。
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）；
// npm / node 经命令钩子（t_onRun）按调用形态分流——首轮 lint 装配失败让上报收口真实挂起
// 「待人工确认提交」，放行后确认重试合回；子进程环境从 spawn 账本（call.options，含 env /
// cwd）独立观测。ATB_DIR 经测试进程环境注入（本装配形态下服务进程的 process.env 与测试
// 进程环境同源共享，「服务进程环境带了 ATB_DIR」由此成立；用例结束恢复原值）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_ensureServer } from '../../lib/lite-board.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/agent 的虚拟子进程、
// npm 供 i_installedAtbEnv 的 `npm install -g` 内存安装、git 供夹具仓库与工作区/合回的内存 Git。
t_installNodeCommands();
t_installOsCommands();
t_installGit();

const f_EPOCH = Date.parse('2026-12-01T10:00:00.000Z');
const f_ITEM_ID = 'REQ-20261217-402';
const f_OWNER = 'env-atbdir';
const f_CASE_REL = 'tests/sample.test.mjs';
const f_CASE_NAME = '验证探针';
const f_METHOD = 'testEnvProbe';

// 服务进程环境注入 ATB_DIR（用例内设置、结束恢复原值）：本装配形态下看板服务的 process.env
// 与测试进程环境同源共享，注入后「确认并继续」触发的合回验证组装环境时外层就带着 ATB_DIR。
const f_ORIGINAL_ATB_DIR = process.env.ATB_DIR;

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

// 私有：npm / node 命令钩子——lint 的退出码可切换（首轮失败让上报收口真实挂起确认，放行后
// 通过让确认重试合回）；node 带 --test 的验证调用返回「用例名通过」TAP，CLI 本体与守卫钩子的
// node 调用返回 undefined 回落内置真实执行。npm 的其余形态（如确认闭环测试复验的 npm 调用）
// 同样回落内置。调用本体（argv / options）随 litenvi spawn 账本独立观测。
function f_installCommandStubs(t, state) {
  mgr.command('npm').t_onRun((call) => {
    if (call.argv.includes('lint') && call.argv.includes('run')) {
      return state.lintFails
        ? { status: 1, stdout: '', stderr: '首轮装配：示例 lint 失败（BUG-20261217-026）\n' }
        : { status: 0, stdout: '', stderr: '' };
    }
    return undefined;
  });
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test')) return undefined;
    return { status: 0, stdout: `TAP version 13\nok 1 - ${f_CASE_NAME}\n1..1\n# tests 1\n# pass 1\n# fail 0\n`, stderr: '' };
  });
  t.after(() => { mgr.command('npm').t_onRun(null); mgr.command('node').t_onRun(null); });
}

// 私有：装配 serve 世界——内存卷夹具项目（lint 脚本 + planned 条目 + dev 基线仓库），
// 服务进程环境带 ATB_DIR（复现「服务进程环境带了该变量」的异常场景）。世界装配与启动等待
// 由共享 i_ensureServer 承接（真实时钟 spawn `atb serve`、纯等退出后时钟冻结回 f_EPOCH），
// 本文件只在 setup 里播种特有夹具（夹具项目不在 exclude 清单里，写入落在内存卷）。
async function f_startBoard(t, state) {
  const root = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'env-atbdir-async-')));
  process.env.ATB_DIR = path.join(root, 'agent-team-board');
  t.after(() => {
    if (f_ORIGINAL_ATB_DIR === undefined) delete process.env.ATB_DIR; else process.env.ATB_DIR = f_ORIGINAL_ATB_DIR;
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteFs.t_unmock();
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
      liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js', test: 'node --test' } }));
      liteFs.writeFileSync(path.join(boardDir, 'data', 'requirements', f_ITEM_ID, 'README.md'), `# ${f_ITEM_ID} 环境继承示例\n\n## 描述\n\n验证异步合回验证子进程不继承 ATB_DIR 的示例需求，说明文字足够长。\n\n## 验收标准\n\n- 确认并继续重试合回成功。\n`);
      liteFs.writeFileSync(path.join(boardDir, 'runtime', 'status', `${f_ITEM_ID}.json`), JSON.stringify({
        id: f_ITEM_ID, type: 'requirement', title: '环境继承示例', status: 'planned', parent: null, owner: null,
        createdAt: '2026-12-17T00:00:00.000Z', updatedAt: '2026-12-17T00:00:00.000Z',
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

// 私有：读合回前验证 / 合回后复验的异步子进程账本——spawn 形态（options 不带 encoding）且
// 命令为 npm run lint 或 node --test --test-name-pattern（合回验证两类命令；确认闭环测试
// 复验等其他 node 调用形态不在此列）。
function f_verifySpawnCalls() {
  return liteChildProcess.t_calls().filter((call) => {
    if (!Array.isArray(call.args) || !call.options || 'encoding' in call.options) return false;
    if (call.command === 'npm') return call.args.includes('run') && call.args.includes('lint');
    if (call.command === 'node') return call.args.includes('--test') && call.args.includes('--test-name-pattern');
    return false;
  });
}

/**
 * 场景：看板服务进程环境带 ATB_DIR 时，「确认并继续」重试合回的后台验证子进程环境仍不继承
 * ATB_DIR（EXPECT-02 / SC-02）。首轮上报收口因装配的 lint 失败真实挂起「待人工确认提交」；
 * 放行后人工经确认接口重试合回，服务端后台执行合回前验证与合回后复验（同一对函数的 spawn
 * 形态）。修复前 `{ ...process.env }` 原样继承服务进程的 ATB_DIR，被测世界的板根解析短路。
 * 输入：【文件】内存 Git 世界 1 条已计划条目（清单带 lint 脚本），工作区登记一条样例用例；
 * 【命令】真实 atb serve + mock agent 上报 + HTTP 确认接口。
 * 预期：SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR（下列各项逐条成立）。
 * 预期 1（基线）：确认并继续真实重试合回——确认任务落 done、工作区记录删除、dev 前进且包含
 * 本单改动；后台验证子进程（lint 与登记用例）在工作区 / dev 检出执行。预期 2（红灯断言）：
 * 这些子进程的环境都不含 ATB_DIR。预期 3：环境仍继承其他变量（PATH 非空）且 NODE_TEST_CONTEXT
 * 缺席（外层不带该变量，清理口径不新增内容）。
 * 单号：BUG-20261217-026（EXPECT-02）
 */
test('SC-02 确认并继续重试合回时异步验证子进程环境不含ATB_DIR', async function testAsyncVerifyEnvDropsAtbDir(t) {
  const state = { lintFails: true };
  f_installCommandStubs(t, state);
  const board = await f_startBoard(t, state);
  // 输入：mock agent 真实认领建工作区，写实现与登记用例；带首轮 lint 失败装配上报——
  // 合回前验证失败，收口真实挂起「待人工确认提交」。
  await board.agent.call(['claim', f_ITEM_ID, '--by', f_OWNER]);
  const workspace = JSON.parse(liteFs.readFileSync(board.workspaceFile, 'utf8'));
  assert.ok(workspace.path, `装配：认领应登记工作区路径：${JSON.stringify(workspace).slice(0, 200)}`);
  liteFs.mkdirSync(path.join(workspace.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(workspace.path, 'src', 'feat.js'), 'export const feat = 1;\n');
  const ref = JSON.stringify({ path: f_CASE_REL, method: f_METHOD });
  liteFs.mkdirSync(path.dirname(path.join(workspace.path, f_CASE_REL)), { recursive: true });
  liteFs.writeFileSync(path.join(workspace.path, f_CASE_REL), `import { test } from 'node:test';\ntest('${f_CASE_NAME}', function ${f_METHOD}() {});\n`);
  const itemRel = path.join('agent-team-board', 'data', 'requirements', f_ITEM_ID);
  liteFs.writeFileSync(path.join(workspace.path, itemRel, 'test-cases.md'), '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  const devBefore = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  const report = await board.agent.call(['report', f_ITEM_ID, '--framework', 'node --test', '--summary', '完成', '--by', f_OWNER]);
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
  // 预期 1（基线）：确认任务真实完成、合回落地——确认任务落 done、工作区记录删除、dev 前进
  await expect.poll(async () => {
    const task = await f_request(board.port, 'GET', `/api/confirms/${encodeURIComponent(f_ITEM_ID)}/task${board.q}`);
    return task.json?.task?.status;
  }, { timeout: 30_000, message: '确认并继续任务应真实完成' }).toBe('done');
  await expect.poll(() => liteFs.existsSync(board.workspaceFile), { timeout: 20_000, message: '合回成功后工作区记录应被清理' }).toBe(false);
  const devAfter = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  assert.notEqual(devAfter, devBefore, `合回后 dev 应前进，实际 dev 仍在 ${devBefore}`);
  assert.match(board.git.i_run(['show', 'dev:src/feat.js']).stdout, /export const feat = 1;/, '合回后 dev 应包含本单改动');

  // 预期 2（红灯断言）：后台验证子进程（lint 与登记用例）的环境不含 ATB_DIR——修复前继承
  // 服务进程环境里的 ATB_DIR（夹具板根），被测世界解析短路、夹具账本不可见
  const calls = f_verifySpawnCalls();
  assert.ok(calls.length >= 2, `后台合回验证应至少执行 lint 与登记用例两条子进程，实际 ${JSON.stringify(calls.map((call) => [call.command, call.args]))}`);
  for (const call of calls) {
    assert.ok(!('ATB_DIR' in call.options.env),
      `${call.command} 后台验证子进程环境不应继承 ATB_DIR，实际 ${JSON.stringify(call.options.env && call.options.env.ATB_DIR)}`);
  }
  // 预期 3：其他变量照常继承（PATH 非空），外层不带的 NODE_TEST_CONTEXT 不被凭空补进
  for (const call of calls) {
    assert.ok(typeof call.options.env.PATH === 'string' && call.options.env.PATH.length > 0,
      `${call.command} 后台验证子进程环境应照常继承 PATH，实际 ${JSON.stringify(call.options.env && call.options.env.PATH)}`);
    assert.ok(!('NODE_TEST_CONTEXT' in call.options.env),
      `${call.command} 后台验证子进程环境不应凭空出现 NODE_TEST_CONTEXT`);
  }
  const workspaceCall = calls.find((call) => call.options.cwd === workspace.path);
  assert.ok(workspaceCall, `合回前验证应有一条子进程在工作区执行，实际 cwd ${JSON.stringify(calls.map((call) => call.options.cwd))}`);
});
