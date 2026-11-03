// 皮下 TDD 冻结账本写保护黑盒用例：真实 state-guard.mjs 守卫进程（hooks.json 配置的
// PreToolUse 入口）+ 真实临时项目目录 + 生产 createFrozenBaseline 播种账本。
// 覆盖面：LOCK-01 写前拒绝（冻结文件/账本/证据路径）、LOCK-02 symlink 与父目录、
// LOCK-03 动态写目标未知判「判定」、LOCK-04 新测试允许与登记后拒绝、LOCK-09 收口侧
// 内容变化与跨项目拒绝（无守卫可观测面，随播种合同保留直测）。
// 退役口径（REQ-20261031-004 同批）：来源 testing-boundaries 的 COV 部分
//（analyzeChangedCoverage / istanbul 损坏计数）随纯 Core 合同退役，本文件不再覆盖。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-freeze-req-20261007-001.test.mjs、
// scripts/tests/testing-boundaries-req-20261007-001.test.mjs（LOCK 部分）。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createFrozenBaseline, assertFrozenBaseline } from '../../../lib/testing-freeze.mjs';
import { makeProject, seedLedger, guard, deny, allow, cleanup } from './guard-util.mjs';

/** 场景：LOCK-01 冻结文件、冻结账本与执行证据的写前拒绝——守卫在冻结判定时统一退出 2。 */
test('LOCK-01 文件修改及证据直写在写前拒绝', () => {
  const root = makeProject('atb-bb-freeze-');
  try {
    // 输入：生产 createFrozenBaseline 冻结 tests/a.mjs 与 package.json
    const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs', 'package.json']);
    seedLedger(root, { baseline: record });
    // 预期 1：冻结测试文件与 package.json（执行配置）写前拒绝
    deny('file', root, { file_path: 'tests/a.mjs' }, /冻结/, '冻结测试文件拒绝');
    deny('file', root, { path: 'package.json' }, /冻结/, '冻结执行配置拒绝');
    // 预期 2：冻结账本本体直写拒绝（账本专属文案）
    deny('file', root, { file_path: 'agent-team-board/runtime/testing/frozen/x.json' }, /账本/, '账本直写拒绝');
    // 预期 3：条目执行证据目录直写拒绝（受控执行器专属）
    deny('file', root, { file_path: 'agent-team-board/data/requirements/REQ-20261007-001/coverage/html/index.html' }, /证据/, '证据直写拒绝');
  } finally { cleanup(root); }
});

/** 场景：LOCK-02 删除、改名、父目录与 symlink 别名目标均在写前拒绝，路径归一不可逃逸。 */
test('LOCK-02 删除、改名、父目录及 symlink 目标均受保护', () => {
  const root = makeProject('atb-bb-freeze-');
  try {
    const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
    seedLedger(root, { baseline: record });
    fs.symlinkSync(path.join(root, 'tests'), path.join(root, 'alias'));
    // 预期 1：symlink 别名指向冻结文件、目录本身与项目根写前拒绝
    deny('file', root, { file_path: 'alias/a.mjs' }, /冻结/, 'symlink 别名拒绝');
    deny('file', root, { file_path: 'tests' }, /冻结/, '冻结目录本体拒绝');
    deny('file', root, { file_path: root }, /冻结/, '项目根拒绝');
    // 预期 2：文件删除后收口复核拒绝（收口侧无守卫面，随播种合同直测）
    fs.unlinkSync(path.join(root, 'tests/a.mjs'));
    assert.throws(() => assertFrozenBaseline(root, record), /缺失|变化/, '删除后收口复核拒绝');
  } finally { cleanup(root); }
});

/** 场景：LOCK-03 动态写目标未知时守卫保守拒绝（判「判定」），账本播种参数非法直接拒绝。 */
test('LOCK-03 动态写目标未知须拒绝', () => {
  const root = makeProject('atb-bb-freeze-');
  try {
    const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
    seedLedger(root, { baseline: record });
    // 预期 1：无写目标载荷（空 tool_input）与动态重定向命令均保守拒绝
    deny('file', root, {}, /判定/, '无写目标保守拒绝');
    deny('bash', root, { cmd: 'echo x > tests/other.mjs' }, /判定/, '动态重定向保守拒绝');
    // 预期 2：播种合同——编号非法、清单为空、越出项目范围在账本创建时拒绝
    assert.throws(() => createFrozenBaseline(root, 'BAD', ['tests/a.mjs']), /编号/, '编号非法拒绝');
    assert.throws(() => createFrozenBaseline(root, 'REQ-20261007-001', []), /清单/, '空清单拒绝');
    assert.throws(() => createFrozenBaseline(root, 'REQ-20261007-001', ['../else']), /范围/, '越出项目拒绝');
  } finally { cleanup(root); }
});

