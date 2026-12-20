// REQ-20261125-001 已确认用例保护检查：AI 开发上报（atb report，含批量 report --run）与批量
// 成功回执（run receipt --result reported）在写报告 / 改状态 / 自动提交之前，把工作区测试文件
// 与「认领那一刻留存的测试基线」（test-baseline.mjs）逐用例对照——已确认用例被修改、改名或
// 删除（含整文件删除）时拦下，给出恢复重报与交回分析两条出路；新增用例与用例之外的辅助代码
// （测试装配、夹具等）不受此检查限制，仍由开发变更报告列出供人工审阅。
// 判定边界：
//   · 「已确认的用例」= 认领那一刻测试文件里已经存在的每个用例（标题加正文），以认领时留存
//     的版本为准；改名按原题删除处理；比对范围是基线清单里的全部测试文件（含认领时未跟踪
//     的文件），净结果口径——开发期间改过、上报前已恢复原文的用例不拦。
//   · 重排周期沿用第一次认领留存的版本对照（留存方按该口径写盘）；期间有新一轮分析完成时
//     以修订后的版本为准（均由 test-baseline.mjs 留存口径保证，本模块只读清单）。
//   · 清单里「留存时不存在」的条目（认领时文件不在磁盘上，如暂存删除）按认领时无此文件对照：
//     现在仍不存在即无差异，后来出现的用例全部算开发新增、不受本检查限制；它不是留存失败，
//     不按基准不可用拦截（BUG-20261129-001）。
//   · 基线记录读不了或损坏：有版本但读不出来须先恢复再上报，按拦截处理（不当作没有版本放行）；
//     记录完全缺失（历史条目 / 认领时留存失败 / 非 git 项目）判断不了，不拦截，注明「未校验
//     用例是否被改动」提醒人工核对。
//   · 相对基线有变化但任一侧解析失败：无法按用例区分，不猜测、不拦截，注明未校验由人工核对。
//   · 目标分支上已删除的测试文件（BUG-20261129-002）：没有退回重排时，认领后别的条目在目标
//     分支删除的测试文件，本单上报同步目标分支后从工作区消失，而对照基准里仍留着认领时的版本
//     （没有重新认领，基准没有机会清理）。这类删除不是本单改动，不算「已删除的用例」，通过时
//     单独注明；本单自己删除目标分支上仍保留的文件、或只在工作区里删除（尚未提交）的照常
//     拦截。判定证据（f_deletedOnTarget）四项缺一不可：工作区里没有该文件、工作分支当前提交
//     里也没有（不是本单待提交的删除）、认领时的起点提交里有（认领那一刻它确实随目标分支
//     带进了工作区）、目标分支最新提交上已没有（删除发生在目标分支上）。
//   · 目标分支上被修改的测试文件（BUG-20261207-001）：文件相对认领基线有变化时，先与目标分支
//     最新版本对照——工作区与目标分支逐字一致，说明差异全部来自同步目标分支（条目开发期间别的
//     条目在目标分支合入的用例改动，经同步进入本单工作区），不算本单修改；不一致时按「工作区对
//     目标分支」拆用例，只把本单自己的改动算到本单头上。目标分支引用读不到（被改名或删除）时
//     不猜测：按认领基线对照照旧拦截，并在反馈里写明无法对照目标分支的原因。
//   · 认领基线已留存的修订不算本单修改（BUG-20261216-005）：本单上一轮修订过某用例并入库、
//     重新认领时修订随新分析轮留进认领基线，此后并发条目合回推进目标分支并改了同一文件，工作区
//     同步后变成「基线修订 + dev 改动」的合并结果——它相对 dev 的差异内容全部来自基线，两向对照
//     分不清差异是谁的，会把基线里已核准的修订误判为本单修改。故「dev 对工作区」配对出的每个
//     被修改用例再做三向归因：工作区正文与基线留存版本逐字一致、或该用例内的逐行差异全部能由
//     「基线留存内容 + dev 自身改动在工作区原样保留」解释的，不算本单修改；差异里出现基线与 dev
//     都没有的内容行、删除了基线也保留的内容行、或基线里没有同名用例时，照常算本单修改（不放松
//     保护）。删除判定不放宽：被删除的用例照旧拦截。整文件再无本单改动的文件通过与目标分支逐字
//     一致同样的口径注明数量与来源（不点名文件与用例名）。
//   · 只读文件与账本，不写任何状态、不动认领锁、不提交。
import fs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';
import { i_projectRootOfBoard, i_resolveItemDir } from './core-base.mjs';
import { i_loadConfirmedCaseBaseline } from './test-baseline.mjs';
import { i_readWorktree } from './worktree.mjs';
// REQ-20261218-004 SPEC-05：用例解析按扩展名分派到栈目录 code-parser（TS 用例不再静默不保护）
import { i_stackOf } from './stack-support/lang-router.mjs';

