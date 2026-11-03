// 皮下 TDD 冻结守卫适配器黑盒用例：真实 state-guard.mjs 守卫进程接收宿主
// Edit/Write/apply_patch/Bash 载荷（hooks.json 三类 matcher 的实际调用形态）。
// 覆盖面：LOCK-01～03、07～09 三模式写前拦截与路径归一、LOCK-SCOPE 无看板项目不接管、
// LOCK-COMPAT 存量未配置冻结项目保持原守卫流程、账本损坏保守拒绝与逐级放行。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-hook-req-20261007-001.test.mjs、
// testing-project-boundary-req-20261007-001.test.mjs、testing-unconfigured-req-20261007-001.test.mjs。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createFrozenBaseline } from '../../../lib/testing-freeze.mjs';
import { makeProject, seedLedger, deny, allow, cleanup } from './guard-util.mjs';

/** 场景：Edit/Write 与 apply_patch 载荷写前拦截——冻结测试文件、账本与证据路径统一退出 2。 */
test('LOCK-01～03 守卫三模式写前拦截', () => {
  const root = makeProject('atb-bb-hook-');
  try {
    seedLedger(root, { baseline: createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']) });
    // 预期 1：file 模式两种宿主键（file_path / path）均拦截
    deny('file', root, { file_path: 'tests/a.mjs' }, /冻结/, 'file_path 键拦截');
    deny('file', root, { path: 'tests/a.mjs' }, /冻结/, 'path 键拦截');
    // 预期 2：apply_patch 以 command 键进 file 模式——Update 拦截、Add 新文件放行、Add 后 Move 到冻结目标拦截
    const patch = (body) => `*** Begin Patch\n${body}\n*** End Patch`;
    deny('file', root, { command: patch('*** Update File: tests/a.mjs\n@@\n+x') }, /冻结/, 'patch Update 拦截');
    allow('file', root, { command: patch('*** Add File: tests/new.mjs\n+x') }, 'patch Add 新文件放行');
    deny('file', root, { command: patch('*** Update File: tests/new.mjs\n*** Move to: tests/a.mjs') }, /冻结/, 'patch Move 到冻结目标拦截');
    // 预期 3：bash 重定向写与自写均拦截；patch 模式 Add 放行、Delete 冻结目标拦截
    deny('bash', root, { cmd: 'echo x > tests/a.mjs' }, /判定|冻结/, 'bash 重定向拦截');
    allow('bash', root, { command: 'cat tests/a.mjs' }, 'bash 只读放行');
    deny('bash', root, { command: 'cat tests/a.mjs > tests/a.mjs' }, /判定|冻结/, 'bash 自写拦截');
    deny('file', root, {}, /判定/, '空载荷保守拒绝');
    allow('patch', root, { patch: '*** Add File: tests/new.mjs' }, 'patch 模式 Add 放行');
    deny('patch', root, { input: '*** Delete File: tests/a.mjs' }, /冻结/, 'patch 模式 Delete 拦截');
  } finally { cleanup(root); }
});

/** 场景：LOCK-07 路径归一——嵌套 cwd 下的绝对路径写目标仍归一到冻结判定，别名不可逃逸。 */
test('LOCK-07 嵌套工作目录绝对路径归一拦截', () => {
  const root = makeProject('atb-bb-hook-');
  try {
    seedLedger(root, { baseline: createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']) });
    fs.mkdirSync(path.join(root, 'nested'));
    // 预期：cwd 在项目子目录时，绝对路径写目标向上归一到项目冻结账本并拦截
    deny('file', path.join(root, 'nested'), { file_path: path.join(root, 'tests/a.mjs') }, /冻结/, '嵌套 cwd 绝对路径拦截');
  } finally { cleanup(root); }
});

/** 场景：LOCK-08/09 账本损坏保守拒绝，账本/目录/看板逐级缺失恢复放行。 */
test('LOCK-08～09 账本损坏保守拒绝与逐级缺失放行', () => {
  const root = makeProject('atb-bb-hook-');
  try {
    seedLedger(root, { baseline: createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']) });
    const ledger = path.join(root, 'agent-team-board/runtime/testing/frozen');
    // 输入：账本记录写成非法 JSON；对未冻结新文件的写入也须保守拒绝
    fs.writeFileSync(path.join(ledger, 'baseline.json'), '{invalid');
    deny('file', root, { path: 'tests/new.mjs' }, /无法核验/, '损坏账本保守拒绝');
    // 预期：删除记录、目录、板目录逐级恢复放行
    fs.unlinkSync(path.join(ledger, 'baseline.json'));
    allow('file', root, {}, '空账本放行');
    fs.rmSync(ledger, { recursive: true });
    allow('file', root, {}, '缺冻结目录放行');
    fs.rmSync(path.join(root, 'agent-team-board'), { recursive: true });
    allow('file', root, {}, '缺板目录放行');
  } finally { cleanup(root); }
});

/** 场景：LOCK-SCOPE 项目及祖先均无看板时守卫不接管，未知通道同样放行。 */
test('LOCK-SCOPE 无看板项目不接管', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bb-noboard-')));
  try {
    // 预期：无板目录向上查找终止后，file 与未知模式均不使用任何其他项目的冻结账本
    allow('file', root, { file_path: 'src/new.mjs' }, '无板项目放行');
    allow('unknown', root, { file_path: 'src/new.mjs' }, '无板未知通道放行');
  } finally { cleanup(root); }
});

/** 场景：LOCK-COMPAT 存量已初始化项目没有冻结账本——冻结新增能力不额外阻止普通写入。 */
test('LOCK-COMPAT 存量未配置项目保持原守卫流程', () => {
  const root = makeProject('atb-bb-hook-', { frozen: false });
  try {
    // 预期：有板（data/runtime 骨架）但无 frozen 目录时普通源码写入放行
    allow('file', root, { path: 'src/new.mjs' }, '存量未配置项目放行');
  } finally { cleanup(root); }
});
