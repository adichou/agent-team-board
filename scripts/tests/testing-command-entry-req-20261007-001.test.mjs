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

// 场景：命令账本必须绑定实际执行入口，不能借用无关冻结文件授权任意命令。
// 输入：可信初态中登记的普通 Shell、错误入口及切换工作目录后的相同字面命令。
// 预期：非 Node 入口、未冻结脚本和工作目录错绑拒绝；带空格的已冻结入口可执行。
// 单号：REQ-20261007-001。
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
const files = { 'scripts/verify.mjs': digest('export const value=1;'), 'scripts/space name.mjs': digest('export const value=1;') };
const record = command => ({ schema: 1, projectRoot: '/p', itemId: 'REQ-20261007-001', files, toolFiles: { '/mock/node': digest('runtime-v1') }, authorizedCommands: [{ command, files: Object.keys(files) }] });
const environment = await buildMockEnvironment({ srcRoot: fileURLToPath(new URL('../server.mjs', import.meta.url)), projectRoot: '/p',
  env: { ATB_HOST: '127.0.0.1', ATB_PORT: '8888', ATB_REGISTRY: '/mock/registry.json' },
  initialData(fs) {
    fs.mkdirSync('/p/scripts', { recursive: true }); fs.mkdirSync('/p/nested', { recursive: true });
    fs.writeFileSync('/p/scripts/verify.mjs', 'export const value=1;'); fs.writeFileSync('/p/scripts/space name.mjs', 'export const value=1;');
    fs.writeFileSync('/mock/registry.json', '{"projects":["/p"]}');
    fs.writeFileSync('/mock/node', 'runtime-v1');
  }, sideEntries: [{ key: 'command', file: fileURLToPath(new URL('../lib/testing-command.mjs', import.meta.url)) }] });
try {
  const allowed = environment.exports.command.isFrozenCommandAuthorized;
  for (const command of ['touch tests/locked.test.mjs', 'node scripts/unrelated.mjs', 'node -e "1"', 'node scripts/verify.mjs\\ extra', 'node "scripts/verify.mjs', 'python scripts/verify.mjs', '/bin/bash scripts/verify.mjs']) {
    assert.equal(allowed('/p', record(command), command), false, '登记命令仍须绑定实际 Node 执行入口：' + command);
  }
  const command = '/mock/node scripts/verify.mjs REQ-20261007-001';
  assert.equal(allowed('/p', record(command), command, '/p/nested'), false, '工作目录变化不能执行其他脚本');
  for (const command of ['/mock/node "scripts/space name.mjs"', "/mock/node 'scripts/space name.mjs'", '/mock/node /p/scripts/verify.mjs']) {
    assert.equal(allowed('/p', record(command), command), true, '安全引用的实际冻结入口保留');
  }
  console.log('✓ LOCK-05-ENTRY：命令实际入口及工作目录绑定');
} finally { await environment.dispose(); }