// test()/it() 的修饰形式（test.skip / test.todo 等）同样是已确认的用例（与检视报告同口径）
const f_CASE_MODIFIERS = new Set(['skip', 'todo', 'only', 'concurrent']);

// 私有：测试脚本的用例清单（标题 + 用例调用原文）——test()/it() 或其修饰形式且首参为
// 字符串字面量；先按模块语法解析，失败再按脚本语法（CommonJS 测试文件）；都失败 ok=false，调用方
// 按「无法按用例区分」处理，不猜测、不拦截。已确认用例保护自用（AI 测试只增用例核验随功能下线）。
function f_casesOf(source) {
  const f_parse = (sourceType) => {
    try {
      const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType });
      const cases = [];
      const f_visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'CallExpression') {
          const callee = node.callee;
          let name = null;
          if (callee?.type === 'Identifier') name = callee.name;
          else if (callee?.type === 'MemberExpression' && !callee.computed && callee.object?.type === 'Identifier' && f_CASE_MODIFIERS.has(callee.property?.name)) name = callee.object.name;
          if ((name === 'test' || name === 'it') && node.arguments?.[0]?.type === 'Literal' && typeof node.arguments[0].value === 'string') {
            cases.push({ title: node.arguments[0].value, text: source.slice(node.start, node.end) });
          }
        }
        for (const key of Object.keys(node)) {
          if (key === 'loc' || key === 'range' || key === 'regex') continue;
          const child = node[key];
          if (Array.isArray(child)) {
            for (const c of child) f_visit(c);
          } else if (child && typeof child === 'object') f_visit(child);
        }
      };
      f_visit(ast);
      return { ok: true, cases };
    } catch (error) {
      return null;
    }
  };
  return f_parse('module') || f_parse('script') || { ok: false, cases: [] };
}

// 私有：测试脚本用例清单按扩展名分派（SPEC-05）：TS 扩展名（栈目录 code-parser 的 extensions）
// 走 TS 栈解析（interface / 类型标注不再解析失败——此前 espree 解析不了 .ts，保护按「无法按
// 用例区分」静默放行）；其余（JS）沿用 espree。都失败 ok=false，调用方按「无法按用例区分」
// 处理，不猜测、不拦截。
function f_casesOfPath(rel, source) {
  const tsParser = i_stackOf('ts')['code-parser'];
  const ext = (typeof rel === 'string' ? path.extname(rel) : '').toLowerCase();
  if (tsParser.extensions().includes(ext)) return tsParser.cases(source);
  return f_casesOf(source);
}

// 私有：按标题分组用例原文（同名重复用例逐个配对）。
function f_groupCases(cases) {
  const grouped = new Map();
  for (const c of cases) grouped.set(c.title, [...(grouped.get(c.title) || []), c.text]);
  return grouped;
}

// 私有：用例级对照——按标题配对认领时与当前的用例：原文一致记配对抵消；标题相同但原文
// 不同记修改；只在领取时存在的标题记删除（含整文件删除、用例改名时的原题）。返回 null 表示任一侧
// 解析失败，无法按用例区分。atb report / 批量回执的已确认用例保护自用。
function f_caseDiff(beforeText, afterText, rel) {
  const before = f_casesOfPath(rel, beforeText);
  const after = afterText == null ? { ok: true, cases: [] } : f_casesOfPath(rel, afterText);
  if (!before.ok || !after.ok) return null;
  const beforeBy = f_groupCases(before.cases);
  const afterBy = f_groupCases(after.cases);
  const modified = [];
  const removed = [];
  for (const [title, afterTexts] of afterBy) {
    const olds = [...(beforeBy.get(title) || [])];
    const fresh = [];
    for (const text of afterTexts) {
      const at = olds.indexOf(text);
      if (at >= 0) olds.splice(at, 1); // 正文与认领时一致：配对抵消
      else fresh.push(text);
    }
    const pairs = Math.min(olds.length, fresh.length);
    for (let k = 0; k < pairs; k++) modified.push(title);
    for (let k = pairs; k < olds.length; k++) removed.push(title);
  }
  for (const [title, beforeTexts] of beforeBy) {
    if (!afterBy.has(title)) for (let k = 0; k < beforeTexts.length; k++) removed.push(title);
  }
  return { modified, removed };
}

