// 提交规范与已提交索引共享内核（原 REQ-20260910-013 批量 commit 数据层的保留部分）。
// REQ-20260911-010 回退人工触发的批量 Commit（CMT 批次）流程：创建/领取/回执核验/
// 暂停/终止/排队等执行函数整体移除，本地 git 提交唯一路径为 REQ-20260911-009 的
// 「开发完成到待测试自动提交」（scripts/lib/git-flow.mjs）。本模块只保留其底层复用件：
//   1. 提交规范常量与主题核验（validateCommitSubject）——自动提交消息与 atb commit log 共用；
//   2. git 只读幂等判定（gitLogMessages / itemCommittedInGit）；
//   3. committedItemIndex——条目 → 经核验成功提交索引（REQ-009 自动提交账本同源；
//      存量 CMT 核验记录保留在 commits/runs/ 内，聚合天然兼容，不做破坏性删除）。
// 对 git 只做只读操作；不提供任何提交/推送/丢弃通道。全部 JSON 原子写入；Agent 不手写。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_dataDirFrom } from './core-base.mjs';
import { i_lintConfigTestDirs } from './stack-support/js/lintest-info.mjs';
import { i_manifestTestTargets } from './stack-support/swift/lintest-info.mjs';
// REQ-20261221-004 SPEC-05：测试目录第 ③ 来源改读「项目目录」存储的测试代码条目（共享叶子
// 模块；首读触发旧任务设置迁移，迁移后任务设置旧键不再作为来源）。
import { i_readProjectDirs } from './project-dirs-store.mjs';

   // 失败原因 / 摘要上限（与批次回执口径一致）
 // 回执/check 协议载荷上限
// 提交消息规范：类型五选一前缀 + 描述（不含单号）非空且 ≤120 字 + 消息含单号。
// BUG-20260914-021：上限 20 → 120，与 core.mjs 条目标题上限（≤120 字）对齐——自动提交
// 描述即条目标题，标题合规则消息必然过核验；拼装端不再截断，超上限走显式报错。
const f_COMMIT_TYPES = ['feat', 'fix', 'chore', 'doc', 'test'];
const f_DESC_MAX_CHARS = 120;
// 缺省测试目录（BUG-20261217-019：写死目录只保留为「项目配置与任务设置都解析不到」时的
// 最后缺省值，集中在本模块一处，不再散落在各判定点）
const f_DEFAULT_TEST_DIR = 'scripts/tests';

