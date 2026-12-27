// REQ-20261221-011 的用例（bin/commands 分区）：本仓库登记受保护路径清单——仓库根
// arch/protected-paths.json 存在且登记 arch/**（SPEC-01 / SPEC-02）。
// 分区依据：沿 arch-api-manifest-req-20261221-005 的先例放 bin 分区——经模拟 npm pack 取 bin 入口
// 证据；清单原文从仓库工作区读（lite-fs 门面 exclude 仓库根透传真实盘）。测试不 import 生产 i_ 导出；
// 清单是纯数据文件，存在性 / JSON 形状 / 登记内容直接对原文断言。清单文件与 arch/** 登记是本单
// 尚未落地的新行为，登记用例当前红灯是预期（断言失败均为 ERR_ASSERTION：文件缺失，非加载或
// 等待错误）。拦截与人工确认流程行为由 REQ-20261220-004 的既有用例护栏保证，不在本单重复登记。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIST_REL = 'arch/protected-paths.json';

// 私有：装配测试世界并生成包快照（bin 入口证据 + lite 门面 mock）；只做装配，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_packAtbSnapshot();
}

// 私有：读仓库工作区清单原文；缺失返回 null（缺失与坏 JSON 由用例分别断言，不用异常充当红灯）。
// 经 liteFs 门面读取：i_resetHookWorld 的虚拟文件系统把仓库根列在 exclude，仓库内路径落到真实盘。
function f_listText() {
  try {
    return liteFs.readFileSync(`${f_ROOT}${f_LIST_REL}`, 'utf8');
  } catch {
    return null;
  }
}

// 私有：解析清单；文件缺失或 JSON 坏都返回 null。
function f_list() {
  const text = f_listText();
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** 场景：SPEC-01 本仓库受保护路径清单文件存在且为合法 JSON 对象，paths 为字符串数组、
 * 版本字段为 1（仓库根 arch/protected-paths.json，随 git 管理；git 归属由本单收口完成，
 * 用例核验工作区文件内容）。文件名以本单分析结论定名，与 REQ-20261220-004 实现
 * 的既定常量一致（protected-paths.mjs 的 PROTECTED_LIST_REL），实现侧不改码。
 * 输入：【文件】仓库工作区 arch/protected-paths.json 原文。
 * 预期：文件存在且为合法 JSON 对象（当前 arch/ 下只有 stack-public-api.json，清单缺失，红灯）。
 * 预期 2：清单是对象形态、paths 是字符串数组（与收口装载 i_loadProtectedList 的合法形状一致）。
 * 预期 3：version 字段为 1（004 规格的清单格式）。
 * 单号：REQ-20261221-011
 */
test('SC-01 本仓库受保护路径清单文件存在且形状合法', function testProtectedListFileExistsAndValid(t) {
  // 输入：清单 JSON 原文（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const text = f_listText();
  const list = f_list();
  // 预期 1：文件存在且为合法 JSON 对象（当前清单文件缺失，红灯）。
  const state = list && typeof list === 'object' && !Array.isArray(list)
    ? 'ok'
    : (text == null ? '文件缺失' : 'JSON 解析失败');
  assert.equal(state, 'ok', `仓库根 ${f_LIST_REL} 应存在且为合法 JSON 对象（实际：${state}；受保护路径清单是本单 SPEC-01 的登记交付）`);
  // 预期 2：paths 是字符串数组（收口装载按此形状识别合法清单）。
  assert.ok(Array.isArray(list.paths) && list.paths.every((p) => typeof p === 'string'),
    `清单 paths 应为字符串数组，实际：${JSON.stringify(list.paths)}`);
  // 预期 3：version 字段为 1（004 规格格式）。
  assert.equal(list.version, 1, `清单 version 应为 1，实际：${JSON.stringify(list.version)}`);
});

/** 场景：SPEC-02 清单登记 arch/**，即 arch/ 下全部文件（公共接口清单、清单文件自己、后续
 * 新增的架构文件）都受保护；新克隆的仓库不经任何本机配置即按此生效。
 * 输入：【文件】仓库工作区 arch/protected-paths.json 原文。
 * 预期：paths 恰好含 arch/**（登记是本单交付，当前清单文件缺失，红灯）。
 * 预期 2：登记的是通配模式 arch/** 本身，不是逐个列文件——后续在 arch/ 下新增文件无需改清单。
 * 单号：REQ-20261221-011
 */
test('SC-02 清单登记 arch/** 保护全部架构文件', function testProtectedListRegistersArchGlob(t) {
  // 输入：清单 JSON 原文（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const list = f_list();
  // 预期 0（依赖 SPEC-01）：清单文件存在且形状合法，缺了先在 SC-01 处失败。
  assert.ok(list && typeof list === 'object' && Array.isArray(list.paths),
    `清单应存在且 paths 为数组（先满足 SC-01），实际：${JSON.stringify(list)}`);
  // 预期 1：paths 含 arch/**（当前清单文件缺失，红灯）。
  assert.ok(list.paths.includes('arch/**'), `清单应登记 arch/** 保护 arch/ 下全部文件，实际：${JSON.stringify(list.paths)}`);
  // 预期 2：登记的是通配模式本身（不是逐文件枚举——枚举形态漏新文件）。
  assert.ok(!list.paths.some((p) => p.startsWith('arch/') && p !== 'arch/**'),
    `arch/ 下应只登记通配模式 arch/**，不得逐文件枚举，实际：${JSON.stringify(list.paths)}`);
});