// 私有：按行计数（行原文 → 出现次数）——三向归因的逐行对照用（BUG-20261216-005）。
function f_lineCounts(text) {
  const counts = new Map();
  for (const line of String(text).split('\n')) counts.set(line, (counts.get(line) || 0) + 1);
  return counts;
}

// 私有：判定 2（BUG-20261216-005）——工作区用例相对 dev 用例的差异是否全部来自基线留存内容：
// 工作区多出的每一行都能在基线留存版本里找到、dev 有而工作区没有的每一行都不在基线留存版本里。
// baseTexts 为认领基线里同名用例的留存版本（可多份，逐行累计）；任一侧没有差异行即视为可解释。
function f_explainedByBaseline(refText, afterText, baseTexts) {
  const refLines = f_lineCounts(refText);
  const afterLines = f_lineCounts(afterText);
  const baseLines = new Map();
  for (const text of baseTexts) {
    for (const [line, n] of f_lineCounts(text)) baseLines.set(line, (baseLines.get(line) || 0) + n);
  }
  for (const [line, n] of afterLines) {
    if ((refLines.get(line) || 0) < n && !baseLines.has(line)) return false; // 工作区多出的行基线里找不到
  }
  for (const [line, n] of refLines) {
    if ((afterLines.get(line) || 0) < n && baseLines.has(line)) return false; // 删掉的行基线里还保留着
  }
  return true;
}

// 私有：三向归因（BUG-20261216-005）——「dev 对工作区」（f_caseDiff(reference=dev, after)）配对出的
// 每个「被修改」用例，再取认领基线里同名用例的留存版本核对差异内容，逐用例判定：
//   1. 工作区用例正文与基线留存版本逐字一致 → 不是本单修改；
//   2. 「dev 与工作区」在该用例内的差异逐行与基线核对：工作区多出的每一行基线里都有、dev 有而
//      工作区没有的每一行基线里都没有 → 不是本单修改；
//   3. 其余（差异含基线与 dev 都没有的内容行、删除了基线也保留的内容行、基线里没有同名用例）
//      → 照常算本单修改。
// 删除判定不放宽：diff.removed 原样保留。同名重复用例逐个配对（与 f_caseDiff 同思路），基线或
// 任一侧解析失败时原样返回两向结果（不猜测、不放宽）。atb report / 批量回执的已确认用例保护自用。
function f_attributeByBaseline(beforeText, refText, afterText, diff, rel) {
  if (!diff.modified.length) return diff;
  const baselineCases = f_casesOfPath(rel, beforeText);
  if (!baselineCases.ok) return diff;
  const baselineBy = f_groupCases(baselineCases.cases);
  const refBy = f_groupCases(f_casesOfPath(rel, refText).cases);
  const afterBy = f_groupCases(f_casesOfPath(rel, afterText == null ? '' : afterText).cases);
  const modified = [];
  for (const [title, afterTexts] of afterBy) {
    const refTexts = [...(refBy.get(title) || [])];
    const baseTexts = [...(baselineBy.get(title) || [])];
    const fresh = [];
    for (const text of afterTexts) {
      const atRef = refTexts.indexOf(text);
      if (atRef >= 0) { refTexts.splice(atRef, 1); continue; } // 与 dev 一致：配对抵消
      const atBase = baseTexts.indexOf(text);
      if (atBase >= 0) { baseTexts.splice(atBase, 1); continue; } // 判定 1：与基线留存版本逐字一致
      fresh.push(text);
    }
    // 判定 2 / 3：剩余工作区用例与剩余 dev 用例逐个配对，用例内差异逐行与基线留存版本核对
    const pairs = Math.min(refTexts.length, fresh.length);
    for (let k = 0; k < pairs; k++) {
      if (!f_explainedByBaseline(refTexts[k], fresh[k], baseTexts)) modified.push(title);
    }
  }
  return { modified, removed: diff.removed };
}

