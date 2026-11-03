// 皮下 TDD 冻结守卫黑盒夹具：真实 state-guard.mjs 进程 + 真实临时项目目录。
// 守卫是 hooks/hooks.json 配置的真实 PreToolUse 入口；冻结账本经生产
// createFrozenBaseline 播种（账本创建无独立产品入口，属装配播种面）。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFrozenBaseline } from '../../../lib/testing-freeze.mjs';

// 真实守卫进程：每次调用一个独立 node 进程，退出码 0=放行、2=拦截（stderr 含原因）
export const GUARD = fileURLToPath(new URL('../../../state-guard.mjs', import.meta.url));

export const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');

// 建一个隔离项目：macOS /var→/private/var 符号链接统一归一，账本路径与守卫向上查找口径一致
export function makeProject(prefix, { board = true, frozen = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  fs.mkdirSync(path.join(root, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tests/a.mjs'), 'export const value=1;');
  fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{"test":"node tests/a.mjs"}}');
  if (board) {
    fs.mkdirSync(path.join(root, 'agent-team-board/data'), { recursive: true });
    fs.mkdirSync(path.join(root, 'agent-team-board/runtime/status'), { recursive: true });
    if (frozen) fs.mkdirSync(path.join(root, 'agent-team-board/runtime/testing/frozen'), { recursive: true });
  }
  return root;
}

export const ledgerDir = (root) => path.join(root, 'agent-team-board/runtime/testing/frozen');

// 播种冻结账本：record 为生产 createFrozenBaseline 产物（可再扩展 toolFiles/authorizedCommands），
// 逐份写入账本目录（文件名即账本名，同名覆盖）
export function seedLedger(root, records) {
  const dir = ledgerDir(root);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, record] of Object.entries(records)) {
    fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(record));
  }
}

// 播种命令授权账本：基础冻结记录 + 工具（解释器必须为以 /node 结尾的绝对路径）与授权命令
export function seedCommandLedger(root, { name = 'baseline', itemId = 'REQ-20261007-001', files, tool, toolContent, commands }) {
  const record = {
    ...createFrozenBaseline(root, itemId, files),
    toolFiles: { [tool]: digest(toolContent) },
    authorizedCommands: commands.map((entry) => ({ command: entry.command, files: entry.files })),
  };
  seedLedger(root, { [name]: record });
  return record;
}

// 调真实守卫进程：input 为宿主 tool_input（command/cmd/file_path/path/patch 均可），返回 {status, stderr}
export function guard(mode, cwd, input) {
  const result = spawnSync(process.execPath, [GUARD, mode], {
    encoding: 'utf8',
    input: JSON.stringify({ cwd, tool_input: input }),
    timeout: 20_000,
  });
  assert.ok(result.status === 0 || result.status === 2, `守卫进程异常退出 status=${result.status}：${result.stderr}`);
  return { status: result.status, stderr: result.stderr };
}

// 拦截断言：退出 2 且 stderr 含期望片段（守卫统一前缀「已拦截：」；lib 抛错前缀「测试冻结账本无法核验：」）
export function deny(mode, cwd, input, pattern = /冻结/, label = '') {
  const result = guard(mode, cwd, input);
  assert.equal(result.status, 2, `${label} 应拦截：exit=${result.status} stderr=${result.stderr}`);
  assert.match(result.stderr, pattern, label);
}

// 放行断言：退出 0
export function allow(mode, cwd, input, label = '') {
  const result = guard(mode, cwd, input);
  assert.equal(result.status, 0, `${label} 应放行：stderr=${result.stderr}`);
}

export function cleanup(root) {
  fs.rmSync(root, { recursive: true, force: true });
}
