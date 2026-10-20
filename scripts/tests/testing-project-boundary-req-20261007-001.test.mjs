import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hookTestingWriteReason } from '../lib/testing-hook.mjs';

// 场景：项目及祖先均没有看板；输入：独立目录内的未知写通道。
// 预期：本守卫不接管非看板项目，不使用其他项目的冻结账本。
// 单号：REQ-20261007-001。
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-no-testing-board-'));
try {
  assert.equal(hookTestingWriteReason({ cwd: root }, 'unknown'), null);
  console.log('✓ LOCK-SCOPE：无看板项目不接管');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
