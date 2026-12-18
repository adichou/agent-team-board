// BUG-20261124-002 删除待接受条目时，同步清理归属本条目的测试产物。
// 背景：删除条目此前只移除条目目录与运行状态文件，AI 分析阶段写入 scripts/tests/ 的专属
// 测试文件会留在仓库里成为孤儿用例（npm test 仍会执行它，条目文档里的说明却已删掉）。
// 本模块负责三件事，供 core.i_deleteItem 编排，终端 atb delete 与网页端 DELETE /api/item/:id
// 两条通道共用同一实现，保证行为一致：
// ① 盘点（plan）——扫描项目 scripts/tests/ 下的文件，按归属分类：
//    - 专属测试文件：文件名以「-<单号小写>.test.mjs」结尾（AGENTS.md 命名约定，单号部分
//      不区分大小写；单号后面必须紧跟 .test.mjs，还接着别的词的不算）；
//    - 独占夹具：条目用例文档 item-exclusive-files 围栏块（一行一个仓库相对路径）里列明、
//      且位于 scripts/tests/ 下并真实存在的文件；写到测试目录之外的路径不删，只提示；
//    - 其余一律不自动删除，列为「需人工检查」并注明原因：文件名带单号但既不是专属测试
//      文件、也没登记为独占的（带单号但未登记为独占）；条目用例文档 code-ref-js 块登记过
//      本单用例的共享测试文件（共享测试文件，登记过本单用例）；独占清单里超出测试目录的
//      路径（超出测试目录）。
// ② 预检（conflicts）——git 仓库里拟清理文件与文件名带单号的文件有未提交改动（未跟踪 /
//    已暂存 / 未暂存 / 工作区已删除）时列出冲突路径与状态，调用方据此整体中止删除；
//    非 git 仓库跳过预检。
// ③ 删除与恢复（remove）——按路径排序逐个删除；某个文件删除失败时，把本次已删除的文件
//    恢复原内容（先写回删除前留存的原文，写回失败再用 git checkout 恢复 HEAD 版本），并
//    如实返回失败文件与未能恢复的清单，不静默略过。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_workingTreeSnapshot } from './git-flow.mjs';
import { i_isTestFilePath } from './test-baseline.mjs';
import { i_resolveTestDirs } from './commit-store.mjs';

