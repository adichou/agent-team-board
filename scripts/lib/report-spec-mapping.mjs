// REQ-20261201-003 开发上报的规格映射核对：atb report（含 --dry-run）与批量/loop run receipt 在
// 「用例登记检查」之后，核对 README 规格清单与用例文档是否逐项对应——每项带编号规格在用例
// 文档要有同编号条目、同样的完整规格文字和至少一个用例引用，且条目内要有自己的用例说明块
//（没有时判「没有专用用例」，写「豁免专用用例：理由」可放行，REQ-20260916-008）。判定直接复用
// 分析上报（REQ-20261201-001）的 i_verifySpecMapping，不另写一套；BUG-20261221-009 起，分析
// 阶段以无红灯声明收尾的条目豁免「至少一个用例引用」（按落账声明识别，其余要求保持）；本模块
// 只负责「从哪里取两份文档」和「怎么把结果说给开发者」：
//   · 带独立工作区的条目（正式上报 / 回执）：先把本轮条目目录的文档提交到条目分支，再从这
//     笔提交读取两份文档核对（做法与分析上报一致；来源分支不动，合回时软重置重新分组）。
//   · 带独立工作区的条目（--dry-run）：试运行不提交，没有提交版本可读，按工作区当前的两份
//     文档核对——原因行与随后正式上报列出的逐行相同。
//   · 没有工作区的 Git 项目（旧认领）：没有先于上报的提交版本，按看板目录当前的两份文档
//     核对，拦下即不进入收口提交。
//   · 非 Git 项目：没有提交版本可读，不做核对并如实注明（与分析上报口径相同）。
// 返回形态与用例登记检查对齐：{ kind: pass|blocked|skipped|unverified, lines, itemCount, place }。
// 核对本身只读（dryRun）或只在条目分支提交（正式），不写报告、不改状态、不动认领锁。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_projectRootOfBoard, i_readStatus, i_resolveItemDir } from './core-base.mjs';
import { i_commitAnalysisDocumentsToWorkBranch, i_readAnalysisDocumentsAt } from './git-flow.mjs';
import { i_verifySpecMapping } from './refine-spec-mapping.mjs';
// 无红灯声明留痕的读取在独立叶子模块（BUG-20261221-009）：直接经 refine-store 会成环
//（refine-store → core → batch → 本模块）
import { i_latestAnalysisTestResult } from './refine-analysis-result.mjs';
import { i_readWorktree, i_worktreeItemDirOf } from './worktree.mjs';

// 私有：工作区记录存在且目录仍有效（.git 指针在、未进入合回清理）时返回记录，否则 null。
function f_activeWorktree(dataDir, itemId) {
  const wt = i_readWorktree(dataDir, itemId);
  if (!wt?.path || wt.cleanup) return null;
  if (!fs.existsSync(path.join(wt.path, '.git'))) return null;
  return wt;
}

// 私有：从目录读 README 与用例文档（testcase.md 既有名沿用）；缺失的文档按空串处理。
function f_readWorkingDocuments(itemDir) {
  const read = (file) => (fs.existsSync(path.join(itemDir, file)) ? fs.readFileSync(path.join(itemDir, file), 'utf8') : '');
  return { readme: read('README.md'), cases: read('test-cases.md') || read('testcase.md') };
}

// 私有：项目根是否在 Git 工作树内（与工作区预测同一探测方式）。
function f_isGitProject(projectRoot) {
  const probe = liteChildProcess.spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: projectRoot, encoding: 'utf8' });
  return probe.status === 0 && String(probe.stdout).trim() === 'true';
}

