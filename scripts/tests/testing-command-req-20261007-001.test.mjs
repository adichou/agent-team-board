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

// 场景：冻结期间系统登记的命令可执行，任意 Shell、弱化参数和执行器漂移拒绝。
// 输入：独立模拟服务器、可信初态的冻结账本、完整命令和工具内容哈希。
// 预期：只有所有生效基线均授权、执行器及依赖实际内容未变才放行。
// 单号：REQ-20261007-001；此为守卫合同，不冒充实际宿主或受控执行器已经接入。
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
const command = '/mock/node scripts/verify.mjs REQ-20261007-001';
const record = () => ({ schema: 1, projectRoot: '/p', itemId: 'REQ-20261007-001',
  files: { 'tests/locked.test.mjs': digest('export const test=1;'), 'scripts/verify.mjs': digest('export const verify=1;') },
  toolFiles: { '/mock/node': digest('runtime-v1') },
  authorizedCommands: [{ command, files: ['scripts/verify.mjs', 'tests/locked.test.mjs'] }] });
async function fixture(records, verifySource = 'export const verify=1;') {
  return buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
    env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
    initialData(fs) {
      fs.mkdirSync('/p/agent-team-board/runtime/testing/frozen', { recursive: true });
      fs.mkdirSync('/p/tests', { recursive: true }); fs.mkdirSync('/p/scripts', { recursive: true });
      fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}');
      fs.writeFileSync('/mock/node', 'runtime-v1');
      fs.writeFileSync('/p/tests/locked.test.mjs', 'export const test=1;'); fs.writeFileSync('/p/scripts/verify.mjs', verifySource);
      records.forEach((value, index) => fs.writeFileSync('/p/agent-team-board/runtime/testing/frozen/' + index + '.json', JSON.stringify(value)));
    }, sideEntries: ['command', 'hook'].map(name => ({ key: name, file: fileURLToPath(new URL('../lib/testing-' + name + '.mjs', import.meta.url)) })) });
}
const world = await fixture([record()]);
try {
  const { isFrozenCommandAuthorized: allowed } = world.exports.command;
  const { hookTestingWriteReason: reason } = world.exports.hook;
  assert.equal(world.http.isListening(), true);
  assert.equal(allowed('/p', record(), command), true);
  assert.equal(reason({ cwd: '/p', input: { cmd: command } }, 'bash'), null, '受控命令保持可执行');
  for (const unsafe of [command + '; echo x', command + ' > tests/locked.test.mjs', command + '\nnode -e "1"', command + ' | cat', 'node $HOME/x.mjs', 'node `pwd`/x.mjs', command + ' --skip', 5]) {
    assert.equal(allowed('/p', record(), unsafe), false, '不可通过变更命令弱化冻结');
  }
  assert.equal(allowed('/p', { ...record(), authorizedCommands: undefined }, command), false, '旧基线默认无执行能力');
  assert.throws(() => allowed('/p', { ...record(), authorizedCommands: {} }, command), /命令清单/);
  assert.throws(() => allowed('/p', { ...record(), authorizedCommands: [{ command, files: [] }] }, command), /内容绑定/);
  assert.throws(() => allowed('/p', { ...record(), authorizedCommands: [{ command, files: ['scripts/not-frozen.mjs'] }] }, command), /未纳入冻结/);
  assert.match(reason({ cwd: '/p', input: { cmd: command + ' --skip' } }, 'bash'), /判定/);
} finally { await world.dispose(); }
for (const records of [[record(), { ...record(), authorizedCommands: undefined }], [record(), { ...record(), authorizedCommands: [] }]]) {
  const mixed = await fixture(records);
  try { assert.match(mixed.exports.hook.hookTestingWriteReason({ cwd: '/p', input: { command } }, 'bash'), /判定/, '不能只满足一份基线就放行'); }
  finally { await mixed.dispose(); }
}
const drifted = await fixture([record()], 'export const verify=2;');
try {
  assert.throws(() => drifted.exports.command.isFrozenCommandAuthorized('/p', record(), command), /变化/);
  assert.throws(() => drifted.exports.hook.hookTestingWriteReason({ cwd: '/p', input: { command } }, 'bash'), /变化/);
} finally { await drifted.dispose(); }
console.log('✓ LOCK-05～09：内容绑定命令、所有基线一致授权、参数弱化与执行器漂移拒绝');
