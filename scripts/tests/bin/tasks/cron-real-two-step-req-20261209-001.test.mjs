// REQ-20261209-001 真实执行用例（不用替身，SPEC-02 / SPEC-07）：命令入口黑盒用例（lite 链：真实
// atb serve 命令 + 内存世界）。手动触发经公开 HTTP 接口；定时测试在真实临时夹具项目里执行
// npm run lint 与 npm run test:coverage——npm 用 litenvi 内置 npm 命令按 package.json 真实派发，
// 脚本是真实磁盘上的真实 node 脚本（经 exclude 透传、普通 import 真实执行），node --test 走内置
// 运行器输出真实 TAP 与真实 V8 覆盖率报告，两条脚本各自留下「确实执行过」的标记文件。
// 为什么用夹具项目而不是本仓库本体：本仓库的 npm run test:coverage 是全量测试套件（数分钟量级），
// 且套件内包含本用例自身、套娃执行会无限递归。夹具与本仓库的契约一致——脚本名同为 lint /
// test:coverage，测试脚本带 Node 覆盖率参数 --experimental-test-coverage；「命令被换掉 / 覆盖率
// 参数被拿掉」仍会在这两条用例显形（这正是 SPEC-07 要防的失效）。
// 环境边界经 litenvi-node：文件与命令走 mock 世界（仓库源码与夹具目录 exclude 透传真实磁盘），
// 全程不给 npm 登记任何替身——lint 与测试两个脚本的执行是真实脚本派发，不预设输出与退出码。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）；不给 npm 登记替身——npm run 用内置 npm
// 按 package.json 真实派发
t_installNodeCommands();
t_installOsCommands();

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：经 http 门面向看板发 JSON 请求，返回状态码与解析后的 JSON（非 JSON 回包保留原文）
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

// 私有：装配世界——真实临时夹具项目（exclude 透传真实磁盘：package.json、lint 脚本、测试样例）+
// 内存看板（真实 atb serve 命令）。返回触发入口与夹具根。
async function f_startRealBoard(t, { scripts, files }) {
  // realpath 归一：macOS 的 /var 是符号链接，exclude 前缀按归一后的真实路径匹配
  const root = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'cron-real-two-step-')));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'cron-real-fixture', version: '1.0.0', private: true, scripts }));
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(root, rel);
    liteFs.mkdirSync(path.dirname(abs), { recursive: true });
    liteFs.writeFileSync(abs, body);
  }
  const registryFile = path.join(root, 'projects.json');
  liteFs.writeFileSync(registryFile, JSON.stringify({ version: 1, projects: [root] }));
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data'), { recursive: true }); // 接口要求项目已完成看板初始化（与 cron-abort 同装配）
  const port = await f_freePort();
  t.after(() => {
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteFs.t_unmock();
    liteFs.rmSync(root, { recursive: true, force: true });
  });
  liteFs.t_mock({ exclude: [f_REPO, root] }); // 仓库源码与夹具目录留真实磁盘，其余落内存卷
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteFs.mkdirSync('/tmp', { recursive: true }); // atb serve 的日志落 /tmp（内存卷需先有该目录，与 cron-abort 同装配）
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: root, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: registryFile }) });
  let cliStderr = '';
  cli.stderr.on('data', (chunk) => { cliStderr += chunk; });
  const started = await liteChildProcess.waitForClose(cli);
  assert.deepEqual(started, { code: 0, signal: null }, `atb serve 应启动成功并交由守护进程接管：${cliStderr}`);
  // 等健康接口就绪（expect.poll 轮询，不猜时序）
  await expect.poll(async () => {
    try { return (await f_request(port, 'GET', '/api/health')).status; } catch (error) { return `health: ${String(error)}`; }
  }, { timeout: 20_000, message: '等待看板健康接口就绪' }).toBe(200);
  return { root, port, q: `?project=${encodeURIComponent(root)}` };
}