// 私有：工作区文件原文；文件不存在或不可读返回 null（按开发后已不存在处理）。
function f_worktreeText(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), 'utf8');
  } catch (error) {
    return null;
  }
}

// 私有：只读 Git 命令（在 root 执行）；不抢 index.lock，失败时 status 非 0。
function f_git(root, args) {
  return liteChildProcess.spawnSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', ...args], { cwd: root, encoding: 'utf8' });
}

// 私有：某提交里是否有该测试文件（git show <提交>:<路径> 能否读到）。
function f_hasInCommit(root, rev, rel) {
  return f_git(root, ['show', `${rev}:${rel}`]).status === 0;
}

// 私有：目标分支最新版本的文件原文（git show refs/heads/<目标分支>:<路径>）；文件不在目标分支上
// 或目标分支引用读不到时返回 null，由调用方区分两种读不到的情形。
function f_targetText(root, wt, rel) {
  const targetBranch = wt?.targetBranch || 'dev';
  const shown = f_git(root, ['show', `refs/heads/${targetBranch}:${rel}`]);
  return shown.status === 0 ? shown.stdout : null;
}

// 私有：测试文件是否「随目标分支同步被删除」——本单没有退回重排、认领后别的条目在目标分支上
// 删掉了它。四项证据同时成立才算：工作区里没有、工作分支当前提交里也没有（有则是本单待提交的
// 删除）、工作区记录的起点提交（认领时的目标分支最新提交）里有、目标分支最新提交上已没有。
// 没有有效工作区记录、没有起点提交或目标分支名时一律按「不是」处理，不猜测（照常拦截）。
function f_deletedOnTarget(root, wt, rel) {
  const targetBranch = wt?.targetBranch || 'dev';
  const base = typeof wt?.baseCommit === 'string' && wt.baseCommit ? wt.baseCommit : null;
  if (!base) return false;
  return !fs.existsSync(path.join(root, rel))
    && !f_hasInCommit(root, 'HEAD', rel)
    && f_hasInCommit(root, base, rel)
    && !f_hasInCommit(root, `refs/heads/${targetBranch}`, rel);
}

// 私有：拦截反馈——逐条列出被修改、被删除的用例（文件 + 用例名），说明判定依据与两条出路。
function f_blockedText(modified, removed) {
  const lines = [`用例保护检查未通过：发现 ${modified.length + removed.length} 个已确认测试用例被修改或删除，已拦下上报。`];
  if (modified.length) {
    lines.push('已修改的用例：');
    lines.push(...modified.map((m) => `- 用例「${m.title}」 \`${m.path}\``));
  }
  if (removed.length) {
    lines.push('已删除的用例（含整文件删除、用例改名）：');
    lines.push(...removed.map((m) => `- 用例「${m.title}」 \`${m.path}\``));
  }
  lines.push('已确认的用例指认领那一刻测试文件里已有的每个用例（标题加正文），以认领时留存的版本为准；新增用例和用例之外的辅助代码调整不受此检查限制。');
  lines.push('两条处理路径：');
  lines.push('1. 将上述用例恢复到认领时的版本，再重新上报；');
  lines.push('2. 用例确需变动时，交回 AI 分析阶段修订后再继续开发。');
  return lines;
}

