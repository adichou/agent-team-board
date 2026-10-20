import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { analyzeChangedCoverage } from '../lib/testing-coverage.mjs';
import { createFrozenBaseline } from '../lib/testing-freeze.mjs';
import { hookTestingWriteReason } from '../lib/testing-hook.mjs';

// 场景：缺函数计数、AST 空槽、未知工具及宿主缺输入均明确核验。
// 输入：官方源码映射和隔离冻结账本，故障注入仅改变环境/工具结果。
// 预期：损坏计数与不可判定写通道拒绝，不改业务函数的返回值。
// 单号：REQ-20261007-001。
const source = 'export function hole(){return [,,];}';
const tool = createInstrumenter({ esModules: true });
tool.instrumentSync(source, '/p/hole.mjs');
const coverage = tool.lastFileCoverage();
assert.equal(analyzeChangedCoverage({ sources: { '/p/hole.mjs': source }, baseline: {}, coverage: {} }).changed.complete, false);
coverage.f = {};
assert.throws(() => analyzeChangedCoverage({ sources: { '/p/hole.mjs': source }, baseline: {}, coverage: { '/p/hole.mjs': coverage } }), /函数覆盖/);
assert.equal(hookTestingWriteReason({}, 'file'), null);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-testing-boundary-'));
const dir = path.join(root, 'agent-team-board/runtime/testing/frozen');
try {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(root, 'test.mjs'), 'export const value=1;');
  fs.writeFileSync(path.join(dir, 'record.json'), JSON.stringify(createFrozenBaseline(root, 'REQ-20261007-001', ['test.mjs'])));
  assert.match(hookTestingWriteReason({ cwd: root }, 'file'), /判定/);
  assert.match(hookTestingWriteReason({ cwd: root, tool_input: {} }, 'other'), /判定/);
  assert.match(hookTestingWriteReason({ cwd: root, tool_input: { cmd: 'echo x > test.mjs' } }, 'bash'), /判定/);
  assert.match(hookTestingWriteReason({ cwd: root, tool_input: {} }, 'bash'), /判定/);
  console.log('✓ COV-09、LOCK-03：损坏映射、AST 空槽、未知工具及缺输入');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
