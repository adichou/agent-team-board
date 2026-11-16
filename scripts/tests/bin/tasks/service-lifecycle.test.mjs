import assert from 'node:assert/strict';
import { test } from 'node:test';
import net from 'node:net';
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
const f_SOURCE = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));

async function f_freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

/**
 * 场景：用户打开看板后，服务收到关停信号。
 * 输入：【文件】内存项目和注册表；【界面】打开看板；【进程】向内存服务发送 SIGTERM。
 * 预期：服务正常退出，页面不能再连接原端口。
 * 单号：BUG-20260908-003、REQ-20261031-004。
 */
test('服务收到信号后正常关停', async () => {
  // 输入：【文件】内存项目和注册表；【界面】打开看板；【进程】向内存服务发送 SIGTERM。
  const closed = await f_exercise(false);
  assert.equal(closed, true, '内存服务应完成关停并释放端口');
});

/**
 * 场景：用户打开看板后，服务关闭回调挂起并收到关停信号。
 * 输入：【文件】内存项目和注册表；【界面】打开看板；【服务】注入关闭回调闸门；【进程】发送 SIGTERM。
 * 预期：闸门不释放时服务仍在兜底时限内退出，页面不能再连接原端口。
 * 单号：BUG-20260908-003、REQ-20261031-004。
 */
test('服务关闭回调挂起时仍在限时内退出', async () => {
  // 输入：【文件】内存项目和注册表；【界面】打开看板；【服务】注入关闭回调闸门；【进程】发送 SIGTERM。
  const closedHeld = await f_exercise(true);
  assert.equal(closedHeld, true, '挂起回调下服务应在兜底时限内关停');
});

async function f_exercise(held) {
  const port = await f_freePort();
  const { page } = await browser.open({ locale: 'zh-CN' });
  liteFs.t_mock({ exclude: [f_REPO, f_LIB] });
  liteHttp.t_mock();
  liteServer.t_mock();
  liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  let child, release;
  try {
    liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
    liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_ROOT] }));
    child = liteChildProcess.spawn('node', [f_SOURCE, 'serve'], { cwd: f_ROOT, env: { ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json', ATB_SHUTDOWN_FORCE_MS: '300' } });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    await expect.poll(() => liteServer.t_port(), { timeout: 10000, message: '内存服务应完成监听' }).toBe(port);
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page.locator('body')).toContainText('需求');
    if (held === true) {
      const wait = new Promise(resolve => { release = resolve; });
      liteServer.t_inject({ operation: 'close', wait, once: true });
    }
    const ended = liteChildProcess.waitForClose(child);
    const start = Date.now();
    assert.equal(child.kill('SIGTERM'), true, '应向内存进程发送关停信号');
    let timer;
    const result = await Promise.race([
      ended,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('服务关停超时')), 5000); }),
    ]).finally(() => clearTimeout(timer));
    assert.deepEqual(result, { code: 0, signal: null }, `关停应由服务处理并正常退出：${stderr}`);
    if (held) assert.ok(Date.now() - start >= 250 && Date.now() - start < 5000, '挂起时应等待兜底定时器后退出');
    await assert.rejects(page.goto(`http://127.0.0.1:${port}/`, { timeout: 3000 }), /ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET/, '关停后页面不得连接旧服务');
    const probe = net.createServer();
    await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve); });
    await new Promise(resolve => probe.close(resolve));
    return true;
  } finally {
    release?.();
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await browser.close();
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
  }
}
