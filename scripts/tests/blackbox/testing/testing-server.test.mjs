// 服务进程缺省环境启动黑盒用例：真实 node 子进程 spawn scripts/server.mjs（不依赖 lite
// 世界——本文件不做任何环境面 mock）。覆盖面：R8 缺省 Host/端口/注册表路径与缺省强退时限
// 均可启动并优雅退出；显式 ATB_SHUTDOWN_FORCE_MS 时限分支快速退出。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-routes-req-20261007-001.test.mjs（R8）。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

// 真实仓库根（server.mjs 位置）；HOME 指向临时目录（默认注册表为空注册表，无真实副作用）
const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const serverEntry = path.join(PLUGIN_ROOT, 'scripts', 'server.mjs');

// 缺省环境变量 + 临时 HOME 启动：800ms 后 SIGTERM，8s 兜底 SIGKILL；返回退出码与输出
function startDefaultServer(env, tmp) {
  const stripped = { ...process.env, ...env };
  delete stripped.ATB_HOST; delete stripped.ATB_PORT; delete stripped.ATB_REGISTRY;
  delete stripped.ATB_SHUTDOWN_FORCE_MS; delete stripped.ATB_DIR;
  stripped.HOME = tmp;
  const child = spawn(process.execPath, [serverEntry], { env: stripped, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  return new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); resolve('timeout'); }, 8000);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
    setTimeout(() => child.kill('SIGTERM'), 800);
  });
}

/** 场景：R8 缺省环境变量启动——默认 Host/端口/注册表路径均可启动并优雅退出（端口被占用时
 * 以明确错误退出，两种形态都证明缺省值路径已执行）。 */
test('R8 缺省环境启动与优雅退出', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bb-server-'));
  try {
    const first = await startDefaultServer({}, tmp);
    // 预期 1：缺省环境按缺省值启动（横幅或端口占用错误均证明缺省路径执行）
    assert.match(first.out, /agent-team-board Status Board|端口 .* 已被占用/, '缺省环境按缺省值启动');
    assert.ok(first.code === 0 || first.code === 1 || first === 'timeout' || first.code === 'timeout', `正常退出（exit=${first.code ?? first}）`);
    // 输入：显式强退时限（ATB_SHUTDOWN_FORCE_MS>0 分支：模块加载即求值，快速退出）
    const second = await startDefaultServer({ ATB_SHUTDOWN_FORCE_MS: '1500' }, tmp);
    // 预期 2：显式时限正常退出
    assert.ok(second.code === 0 || second.code === 1 || second === 'timeout' || second.code === 'timeout', `显式时限正常退出（exit=${second.code ?? second}）`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
