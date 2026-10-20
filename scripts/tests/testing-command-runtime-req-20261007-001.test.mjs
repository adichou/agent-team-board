import 'litenvi-node/network-guard.cjs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

// 直接运行与 npm test 均启动带 VM 支持的独立测试进程，不改聚合入口。
if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { encoding: 'utf8', timeout: 30000 });
  process.stdout.write(child.stdout || '');
  process.stderr.write(child.stderr || '');
  process.exit(child.status ?? 1);
}

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';

// 场景：Node 解释器及项目外工具依赖改变，冻结命令不得继续执行。
// 输入：独立内存服务中的绝对运行时路径、可信工具哈希及漂移后的工具内容。
// 预期：完整命令之外还核验实际运行时；裸 node 和未绑定解释器不产生执行能力。
// 单号：REQ-20261007-001。
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
const command = '/mock/node /p/scripts/verify.mjs';
const record = () => ({ schema: 1, projectRoot: '/p', itemId: 'REQ-20261007-001',
  files: { 'scripts/verify.mjs': digest('export const value=1;') }, toolFiles: { '/mock/node': digest('runtime-v1') },
  authorizedCommands: [{ command, files: ['scripts/verify.mjs'] }] });
async function world(runtime) {
  return buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
    env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
    initialData(fs) {
      fs.mkdirSync('/p/scripts', { recursive: true }); fs.writeFileSync('/p/scripts/verify.mjs', 'export const value=1;');
      fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}');
      if (runtime !== null) fs.writeFileSync('/mock/node', runtime);
    }, sideEntries: ['command', 'freeze'].map(name => ({ key: name, file: fileURLToPath(new URL('../lib/testing-' + name + '.mjs', import.meta.url)) })) });
}
const changed = await world('runtime-v2');
try {
  assert.throws(() => changed.exports.command.isFrozenCommandAuthorized('/p', record(), command), /工具.*变化|运行时.*变化/);
} finally { await changed.dispose(); }
const stable = await world('runtime-v1');
try {
  const allowed = stable.exports.command.isFrozenCommandAuthorized;
  assert.equal(allowed('/p', record(), command), true);
  assert.equal(allowed('/p', { ...record(), toolFiles: undefined }, command), false);
  assert.equal(allowed('/p', { ...record(), toolFiles: {} }, command), false);
  const malformed = record(); malformed.toolFiles['relative/tool'] = digest('runtime-v1');
  assert.throws(() => allowed('/p', malformed, command), /工具路径.*绝对路径/, '相对工具路径不能依赖当前目录解释');
  for (const unsafe of ['node /p/scripts/verify.mjs', '/untrusted/node /p/scripts/verify.mjs']) {
    const value = record(); value.authorizedCommands[0].command = unsafe;
    assert.equal(allowed('/p', value, unsafe), false);
  }
  assert.match(stable.exports.freeze.frozenWriteReason('/p', record(), ['/mock/node']), /冻结|工具/, '项目外运行时也禁止直接修改');
  assert.match(stable.exports.freeze.frozenWriteReason('/p', record(), ['/mock']), /冻结|工具/, '工具父目录删除同样拒绝');
} finally { await stable.dispose(); }
const missing = await world(null);
try { assert.throws(() => missing.exports.command.isFrozenCommandAuthorized('/p', record(), command), /工具.*缺失|运行时.*缺失/); }
finally { await missing.dispose(); }
console.log('✓ LOCK-05-RUNTIME：工具内容、解释器路径与项目外写保护');