// 私有：创建定时任务并手动触发一次运行，返回运行 id（公开 HTTP 接口入口）
async function f_triggerRun({ port, q }, name = '每天自动化测试') {
  const created = await f_request(port, 'POST', `/api/cron-tasks${q}`, { name, cron: '0 3 1 1 *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status} ${created.text}`);
  const triggered = await f_request(port, 'POST', `/api/cron-tasks/${created.json.task.id}/run${q}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  assert.equal(triggered.json?.ok, true, `手动触发应受理：${triggered.text}`);
  return triggered.json.runId;
}

// 私有：读夹具项目的运行记录（exclude 透传 → 真实磁盘账本）
function f_readRuns(root) {
  const ledgerFile = path.join(root, 'agent-team-board', 'runtime', 'cron', 'runs.json');
  if (!liteFs.existsSync(ledgerFile)) return [];
  return JSON.parse(liteFs.readFileSync(ledgerFile, 'utf8')).runs || [];
}

// lint 脚本：真实执行后写标记文件（独立的「确实跑过」事实），退出码 0
const f_LINT_OK_BODY = [
  "import { writeFileSync } from 'node:fs';",
  "writeFileSync(new URL('../lint-ran.txt', import.meta.url), 'lint ok');",
  "console.log('lint ok');",
].join('\n');
// lint 脚本：真实执行后向 stderr 打印含 error 的错误行并退出码 1（写标记证明 lint 进程真实跑过）
const f_LINT_FAIL_BODY = [
  "import { writeFileSync } from 'node:fs';",
  "writeFileSync(new URL('../lint-ran.txt', import.meta.url), 'lint ran');",
  "console.error('lint-check.mjs:12:3 error SPEC02RealLintFailure 行尾有多余分号');",
  'process.exit(1);',
].join('\n');
// 带分支的测试样例：模块加载即写标记文件（独立的「测试进程确实启动过」事实）；if 两支只走一支，
// 真实覆盖率报告的分支列必然是大于 0 的数
const f_SAMPLE_TEST_BODY = [
  "import { test } from 'node:test';",
  "import assert from 'node:assert/strict';",
  "import { writeFileSync } from 'node:fs';",
  "writeFileSync(new URL('../test-ran.txt', import.meta.url), 'test ran');",
  'function pick(flag) { if (flag) { return \'a\'; } return \'b\'; }',
  "test('分支样例', () => { assert.equal(pick(true), 'a'); });",
].join('\n');
const f_BOTH_SCRIPTS = { lint: 'node scripts/lint-check.mjs', 'test:coverage': 'node --test --experimental-test-coverage tests/sample.test.mjs' };

/**
 * 场景：项目有 lint 与 test:coverage 两个脚本，经真实 atb serve 服务的公开接口手动触发，真实执行
 * 两个脚本（不用替身：npm 按夹具 package.json 真实派发，脚本是真实磁盘上的真实脚本）。
 * 输入：真实临时夹具项目——lint 为真实 node 脚本（执行后写 lint-ran.txt 标记），test:coverage 为
 * node --test --experimental-test-coverage（测试样例执行后写 test-ran.txt 标记，分支两支走一支，
 * 覆盖率报告为真实 V8 输出）；POST 手动触发一次运行。
 * 预期：运行通过；lint-ran.txt 与 test-ran.txt 两个标记文件存在（两个进程都真实执行过）；运行记录
 * coverage.branch 是从真实输出「all files」行读到的、大于 0 的有限数值；lint 与测试段都记已执行。
 * 单号：REQ-20261209-001（SPEC-07）。
 * 当前红灯原因：定时任务仍执行单条 npm test，夹具没有 test 脚本，运行失败且 coverage 为空。 */
test('SC-2S-09 真实执行两个脚本读到大于 0 的分支覆盖率', async function testRealExecutionCollectsBranchCoverage(t) {
  const board = await f_startRealBoard(t, { scripts: f_BOTH_SCRIPTS, files: { 'scripts/lint-check.mjs': f_LINT_OK_BODY, 'tests/sample.test.mjs': f_SAMPLE_TEST_BODY } });
  // 基线：标记文件都不存在（两个脚本尚未执行）
  assert.equal(liteFs.existsSync(path.join(board.root, 'lint-ran.txt')), false, '操作前 lint 标记不应存在');
  assert.equal(liteFs.existsSync(path.join(board.root, 'test-ran.txt')), false, '操作前测试标记不应存在');
  // 输入：经公开接口真实触发
  const runId = await f_triggerRun(board);
  await expect.poll(() => f_readRuns(board.root).find((r) => r.id === runId)?.status ?? null, { timeout: 45_000, message: '等待运行落终态' }).toMatch(/^(ok|failed)$/);
  const run = f_readRuns(board.root).find((r) => r.id === runId);
  // 预期 1：两个脚本都真实执行过——各自的标记文件存在
  assert.equal(liteFs.existsSync(path.join(board.root, 'lint-ran.txt')), true, 'lint 进程应真实执行过（标记文件缺失）');
  assert.equal(liteFs.existsSync(path.join(board.root, 'test-ran.txt')), true, '测试进程应真实执行过（标记文件缺失）');
  // 预期 2：运行通过，lint 与测试段都记已执行
  assert.equal(run.status, 'ok', `运行应通过：${JSON.stringify({ status: run.status, summary: run.summary }).slice(0, 400)}`);
  assert.equal(run.lint?.ok, true, `lint 段应记通过：${JSON.stringify(run.lint)}`);
  assert.equal(run.test?.ran, true, `测试段应记已运行：${JSON.stringify(run.test)}`);
  // 预期 3：coverage.branch 是从真实输出「all files」行读到的、大于 0 的有限数值
  const branch = Number(run.coverage?.branch);
  assert.ok(Number.isFinite(branch), `运行记录应有分支覆盖率数值：${JSON.stringify(run.coverage)}`);
  assert.ok(branch > 0, `分支覆盖率应大于 0：${JSON.stringify(run.coverage)}`);
});

/**
 * 场景：真实执行的 lint 失败一次（lint 脚本向 stderr 打印含 error 的错误行并退出码 1），断言测试
 * 进程没有被启动。
 * 输入：真实临时夹具项目——lint 为真实失败脚本（执行后写 lint-ran.txt 标记再退出码 1），test:coverage
 * 为带标记文件的真实测试脚本（若被启动即留下 test-ran.txt）；POST 手动触发一次运行。
 * 预期：lint-ran.txt 存在（lint 进程真实执行过）、test-ran.txt 不存在（测试进程未被启动）；运行记
 * 失败，lint.ok=false、test.ran=false；摘要为「lint 失败，测试未运行」并带出真实输出里的错误摘要
 * （SPEC02RealLintFailure）；「全量测试」「失败重跑」两阶段未执行。
 * 单号：REQ-20261209-001（SPEC-02）。
 * 当前红灯原因：定时任务仍执行单条 npm test，夹具没有 test 脚本，npm 以「Missing script」失败，
 * 错误摘要与 lint 执行事实断言失败。 */
test('SC-2S-10 真实 lint 失败时测试未被启动', async function testRealLintFailureKeepsTestsUnstarted(t) {
  const board = await f_startRealBoard(t, { scripts: f_BOTH_SCRIPTS, files: { 'scripts/lint-check.mjs': f_LINT_FAIL_BODY, 'tests/sample.test.mjs': f_SAMPLE_TEST_BODY } });
  // 输入：经公开接口真实触发
  const runId = await f_triggerRun(board);
  await expect.poll(() => f_readRuns(board.root).find((r) => r.id === runId)?.status ?? null, { timeout: 45_000, message: '等待运行落终态' }).toMatch(/^(ok|failed|aborted)$/);
  const run = f_readRuns(board.root).find((r) => r.id === runId);
  // 预期 1：lint 进程真实执行过（标记存在），测试进程未被启动（标记不存在）
  assert.equal(liteFs.existsSync(path.join(board.root, 'lint-ran.txt')), true, 'lint 进程应真实执行过（标记文件缺失）');
  assert.equal(liteFs.existsSync(path.join(board.root, 'test-ran.txt')), false, '测试进程不应被启动（test-ran.txt 不应存在）');
  // 预期 2：运行失败，lint 失败、测试未运行
  assert.equal(run.status, 'failed', `运行应记失败：${JSON.stringify({ status: run.status, summary: run.summary }).slice(0, 400)}`);
  assert.equal(run.lint?.ok, false, `lint 段应记失败：${JSON.stringify(run.lint)}`);
  assert.equal(run.test?.ran, false, `测试段应记未运行：${JSON.stringify(run.test)}`);
  // 预期 3：摘要说明 lint 失败测试未运行，并带出真实输出里的错误摘要
  assert.match(run.summary, /lint 失败，测试未运行/, `摘要应说明 lint 失败测试未运行：${run.summary}`);
  assert.ok(String(run.summary).includes('SPEC02RealLintFailure'), `摘要应带出 lint 的错误摘要：${run.summary}`);
  // 预期 4：全量测试与失败重跑两阶段未执行
  assert.equal(run.stages?.test?.status, 'not-run', `lint 失败时全量测试应记未执行：${JSON.stringify(run.stages)}`);
  assert.equal(run.stages?.rerun?.status, 'not-run', `lint 失败时失败重跑应记未执行：${JSON.stringify(run.stages)}`);
});