// 私有：把判定结果整理成统一的返回形态与反馈文字。原因行逐条独占一行、行首直接是
// 「规格 <编号> …」/「用例文档…」原因本身（不加项目符号），便于试运行与正式上报逐行对照；
// 有豁免放行的规格编号时一并注明（REQ-20260916-008），让人分得清「有专用用例」和「豁免通过」。
// noRedDeclared（BUG-20261221-009）：无红灯声明豁免用例引用要求时，通过文案改说实际核对了什么，
// 不再写「均有对应用例」（无红灯形态本就没有用例）。
function f_verdict({ verdict, place, noRedDeclared = false }) {
  const lines = [];
  let kind;
  const exempted = verdict.exempted || [];
  const exemptNote = exempted.length ? `（其中 ${exempted.join('、')} 豁免专用用例）` : '';
  if (verdict.ok && verdict.itemCount) {
    kind = 'pass';
    lines.push(noRedDeclared
      ? `规格映射核对通过：README ${verdict.itemCount} 项规格同编号条目与规格文字一致（用例引用要求按分析阶段登记的无红灯声明豁免）${exemptNote}`
      : `规格映射核对通过：README ${verdict.itemCount} 项规格均有对应用例${exemptNote}`);
  } else if (verdict.ok) {
    kind = 'skipped';
    lines.push('README 无编号规格，未做规格映射核对。');
  } else {
    kind = 'blocked';
    lines.push(`规格映射核验未通过（${place}），已拦下上报：`);
    for (const problem of verdict.problems) lines.push(`  ${problem}`);
    if (exempted.length) lines.push(`  已豁免专用用例：${exempted.join('、')}。`);
    lines.push('请以 README 规格为准补齐用例文档后重新上报。');
  }
  return { kind, lines, itemCount: verdict.itemCount, place, problems: verdict.problems };
}

// 内部：包内协作——开发上报（atb report / 批量 run receipt）的规格映射核对，两处入口共用
// 同一判定。dryRun = true 时只读（不提交，按工作区当前文档核对）；否则带工作区的条目先把
// 条目目录文档提交到条目分支，再从该提交核对。itemCount 是 README 带编号规格的项数（0 表示
// 无编号规格、未做核对）；place 说明核对读的是哪一份文档；problems 是逐条原因；lines 是
// 给开发者看的反馈文字，由调用方决定打印方式。
export async function i_checkReportSpecMapping({ dataDir, itemId, dryRun = false }) {
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const projectRoot = i_projectRootOfBoard(dataDir);
  const wt = f_activeWorktree(dataDir, itemId);
  let docs;
  let place;
  if (wt) {
    if (dryRun) {
      const worktreeItemDir = i_worktreeItemDirOf(projectRoot, wt.path, dir);
      docs = f_readWorkingDocuments(worktreeItemDir);
      place = '工作区当前文档';
    } else {
      const worktreeItemDir = i_worktreeItemDirOf(projectRoot, wt.path, dir);
      const landed = await i_commitAnalysisDocumentsToWorkBranch({
        worktreePath: wt.path,
        itemDir: worktreeItemDir,
        itemId,
        title: i_readStatus(dir).title || itemId,
      });
      const committed = landed.status === 'committed';
      docs = i_readAnalysisDocumentsAt({ root: wt.path, itemDir: worktreeItemDir, rev: committed ? landed.commits.doc.hash : 'HEAD' });
      place = committed ? `条目分支提交 ${String(landed.commits.doc.hash).slice(0, 7)}` : '条目分支头提交';
    }
  } else if (f_isGitProject(projectRoot)) {
    docs = f_readWorkingDocuments(dir);
    place = '看板目录当前文档';
  } else {
    return { kind: 'unverified', lines: ['非 Git 项目没有提交版本可读，未做规格映射核对。'], itemCount: null, place: null, problems: [] };
  }
  // BUG-20261221-009：分析阶段以无红灯声明收尾的条目（最新一次完成的分析运行落账 noRedTests，
  // i_latestAnalysisTestResult 的 declared 形态），开发上报的映射核对套用同一豁免——缺用例引用
  // 不再拦下，其余要求保持；开发新增了已登记用例（引用块出现）时豁免自然不生效，走常规核对。
  // 分析在旧版本完成（无声明记录）的存量条目不豁免、不追溯。
  const declared = i_latestAnalysisTestResult(dataDir, itemId);
  const noRedDeclared = declared?.kind === 'declared';
  return f_verdict({ verdict: i_verifySpecMapping({ ...docs, noRedDeclared }), place, noRedDeclared });
}
