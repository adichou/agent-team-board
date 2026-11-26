// BUG-20260915-007 无 run 手动 /dev 的系统收口提交 —— 编排层。
// 批量通道（run receipt 核验通过 → 合回或 gitFlow.autoCommitForRun）与手动通道在此收口为
// 同一内核：`atb report <ID>`（不带 --run）在 core.report 写完 test-report.md 与状态之后，
// 由 CLI 调用 closeoutManualReport，按条目是否带独立工作区分三路（REQ-20261125-005）：
//   · 工作区在途 → 合回（worktree.mergeBack：前置检查 → 整理分组提交 → 只快进 dev →
//     根目录发布文档带回看板目录 → 删除工作区）；失败时工作区保留并记「合回失败」，
//     声明「待人工确认提交」挂起（SPEC-03 / SPEC-05），上报本身不受阻断；
//   · 工作区已合回（记录已删除、运行账本记 merged）→ 合回后再次上报：只把看板目录条目
//     目录里的测试报告按 doc 组补交，不做快照归因，已合回的代码与测试不重复提交；
//   · 无工作区（旧认领 / 非 git / 工作区下线前的存量）→ 沿用既有快照归因
//     （gitFlow.autoCommitForRun），口径不变。
// 共同规范：
//   · 分组规范 doc / test / 业务（消息「类型: 描述 单号」），只 commit 不 push；
//   · REQ-20260923-002：本单条目目录文档随 doc 组提交；根第一层文档不随收口提交、
//     不触发暂扣（工作区合回时差异带回看板目录保留在工作区，由人工/发布文档流程处理）；
//   · 由 atb 进程内部执行 git，不经 Agent Bash，不受 state-guard 拦截；
//   · 提交失败 / 归属不明 / 暂扣 → commitIncompleteReason 判定不完整，经 confirm-store
//     声明「待人工确认提交」挂起（任务页呈现 + waitingDevelopConfirm 项目级防呆），
//     上报本身不受阻断、条目照常进入待测试。

import { i_autoCommitForRun, i_readManualRun, i_saveManualRunResult } from './git-flow.mjs';
import { i_commitIncompleteReason, i_confirmOf, i_declareCommitConfirm } from './confirm-store.mjs';
import { i_commitReportDocOnly, i_mergeBack, i_readWorktree } from './worktree.mjs';

const f_clip = (s, n) => String(s ?? '').slice(0, n);

// 手动收口（永不抛错：失败原样记录在结果中，改动保留在工作区，重复上报可重试）。
// 返回 { skipped, suspended: { itemId, reason } | null, autoCommit, mergeBack?: boolean }。
export function i_closeoutManualReport({ dataDir, projectRoot, itemId }) {
  // 已挂起待人工确认提交：提交动作转入确认闭环（重新核验 / 确认并继续的授权补交或
  // 工作区合回重试），不越权重放提交——与批量通道 retryAutoCommit 对挂起运行的重试守卫同口径。
  const waiting = i_confirmOf(dataDir, itemId);
  if (waiting && waiting.kind === 'develop' && waiting.state === 'waiting') {
    return {
      skipped: true,
      suspended: { itemId, reason: waiting.reason || '自动提交不完整' },
      autoCommit: {
        status: 'skipped',
        commits: [],
        reason: `${itemId} 已挂起待人工确认提交：请到 Status Board 任务页「待人工确认」重新核验并确认后继续（授权补交 / 合回重试在确认闭环内执行）`,
      },
    };
  }
  const run = i_readManualRun(dataDir, itemId);
  const worktree = i_readWorktree(dataDir, itemId);
  if (worktree) {
    // REQ-20261125-005 工作区在途：收口 = 合回 dev（SPEC-03）。永不抛错；失败即
    // 「合回失败」——工作区保留、声明待人工确认，人工处理后经确认闭环重试合回。
    const merged = i_mergeBack({ dataDir, projectRoot, itemId, run });
    const autoCommit = {
      status: merged.status,
      commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
      ...(merged.reason ? { reason: merged.reason } : {}),
      ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
      ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
    };
    if (run) {
      run.worktree = { path: worktree.path, state: merged.worktreeState };
    }
    const saved = i_saveManualRunResult(dataDir, itemId, autoCommit);
    if (merged.status === 'committed') {
      return { skipped: false, suspended: null, autoCommit, mergeBack: true };
    }
    const reason = i_commitIncompleteReason(autoCommit) || merged.reason || '合回失败';
    let suspended = { itemId, reason };
    try {
      i_declareCommitConfirm(dataDir, {
        run: saved || run || { runId: `manual-${itemId}`, itemId, owner: null, batchId: null },
        batch: null,
        autoCommit,
        projectRoot,
      });
    } catch (e) {
      suspended = { itemId, reason: f_clip(`${reason}；挂起登记失败：${e && e.message ? e.message : e}`, 200) };
    }
    return { skipped: false, suspended, autoCommit, mergeBack: true };
  }
  if (run && run.worktree && run.worktree.state === 'merged') {
    // REQ-20261125-005 合回后再次上报：只补交看板目录条目目录里的测试报告（doc 组），
    // 不做快照归因（SPEC-03「合回后再次上报」）。
    const autoCommit = i_commitReportDocOnly({ dataDir, projectRoot, itemId });
    i_saveManualRunResult(dataDir, itemId, autoCommit);
    return { skipped: false, suspended: null, autoCommit, mergeBack: true };
  }
  if (!run) {
    // 历史认领（本机制上线前无快照）：无归因基线。不做猜测归因，也不登记无法经确认
    // 闭环解除的挂起（无快照的确认记录无法核验/补交，会把项目卡死在 waiting）——明确
    // 提示跳过；重新认领（claim / 例外 status → in-progress 均会补拍快照）后再上报即可收口。
    return {
      skipped: true,
      suspended: null,
      autoCommit: {
        status: 'skipped',
        commits: [],
        reason: '缺少认领时工作区快照（历史认领），不做猜测归因；重新认领本条目后再上报即可按快照收口，或人工在终端提交',
      },
    };
  }
  const autoCommit = i_autoCommitForRun({ dataDir, projectRoot, run });
  const saved = i_saveManualRunResult(dataDir, itemId, autoCommit);
  const reason = i_commitIncompleteReason(autoCommit);
  if (!reason) {
    return { skipped: false, suspended: null, autoCommit };
  }
  // 提交不完整挂起：declareCommitConfirm 登记「待人工确认提交」（confirms 账本 +
  // runtime/confirms/confirmations/<ID>.md 留痕，BUG-20260918-003 起不进 git），
  // waitingDevelopConfirm 使认领/派发在确认闭环前一律拒绝；
  // 手动通道无批次可暂停，项目级防呆即批量 pauseRequested 的等价物。声明失败不吞错，
  // 如实并入挂起原因供人工核对。
  let suspended = { itemId, reason };
  try {
    i_declareCommitConfirm(dataDir, { run: saved || run, batch: null, autoCommit, projectRoot });
  } catch (e) {
    suspended = { itemId, reason: f_clip(`${reason}；挂起登记失败：${e && e.message ? e.message : e}`, 200) };
  }
  return { skipped: false, suspended, autoCommit };
}
