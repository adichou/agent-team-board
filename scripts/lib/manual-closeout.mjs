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

import { i_autoCommitForRun, i_readManualRun, i_saveManualRunResult, i_updateManualRun } from './git-flow.mjs';
import { i_commitIncompleteReason, i_confirmOf, i_declareCommitConfirm } from './confirm-store.mjs';
import { i_commitReportDocOnly, i_mergeBack, i_mergeBackAsync, i_readWorktree } from './worktree.mjs';

const f_clip = (s, n) => String(s ?? '').slice(0, n);

// 手动收口（永不抛错：失败原样记录在结果中，改动保留在工作区，重复上报可重试）。
// BUG-20261218-013 起为 async：合回体在验证通过后做执行构建同源校验（异步服务探测），
// 构建不一致的拒绝在本函数按「合回失败」同一形态挂起（永不抛错契约保持）。
// cronRun：调用方传入的「定时测试运行中」事实（i_cronRunBlock 查询结果，非本模块依赖，
// 避免与 cron 模块互相导入）——REQ-20261201-011 MD-4 运行中收口不合回、延后待空闲补做。
// 返回 { skipped, suspended: { itemId, reason } | null, autoCommit, mergeBack?, deferred? }。
export async function i_closeoutManualReport({ dataDir, projectRoot, itemId, cronRun = null }) {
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
    // REQ-20261201-011 MD-4 定时测试运行中收口不合回：上报照常完成（报告已写、条目进入待
    // 测试、认领锁已释放），合回延后——dev 分支不前进、工作区目录与未提交改动原样保留，
    // 待补做标记落在 manual 运行记录（mergeBackDeferred），定时测试结束后的空闲检查自动补做
    //（定时运行收尾拉起的补做定时器 / cron 到期检查 / 看板轮询经 i_retryDeferredMergeBack，
    // 无需人工干预；BUG-20261212-008 起没有待补做事项时不排补做定时器，标记写入后的补做由
    // 运行收尾钩子拉起）。标记与工作区事实仅在 manual 运行记录存在时落账（无记录属异常残留，
    // 补做无从登记，不伪造）。
    if (cronRun) {
      const deferReason = `定时测试运行中，合回延后（${cronRun.taskName ? `任务「${cronRun.taskName}」` : '定时测试'}结束后自动补做）`;
      const autoCommit = { status: 'deferred', commits: [], reason: deferReason };
      i_saveManualRunResult(dataDir, itemId, autoCommit);
      i_updateManualRun(dataDir, itemId, {
        worktree: { path: worktree.path, state: worktree.state || 'active' },
        mergeBackDeferred: { at: new Date().toISOString(), cronRunId: cronRun.runId || null, reason: deferReason },
      });
      return { skipped: false, suspended: null, autoCommit, mergeBack: true, deferred: true };
    }
    // REQ-20261125-005 工作区在途：收口 = 合回 dev（SPEC-03）。永不抛错；失败即
    // 「合回失败」——工作区保留、声明待人工确认，人工处理后经确认闭环重试合回。
    // BUG-20261218-013：执行构建不一致的拒绝由合回体校验点抛出（i_mergeBack 重抛）——
    // 手动通道按合回失败同一形态挂起（工作区保留、reason 点名两侧构建根与修正方式），
    // 人工用正确构建重试即可闭环。
    let merged;
    try {
      merged = await i_mergeBack({ dataDir, projectRoot, itemId, run });
    } catch (e) {
      if (!(e && e.buildConsistency === true)) throw e;
      merged = { status: 'failed', commits: [], reason: String(e && e.message ? e.message : e), worktreeState: worktree.state || 'active' };
    }
    const autoCommit = {
      status: merged.status,
      commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
      ...(merged.reason ? { reason: merged.reason } : {}),
      ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
      ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
      // REQ-20261220-004：受保护路径拦截随收口结果上抛（→ 挂起确认记录字段，SPEC-02）。
      ...(merged.protectedBlock ? { protectedBlock: merged.protectedBlock } : {}),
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
  // runtime/confirms/confirmations/<ID>.md 留痕，BUG-20260918-003 起不进 git）。REQ-20261129-001：
  // 挂起只针对本条目——core.claim 只拒绝再次认领本条目，其他条目照常可认领。声明失败不吞错，
  // 如实并入挂起原因供人工核对。
  let suspended = { itemId, reason };
  try {
    i_declareCommitConfirm(dataDir, { run: saved || run, batch: null, autoCommit, projectRoot });
  } catch (e) {
    suspended = { itemId, reason: f_clip(`${reason}；挂起登记失败：${e && e.message ? e.message : e}`, 200) };
  }
  return { skipped: false, suspended, autoCommit };
}

// 内部：包内协作（cron 空闲检查调用）——补做延后的合回（REQ-20261201-011 MD-4）。永不抛错。
// 无延后标记或已挂起待人工确认 → 不重试（恢复走确认闭环）；工作区记录已不存在 → 标记视为
// 残留直接清除；补做成功 → 清除标记（合回成功本就删除工作区记录）；补做失败 → 清除标记并
// 走既有「合回失败→待人工确认提交」挂起，人工处理后经确认闭环重试合回。
// BUG-20261210-001：改 async 并走 i_mergeBackAsync——本函数由看板服务的空闲补做（定时运行
// 收尾拉起的补做定时器、/api/board 轮询与 cron 到期检查）在事件循环上调用，合回前验证
//（lint 与登记用例）须 spawn 后台执行，不得阻塞看板服务。
export async function i_retryDeferredMergeBack({ dataDir, projectRoot, itemId }) {
  const run = i_readManualRun(dataDir, itemId);
  if (!run || !run.mergeBackDeferred) return { retried: false };
  const waiting = i_confirmOf(dataDir, itemId);
  if (waiting && waiting.kind === 'develop' && waiting.state === 'waiting') {
    return { retried: false, suspended: true };
  }
  const worktree = i_readWorktree(dataDir, itemId);
  if (!worktree) {
    i_updateManualRun(dataDir, itemId, { mergeBackDeferred: null });
    return { retried: false, cleared: true };
  }
  // BUG-20261218-013：构建不一致的拒绝（i_mergeBackAsync 校验点重抛）按合回失败同一形态
  // 挂起——补做「永不抛错」契约保持；修正方式在 reason 里点名两侧构建根。
  let merged;
  try {
    merged = await i_mergeBackAsync({ dataDir, projectRoot, itemId, run });
  } catch (e) {
    if (!(e && e.buildConsistency === true)) throw e;
    merged = { status: 'failed', commits: [], reason: String(e && e.message ? e.message : e), worktreeState: worktree.state || 'active' };
  }
  const autoCommit = {
    status: merged.status,
    commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })),
    ...(merged.reason ? { reason: merged.reason } : {}),
    ...(merged.conflictFiles && merged.conflictFiles.length ? { conflictFiles: merged.conflictFiles } : {}),
    ...(merged.errorFull ? { errorFull: merged.errorFull } : {}),
    // REQ-20261220-004：受保护路径拦截随收口结果上抛（补做路径与上报路径同口径，SPEC-07）。
    ...(merged.protectedBlock ? { protectedBlock: merged.protectedBlock } : {}),
  };
  const saved = i_saveManualRunResult(dataDir, itemId, autoCommit);
  i_updateManualRun(dataDir, itemId, { mergeBackDeferred: null });
  if (merged.status === 'committed') {
    return { retried: true, merged };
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
  return { retried: true, merged, suspended };
}
