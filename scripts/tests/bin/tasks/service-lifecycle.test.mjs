import assert from 'node:assert/strict';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）；幂等，f_exercise 逐用例调用亦可
t_installNodeCommands();
t_installOsCommands();

const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));

async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

// 私有：通过公共信号入口观测服务是否仍在册，不访问进程门面的内部登记表。
function f_processExists(pid) {
  try { liteProcess.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

// 私有：准备完整 CLI 启动流程，返回启动结果与健康接口中的守护进程 PID。
async function f_openService(t) {
  const port = await f_freePort();
  // REQ-20261208-005：lite-browser 承载接口改名 t_open/t_close（无旧名别名）
  const { page } = await browser.t_open({ locale: 'zh-CN' });
  t.after(async () => {
    await browser.t_close();
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
  });
  liteFs.t_mock({ exclude: [f_REPO, f_LIB] });
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_ROOT] }));
  const child = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json', ATB_SHUTDOWN_FORCE_MS: '300' }) });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const result = await liteChildProcess.waitForClose(child);
  const health = await new Promise((resolve, reject) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}/api/health`, response => {
      let text = '';
      response.on('data', chunk => { text += chunk; });
      response.on('end', () => { try { resolve(JSON.parse(text)); } catch (error) { reject(error); } });
      response.on('error', reject);
    });
    request.on('error', reject);
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  return { page, port, pid: health.pid, cliPid: child.pid, result, stderr };
}

// 私有：尝试重新绑定原端口，成功后关闭探针并返回绑定到的端口。
async function f_rebindPort(port) {
  const probe = liteServer.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve); });
  const bound = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return bound;
}

/**
 * 场景：用户打开看板后，服务收到关停信号。
 * 输入：【文件】内存项目、日志目录和注册表；【界面】打开看板；【进程】向健康接口中的服务 PID 发送 SIGTERM。
 * 预期：CLI 启动成功后退出，独立服务正常关停，页面无法重连且原端口可重新绑定。
 * 单号：BUG-20260908-003、BUG-20261117-001。
 */
test('服务收到信号后正常关停', async function testNormalShutdown(t) {
  const f = await f_openService(t);
  assert.deepEqual(f.result, { code: 0, signal: null }, `启动 CLI 应正常退出：${f.stderr}`);
  assert.notEqual(f.pid, f.cliPid, '健康接口应返回独立服务的 PID，不能把启动 CLI 当服务');
  assert.equal(f_processExists(f.pid), true, `发送信号前服务进程应存活（健康 PID ${f.pid}，CLI PID ${f.cliPid}）`);
  await expect(f.page.locator('body'), '服务启动后页面应显示需求入口').toContainText('需求');

  assert.equal(liteProcess.kill(f.pid, 'SIGTERM'), true, 'SIGTERM 应送达服务进程');
  await expect.poll(() => f_processExists(f.pid), { timeout: 5000, message: '服务应处理信号并退出' }).toBe(false);
  await assert.rejects(f.page.goto(`http://127.0.0.1:${f.port}/`, { timeout: 3000 }), /ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET/, '正常关停后页面不得连接旧服务');
  assert.equal(await f_rebindPort(f.port), f.port, '正常关停后应释放原监听端口');
});

/**
 * 场景：用户打开看板后，服务关闭回调挂起并收到关停信号。
 * 输入：【文件】内存项目、日志目录和注册表；【服务】关闭回调闸门保持挂起；【进程】向服务 PID 发送 SIGTERM。
 * 预期：不释放闸门也能在兜底时限内退出，页面无法重连且原端口可重新绑定。
 * 单号：BUG-20260908-003、BUG-20261117-001。
 */
test('服务关闭回调挂起时仍在限时内退出', async function testHeldShutdown(t) {
  const f = await f_openService(t);
  assert.deepEqual(f.result, { code: 0, signal: null }, `启动 CLI 应正常退出：${f.stderr}`);
  assert.notEqual(f.pid, f.cliPid, '挂起场景也应向独立服务发送信号');
  assert.equal(f_processExists(f.pid), true, '挂起关闭回调前服务应存活');
  await expect(f.page.locator('body'), '挂起场景的初始页面应正常加载').toContainText('需求');
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  liteServer.t_inject({ operation: 'close', wait: gate.promise, once: true });

  const start = Date.now();
  assert.equal(liteProcess.kill(f.pid, 'SIGTERM'), true, '挂起场景的 SIGTERM 应送达服务进程');
  await expect.poll(() => f_processExists(f.pid), { timeout: 5000, message: '关闭回调挂起时兜底定时器仍应使服务退出' }).toBe(false);
  const elapsed = Date.now() - start;
  assert.ok(elapsed >= 250 && elapsed < 5000, `应等待约 300ms 兜底后在 5 秒内退出，实际 ${elapsed}ms`);
  await assert.rejects(f.page.goto(`http://127.0.0.1:${f.port}/`, { timeout: 3000 }), /ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET/, '兜底关停后页面不得连接旧服务');
  assert.equal(await f_rebindPort(f.port), f.port, '兜底关停后应释放原监听端口');
});