// 内部：包内协作——测试文件路径判定（REQ-20261203-001，收口分组与确认复验共用同一口径；
// BUG-20261217-019 起不做任何写死前缀兜底）：仓库根相对路径落在 testDirs 给出的某个测试目录
//（仓库根相对路径，通常传 i_resolveTestDirs 的解析结果）之下。目录清单缺省 / 为空时什么都不
// 认——缺省目录的回落由 i_resolveTestDirs 统一承担，判定点不再自带口径。
export function i_isTestPath(relPath, testDirs = []) {
  const p = String(relPath || '');
  const dirs = Array.isArray(testDirs) ? testDirs : [];
  return dirs.some((d) => {
    const dir = String(d || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
    return dir && (p === dir || p.startsWith(`${dir}/`));
  });
}

// 内部：包内协作——测试目录统一解析（BUG-20261217-019 单一事实源）：按顺序收集并合并
// ① 项目配置文件声明（根 ESLint 配置里布局工厂的 testDir，经 stack-support/js 静态解析，
//    不执行配置模块；SwiftPM 项目 Package.swift 里各 testTarget 的 path，未写 path 按
//    Tests/<target名> 缺省，经 stack-support/swift 读取）；
// ② 项目目录存储的「测试代码」目录条目（REQ-20261221-004 SPEC-05：设置「项目目录」维护，
//    首读触发旧任务设置 testing.testDirs 迁移——迁移完成后旧键不再作为来源，此后改动该键
//    不再生效）。
// 都解析不到可用目录时回落缺省目录 scripts/tests。报告分类、提交分组、确认复验、worktree
// 归组、基线留存与条目清理都消费本函数的解析结果，不再各自读声明或写死目录。
export function i_resolveTestDirs(projectRoot) {
  const dirs = [];
  const f_add = (value) => {
    const dir = String(value || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
    if (dir && !dirs.includes(dir)) dirs.push(dir);
  };
  for (const dir of i_lintConfigTestDirs(projectRoot)) f_add(dir);
  for (const target of i_manifestTestTargets(projectRoot)) f_add(target.path);
  let catalogDirs = [];
  try {
    const dataDir = i_dataDirFrom(projectRoot);
    if (dataDir) {
      catalogDirs = i_readProjectDirs(dataDir).manual.tests
        .filter((e) => e && e.type === 'dir' && typeof e.path === 'string')
        .map((e) => e.path);
    }
  } catch {
    catalogDirs = []; // 项目目录存储不可读（显式预期失败）：跳过该来源，按已收集到的项目配置声明继续
  }
  for (const dir of catalogDirs) f_add(dir);
  return dirs.length ? dirs : [f_DEFAULT_TEST_DIR];
}

// 内部：包内协作——读取项目任务设置 testing 分区声明的 Swift 测试 target 名（BUG-20261215-015：
// Package.swift 推导不出登记文件所属测试 target 时，合回验证的目标名来源；解析不出时返回空数组）。
export function i_declaredSwiftTargets(projectRoot) {
  try {
    const dataDir = i_dataDirFrom(projectRoot);
    if (!dataDir) return [];
    return i_loadTaskSettings(dataDir).testing.swiftTargets;
  } catch {
    return [];
  }
}

// 内部：包内协作——读取项目任务设置 testing 分区声明的 TypeScript 测试命令（REQ-20261216-009：
// 合回验证与确认复验的 TS 运行器显式声明来源，优先于清单推断；解析不出或设置不可读时返回空串
// ——跟随清单推断）。与合回验证的 testDirs / swiftTargets 同一读取口径。
export function i_declaredTsTestCommand(projectRoot) {
  try {
    const dataDir = i_dataDirFrom(projectRoot);
    if (!dataDir) return '';
    const cmd = i_loadTaskSettings(dataDir).testing.tsTestCommand;
    return typeof cmd === 'string' ? cmd.trim() : '';
  } catch {
    return '';
  }
}

const f_readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

// ---------- 目录助手（事实源：<dataDir>/commits/runs/<runId>/run.json） ----------

function f_commitsDir(dataDir) {
  return path.join(dataDir, 'runtime', 'commits');
}
function f_commitRunsDir(dataDir) {
  return path.join(f_commitsDir(dataDir), 'runs');
}

// ---------- git 只读助手（本模块不执行任何 git 写操作） ----------

function f_gitRaw(projectRoot, args) {
  return liteChildProcess.spawnSync('git', args, { cwd: projectRoot, encoding: 'utf8', timeout: 30_000 });
}

export function i_isGitRepo(projectRoot) {
  const r = f_gitRaw(projectRoot, ['rev-parse', '--is-inside-work-tree']);
  return r.status === 0 && String(r.stdout).trim() === 'true';
}

// 全量提交消息（%B 拼接）：幂等判定依据——「git 历史已含该单号」
function f_gitLogMessages(projectRoot) {
  const r = f_gitRaw(projectRoot, ['log', '--format=%B%x00']);
  return r.status === 0 ? String(r.stdout || '') : '';
}

export function i_itemCommittedInGit(projectRoot, itemId, logText = null) {
  const text = logText != null ? logText : f_gitLogMessages(projectRoot);
  return text.includes(itemId);
}

// ---------- 提交规范核验（REQ-20260911-009 自动提交共用） ----------

const SUBJECT_RE = new RegExp(`^(${f_COMMIT_TYPES.join('|')}):\\s*(.+)$`);

// 主题行核验：五类前缀 + 含单号 + 描述（去前缀与单号）非空且 ≤120 字（BUG-20260914-021 口径）
export function i_validateCommitSubject(subject, itemId) {
  const subj = String(subject || '').trim();
  const m = SUBJECT_RE.exec(subj);
  if (!m) {
    return `提交消息主题必须是「类型: 描述 单号」（类型限 ${f_COMMIT_TYPES.join('/')}）：${subj}`;
  }
  if (!subj.includes(itemId)) return `提交消息必须包含单号 ${itemId}：${subj}`;
  // 描述 = 主题行去掉「类型: 」前缀与单号后的剩余文本（不含单号）
  const desc = subj
    .slice(subj.indexOf(':') + 1)
    .replace(new RegExp(itemId, 'g'), '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!desc) return `提交消息描述不能为空（格式「类型: 描述 单号」）：${subj}`;
  if ([...desc].length > f_DESC_MAX_CHARS) {
    return `提交消息描述超过 ${f_DESC_MAX_CHARS} 字（不含单号，当前 ${[...desc].length} 字）：${subj}`;
  }
  return null;
}

// ---------- 条目已提交索引（看板「已提交」徽标数据源，只读） ----------

// 条目 → 经核验的成功提交索引：仅统计 phase=committed 的运行（REQ-20260911-009 自动提交
// 账本；存量 CMT done 回执核验记录同口径）的完整 hash；失败/跳过/中断不计入——与
// 「不得仅凭存在任意 Git hash 推定条目已提交」口径一致。同一条目多次运行按创建时间序
// 合并去重；返回 Map<itemId, record>。
export function i_committedItemIndex(dataDir) {
  const dir = f_commitRunsDir(dataDir);
  const byItem = new Map();
  if (!fs.existsSync(dir)) return byItem;
  const runs = fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter(Boolean)
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  for (const r of runs) {
    if (r.phase !== 'committed' || !r.itemId) continue;
    const rec = byItem.get(r.itemId) || { itemId: r.itemId, commits: [], batchIds: [] };
    for (const c of r.commits || []) {
      if (c && c.hash && !rec.commits.includes(c.hash)) rec.commits.push(c.hash);
    }
    if (r.batchId && !rec.batchIds.includes(r.batchId)) rec.batchIds.push(r.batchId);
    rec.lastCommittedAt = r.finishedAt || r.createdAt || rec.lastCommittedAt || null;
    byItem.set(r.itemId, rec);
  }
  return byItem;
}