// 条目用例文档名（存量项目沿用 testcase.md，与开发代码变更报告同一查找顺序）
const f_CASES_DOC_NAMES = ['test-cases.md', 'testcase.md'];
// 登记本条目独占测试产物的围栏块（一行一个仓库相对路径）
const f_EXCLUSIVE_BLOCK_RE = /```item-exclusive-files[ \t]*\r?\n([\s\S]*?)```/g;
// 登记共享测试文件用例的围栏块（JSON，path 字段指向共享测试文件；与覆盖率报告同一解析口径）
const f_SHARED_BLOCK_RE = /```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g;

// 需人工检查的原因标注（删除结果里随路径逐项注明）
const f_REASON_ID_UNREGISTERED = '带单号但未登记为独占';
const f_REASON_SHARED = '共享测试文件，登记过本单用例';
const f_REASON_OUTSIDE = '超出测试目录';

// 私有：读条目用例文档原文；缺文档或不可读返回空串（预期失败：不影响删除主流程，只少登记信息）。
function f_readCasesDoc(itemDir) {
  const f_try = (name) => {
    try {
      return fs.readFileSync(path.join(itemDir, name), 'utf8');
    } catch (error) {
      return ''; // 无此文档（预期失败）：按空内容处理，继续尝试存量文件名
    }
  };
  for (const name of f_CASES_DOC_NAMES) {
    const text = f_try(name);
    if (text) return text;
  }
  return '';
}

// 私有：解析围栏块里的逐行路径清单（去首尾空白与空行，保序去重，剥掉行首 ./ 前缀）。
function f_blockPathsOf(text, blockRe) {
  const paths = [];
  for (const m of String(text || '').matchAll(blockRe)) {
    for (const line of m[1].split(/\r?\n/)) {
      const p = line.trim().replace(/^\.\//, '');
      if (p && !paths.includes(p)) paths.push(p);
    }
  }
  return paths;
}

// 私有：解析 code-ref-js 围栏块引用的测试文件路径（JSON path 字段；坏块与缺 path 的引用跳过）。
function f_sharedRefPathsOf(text) {
  const paths = [];
  for (const m of String(text || '').matchAll(f_SHARED_BLOCK_RE)) {
    let ref = null;
    try {
      ref = JSON.parse(m[1]);
    } catch (error) {
      ref = null;
    }
    if (!ref || typeof ref !== 'object' || Array.isArray(ref) || typeof ref.path !== 'string' || !ref.path.trim()) continue;
    const p = ref.path.trim().replace(/^\.\//, '');
    if (p && !paths.includes(p)) paths.push(p);
  }
  return paths;
}

// 私有：递归收集测试目录下的文件（仓库相对路径，统一正斜杠）；目录不存在或子目录读不了时
// 按空处理（扫描范围只认 i_resolveTestDirs 解析出的测试目录——BUG-20261217-019 起项目声明
// 目录一并纳入；目录不存在视为没有测试文件）。
function f_scanTestFiles(projectRoot, testDirs) {
  const files = [];
  const f_walk = (dir, rel) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      return; // 目录读不了（不存在 / 无权限）：不中断删除主流程
    }
    for (const entry of entries) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) f_walk(path.join(dir, entry.name), childRel);
      else if (entry.isFile()) files.push(childRel);
    }
  };
  for (const dir of testDirs) f_walk(path.join(projectRoot, dir), dir);
  files.sort();
  return files;
}

// 私有：git 仓库里测试目录下已入库的文件清单（含已提交但被从工作区删掉的文件）。
// 非 git 仓库或命令失败返回空数组；quotePath=false 让非 ASCII 路径按原样输出便于逐行解析。
function f_lsTestFiles(projectRoot, testDirs) {
  try {
    const r = liteChildProcess.spawnSync('git', ['-c', 'core.quotePath=false', 'ls-files', '--', ...testDirs], {
      cwd: projectRoot, encoding: 'utf8',
    });
    if (r.status !== 0) return [];
    return String(r.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
  } catch (error) {
    return [];
  }
}

// 私有：文件名是否带该单号（单号部分不区分大小写）——文件名里出现「-单号」，并且单号后面
// 不是数字。这样 xxx-req-20261001-001-extra.test.mjs 算带单号，xxx-req-20261001-0010.test.mjs
//（另一个更长单号）不算。
function f_nameHasItemId(basenameLower, idLower) {
  let at = 0;
  while ((at = basenameLower.indexOf(idLower, at)) !== -1) {
    const next = basenameLower[at + idLower.length];
    if (next === undefined || !/\d/.test(next)) return true;
    at += 1; // 命中的是更长单号的前段：从下一位置继续找
  }
  return false;
}

// 内部：包内协作（core.i_deleteItem 编排调用）——盘点归属本条目的测试产物。
// 候选同时看磁盘和 Git：磁盘扫描 i_resolveTestDirs 解析出的测试目录（BUG-20261217-019 起项目
// 声明目录一并纳入），git 仓库再并上已入库清单（含已提交但被从工作区删掉的文件——它们也算
// 「有未提交改动」，同样参与删除前检查）。
// 返回 { owned, manual, precheck }：
//   owned    = 拟自动删除的仓库相对路径（专属测试文件 + 测试目录内的独占夹具，已排序）；
//   manual   = 不自动删除、需人工检查的 { path, reason } 清单（按路径排序，只列磁盘上存在的）；
//   precheck = 删除前检查未提交改动的路径（owned + 文件名带单号的候选：带本单号的文件有
//              未提交改动时同样阻止删除，保证自动删除的文件都能从 git 历史找回）。
export function i_planItemTestCleanup({ projectRoot, itemId, itemDir }) {
  const idLower = String(itemId || '').toLowerCase();
  const ownedSuffix = `-${idLower}.test.mjs`;
  const docText = f_readCasesDoc(itemDir);
  const exclusiveList = f_blockPathsOf(docText, f_EXCLUSIVE_BLOCK_RE);
  const sharedList = f_sharedRefPathsOf(docText);
  const isFile = (rel) => {
    try { return fs.statSync(path.join(projectRoot, rel)).isFile(); } catch (error) { return false; }
  };
  const testDirs = i_resolveTestDirs(projectRoot);
  const diskFiles = new Set(f_scanTestFiles(projectRoot, testDirs));
  const trackedFiles = new Set(f_lsTestFiles(projectRoot, testDirs));
  const exclusiveUnderTests = new Set(exclusiveList.filter((p) => i_isTestFilePath(p, testDirs) && (trackedFiles.has(p) || isFile(p))));
  const sharedUnderTests = new Set(sharedList.filter((p) => i_isTestFilePath(p, testDirs) && isFile(p)));
  const owned = [];
  const manual = [];
  const idNamed = [];
  for (const rel of [...new Set([...diskFiles, ...trackedFiles])]) {
    const base = rel.slice(rel.lastIndexOf('/') + 1).toLowerCase();
    if (base.endsWith(ownedSuffix) || exclusiveUnderTests.has(rel)) owned.push(rel);
    else if (f_nameHasItemId(base, idLower)) {
      idNamed.push(rel);
      if (diskFiles.has(rel)) manual.push({ path: rel, reason: f_REASON_ID_UNREGISTERED });
    } else if (sharedUnderTests.has(rel)) manual.push({ path: rel, reason: f_REASON_SHARED });
  }
  // 独占清单里写到测试目录之外的路径：不自动删除（超出了按命名与清单归属的清理边界），只提示
  for (const rel of exclusiveList) {
    if (exclusiveUnderTests.has(rel) || owned.some((p) => p === rel) || manual.some((m) => m.path === rel)) continue;
    if (isFile(rel)) manual.push({ path: rel, reason: f_REASON_OUTSIDE });
  }
  // 用例文档引用到测试目录之外的共享文件（越界引用）：同样只提示，不删除
  for (const rel of sharedList) {
    if (sharedUnderTests.has(rel) || owned.some((p) => p === rel) || manual.some((m) => m.path === rel)) continue;
    if (isFile(rel)) manual.push({ path: rel, reason: f_REASON_OUTSIDE });
  }
  owned.sort();
  manual.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { owned, manual, precheck: [...owned, ...idNamed] };
}

// 私有：porcelain 状态码 → 人可读的未提交改动标注（删除结果里随路径注明）。
function f_dirtyLabelOf(code) {
  if (code === '??') return '未跟踪';
  const x = String(code || ' ')[0];
  const y = String(code || ' ')[1] || ' ';
  const parts = [];
  if (x === 'A') parts.push('已暂存的新增');
  else if (x === 'M') parts.push('已暂存的修改');
  else if (x === 'D') parts.push('已暂存的删除');
  else if (x === 'R') parts.push('已暂存的重命名');
  if (y === 'M') parts.push('未暂存的修改');
  else if (y === 'D') parts.push('工作区已删除');
  else if (y === 'R') parts.push('工作区重命名');
  return parts.join('、') || '有未提交改动';
}

// 内部：包内协作（core.i_deleteItem 编排调用）——拟清理相关文件的未提交改动预检。
// 返回带状态标注的冲突路径清单（空数组 = 全部干净，可删）；非 git 仓库（或状态读不出来）
// 返回空数组：与非 git 项目不做删除前检查的预期一致。
export function i_checkTestCleanupConflicts(projectRoot, files) {
  const want = (files || []).filter(Boolean);
  if (!want.length) return [];
  const snap = i_workingTreeSnapshot(projectRoot);
  if (!snap || !snap.entries) return [];
  const conflicts = [];
  for (const p of want) {
    const code = snap.entries[p];
    if (code != null) conflicts.push(`${p}（${f_dirtyLabelOf(code)}）`);
  }
  return conflicts;
}

// 私有：恢复单个已删除的测试文件——先写回删除前留存的原文（写回后内容与 HEAD 一致，Git
// 无差异）；没留到原文或写回失败再用 git checkout 恢复 HEAD 版本。两路都失败返回 false。
function f_restoreTestFile(projectRoot, rel, content) {
  if (content != null) {
    let written = false;
    try {
      fs.writeFileSync(path.join(projectRoot, rel), content);
      written = true;
    } catch (error) {
      written = false; // 写回失败（预期可兜底）：走 git checkout 恢复 HEAD 版本
    }
    if (written) return true;
  }
  try {
    const r = liteChildProcess.spawnSync('git', ['checkout', '--', rel], { cwd: projectRoot, encoding: 'utf8' });
    return r.status === 0;
  } catch (error) {
    return false;
  }
}

// 内部：包内协作（core.i_deleteItem 编排调用）——按给定顺序逐个删除拟清理文件。
// 全部成功返回 { ok: true, removed, failed: null, reason: null, unrestored: [] }；某个文件
// 删除失败时先把本次已删除的文件恢复回原内容，再返回 { ok: false, ... }：failed / reason
// 指出失败的文件与原因，unrestored 列出恢复也失败的文件，供调用方如实提示，不静默略过。
export function i_removeOwnedTestFiles({ projectRoot, files }) {
  const wanted = (files || []).filter(Boolean);
  const removed = [];
  const unrestored = [];
  // 删除前留存原文：恢复优先写回原文，不依赖 git 可用
  const contents = new Map();
  for (const rel of wanted) {
    let text = null;
    try {
      text = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
    } catch (error) {
      text = null; // 读不到原文（预期失败）：恢复走 git checkout 兜底
    }
    contents.set(rel, text);
  }
  for (const rel of wanted) {
    try {
      fs.rmSync(path.join(projectRoot, rel), { force: false });
      removed.push(rel);
    } catch (error) {
      for (const done of removed) {
        if (!f_restoreTestFile(projectRoot, done, contents.get(done))) unrestored.push(done);
      }
      const reason = [error && error.code, error && error.message].filter(Boolean).join(' ').trim()
        || String(error || '删除失败');
      return { ok: false, removed, failed: rel, reason, unrestored };
    }
  }
  return { ok: true, removed, failed: null, reason: null, unrestored };
}