/** 场景：LOCK-04 新测试文件与其他源码保持可写，登记入账后即冻结；其他条目证据同受保护。 */
test('LOCK-04 允许新测试，登记后不能改；其他条目证据也受保护', () => {
  const root = makeProject('atb-bb-freeze-');
  try {
    const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
    seedLedger(root, { baseline: record });
    // 预期 1：未登记的新测试与新源码可写
    allow('file', root, { file_path: 'tests/new.mjs' }, '新测试允许');
    allow('file', root, { file_path: 'src/new.mjs' }, '新源码允许');
    // 输入：新测试落盘后重新登记入账
    fs.writeFileSync(path.join(root, 'tests/new.mjs'), 'export const extra=1;');
    const updated = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs', 'tests/new.mjs']);
    seedLedger(root, { baseline: updated });
    // 预期 2：登记后的新测试写前拒绝；其他条目（BUG）证据目录同样拒绝
    deny('file', root, { file_path: 'tests/new.mjs' }, /冻结/, '登记后新测试拒绝');
    deny('file', root, { file_path: 'agent-team-board/data/bugs/BUG-20261013-001/tests/full-results.json' }, /证据/, '其他条目证据拒绝');
  } finally { cleanup(root); }
});

/** 场景：LOCK-09 冻结内容被外部变更后收口复核拒绝；其他项目的账本记录不可跨项目复核。 */
test('LOCK-09 外部变更及冻结目录失效拒绝收口', () => {
  const root = makeProject('atb-bb-freeze-');
  try {
    const record = createFrozenBaseline(root, 'REQ-20261007-001', ['tests/a.mjs']);
    seedLedger(root, { baseline: record });
    // 预期 1：守卫写前保护不依赖内容（路径冻结即拒绝），变更后依旧拦截
    fs.writeFileSync(path.join(root, 'tests/a.mjs'), 'export const value=2;');
    deny('file', root, { file_path: 'tests/a.mjs' }, /冻结/, '变更后写前仍拒绝');
    // 预期 2：收口侧复核发现内容漂移（收口无守卫面，随播种合同直测）
    assert.throws(() => assertFrozenBaseline(root, record), /变化/, '内容漂移收口拒绝');
    // 预期 3：账本记录归属其他项目时收口复核拒绝
    const other = fs.realpathSync(fs.mkdtempSync(path.join(path.dirname(root), 'atb-bb-freeze-other-')));
    try { assert.throws(() => assertFrozenBaseline(other, record), /项目/, '跨项目收口拒绝'); }
    finally { cleanup(other); }
  } finally { cleanup(root); }
});

/** 场景：空账本与缺账本目录不接管——有板无冻结记录时普通写入保持可用（合同边界）。 */
test('LOCK-EMPTY 空账本与缺目录不接管', () => {
  const root = makeProject('atb-bb-freeze-');
  try {
    // 预期 1：账本目录存在但无记录 → 守卫放行
    allow('file', root, { file_path: 'src/new.mjs' }, '空账本放行');
    // 输入：移除 frozen 目录与整个板目录
    fs.rmSync(path.join(root, 'agent-team-board/runtime/testing/frozen'), { recursive: true, force: true });
    allow('file', root, { file_path: 'src/new.mjs' }, '缺冻结目录放行');
    fs.rmSync(path.join(root, 'agent-team-board'), { recursive: true, force: true });
    // 预期 2：无板项目完全不接管（含未知模式——guard-core 对未知模式放行）
    allow('file', root, { file_path: 'src/new.mjs' }, '无板放行');
    const result = guard('unknown', root, { file_path: 'src/new.mjs' });
    assert.equal(result.status, 0, '未知模式放行');
  } finally { cleanup(root); }
});