// 内部：包内协作——已确认用例保护的统一判定，atb report 与批量 run receipt（reported）共用。
// 只读文件与账本，不改条目状态、不动认领锁、不提交；条目不存在时按现有「找不到条目」错误抛出。
// 返回 { kind, lines }：
//   · unverified  没有可用的对照版本（基线缺失或变化的文件无法按用例区分），不拦截；lines
//                 注明「未校验用例是否被改动」及原因，提醒人工核对；
//   · pass        对照通过（已确认用例均保持原样，或改后已恢复原文）；
//   · blocked     有已确认用例被修改或删除（或对照基准不可读），应拦下上报 / 回执，lines 为
//                 逐条清单与两条处理路径。
export function i_checkConfirmedCases({ dataDir, itemId }) {
  i_resolveItemDir(dataDir, itemId);
  const projectRoot = i_projectRootOfBoard(dataDir);
  // REQ-20261125-005：工作区条目的开发改动都在工作区里，对照以工作区为项目根；记录存在但
  // 目录已合回 / 失效时回落看板目录口径（此时没有待检查的开发改动）。
  const wt = i_readWorktree(dataDir, itemId);
  const wtValid = Boolean(wt?.path && !wt.cleanup && fs.existsSync(path.join(wt.path, '.git')));
  const root = wtValid ? wt.path : projectRoot;
  // 目标分支已删除的判定只在有有效工作区记录时有意义（没有工作区时 wtTarget 为 null，不判定）
  const wtTarget = wtValid ? wt : null;
  const baseline = i_loadConfirmedCaseBaseline({ dataDir, itemId });
  if (baseline.state === 'missing') {
    return { kind: 'unverified', lines: [`⚠ 未校验用例是否被改动：${baseline.reason}。${baseline.detail}请人工核对已确认的测试用例是否保持原样。`] };
  }
  if (baseline.state === 'damaged') {
    return {
      kind: 'blocked',
      lines: [
        `用例保护检查未通过：${baseline.reason}，已拦下上报。`,
        baseline.detail,
        '须恢复用例对照基准（认领时留存的测试文件版本）后再上报；确需改动旧用例，交回 AI 分析阶段修订。',
      ],
    };
  }
  const paths = [...baseline.paths()].sort();
  // BUG-20261207-001：有有效工作区记录时才做「工作区对目标分支」的第三方对照；目标分支引用悬空
  // （被改名或删除）时读不到任何目标分支内容，区分不了差异是否来自同步，按认领基线对照照旧
  // 拦截并在反馈里写明原因。没有工作区记录（看板目录口径）时不做目标分支对照，行为不变。
  const targetBranch = wtTarget?.targetBranch || 'dev';
  const targetRefOk = Boolean(wtTarget)
    && f_git(root, ['rev-parse', '--verify', `refs/heads/${targetBranch}`]).status === 0;
  const modified = [];
  const removed = [];
  const uncheckable = [];
  const targetDeleted = []; // 随目标分支同步被删除的文件（不是本单改动）
  const targetSynced = []; // 与目标分支最新版本逐字一致、差异全部来自同步的文件（不是本单改动）
  const targetUnreadable = []; // 目标分支引用读不到、只能按认领基线对照列出的文件
  const baselineExplained = []; // 差异经三向归因全部来自认领基线已留存修订的文件（不是本单改动，BUG-20261216-005）
  for (const rel of paths) baseline.contentOf(rel);
  if (baseline.problem) {
    const damaged = baseline.missingNow();
    return {
      kind: 'blocked',
      lines: [
        '用例保护检查未通过：用例对照基准不可用，已拦下上报。',
        damaged.detail,
        '须恢复用例对照基准（认领时留存的测试文件版本）后再上报；确需改动旧用例，交回 AI 分析阶段修订。',
      ],
    };
  }
  // 认领时就有留存内容、参与对照的文件数（「留存时不存在」的条目没有可对照的用例，不计入）
  const compared = paths.filter((rel) => baseline.contentOf(rel) != null).length;
  for (const rel of paths) {
    const before = baseline.contentOf(rel);
    const after = f_worktreeText(root, rel);
    if (before === after) continue; // 与认领时逐字一致（含改后恢复原文的净结果口径）
    if (before == null) continue; // 认领时不存在：现在出现的用例全部算开发新增，不在本检查范围
    if (after == null && f_deletedOnTarget(root, wtTarget, rel)) {
      targetDeleted.push(rel);
      continue;
    }
    // BUG-20261207-001：工作区与基线的差异可能来自同步目标分支（别的条目合入的用例改动），
    // 先拿目标分支最新版本区分差异来源：与目标分支逐字一致时差异全部来自同步，不算本单修改；
    // 不一致时按「工作区对目标分支」拆用例，只把本单自己的改动算到本单头上。目标分支引用
    // 读不到时不猜测：按认领基线对照（reference 保持基线版本），拦截反馈里写明无法对照的原因。
    let reference = before;
    let byBaselineForUnreadableTarget = false;
    let usedTargetReference = false; // 对照参照已切到目标分支版本（读得到且与工作区不一致）
    if (wtTarget) {
      if (!targetRefOk) {
        byBaselineForUnreadableTarget = true;
      } else {
        const target = f_targetText(root, wtTarget, rel);
        if (target != null) {
          if (target === after) {
            targetSynced.push(rel);
            continue;
          }
          reference = target; // 目标分支上无此文件时保持基线对照（工作区版本相对目标分支全为差异，不放宽）
          usedTargetReference = true;
        }
      }
    }
    let diff = f_caseDiff(reference, after, rel);
    if (!diff) {
      uncheckable.push(rel); // 解析失败：无法按用例区分，不猜测、不拦截
      continue;
    }
    // BUG-20261216-005：参照为目标分支版本时做三向归因——「dev 对工作区」配对出的被修改用例，
    // 逐个取认领基线留存版本核对差异内容（逐字一致 / 逐行可由基线解释的不算本单修改，其余照拦）。
    // 过滤后整文件再无本单改动的文件与 targetSynced 同口径注明，不拦、不点名。
    if (usedTargetReference) {
      const hadOwnCandidates = diff.modified.length > 0 || diff.removed.length > 0;
      diff = f_attributeByBaseline(before, reference, after, diff, rel);
      if (hadOwnCandidates && !diff.modified.length && !diff.removed.length) {
        baselineExplained.push(rel);
        continue;
      }
    }
    for (const title of diff.modified) modified.push({ path: rel, title });
    for (const title of diff.removed) removed.push({ path: rel, title });
    if (byBaselineForUnreadableTarget) targetUnreadable.push(rel);
  }
  if (modified.length || removed.length) {
    const lines = f_blockedText(modified, removed);
    if (targetUnreadable.length) {
      lines.push(`注意：目标分支（${targetBranch}）的引用读不到，无法与目标分支最新版本对照区分差异是否来自同步，以下 ${targetUnreadable.length} 个测试文件已按认领基线对照列入上表，请人工核实：`);
      lines.push(...targetUnreadable.map((rel) => `- \`${rel}\``));
    }
    if (uncheckable.length) lines.push(`另有 ${uncheckable.length} 个测试文件相对认领基线有变化但解析失败，无法按用例区分，请人工核对：${uncheckable.join('、')}`);
    return { kind: 'blocked', lines, modified: modified.length, removed: removed.length };
  }
  if (uncheckable.length) {
    return {
      kind: 'unverified',
      lines: [
        `⚠ 未校验用例是否被改动：${uncheckable.length} 个测试文件相对认领基线有变化，但解析失败无法按用例区分，请人工核对：`,
        ...uncheckable.map((rel) => `- \`${rel}\``),
      ],
    };
  }
  // 目标分支已删除的文件没有可对照的用例（工作区里已没有），随同步带入、与目标分支逐字一致的
  // 文件、以及差异经三向归因全部来自认领基线已留存修订的文件（BUG-20261216-005），与基线有出入
  // 但没有本单改动，都不计入「保持原样」的数量
  const comparedNow = compared - targetDeleted.length - targetSynced.length - baselineExplained.length;
  let passLine = comparedNow > 0
    ? `已确认用例检查通过：对照认领时留存的版本，${comparedNow} 个测试文件的用例均保持原样`
    : '已确认用例检查通过：认领时留存的测试文件里没有需要对照的已确认用例';
  // BUG-20261207-001：说明里只给数量、不列文件与用例名——同步带入的用例改动不是本单的账，
  // 不在通过反馈里点名。两段说明并入首行：atb report 只输出首行，批量回执的注明也读它。
  if (targetSynced.length) {
    passLine += `；另有 ${targetSynced.length} 个测试文件与认领基线不同，但与目标分支（${targetBranch}）最新版本逐字一致，差异来自同步目标分支，不算本单修改`;
  }
  // BUG-20261216-005：三向归因后整文件再无本单改动的文件同样只给数量与来源、不点名文件与用例名。
  if (baselineExplained.length) {
    passLine += `；另有 ${baselineExplained.length} 个测试文件与认领基线不同，但逐用例核对差异全部来自认领基线已留存的修订（与目标分支改动并存），不算本单修改`;
  }
  if (targetUnreadable.length) {
    passLine += `；另有 ${targetUnreadable.length} 个测试文件因目标分支（${targetBranch}）引用读不到、未做同步来源区分，按认领基线对照无用例出入，请人工核对`;
  }
  const lines = [passLine];
  if (targetDeleted.length) {
    lines.push(`以下 ${targetDeleted.length} 个测试文件已在目标分支上被别的条目删除（随同步从工作区移除），不算本单删除，未按已确认用例对照：`);
    lines.push(...targetDeleted.map((rel) => `- \`${rel}\``));
  }
  return { kind: 'pass', lines, targetDeleted };
}
