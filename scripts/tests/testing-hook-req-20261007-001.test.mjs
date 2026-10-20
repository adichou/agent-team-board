import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createFrozenBaseline } from '../lib/testing-freeze.mjs';
import { hookTestingWriteReason } from '../lib/testing-hook.mjs';

// 场景：真实守卫脚本接收宿主 Edit/Write/patch/exec 载荷，保护判定先于分支豁免。
// 输入：隔离工作区中的冻结账本；没有写入任何条目 status 文件。
// 预期：冻结目标写前退出 2；新测试、只读访问保持可用；损坏账本保守拒绝。
// 单号：REQ-20261007-001；本测试是适配器测试，不冒充实际宿主安装自检。
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-hook-freeze-'));
const guard = fileURLToPath(new URL('../state-guard.mjs', import.meta.url));
const ledger = path.join(root, 'agent-team-board/runtime/testing/frozen');
fs.mkdirSync(path.join(root, 'tests'));
fs.mkdirSync(ledger, { recursive: true });
fs.writeFileSync(path.join(root, 'tests/a.mjs'), 'export const value=1;');
const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
fs.writeFileSync(path.join(ledger, 'baseline.json'), JSON.stringify(record));
const call = (mode, input) => spawnSync(process.execPath, [guard, mode], { encoding: 'utf8', input: JSON.stringify({ cwd: root, tool_input: input }) });
try {
  for (const input of [{ file_path: 'tests/a.mjs' }, { path: 'tests/a.mjs' }, { command: '*** Begin Patch\n*** Update File: tests/a.mjs\n@@\n+x\n*** End Patch' }]) {
    const result = call('file', input);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /冻结/);
  }
  assert.equal(call('file', { command: '*** Begin Patch\n*** Add File: tests/new.mjs\n+x\n*** End Patch' }).status, 0);
  assert.equal(call('file', { command: '*** Begin Patch\n*** Update File: tests/new.mjs\n*** Move to: tests/a.mjs\n*** End Patch' }).status, 2);
  assert.equal(call('bash', { cmd: 'echo x > tests/a.mjs' }).status, 2);
  assert.equal(call('bash', { command: 'cat tests/a.mjs' }).status, 0);
  assert.equal(call('bash', { command: 'cat tests/a.mjs > tests/a.mjs' }).status, 2);
  assert.equal(call('file', {}).status, 2);
  assert.equal(hookTestingWriteReason({ cwd: root, input: { patch: '*** Add File: tests/new.mjs' } }, 'patch'), null);
  assert.match(hookTestingWriteReason({ cwd: root, input: { input: '*** Delete File: tests/a.mjs' } }, 'patch'), /冻结/);
  fs.mkdirSync(path.join(root, 'nested'));
  assert.match(hookTestingWriteReason({ cwd: path.join(root, 'nested'), tool_input: { file_path: path.join(root, 'tests/a.mjs') } }, 'file'), /冻结/);
  fs.writeFileSync(path.join(ledger, 'baseline.json'), '{invalid');
  assert.equal(call('file', { path: 'tests/new.mjs' }).status, 2);
  fs.unlinkSync(path.join(ledger, 'baseline.json'));
  assert.equal(call('file', {}).status, 0);
  fs.rmSync(ledger, { recursive: true });
  assert.equal(call('file', {}).status, 0);
  fs.rmSync(path.join(root, 'agent-team-board'), { recursive: true });
  assert.equal(call('file', {}).status, 0);
  console.log('✓ LOCK-01～03、07～09：适配器写前拦截、路径归一、只读及账本错误');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
