#!/usr/bin/env node
// atb —— Agent Team Board 命令行工具。
// 用法：node atb.mjs <init|new|claim|rename|delete|status|report|list|show|move|prune-locks> [参数]
// 说明：accepted / planned / done 三个人工专属状态在 Agent 的 Bash 工具里会被
//       hooks/state-guard.mjs 拦截；本 CLI 面向用户终端与 Status Board。

import { i_recordLegacyRecovery } from './lib/legacy-recovery.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawn, spawnSync } = liteChildProcess;
// 进程环境面门面：cwd/argv/exit 默认透传真实 process（生产行为不变）；lite 世界 liteProcess.mock
// 后走假世界——进程内执行（黑盒/e2e 动态 import 本入口）时 CLI 世界种子与 serve 守护不再
// 落在真实仓库根，冷启动失败也不会 process.exit 杀死宿主测试进程。
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_HUMAN_ONLY_TO, i_STATES, i_actor, i_claim, i_createItem, i_dataDirFrom, i_deleteItem, i_editItem, i_getItemDetail, i_initData, i_listItems, i_moveBug, i_projectRootOfBoard, i_pruneLocks, i_renameItem, i_report, i_requireDataDir, i_resolveItemDir, i_returnItemToAnalysis, i_setStatus } from './lib/core.mjs';
// REQ-20261125-005 独立工作区：认领输出 / 详情视图 / 交回分析停放 / 合回后误写提醒
import { i_cronRunBlock } from './lib/cron-tasks.mjs';
import { i_parkWorktree, i_readWorktree, i_retryWorktreeCleanup, i_mainRepoStrayOf, i_strayBoardChangesOf, i_worktreeView } from './lib/worktree.mjs';
import { i_BATCH_RETENTION_MAX, i_abortBatch, i_batchSummary, i_batchTerminalReason, i_blockedCountAtCreate, i_checkBatch, i_createBatch, i_deleteBatch, i_finishRun, i_getBatch, i_latestBatch, i_listRuns, i_nextItem, i_pauseBatch, i_queueHeadBatch, i_releaseReservation, i_retryAutoCommit } from './lib/batch.mjs';
import { i_answerTicket, i_appendDiscussionRound, i_askTicket, i_createTicket, i_discussionFull, i_dispatchTickets, i_listTickets, i_readTicketFull, i_saveDiscussionMinutes, i_ticketDir } from './lib/oncall-store.mjs';
import { i_REFINE_PARALLEL_LIMIT, i_abortRefineBatch, i_autoPlanResultText, i_checkRefineBatch, i_createRefineBatch, i_declareRefineHold, i_finishRefineRun, i_getRefineBatch, i_listRefineRuns, i_nextRefineItem, i_pauseRefineBatch, i_queueHeadRefineBatch, i_refineAutoPlanOn, i_refineBatchPublicView, i_refineBatchTerminalReason, i_refineCommitResultText, i_refineSummary, i_releaseRefineRun } from './lib/refine-store.mjs';
// REQ-20260911-010：commit-store（提交规范内核）不再被 CLI 直接引用——批量 commit 命令组已回退，
// 索引查询走 gitFlow（REQ-20260911-009）。
import { i_normalizePromptForDisplay } from './lib/task-settings.mjs';
// REQ-20261125-004 用例登记检查：report 拦截 / --dry-run 只读试运行（判定与批量回执共用）
import { i_checkCaseRegistration } from './lib/case-registration.mjs';
// REQ-20261201-003 规格映射核对：report（含 --dry-run）在登记检查之后核对 README 规格与用例文档的逐项对应
import { i_checkReportSpecMapping } from './lib/report-spec-mapping.mjs';
// REQ-20261125-001 已确认用例保护：report 与批量成功回执拦截已确认用例的修改 / 删除（判定共用）
import { i_checkConfirmedCases } from './lib/case-protection.mjs';
import { i_CANDIDATE_KIND_LABEL, i_GROWTH_TYPE_LABEL, i_readAgentRun, i_readGrowth, i_saveAgentRunReceipt } from './lib/growth-store.mjs';
import { i_answerHold, i_cancelHold, i_declareHold, i_holdDetail, i_listHolds, i_resumeHold, i_waitingText } from './lib/hold-store.mjs';
import { i_unansweredCount } from './lib/hold-states.mjs';
import { i_confirmDetail, i_legacyConfirmViews, i_listConfirms, i_waitingText as confirmStore__waitingText, i_resolveConfirmAfterMerge } from './lib/confirm-store.mjs';
import { i_commitItemCreation, i_commitItemDeletion, i_itemCommitLog, i_itemOfCommit } from './lib/git-flow.mjs';
import { i_migrateLayout as migrateLayout__migrateLayout } from './lib/migrate-layout.mjs';
// REQ-20260918-003：clone 后从 git 历史重建看板状态（runtime/status 为空时的恢复入口）。
import { i_REBUILD_ACTOR, i_rebuildBoardStatus } from './lib/rebuild.mjs';
// BUG-20260915-007：无 run 手动 report 的系统收口提交编排（复用批量 autoCommitForRun 内核）。
import { i_closeoutManualReport } from './lib/manual-closeout.mjs';
// REQ-20260921-008：发布文档 AI 总结执行账本（独立锁 summary.lock，与实施/完善互斥隔离）。
import { i_createSummaryRun, i_finishSummaryRun, i_getSummaryRun, i_latestSummaryRun, i_markSummaryFile, i_summaryMarksForVer, i_summaryRunView } from './lib/docs-summary-store.mjs';
// REQ-20260921-012：发布文档 AI 翻译执行账本（独立锁 translate.lock，与总结/分析/开发互斥隔离）。
import { i_createTranslateRun, i_finishTranslateRun, i_getTranslateRun, i_latestTranslateRun, i_markTranslateFile, i_translateMarksForVer, i_translateRunView } from './lib/docs-translate-store.mjs';
// REQ-20260924-001：发布文档 AI 校对执行账本（独立锁 docscheck.lock，默认语言文档错别字与
// 默认语言文档错别字与行文规范核查，校对只读不改文档，核查结果经本账本自动上报看板）。
import { i_checkRunView, i_createCheckRun, i_finishCheckRun, i_getCheckRun, i_latestCheckRun, i_markCheckFile } from './lib/docs-check-store.mjs';
import { i_readVersion } from './lib/build-store.mjs';
// REQ-20261201-007：技能文档检测 + AI 技能核对执行账本（独立锁 skillscheck.lock，只读核对项目根 skills/）。
import { i_addSkillsCheckIssue, i_finishSkillsCheckRun, i_getSkillsCheckRun, i_latestSkillsCheckRun, i_skillsCheckView, i_startSkillsCheck } from './lib/skills-check-store.mjs';
import { i_DOCS_FLOW_LABEL, i_buildDocProofreadPrompt, i_buildDocSummaryPrompt, i_buildDocTranslatePrompt, i_customDocsOf, i_docLangsOf, i_evaluateDocsFlow } from './lib/publish-flow.mjs';

const args = liteProcess.argv.slice(2);

let cwd = liteProcess.cwd();
{
  const i = args.indexOf('--dir');
  if (i !== -1 && args[i + 1]) {
    cwd = args[i + 1];
    args.splice(i, 2);
  }
}

const jsonOut = args.includes('--json');
{
  const i = args.indexOf('--json');
  if (i !== -1) args.splice(i, 1);
}

function f_die(msg) {
  console.error(`✗ ${msg}`);
  liteProcess.exit(1);
}

// REQ-20261201-003：规格映射核对的反馈写法（沿用命令行既有口径）——通过用 ✓、未核对用 ⚠ / =，
// 都缩进排在用例登记检查结果之后；不通过由调用方经 f_die 以 ✗ 开头逐条列出。
function f_printSpecMapping(mapping) {
  if (mapping.kind === 'blocked') return;
  const mark = mapping.kind === 'pass' ? '✓' : mapping.kind === 'skipped' ? '⚠' : '=';
  console.log(`  ${mark} ${mapping.lines[0]}`);
}

const USAGE = `atb —— 智能体团队看板 CLI

用法：
  atb init                                     初始化 agent-team-board/（data/ 用户数据 + runtime/ 应用数据）
  atb migrate                                  旧布局（docs/agent-team-board/）一键迁移到新布局（幂等）
  atb rebuild                                  从 git 历史重建条目状态（clone 后恢复看板；仅 runtime 条目
                                               状态为空时允许；对 git 只读，不产生提交）
  atb new req  <标题> [--desc <描述>] [--accept]  创建需求（缺省状态 submitted；--accept 一步创建并接受）
  atb new bug  <标题> [--desc <描述>] [--accept]  创建 Bug（缺省状态 submitted；--accept 一步创建并接受；
                                               一律独立 Bug，引入来源写 design.md）
  atb claim <ID> [--by <会话标识>]             认领条目（accepted/planned → in-progress，原子锁）
  atb rename <ID> <新标题> [--desc <文本|->]   更改待接受条目标题与描述（仅待接受；--desc - 从 stdin 读多行，
                                               可省略标题仅改描述，标题/描述一次保存）
  atb delete <ID>                              删除待接受条目（目录整体移除，不可恢复；一并清理关联工作区及专属且已提交的测试文件）
  atb status <ID> <状态> [--force]            变更状态；accepted/planned/done 仅限人工在终端执行；
                                               --force 越过待人工决策未答项的确认完成拦截（显式二次确认后）
  atb report <ID> [--framework 名称] [--summary 文本] [--by 会话] [--run RUN-ID]
                                               写 test-report.md，标记待人工确认完成（--run 关联批量执行）
  atb worktree-cleanup <ID> [--at-current]  重试已合回条目的工作区清理；--at-current 在包含原合回提交的当前 dev 上重新复验
  atb return-analysis <ID> --reason 短句 [--by 会话]
                                               交回分析（REQ-20261125-005）：怀疑已确认用例有误时，
                                               条目退回已接受、工作区停放，重新走 AI 分析
  atb batch create                           创建 AI 开发批次（有未结束批次时入队排队，结束后自动接续）
  atb batch next [--batch ID] [--by 会话]      worker 领取本批一项（原子预留 + 项目实施互斥）
  atb batch check [--batch ID]                 主调度最小核对（当前项/计数/nextAction，≤2KiB）
  atb batch summary [--batch ID]               批次摘要（续接/看板用：当前执行、计数、最近记录、提示词）
  atb batch pause [--off] [--batch ID]         暂停/恢复后续领取（不停止在途执行）
  atb batch records [--batch ID] [--offset N] [--limit N]
                                               执行记录分页
  atb batch delete <BATCH-ID>                 删除未在执行的批次（在途/待核对会被拒绝）
  atb run receipt <RUN-ID> --result reported --report-ref 文件
                                               上报回执（reported 必带 --report-ref：条目 test-report 相对引用）
  atb run receipt <RUN-ID> --result blocked|failed --reason 短句
                                               [--safe-to-continue|--no-safe-to-continue]
  atb run receipt <RUN-ID> --result returned --reason 短句
                                               交回分析（REQ-20261125-005）：条目退回已接受、
                                               工作区停放待重新分析
                                               阻塞/失败回执（必带 reason；≤2KiB，详细错误落盘后引用）
  atb run release <RUN-ID> [--reason 短句]     释放未认领的预留（认领冲突换单等）
  atb run autocommit <RUN-ID>                  重试到待测试自动提交（REQ-20260911-009；幂等，
                                               已提交分组不重复；仅 reported 运行可重试）
  atb hold declare <ID> (--question 问题)... [--reason 短句] [--run RUN-ID] [--by 会话]
                                               worker 声明条目待人工决策（附问题清单；随后仍交 blocked 回执）
  atb hold list [--all]                        待人工确认清单（等待时长 / 未答计数 / 原因；不随批次结束消失）
  atb hold show <ID>                           单条详情（问题清单 / 作答进度 / 事件留痕）
  atb hold answer <ID> --q <问题号> --text <答复> [--note 补充] [--by 人工]
                                               人工补决策（仅人工；支持草稿，缺项时复工禁用）
  atb hold resume <ID> [--by 人工]             人工复工（决策齐备 → 条目回已计划队列重新取单）
  atb hold cancel <ID> [--note 说明] [--by 人工]
                                               人工作废声明（条目状态不变）
  atb confirm list [--all]                     挂起确认清单（自动提交不完整 / AI 分析问题；REQ-20260914-001）
  atb confirm show <ID>                        单条详情（文件状态 / 问题与作答 / 核验结果 / 事件留痕）
  atb refine hold <RUN-ID> --reason 短句 (--question 问题)... [--background 背景]
                                               worker 声明分析挂起（待人工确认分析；只挂起当前条目，队列继续）
  atb list [--type req|bug] [--status <状态>]  列出条目（--json 输出 JSON）
  atb show <ID>                                查看条目详情（--json 输出 JSON）
  atb move <BUG-ID> [--req <REQ-ID>|--standalone]
                                               移动 Bug 归属
  atb prune-locks [--dry-run]                  清理失效认领锁（条目不在办/不存在/已过期的锁）
  atb serve [--port N] [--open] [--log FILE]   后台启动看板服务；--open 同时打开系统浏览器

终端命令（REQ-20261126-001；经 package.json 的 bin 声明安装，装好后直接敲 atb …，无需 node 全路径）：
  用 npm pack 在发布包目录打出安装包，再 npm install -g <安装包路径> 安装 atb 命令；
  卸载用 npm uninstall -g agent-team-board。

Oncall 咨询看板（REQ-20260907-001；咨询单独立 ASK 序列，不进 REQ/BUG 状态机）：
  atb oncall new --title <标题> [--req <REQ-ID>] [--question-file <md>]
                                              创建咨询单（状态 待回复；正文可留空＝以标题作为正文；
                                              --req 绑定需求：派单读单自动携带该需求 README/design/test-cases）
  atb oncall list [--status pending|answering|answered|failed] [--req <REQ-ID>] [--json]
  atb oncall show <ASK-ID> [--json]           咨询单详情（含问题与各轮回答全文；绑定单含需求文档上下文）
  atb oncall ask <ASK-ID> --question-file <md> 追问（追加轮次，拉回待回复）
  atb oncall answer <ASK-ID> --by <会话> --mode zcode|codex [--file <md>]
                                              回答回传（缺省 --file 时从 stdin 读；转已回复）
  atb oncall dispatch <ASK-ID>… --mode zcode [--staff <客服人员>]
                                              生成 Oncall 主调度提示词（复制到 Zcode 新会话）

开放式讨论逐轮记录（REQ-20260910-018；讨论 Agent 会话经统一入口逐轮保存，看板只读展示）：
  atb disc show <ASK-ID> [--json]               讨论（新会话恢复上下文用：背景 + 纪要版本 + 全部轮次）
  atb disc round <ASK-ID> --file <round.json>   保存一轮（统一追加入口；round.json =
                                               {"user":"用户原文","summary":"回复总结","session":"来源会话","key":"幂等键"}；
                                               同 key 重试返回既有轮不重复；归属/字段不符明确报错）
  atb disc minutes <ASK-ID> --file <minutes.md> --base-version <N>
                                               更新纪要（乐观版本校验；版本冲突提示重读后再整理）

需求完善（REQ-20260907-003；REQ-20260908-020 起面向已接受单批量补 README 说明文档，涉及 UI 需含界面展示；design/test-cases 留待开发阶段；全程保持 accepted，不占实施互斥）：
  atb refine create [--ids ID1,ID2]
                                              创建完善任务（候选=已接受未完善；冻结候选+缺失原因+文档基线）
  atb refine next [--batch ID] [--by 会话]   子 Agent 领取一项（并行 ≤3：不同子代理同时领取不同条目；在途满 3 提示等待回执）
  atb refine done <RUN-ID> --summary <要点>  完成回执（须真实改过条目文档；无红灯用例须 --no-red-tests --reason 具体原因；
                                               核验通过后系统提交本单文档与登记用例，提交完成才记完善成功）
  atb refine fail <RUN-ID> --reason <短句>   失败回执
  atb refine release <RUN-ID> [--reason 短句] 释放未回执的预留
  atb refine check [--batch ID]              主调度最小核对（≤2KiB；在途列表 + nextAction=continue 即补派）
  atb refine summary [--batch ID]            批次摘要（当前/计数/最近记录/提示词）
  atb refine pause [--off] [--batch ID]      暂停/恢复后续领取
  atb refine abort [--batch ID]              终止任务（剩余项出局；在途需在对应子代理会话人工停止）
  atb refine records [--batch ID] [--offset N] [--limit N]  执行记录分页

发布文档 AI 总结（REQ-20260921-008；文档编写三阶段（REQ-20260921-012）阶段一「默认语言先行」；
独立锁 summary.lock，与 AI 分析 / AI 开发互不占用；只总结默认语言四个发布文档，人工审查与提交
在看板「文档编写」页执行）：
  atb summary start --id <BLD-ID> [--by 会话]  启动一轮 AI 总结（返回 runId + 提示词）
  atb summary file <RUN-ID> --file <文件名> --state <summarizing|summarized>
                                              逐文件进度回执（正在总结 / 已总结待审核）
  atb summary done <RUN-ID> --summary <要点>   完成回执
  atb summary fail <RUN-ID> --reason <短句>    中断回执（不悬挂「正在总结」，可重启续跑）
  atb summary show [RUN-ID]                    进度视图（x/4、当前文件、锁占用）

发布文档 AI 翻译（REQ-20260921-012；阶段二「AI 翻译与审查」——默认语言四文件全部人工审核后，
以已审核默认语言文档为唯一基准产出剩余语言文档；独立锁 translate.lock，与总结/分析/开发互不占用）：
  atb translate start --id <BLD-ID> [--by 会话] 启动一轮 AI 翻译（默认语言 4/4 已审核才可启动；
                                                返回 runId + 提示词；基准更新时按最新磁盘基准）
  atb translate file <RUN-ID> --file <文件名> --state <translating|translated>
                                              逐文件进度回执（正在翻译 / 已翻译待审核）
  atb translate done <RUN-ID> --summary <要点>  完成回执（待翻译文件均进入已翻译待审核）
  atb translate fail <RUN-ID> --reason <短句>   中断回执（残留「正在翻译」回退，不悬挂）
  atb translate show [RUN-ID]                   进度视图（x/N、当前文件、锁占用；缺省最新 run）

发布文档 AI 校对（REQ-20260924-001；默认语言文档错别字与语言习惯行文规范核查，
校对只读不改文档；独立锁 docscheck.lock，与总结/翻译/分析/开发互不占用）：
  atb docscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 校对（默认语言文件 pending；返回 runId + 提示词）
  atb docscheck file <RUN-ID> --file <文件名> --state <checking|pass|fail> [--issues <问题清单>]
                                              逐文件结果回执（fail 必带 issues：行号/原文片段与修改建议）
  atb docscheck done <RUN-ID> --summary <要点>  完成回执（核查结果自动上报看板展示）
  atb docscheck fail <RUN-ID> --reason <短句>   中断回执（残留「核查中」回落，不悬挂）
  atb docscheck show [RUN-ID]                   结果视图（pass/fail/pending、问题清单；缺省最新 run）

AI 技能核对（REQ-20261201-007；以已审核的发布文档为口径，只读核对项目根 skills/ 下的技能及配套文档，
只读核对：不修改、不保存、不提交任何技能文档；独立锁 skillscheck.lock，与总结/翻译/校对/分析/开发互不占用）：
  atb skillscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 技能核对（返回 runId + 提示词；默认语言文档全部已审核才可启动）
  atb skillscheck issue <RUN-ID> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"
                                                回执一条建议（缺失类建议 --orig 可为空串，但不可省略）
  atb skillscheck done <RUN-ID> --summary <要点>  完成回执（建议自动回显到看板，供人工逐条接受 / 拒绝）
  atb skillscheck fail <RUN-ID> --reason <短句>   中断回执（看板显示原因并提供重试入口）
  atb skillscheck show [RUN-ID]                   结果视图（清单 / 建议 / 决断 / 锁占用；缺省最新 run）

提交索引（REQ-20260911-009；条目 ↔ commit 双向查询，只读）：
  atb commit log <ITEM-ID>                     查该单全部提交（hash+消息；账本与 git 历史合并）
  atb commit which <HASH|消息文本>             从提交反查条目（消息含单号 REQ-/BUG-）
  （人工触发的批量 commit 命令组已随 REQ-20260911-010 回退下线；本地提交唯一路径为
   开发完成到待测试的自动提交，见 atb run autocommit）

状态机：submitted → accepted → planned → in-progress → done（人工驳回：done → in-progress、accepted → submitted、planned → accepted 移出计划）

营销 project-growth 工作流（REQ-20260910-022；外部 Agent 会话的统一回执入口，写入 marketing/agent-runs/）：
  atb growth receipt <RUN-ID> --file <draft.json> [--session <来源会话>]
                                              写入 AI 任务回执草稿（幂等：同任务重复提交跳过；
                                              输入基线过期 / 跨项目 / 数据不足带候选均拒绝，不覆盖他人更新）
  atb growth show <RUN-ID>                    查看任务（输入引用及版本 / 状态 / 摘要 / 草稿引用 / 回执日志；
                                              新会话按任务 ID 读取接续上下文）
  atb growth list                             任务列表（waiting / received / done 与执行结果）`;

// REQ-20261129-003：领取回执里的工作目录要求——宿主不能为子代理指定工作目录，所以随工作区
// 绝对路径一并写明：先进入工作区，文件操作用工作区下的绝对路径，命令显式指定工作目录。
// 私有：只在文本回执里逐行输出。
function f_workdirReceiptLines(worktreePath) {
  return [
    `  cd ${worktreePath}`,
    '  先进入该工作区再操作：文件操作一律使用工作区下的绝对路径（不要写进主仓）；Git、测试等命令显式指定工作目录。',
  ];
}

// 把 ["--flag", "值"] 与位置参数拆开；值里允许带空格（shell 引号保证成一个 token）
function f_parseOpts(tokens, valueFlags) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const eq = t.indexOf('=');
    if (t.startsWith('--')) {
      const name = eq === -1 ? t.slice(2) : t.slice(2, eq);
      let val = eq === -1 ? null : t.slice(eq + 1);
      if (val === null && valueFlags.has(name) && i + 1 < tokens.length) val = tokens[++i];
      opts[name] = val === null ? true : val;
    } else {
      pos.push(t);
    }
  }
  return { pos, opts };
}

function f_shortType(t) {
  return t === 'requirement' ? 'req' : 'bug';
}

function f_typeFromArg(s) {
  if (s === 'req' || s === 'requirement') return 'requirement';
  if (s === 'bug') return 'bug';
  return null;
}

function f_truncate(s, n) {
  s = String(s || '');
  return [...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s;
}

function f_fmtTable(items) {
  const cols = [
    ['ID', 17, (x) => x.id],
    ['类型', 4, (x) => f_shortType(x.type)],
    ['状态', 12, (x) => x.status],
    ['认领者', 14, (x) => f_truncate(x.owner || '-', 14)],
    ['标题', 40, (x) => f_truncate(x.title, 40)],
  ];
  const rows = items.map((x) => cols.map(([, w, f]) => f_truncate(String(f(x) ?? ''), w).padEnd(w)).join('  '));
  const head = cols.map(([, w, f], i) => f_truncate(cols[i][0], w).padEnd(w)).join('  ');
  return [head, ...rows].join('\n');
}

function f_printStatusLine(st) {
  const marks = { submitted: '○', accepted: '◎', planned: '◈', 'in-progress': '◐', done: '●' };
  console.log(`${marks[st.status] || '·'} ${st.id}  [${st.status}]  ${st.title}`);
}

async function f_main() {
  const [cmd, ...rest] = args;
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    console.log(USAGE);
    return;
  }

  if (cmd === 'init') {
    const dir = i_initData(cwd);
    console.log(`✓ 已初始化看板数据目录：${dir}`);
    console.log('  Git 工作流已就绪：当前分支 dev（REQ-20260911-009：开发在 dev 分支进行，到待测试自动提交；仅本地操作不 push）');
    console.log('  下一步：atb new req "需求标题"');
    return;
  }

  // REQ-20260916-007 旧布局一键迁移：docs/agent-team-board/ → agent-team-board/{data,runtime}
  if (cmd === 'migrate') {
    const { opts } = f_parseOpts(rest, new Set());
    if (opts.help || opts.h) {
      console.log('用法：atb migrate\n旧布局（docs/agent-team-board/）一键迁移到新布局（agent-team-board/{data,runtime}）：条目文档 git mv 至 data/（保留历史），运行应用数据迁 runtime/ 并退出版本控制（本地保留）。幂等可重试，不自动 commit。');
      return;
    }
    const r = migrateLayout__migrateLayout(cwd);
    if (!r.changed) {
      console.log(`= ${r.reason}`);
      if (jsonOut) console.log(JSON.stringify(r, null, 2));
      return;
    }
    console.log(`✓ 已迁移到新布局：${r.dataDir}`);
    console.log(`  条目 ${r.items} 个；git mv ${r.moved.gitMv} 项、移动未跟踪 ${r.moved.plain} 项、应用数据退出跟踪 ${r.moved.untracked} 项（本地保留）${r.moved.duplicate ? `、同名同内容判重 ${r.moved.duplicate} 项` : ''}`);
    console.log('  变更留在工作区/索引，请随下一次提交入库（本仓库批量/收口提交会自动收纳）');
    if (jsonOut) console.log(JSON.stringify(r, null, 2));
    return;
  }

  // REQ-20260918-003 clone 后从 git 历史重建看板状态：新机器 runtime/status/ 为空时，
  // 扫描 data/ 条目目录并按「git 历史消息含单号」判定 done / submitted（对 git 只读）。
  if (cmd === 'rebuild') {
    const { opts } = f_parseOpts(rest, new Set());
    if (opts.help || opts.h) {
      console.log('用法：atb rebuild\n从 git 历史重建条目状态（clone 后恢复看板）：扫描 data/ 条目目录，git 提交历史消息含单号 → done、无提交痕迹 → submitted（默认当前检出分支完整历史）。仅允许 runtime 条目状态为空（或全部由本命令产生）时执行；对 git 全程只读，不产生提交 / 推送 / 分支变更，不改 data/ 条目文档。');
      return;
    }
    const dataDir = i_requireDataDir(cwd);
    const r = i_rebuildBoardStatus(dataDir);
    if (jsonOut) { console.log(JSON.stringify(r, null, 2)); return; }
    if (!r.total) {
      console.log('= data/ 下没有条目，无可重建内容');
      return;
    }
    console.log(`✓ 重建完成：共 ${r.total} 个条目（done ${r.done} · submitted ${r.submitted}）`);
    if (!r.isRepo) console.log('  ⚠ 项目不是 git 仓库：全部条目按无提交痕迹判为 submitted');
    for (const l of r.lines) {
      const basis = l.basis ? `${l.basis.hash.slice(0, 10)} ${l.basis.subject}` : '无提交痕迹';
      console.log(`  · ${l.id} → ${l.status}（${basis}）${l.kept ? ' · 沿用上次重建' : ''}`);
    }
    console.log(`  状态文件：${path.join(r.dataDir, 'runtime', 'status')}/<ID>.json（history 留痕 by ${i_REBUILD_ACTOR}）`);
    return;
  }

  if (cmd === 'new') {
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['desc']));
    const type = f_typeFromArg(pos[0]);
    if (!type) f_die(`new 的第一个参数必须是 req 或 bug（得到：${pos[0] ?? '空'}）`);
    const title = pos.slice(1).join(' ').trim();
    if (!title) f_die('缺少标题：atb new req|bug <标题>');
    // REQ-20260908-009：去掉 Bug 归属需求选项——一律独立 Bug，源单写 design.md 引入来源节。
    if (opts.req != null || opts.parent != null) {
      f_die('--req/--parent 已不再支持：Bug 一律独立创建；引入来源（源单）请写入 design.md「引入来源」节');
    }
    const st = i_createItem(dataDir, {
      type,
      title,
      description: opts.desc || '',
      parent: null,
      by: i_actor(),
      // REQ-20260910-015：--accept 一步创建并接受（人工终端专属一步直达 accepted；Agent 侧被 state-guard 拦截）
      accept: opts.accept === true || opts.accept === 'true',
    });
    if (st.status === 'accepted') {
      console.log(`✓ 已创建 ${st.id}：${st.title}（已接受，「创建并接受」一步完成）`);
      console.log(`  目录：${i_resolveItemDir(dataDir, st.id).dir}`);
      console.log('  已直接进入已接受（未完善），进入 AI 分析候选，无需再人工接受');
    } else {
      console.log(`✓ 已创建 ${st.id}：${st.title}（状态 submitted）`);
      console.log(`  目录：${i_resolveItemDir(dataDir, st.id).dir}`);
      console.log('  等待人工接受（Status Board「接受」或终端 atb status <ID> accepted）');
    }
    // REQ-20260927-001：创建即留痕——同步提交新条目目录（对齐 REQ-20260923-004 删除留痕口径：
    // 只 commit 不 push、不切分支、不卷入其他改动；失败不阻断创建，按 reason 指引人工补提交）
    const gc = i_commitItemCreation({ projectRoot: cwd, itemId: st.id, itemDir: i_resolveItemDir(dataDir, st.id).dir });
    if (gc.status === 'committed') console.log(`  ↳ 已同步提交 ${gc.shortHash}：${gc.commit.subject}`);
    else if (gc.status === 'failed') console.log(`  ⚠ ${gc.reason}`);
    else console.log(`  ↳ ${gc.reason}`);
    if (jsonOut) console.log(JSON.stringify({ ...st, gitCommit: { status: gc.status, ...(gc.commit ? { shortHash: gc.shortHash, subject: gc.commit.subject } : { reason: gc.reason }) } }, null, 2));
    return;
  }

  if (cmd === 'claim') {
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['by']));
    if (!pos[0]) f_die('用法：atb claim <ID> [--by <会话标识>]');
    // REQ-20261030-001 定时测试运行期间的领取互斥（SPEC-07 反向）：立即返回（不挂起等待），
    // 等待提示与重试指引输出到 stdout（区别于错误信息走 stderr），退出码非 0；不产生认领锁、
    // 不改动条目状态。定时测试跑完（或被人工终止）后重试即可正常开始，无需人工干预。
    const cronBlock = i_cronRunBlock(dataDir);
    if (cronBlock) {
      console.log(`⏳ 定时测试运行中：${cronBlock.taskName || '定时任务'}（${cronBlock.startedAt} 开始），领取暂缓；请等本次定时测试结束（或人工终止）后重试，届时可直接重新执行本命令正常领取，无需人工干预。`);
      process.exit(1);
    }
    const st = i_claim(dataDir, pos[0], opts.by || undefined);
    // 提示与实际流转一致（BUG-20260903-004）：主路径直达 in-progress；存量续认状态不变，不谎报
    const tip =
      st.status === 'in-progress'
        ? '状态 in-progress，可直接实施'
        : `状态 ${st.status}（存量条目续认，需人工放行为 in-progress 后实施）`;
    console.log(`✓ 已认领 ${st.id}（owner: ${st.owner}，${tip}）`);
    // REQ-20261125-005：认领输出说明工作区位置（非 git 项目无此行）；复用工作区同步 dev
    // 有冲突时照常认领成功，明确列出冲突文件并提示先解决（SPEC-01 / SPEC-07 异常）
    const wtView = i_worktreeView(dataDir, st.id);
    if (wtView) {
      console.log(`工作区：${wtView.path}`);
      console.log(`合回分支：${wtView.targetBranch}`);
      if (Array.isArray(wtView.syncConflicts) && wtView.syncConflicts.length) {
        console.log(`⚠ 同步 ${wtView.targetBranch} 冲突：${wtView.syncConflicts.join('、')}——请在工作区里解决冲突（重跑 lint 与关联用例）后再上报；目标分支未更新`);
      }
    }
    if (jsonOut) console.log(JSON.stringify(st, null, 2));
    return;
  }

  if (cmd === 'return-analysis') {
    // REQ-20261125-005 交回分析：开发子代理怀疑已确认的用例本身写错时，把条目退回
    // 「已接受」重新走 AI 分析（SPEC-06）。停放工作区、释放认领锁与实施占用、历史留痕
    // 带原因、完善状态置未完善——都由 core 与 worktree 层完成。
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['reason', 'by']));
    const id = pos[0];
    if (!id) f_die('用法：atb return-analysis <ID> --reason "怀疑哪个用例、为什么" [--by <会话>]');
    const reason = String(opts.reason || '').trim();
    if (!reason) f_die('交回分析必须说明原因：--reason "怀疑哪个用例、为什么"（必填，≤200 字）');
    if ([...reason].length > 200) f_die('交回分析的原因超过 200 字，请精简为短摘要');
    const by = opts.by || i_actor();
    const st0 = i_getItemDetail(dataDir, id);
    if (st0.owner && by !== st0.owner) {
      f_die(`${id} 由 ${st0.owner} 认领：只有持有它的会话（或其运行回执）才能交回分析（请用 --by 标明）`);
    }
    const st = i_returnItemToAnalysis(dataDir, id, { by, reason });
    const park = i_parkWorktree({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id, reason: `交回分析：${reason}` });
    const wtRecord = i_readWorktree(dataDir, id);
    const parkedLine = !wtRecord
      ? '无工作区，分析产出将直接写看板目录'
      : (park.ok
        ? `工作区已停放：书签 ${park.bookmark}，目录保留待重新分析`
        : `⚠ 书签未建立：${park.error || '未知原因'}（工作区目录与改动原样保留，处理 Git 问题后下次停放或收口会再试）`);
    console.log(`✓ ${id} 已交回分析：状态 accepted，等待重新分析`);
    console.log(`  ${parkedLine}`);
    if (jsonOut) console.log(JSON.stringify({ ...st, worktree: i_worktreeView(dataDir, id), parked: park }, null, 2));
    return;
  }

  if (cmd === 'rename') {
    // REQ-20260907-011：待接受条目改标题（status.title 与文档首行同步）；仅 submitted 可改。
    // REQ-20260908-011：--desc 同时编辑描述（README 描述节整体替换）；--desc - 从 stdin 读多行；
    // 带 --desc 时标题可省略（仅改描述），与网页编辑弹窗同口径。
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['desc']));
    const [id, ...titleParts] = pos;
    const title = titleParts.join(' ').trim();
    const hasDesc = Object.prototype.hasOwnProperty.call(opts, 'desc');
    if (!id || (!title && !hasDesc)) f_die('用法：atb rename <ID> <新标题> [--desc <文本|->]');
    if (hasDesc) {
      let desc = opts.desc === true ? '' : String(opts.desc); // 裸 --desc 视为清空描述
      if (desc === '-') desc = fs.readFileSync(0, 'utf8'); // stdin 多行
      const st = i_editItem(dataDir, id, { title: title || undefined, description: desc, by: i_actor() });
      console.log(`✓ 已编辑 ${st.id}：标题「${st.title}」，描述已写回 README 对应章节（待接受）`);
      if (jsonOut) console.log(JSON.stringify(st, null, 2));
      return;
    }
    const st = i_renameItem(dataDir, id, { title, by: i_actor() });
    console.log(`✓ 已更改 ${st.id} 标题：${st.title}（待接受，文档首行已同步）`);
    if (jsonOut) console.log(JSON.stringify(st, null, 2));
    return;
  }

  if (cmd === 'delete') {
    // REQ-20260908-003：删除待接受条目（仅 submitted；目录整体移除，单号计数器不回退）。
    // 删除为人工清理操作，Agent 侧请遵循「不代替人工处置条目」的看板纪律。
    // BUG-20261124-002：同步清理归属本条目的专属测试文件与登记为独占的夹具；拟清理文件有
    // 未提交改动时阻止删除，清理失败保留条目并恢复已删文件；结果列出处理清单供人工核对。
    const dataDir = i_requireDataDir(cwd);
    const { pos } = f_parseOpts(rest, new Set());
    const id = pos[0];
    if (!id) f_die('用法：atb delete <ID>');
    const r = i_deleteItem(dataDir, id, { by: i_actor(), projectRoot: cwd });
    console.log(`✓ 已删除 ${r.id}「${r.title}」（待接受，条目目录已整体移除，不可恢复）`);
    if (r.worktree) console.log(`  ↳ 已清理关联工作区：${r.worktree.path}`);
    const c = r.cleanup || { removed: [], manual: [] };
    if (c.removed.length) {
      console.log(`  ↳ 同步删除 ${c.removed.length} 个测试文件：`);
      for (const p of c.removed) console.log(`    - ${p}`);
    }
    if (c.manual.length) {
      console.log('  ↳ 未自动删除，请人工检查：');
      for (const m of c.manual) console.log(`    - ${m.path}（${m.reason}）`);
    }
    if (c.removed.length || c.manual.length) {
      console.log('    （不带单号也未登记为独占的夹具，系统无法识别，请人工检查）');
    }
    // REQ-20260923-004：删除即留痕——同步提交被删目录与已删测试文件的删除差异（只 commit
    // 不 push、不卷入其他改动）；失败不回滚删除，差异留工作区，按 reason 指引人工补提交。
    const gc = i_commitItemDeletion({ projectRoot: cwd, itemId: r.id, itemDir: r.dir, extraPaths: c.removed });
    if (gc.status === 'committed') console.log(`  ↳ 已同步提交 ${gc.shortHash}：${gc.commit.subject}`);
    else if (gc.status === 'failed') console.log(`  ⚠ ${gc.reason}`);
    else console.log(`  ↳ ${gc.reason}`);
    if (jsonOut) console.log(JSON.stringify({ ok: true, id: r.id, title: r.title, type: r.type, cleanup: c, worktree: r.worktree, gitCommit: { status: gc.status, ...(gc.commit ? { shortHash: gc.shortHash, subject: gc.commit.subject } : { reason: gc.reason }) } }, null, 2));
    return;
  }

  if (cmd === 'status') {
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['force']));
    const [id, to] = pos;
    if (!id || !to) f_die('用法：atb status <ID> <submitted|accepted|in-progress|done>');
    if (i_HUMAN_ONLY_TO.has(to)) {
      console.log(`⚠ ${to} 是人工专属状态；请确认这是用户本人操作（Agent 侧会被钩子拦截）。`);
    }
    // BUG-20260918-002：确认完成只做状态流转——不采集管理文件基线、不执行任何 git 提交，
    // 留痕文档留在工作区随既有通道（收口提交 / 人工提交 / 文档提交）入库
    // （REQ-20260914-007 管理记录自动提交闭环已随应用数据分离整体下线）。
    const { changed, status: st } = i_setStatus(dataDir, id, to, {
      by: i_actor(),
      // REQ-20260911-007：--force 越过待人工决策未答项的确认完成拦截（仅人工终端；Agent 被 state-guard 拦）
      force: opts.force === true,
    });
    if (changed) f_printStatusLine(st);
    else console.log(`= ${id} 已处于 ${to}，无变化`);
    if (jsonOut) console.log(JSON.stringify(st, null, 2));
    return;
  }

  if (cmd === 'worktree-cleanup') {
    const dataDir = i_requireDataDir(cwd);
    const id = rest[0];
    i_resolveItemDir(dataDir, id);
    const atCurrent = rest.includes('--at-current');
    const result = i_retryWorktreeCleanup({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id, atCurrent });
    if (result.verifiedCloseout && !result.reason) i_resolveConfirmAfterMerge(dataDir, id, { commits: result.commits });
    if (jsonOut) console.log(JSON.stringify(result));
    else {
      // BUG-20261129-008：在当前 dev 上重新复验时，如实回显本次核验的提交与原合回提交。
      if (result.verifiedTip && result.verifiedTip !== result.mergedTip) {
        console.log(`本次复验的提交：${result.verifiedTip}（原合回提交 ${result.mergedTip}）`);
      }
      if (!result.reason && atCurrent && result.verifiedTip) console.log('✓ 已在当前 dev 上复验通过，工作区和临时分支已清理');
      else console.log(result.reason || '✓ 工作区和临时分支已清理');
    }
    if (result.reason) process.exitCode = 1;
    return;
  }

  if (cmd === 'report') {
    const dataDir = i_requireDataDir(cwd);
    // BUG-20261129-006：--coverage 不再有意义——旧版本 atb 仍会传，为兼容保留解析（任意值都忽略、不报错）。
    const { pos, opts } = f_parseOpts(rest, new Set(['coverage', 'framework', 'summary', 'by', 'run']));
    if (!pos[0]) f_die('用法：atb report <ID> [--framework 名称] [--summary 文本] [--by 会话] [--run RUN-ID] [--dry-run]');
    // REQ-20261125-001：已确认用例保护（写报告、改状态之前）——修改、改名或删除认领时已确认
    // 的测试用例会拦下上报，逐条列出并给出恢复重报 / 交回分析两条出路；没有可用对照版本时不
    // 拦截，注明「未校验用例是否被改动」。检查先于用例登记检查执行：整文件删除的现场不能进入
    // 登记检查的逐文件读取口径。试运行（--dry-run）不输出本检查结果，仅登记口径照旧。
    const confirmed = i_checkConfirmedCases({ dataDir, itemId: pos[0] });
    // REQ-20261125-004：用例登记检查（写报告、改状态之前）——开发新增的用例必须以 code-ref-js
    // 引用块登记进条目用例文档，发现未登记的用例时拦下上报、逐条列出，补登记后重新上报；
    // 未引入 litenvi-node 或没有可用基线时不拦截（未校验时注明原因，不显示成检查通过）。
    const registration = i_checkCaseRegistration({ dataDir, itemId: pos[0], dryRun: opts['dry-run'] === true });
    if (opts['dry-run']) {
      // SPEC-06 只读试运行：只输出判定结果，不做任何上报动作（不写报告、不改状态、不动认领锁、不提交），
      // 条目处于任何状态都可执行，用于排查已经开发完的存量条目。
      for (const line of registration.lines) console.log(line);
      process.exitCode = registration.kind === 'blocked' ? 1 : 0;
      // REQ-20261201-003 SPEC-06：登记检查没拦下时，试运行同样列出规格映射问题——按工作区当前文档
      // 核对（不提交），原因行与随后正式上报列出的相同；登记检查先不通过时不进入映射核对。
      if (registration.kind !== 'blocked') {
        const mapping = await i_checkReportSpecMapping({ dataDir, itemId: pos[0], dryRun: true });
        if (mapping.kind === 'blocked') {
          console.log(`✗ ${mapping.lines.join('\n')}`);
          process.exitCode = 1;
        } else {
          f_printSpecMapping(mapping);
        }
      }
      if (jsonOut) console.log(JSON.stringify({ itemId: pos[0], dryRun: true, kind: registration.kind, lines: registration.lines }, null, 2));
      return;
    }
    if (confirmed.kind === 'blocked') f_die(confirmed.lines.join('\n'));
    if (confirmed.kind === 'unverified') console.log(confirmed.lines[0]);
    else if (confirmed.kind === 'pass') console.log(`✓ ${confirmed.lines[0]}`);
    if (registration.kind === 'blocked') f_die(registration.lines.join('\n'));
    if (registration.kind === 'unverified') console.log(registration.lines[0]);
    else if (registration.kind === 'pass') console.log(`✓ ${registration.lines[0]}`);
    // REQ-20261201-003 SPEC-01～03：用例登记检查之后核对规格映射（带工作区的条目先把本轮条目文档提交
    // 到条目分支，再从该提交核对）。不通过在此拦下——写报告、改状态之前，不触发收口提交。
    const specMapping = await i_checkReportSpecMapping({ dataDir, itemId: pos[0] });
    f_printSpecMapping(specMapping);
    if (specMapping.kind === 'blocked') f_die(specMapping.lines.join('\n'));
    const st = i_report(dataDir, pos[0], {
      framework: opts.framework || '',
      summary: opts.summary || '',
      by: opts.by || undefined,
      run: opts.run ? { runId: opts.run } : null,
    });
    console.log(`✓ 已写入测试报告：${i_resolveItemDir(dataDir, st.id).dir}/test-report.md`);
    console.log(`  ${st.id} 标记为「待人工确认完成」${opts.run ? ` · 关联运行 ${opts.run}` : ''}`);
    // BUG-20260915-007：无 run 的手动上报在 report 成功后走系统收口提交——与批量 run
    // receipt 同口径（认领时快照归因、doc/test/业务分组、消息带单号、只 commit 不 push、
    // 失败/归属不明挂起待人工确认）；上报本身不受收口结果影响，条目已进入待测试。
    let closeout = null;
    if (!opts.run) {
      closeout = i_closeoutManualReport({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: st.id });
      const ac = closeout.autoCommit;
      if (ac.status === 'committed') {
        console.log(`✓ 系统收口提交 ${ac.commits.length} 组（只 commit 不 push，atb commit log ${st.id} 可查）：`);
        if (ac.reason) console.log(`⚠ ${ac.reason}`);
        for (const c of ac.commits) console.log(`  · ${c.hash.slice(0, 10)} ${c.subject}`);
      } else if (closeout.suspended) {
        console.log(`⚠ 收口提交不完整：${closeout.suspended.reason}`);
        console.log('  已挂起待人工确认：请到 Status Board 任务页「待人工确认」核对差异并确认后继续（上报已完成，条目进入待测试；确认闭环内完成补交）');
      } else {
        console.log(`= 收口提交：${ac.reason || '本单无待提交改动'}`);
      }
    }
    // REQ-20261125-005：工作区合回后，看板目录里本单条目目录若仍有未提交改动（子代理
    // 误写），如实提醒——这些改动不会被合回，继续留在看板目录（SPEC-02 异常）。
    if (closeout && closeout.mergeBack && !closeout.suspended) {
      const strays = i_strayBoardChangesOf(i_projectRootOfBoard(dataDir), st.id);
      if (strays.length) {
        console.log(`⚠ 看板目录里有本单条目目录的未提交改动（不会被合回，请人工核对处理）：${strays.slice(0, 5).join('、')}${strays.length > 5 ? ` 等 ${strays.length} 个` : ''}`);
      }
      // REQ-20261129-003：主仓里不属于任何条目目录、未被忽略的改动与未跟踪文件（误写遗留）同样
      // 列出路径——只提醒，不清理、不提交、不改动，由人工决定如何处理（合回后按当时实际重新扫描）。
      const mainStrays = i_mainRepoStrayOf(i_projectRootOfBoard(dataDir));
      if (mainStrays.length) {
        console.log(`⚠ 主仓遗留（不属于任何条目目录的源码改动与未跟踪文件，不会被合回，请人工核对处理）：${mainStrays.slice(0, 5).join('、')}${mainStrays.length > 5 ? ` 等 ${mainStrays.length} 个` : ''}`);
      }
    }
    if (jsonOut) console.log(JSON.stringify(closeout ? { ...st, closeout } : st, null, 2));
    return;
  }

  // ---------- 批量开发（REQ-20260906-002；REQ-20260908-010 改名） ----------

  if (cmd === 'batch') {
    await f_batchCmd(rest);
    return;
  }

  // ---------- Oncall 咨询看板（REQ-20260907-001） ----------

  if (cmd === 'oncall') {
    await f_oncallCmd(rest);
    return;
  }

  // ---------- 开放式讨论逐轮记录（REQ-20260910-018） ----------

  if (cmd === 'disc') {
    await f_discCmd(rest);
    return;
  }

  // ---------- 需求完善（REQ-20260907-003） ----------

  if (cmd === 'refine') {
    await f_refineCmd(rest);
    return;
  }

  // ---------- 发布文档 AI 总结（REQ-20260921-008） ----------

  if (cmd === 'summary') {
    await f_summaryCmd(rest);
    return;
  }

  // ---------- 发布文档 AI 翻译（REQ-20260921-012） ----------

  if (cmd === 'translate') {
    await f_translateCmd(rest);
    return;
  }

  // ---------- 发布文档 AI 校对（REQ-20260924-001） ----------

  if (cmd === 'docscheck') {
    await f_docsCheckCmd(rest);
    return;
  }

  // ---------- AI 技能核对（REQ-20261201-007） ----------

  if (cmd === 'skillscheck') {
    await f_skillsCheckCmd(rest);
    return;
  }

  // ---------- 提交索引查询（REQ-20260911-009；原批量 commit 命令组已随 REQ-20260911-010 回退） ----------

  if (cmd === 'commit') {
    await f_commitCmd(rest);
    return;
  }

  // ---------- 待人工决策承接（REQ-20260911-007） ----------

  if (cmd === 'hold') {
    await f_holdCmd(rest);
    return;
  }

  if (cmd === 'confirm') {
    await f_confirmCmd(rest);
    return;
  }

  if (cmd === 'run') {
    await f_runCmd(rest);
    return;
  }

  if (cmd === 'list') {
    const dataDir = i_requireDataDir(cwd);
    const { opts } = f_parseOpts(rest, new Set(['type', 'status']));
    let items = i_listItems(dataDir);
    if (opts.type) {
      const t = f_typeFromArg(opts.type);
      if (!t) f_die('--type 只能是 req 或 bug');
      items = items.filter((x) => x.type === t);
    }
    if (opts.status) {
      if (!i_STATES.includes(opts.status)) f_die(`--status 非法：${opts.status}`);
      items = items.filter((x) => x.status === opts.status);
    }
    if (jsonOut) {
      console.log(JSON.stringify({ count: items.length, items }, null, 2));
      return;
    }
    if (!items.length) {
      console.log('（暂无条目；用 atb new req|bug 创建）');
      return;
    }
    console.log(f_fmtTable(items));
    const counts = {};
    for (const x of items) counts[x.status] = (counts[x.status] || 0) + 1;
    console.log(`\n共 ${items.length} 条：` + i_STATES.map((s) => `${s} ${counts[s] || 0}`).join(' · '));
    return;
  }

  if (cmd === 'show') {
    const dataDir = i_requireDataDir(cwd);
    const { pos } = f_parseOpts(rest, new Set());
    if (!pos[0]) f_die('用法：atb show <ID>');
    const st = i_getItemDetail(dataDir, pos[0]);
    if (jsonOut) {
      console.log(JSON.stringify(st, null, 2));
      return;
    }
    console.log(`${st.id}  ${st.title}`);
    console.log(`  类型：${f_shortType(st.type)}    状态：${st.status}    归属：${st.parent || '-'}`);
    console.log(`  认领者：${st.owner || '-'}    创建：${st.createdAt}    更新：${st.updatedAt}`);
    if (st.worktree) {
      const w = st.worktree;
      console.log(`  工作区：${w.path}${w.state !== 'active' ? `（${w.state}${w.reason ? `：${w.reason}` : ''}）` : ''}`);
    }
    if (st.agentCompletedAt) console.log(`  ⚑ Agent 已完成（${st.agentCompletedAt}），等待人工确认`);
    if (st.lastReport) {
      const r = st.lastReport;
      console.log(`  最近报告：${r.at}${r.framework ? ` · ${r.framework}` : ''}`);
    }
    if (st.type === 'requirement') {
      console.log(`  Bug：${st.bugCount}（未完成 ${st.openBugCount}）${(st.bugs || []).map((b) => b.id).join(' ')}`);
    }
    console.log(`  文档：${st.docs.join(' · ') || '无'}`);
    console.log('  历史：');
    for (const h of st.history || []) {
      console.log(`    ${h.at}  ${h.from ?? '∅'} → ${h.to}  by ${h.by}${h.note ? `（${h.note}）` : ''}`);
    }
    return;
  }

  if (cmd === 'move') {
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['req', 'parent']));
    if (!pos[0]) f_die('用法：atb move <BUG-ID> [--req <REQ-ID>|--standalone]');
    const parent = opts.standalone ? null : opts.req || opts.parent || null;
    const { moved } = i_moveBug(dataDir, pos[0], parent);
    console.log(moved ? `✓ ${pos[0]} 已${parent ? `归属 ${parent}` : '改为独立 Bug'}` : `= ${pos[0]} 归属无变化`);
    return;
  }

  if (cmd === 'prune-locks') {
    const dataDir = i_requireDataDir(cwd);
    const { opts } = f_parseOpts(rest, new Set(['dry-run']));
    const apply = !opts['dry-run'];
    const res = i_pruneLocks(dataDir, { apply });
    const kept = res.kept.map((k) => k.name);
    if (jsonOut) {
      console.log(JSON.stringify({ ...res, dryRun: !apply }, null, 2));
      return;
    }
    if (res.removed.length) {
      console.log(`${apply ? '✓' : '⟳ 预览：'}${apply ? '' : '将'}清理 ${res.removed.length} 把失效认领锁：`);
      for (const r of res.removed) console.log(`  - ${r.name}（${r.reason}）`);
    } else {
      console.log(`= 认领锁干净：保留 ${kept.length} 把在办锁，无需清理`);
    }
    if (kept.length) console.log(`  保留 ${kept.length} 把在办锁：${kept.join(' ')}`);
    if (res.skipped.length) console.log(`  跳过非认领锁文件：${res.skipped.join(' ')}`);
    if (!apply) console.log('  （--dry-run 预览模式，未实际删除）');
    return;
  }

  if (cmd === 'growth') {
    await f_growthCmd(rest);
    return;
  }

  if (cmd === 'serve') {
    await f_serveCmd(rest);
    return;
  }

  f_die(`未知命令：${cmd}\n\n${USAGE}`);
}

// ---------- 营销 project-growth 工作流（REQ-20260910-022）：growth 子命令 ----------

const GROWTH_STATUS_LABEL = { waiting: '等待回执 · 尚未收到结果', received: '草稿待处理', done: '已处理' };

async function f_growthCmd(rest) {
  const [sub, idArg, ...subRest] = rest;
  const { opts } = f_parseOpts(subRest, new Set(['file', 'session']));
  const dataDir = i_requireDataDir(cwd);

  if (sub === 'receipt') {
    if (!idArg || !opts.file) f_die('用法：atb growth receipt <任务ID> --file <草稿JSON文件> [--session <来源会话>]');
    let draft;
    try {
      draft = JSON.parse(fs.readFileSync(String(opts.file), 'utf8'));
    } catch (e) {
      f_die(`草稿文件读取失败（${opts.file}）：${e.message}`);
    }
    let r;
    try {
      r = i_saveAgentRunReceipt(dataDir, { id: idArg, draft, session: opts.session || null, by: 'cli' });
    } catch (e) {
      if (e.fields) {
        console.error(`✗ ${e.message}`);
        for (const [k, v] of Object.entries(e.fields)) console.error(`  · ${k}：${v}`);
        liteProcess.exit(1);
      }
      f_die(e.message);
    }
    const run = r.run;
    // 一行 JSON 回执：外部会话可核验「已保存」（没有回执不宣称已保存）
    const line = r.duplicate
      ? { ok: true, duplicate: true, runId: idArg, status: run.status, result: 'idempotent-skip', contentChanged: !!r.contentChanged, draftRef: run.draftRef }
      : { ok: true, duplicate: false, runId: idArg, status: run.status, result: 'success', session: run.session, summary: run.summary, draftRef: run.draftRef, receiptAt: run.receiptAt };
    console.log(JSON.stringify(line));
    return;
  }

  if (sub === 'show') {
    if (!idArg) f_die('用法：atb growth show <任务ID>');
    let run;
    try {
      run = i_readAgentRun(dataDir, idArg);
    } catch (e) {
      f_die(e.message);
    }
    if (jsonOut) {
      console.log(JSON.stringify(run, null, 2));
      return;
    }
    const i_inputs = run.inputs.map((i) => `${i.ref}${i.revision == null ? '' : `@r${i.revision}`}`).join(' · ');
    console.log(`◉ ${run.id}  [${GROWTH_STATUS_LABEL[run.status] || run.status}]  ${i_GROWTH_TYPE_LABEL[run.type]}${run.continueOf ? `（接续 ${run.continueOf}）` : ''}`);
    console.log(`  来源会话：${run.session || '—'}    写入时间：${run.receiptAt || '—'}    执行结果：${run.receipts.at(-1)?.result || 'waiting'}`);
    console.log(`  输入引用及版本：${i_inputs || '—'}`);
    if (run.observation) console.log(`  观察期：${run.observation.from} ~ ${run.observation.to}`);
    console.log(`  输出摘要：${run.summary || '—（尚未收到回执）'}`);
    console.log(`  草稿引用：${run.draftRef || '—'}`);
    if (run.draft && run.draft.candidates.length) {
      for (const c of run.draft.candidates) {
        const mark = c.state === 'adopted' ? '已采纳' : c.state === 'kept' ? '保留草稿' : '待处理';
        console.log(`  候选 [${c.id}] ${i_CANDIDATE_KIND_LABEL[c.kind] || c.kind} · ${mark}${c.resultRef ? ` → ${c.resultRef}` : ''}：${f_truncate(c.title, 60)}`);
      }
    }
    if (run.receipts.length > 1 || (run.receipts.length && run.receipts.at(-1).result !== 'success')) {
      console.log('  回执日志：');
      for (const x of run.receipts) console.log(`    - ${x.at} ${x.result}${x.reason ? `（${f_truncate(x.reason, 120)}）` : ''}`);
    }
    console.log('  任务提示词与草稿全文见 agent-team-board/runtime/marketing/agent-runs/ 目录（跨会话接续可直接读取）');
    return;
  }

  if (sub === 'list') {
    const g = i_readGrowth(dataDir);
    if (!g.initialized) {
      console.log('= 营销档案未初始化（无 project-growth 任务）');
      return;
    }
    if (jsonOut) {
      console.log(JSON.stringify(g.runs, null, 2));
      return;
    }
    if (!g.runs.length) {
      console.log('= 暂无 project-growth 任务（在看板营销模块右上角入口复制提示词后登记）');
      return;
    }
    for (const r of g.runs) {
      if (r.corrupt) {
        console.log(`✗ ${r.id}  [记录损坏 · 只读]`);
        continue;
      }
      console.log(`◉ ${r.id}  [${GROWTH_STATUS_LABEL[r.status] || r.status}]  ${r.typeLabel}${r.continueOf ? `（接续 ${r.continueOf}）` : ''}  ${r.result}`);
    }
    return;
  }

  f_die(`未知子命令：${sub}\n\n用法：atb growth receipt <任务ID> --file <draft.json> [--session <会话>] | atb growth show <任务ID> | atb growth list`);
}

// ---------- Oncall 咨询看板（REQ-20260907-001）：oncall 子命令 ----------

const ONCALL_USAGE = `用法：
  atb oncall new --title <标题> [--req <REQ-ID>] [--question-file <md>]
                                                             创建咨询单（状态 待回复；正文可留空＝以标题作为正文；
                                                             --req 绑定需求，派单读单自动携带需求文档上下文）
  atb oncall list [--status pending|answering|answered|failed] [--req <REQ-ID>] [--json]
  atb oncall show <ASK-ID> [--json]                          详情（含问题与各轮回答全文；绑定单含需求文档上下文）
  atb oncall ask <ASK-ID> --question-file <md>               追问（追加轮次，拉回待回复）
  atb oncall answer <ASK-ID> --by <会话> --mode zcode|codex [--file <md>|--stdin]
                                                             回答回传（转已回复）
  atb oncall dispatch <ASK-ID>… --mode zcode [--staff <客服人员>]
                                                             生成主调度提示词（zcode 派单）`;

const ONCALL_STATUS_LABEL = { pending: '待回复', answering: '回复中', answered: '已回复', failed: '失败' };

function f_readStdinAll() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve('');
    let s = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { s += c; });
    process.stdin.on('end', () => resolve(s));
    process.stdin.on('error', () => resolve(s));
  });
}

async function f_oncallCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(ONCALL_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const { pos, opts } = f_parseOpts(subRest, new Set(['title', 'question-file', 'question', 'status', 'req', 'by', 'mode', 'file', 'staff', 'stdin']));

  if (sub === 'new') {
    if (!opts.title) f_die('缺少 --title');
    let question = opts.question || '';
    if (opts['question-file']) {
      try { question = fs.readFileSync(path.resolve(cwd, opts['question-file']), 'utf8'); }
      catch (e) { f_die(`读取问题文件失败：${e.message}`); }
    }
    // REQ-20260908-013：正文可留空（--question/--question-file 均缺省时以标题作为正文，store 层回退）
    // REQ-20260908-022：--req 绑定需求（store 层校验 REQ- 编号且存在，落 ticket.json reqId）
    const t = i_createTicket(dataDir, { title: opts.title, question, req: opts.req || null, by: i_actor() });
    console.log(`✓ 已创建 ${t.id}：${t.title}（状态 ${ONCALL_STATUS_LABEL[t.status]}，无需人工接受）`);
    console.log(`  目录：${i_ticketDir(dataDir, t.id)}`);
    if (t.reqId) console.log(`  归属需求：${t.reqId}（派单读单将自动携带该需求 README/design/test-cases 上下文）`);
    if (jsonOut) console.log(JSON.stringify(t, null, 2));
    return;
  }

  if (sub === 'list') {
    // REQ-20260908-022：--req 按归属需求过滤（可与 --status 组合）
    const tickets = i_listTickets(dataDir, { status: opts.status || null, reqId: opts.req || null });
    if (jsonOut) { console.log(JSON.stringify({ count: tickets.length, tickets }, null, 2)); return; }
    if (!tickets.length) {
      console.log(opts.req ? `（需求 ${opts.req} 暂无讨论单；用 atb oncall new --req ${opts.req} --title … 创建）` : '（暂无咨询单；用 atb oncall new 创建）');
      return;
    }
    console.log(['ID', '状态', '模式', '轮数', '标题'].join('  '));
    for (const x of tickets) {
      const title = `${x.reqId ? `[${x.reqId}] ` : ''}${f_truncate(x.title, 40)}`;
      console.log(`${x.id}  ${(ONCALL_STATUS_LABEL[x.status] || x.status).padEnd(4)}  ${(x.lastMode || '-').padEnd(6)}  ${String(x.roundCount).padEnd(2)}  ${title}`);
    }
    console.log(`\n共 ${tickets.length} 单`);
    return;
  }

  if (sub === 'show') {
    if (!pos[0]) f_die('用法：atb oncall show <ASK-ID> [--json]');
    const full = i_readTicketFull(dataDir, pos[0]);
    if (jsonOut) { console.log(JSON.stringify(full, null, 2)); return; }
    console.log(`${full.id}  ${full.title}`);
    console.log(`  状态：${ONCALL_STATUS_LABEL[full.status] || full.status}    轮数：${full.roundCount}    创建：${full.createdAt}`);
    // REQ-20260908-022：绑定单输出归属需求与文档全文（zcode 子代理读单即得上下文，追问轮同样生效）
    if (full.req) {
      console.log(`  归属需求：${full.req.id}（${full.req.missing || !full.req.title ? '需求已删除' : full.req.title}，状态 ${full.req.missing || !full.req.status ? '—' : full.req.status}）`);
      if (!full.req.missing && full.req.docs.length) {
        console.log('  ── 需求文档上下文（回答须基于以下最新落盘文档）──');
        for (const d of full.req.docs) {
          console.log(`  【${d.name}】`);
          for (const line of String(d.content).trim().split('\n')) console.log(`  ${line}`);
        }
      }
    }
    for (const r of full.rounds) {
      console.log(`  —— 第 ${r.no} 轮${r.mode ? `（${r.mode}${r.staff ? ` · 客服 ${r.staff}` : ''}）` : ''}${r.error ? ` ⚠ ${r.error}` : ''}`);
      console.log(`  问题：${String(r.question || '').trim().split('\n').join(' ').slice(0, 200)}`);
      if (r.answer) console.log(`  回答：${String(r.answer).trim().split('\n').join(' ').slice(0, 200)}`);
    }
    return;
  }

  if (sub === 'ask') {
    if (!pos[0]) f_die('用法：atb oncall ask <ASK-ID> --question-file <md>');
    if (!opts['question-file']) f_die('缺少 --question-file');
    let question;
    try { question = fs.readFileSync(path.resolve(cwd, opts['question-file']), 'utf8'); }
    catch (e) { f_die(`读取追问文件失败：${e.message}`); }
    const t = i_askTicket(dataDir, pos[0], { question, by: i_actor() });
    console.log(`✓ 已追问 ${t.id}（第 ${t.rounds.length} 轮，状态 ${ONCALL_STATUS_LABEL[t.status]}）`);
    return;
  }

  if (sub === 'answer') {
    if (!pos[0]) f_die('用法：atb oncall answer <ASK-ID> --by <会话> --mode zcode|codex [--file <md>]');
    if (!opts.by) f_die('缺少 --by（回答来源会话，如 oncall-20260907-张三）');
    const mode = opts.mode || 'zcode';
    if (mode !== 'zcode' && mode !== 'codex') f_die('--mode 只能是 zcode 或 codex');
    let answer = '';
    if (opts.file) {
      try { answer = fs.readFileSync(path.resolve(cwd, opts.file), 'utf8'); }
      catch (e) { f_die(`读取回答文件失败：${e.message}`); }
    } else {
      answer = await f_readStdinAll();
    }
    const t = i_answerTicket(dataDir, pos[0], { answer, by: opts.by, mode, staff: opts.staff || '' });
    console.log(`✓ 已回传 ${t.id} 第 ${t.rounds[t.rounds.length - 1].no} 轮回答（来源 ${opts.by}，状态 ${ONCALL_STATUS_LABEL[t.status]}）`);
    return;
  }

  if (sub === 'dispatch') {
    if (!pos.length) f_die('用法：atb oncall dispatch <ASK-ID>… --mode zcode [--staff <客服人员>]');
    const mode = opts.mode || 'zcode';
    const r = i_dispatchTickets(dataDir, { ids: pos, mode, staff: opts.staff || '', by: i_actor(), kind: 'batch' });
    if (mode === 'zcode') {
      console.log(`✓ 已派单 ${pos.length} 单（zcode${r.staff ? ` · 客服 ${r.staff}` : ' · 客服 未指定'}）；提示词如下（复制到 Zcode 本项目新会话发送）：`);
      console.log('  -----');
      for (const line of r.prompt.split('\n')) console.log(`  ${line}`);
      console.log('  -----');
    } else {
      console.log(`✓ 已派单 ${pos.length} 单（codex 后台执行由看板服务发起，CLI 仅记账；请通过看板派发）`);
    }
    return;
  }

  f_die(`未知子命令：oncall ${sub}\n\n${ONCALL_USAGE}`);
}

// ---------- 开放式讨论逐轮记录（REQ-20260910-018）：disc 子命令 ----------
// 统一写入入口的命令行形态：Agent 会话按启动/继续讨论提示词逐轮调用 round 与 minutes；
// 看板侧不提供写入端点，全部写入经此处（归属校验、幂等与版本保护在 oncall-store）。

const DISC_USAGE = `用法：
  atb disc show <ASK-ID> [--json]                讨论详情（背景 + 纪要版本 + 全部轮次；新会话恢复上下文用）
  atb disc round <ASK-ID> --file <round.json>    保存一轮（统一追加入口，同 key 重试不重复）
  atb disc minutes <ASK-ID> --file <minutes.md> --base-version <N>
                                                 更新纪要（乐观版本校验，冲突提示重读）`;

async function f_discCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(DISC_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const { pos, opts } = f_parseOpts(subRest, new Set(['file', 'base-version']));

  if (sub === 'show') {
    if (!pos[0]) f_die('用法：atb disc show <ASK-ID> [--json]');
    const full = i_discussionFull(dataDir, pos[0]);
    if (jsonOut) {
      console.log(JSON.stringify({
        id: full.id,
        title: full.title,
        status: full.status,
        phase: full.phase,
        background: full.background,
        minutes: full.minutes,
        rounds: full.rounds,
        legacyRoundCount: full.legacyRoundCount,
      }, null, 2));
      return;
    }
    console.log(`◆ ${full.id} ${full.title}（${full.status === 'archived' ? '已归档' : '讨论中'}）`);
    console.log(`  已保存轮数：${full.rounds.length}${full.legacyRoundCount ? `（另有旧版历史问答 ${full.legacyRoundCount} 轮）` : ''}`);
    console.log(`  纪要版本：${full.minutes.version}${full.minutes.updatedAt ? `（更新于 ${full.minutes.updatedAt}）` : '（尚无纪要）'}${full.minutes.stale ? ' · 纪要待更新（落后于最新轮次）' : ''}`);
    if (full.minutes.content) console.log(`  纪要文件：${path.join(i_ticketDir(dataDir, full.id), 'minutes.md')}`);
    for (const r of full.rounds) {
      console.log(`  [${r.roundId}] ${r.at}${r.session ? ` · ${r.session}` : ''}`);
      console.log(`    用户：${f_truncate(r.user.replace(/\s+/g, ' '), 80)}`);
      console.log(`    总结：${f_truncate(r.summary.replace(/\s+/g, ' '), 80)}`);
    }
    return;
  }

  if (sub === 'round') {
    if (!pos[0]) f_die('用法：atb disc round <ASK-ID> --file <round.json>');
    let raw = '';
    if (opts.file) {
      try { raw = fs.readFileSync(path.resolve(cwd, opts.file), 'utf8'); }
      catch (e) { f_die(`读取轮次文件失败：${e.message}（本轮未保存，请检查路径后重试）`); }
    } else if (!process.stdin.isTTY) {
      raw = await f_readStdinAll();
    } else {
      f_die('缺少 --file <round.json>（或经 stdin 提供 JSON）');
    }
    let body;
    try { body = JSON.parse(raw); }
    catch (e) { f_die(`轮次文件不是合法 JSON：${e.message}（本轮未保存）`); }
    try {
      const r = i_appendDiscussionRound(dataDir, pos[0], {
        user: body.user,
        summary: body.summary,
        session: body.session,
        key: body.key,
      });
      if (r.duplicate) {
        console.log(`✓ 本轮此前已保存：第 ${r.no} 轮（${r.roundId}）——同 key 重试不产生重复轮次`);
      } else {
        console.log(`✓ 已保存第 ${r.no} 轮（${r.roundId}，${r.at}）`);
      }
      if (jsonOut) console.log(JSON.stringify(r, null, 2));
    } catch (e) {
      f_die(`保存轮次失败：${e.message}（本轮未保存；同 key 重试不会产生重复轮次）`);
    }
    return;
  }

  if (sub === 'minutes') {
    if (!pos[0]) f_die('用法：atb disc minutes <ASK-ID> --file <minutes.md> --base-version <N>');
    if (!opts.file) f_die('缺少 --file <minutes.md>');
    if (opts['base-version'] == null || opts['base-version'] === true) f_die('缺少 --base-version <N>（先 atb disc show 读取当前纪要版本）');
    let minutes = '';
    try { minutes = fs.readFileSync(path.resolve(cwd, opts.file), 'utf8'); }
    catch (e) { f_die(`读取纪要文件失败：${e.message}（纪要未更新，已保存轮次不受影响）`); }
    try {
      const r = i_saveDiscussionMinutes(dataDir, pos[0], {
        minutes,
        baseVersion: Number(opts['base-version']),
      });
      console.log(`✓ 纪要已更新（版本 ${r.version}，${r.updatedAt}）`);
      if (jsonOut) console.log(JSON.stringify(r, null, 2));
    } catch (e) {
      f_die(`纪要更新失败：${e.message}`);
    }
    return;
  }

  f_die(`未知子命令：disc ${sub}\n\n${DISC_USAGE}`);
}

// ---------- 需求完善（REQ-20260907-003）：refine 子命令 ----------

const REFINE_USAGE = `用法：
  atb refine create [--ids ID1,ID2]          创建完善任务并冻结候选（候选=已接受未完善；提示词通用，--mode 已忽略）
  atb refine next [--batch ID] [--by 会话]      子 Agent 领取一项（并行 ≤3：不同子代理可同时领取不同条目；
                                               在途已达 3 时返回「等待回执」提示，退出码 0）
  atb refine done <RUN-ID> --summary <要点>     完成回执（须真实改过条目文档；无红灯用例须 --no-red-tests --reason 具体原因；
                                               核验通过后系统提交本单文档与登记用例，提交完成才记完善成功）
  atb refine fail <RUN-ID> --reason <短句>      失败回执
  atb refine hold <RUN-ID> --reason <短句> (--question <问题>)... [--background <背景>]
                                               声明分析挂起（REQ-20260914-001：待人工确认分析，只挂起当前条目、队列继续）
  atb refine release <RUN-ID> [--reason 短句]   释放未回执的预留
  atb refine check [--batch ID]                 主调度最小核对（≤2KiB；在途列表 + nextAction：continue=可补派）
  atb refine summary [--batch ID]               批次摘要
  atb refine pause [--off] [--batch ID]         暂停/恢复后续领取
  atb refine abort [--batch ID]                 终止任务（剩余项出局、在途需人工停止）
  atb refine records [--batch ID] [--offset N] [--limit N]  执行记录分页

完善口径（REQ-20260908-015 / REQ-20260908-021 / BUG-20260908-017）：需求只补 README（描述 + 验收标准；涉及 UI 需含界面布局、
交互行为、状态反馈与界面展示——条目目录内可交互 html 演示 ui-demo.html，README 界面展示节链接
./ui-demo.html 并保留文字说明，单文件、内联 CSS/JS、无外网依赖、无构建步骤、浏览器直接打开可交互；
ASCII 线框仅作可选补充）；design/test-cases 留待开发阶段；Bug 补现象/复现步骤/
期望行为/验收说明——涉及 UI 的 Bug 同样须提供界面展示（界面展示节链接 ./ui-demo.html + 条目目录内
可交互 html 演示，建议对照展示缺陷现象与期望修复后状态）。REQ-20260908-020：完善面向已接受（accepted）单，条目保持已接受；
REQ-20260909-010：开启「完善完成后自动转入计划」（设置 → 批量任务）时，done 回执核验通过后由系统自动把条目
accepted → planned（回显「已自动转入计划」，属预期系统行为，Agent 不得据此暂停；Agent 自身仍不得改条目状态）；
REQ-20260909-011：仅子代理模式（提示词单一通用版，任意 Agent 会话可执行，不再按执行 Agent 分叉）`;

async function f_refineCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub || sub === '--help' || sub === 'help') { console.log(REFINE_USAGE); return; }
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'create') {
    const { opts } = f_parseOpts(subRest, new Set(['mode', 'ids']));
    // REQ-20260909-011：--mode 保留但忽略（提示词单一通用版，任意值均按通用子代理模式创建）；
    // 子代理模型指令固定「跟随主调度会话」（设置手动覆盖入口已随本需求移除）
    void opts.mode;
    if (opts.dev !== undefined) {
      f_die('开发人员设置已移除（REQ-20260910-027）：创建完善任务不再需要开发人员。用法：atb refine create [--ids ID1,ID2]');
    }
    const ids = opts.ids ? String(opts.ids).split(',').map((s) => s.trim()).filter(Boolean) : null;
    const { batch: b, created, queued, queuePosition } = i_createRefineBatch(dataDir, {
      ids, projectRoot,
      modelSource: 'follow',
    });
    // BUG-20260909-017：幂等返回存量批次时回显 prompt 按当前口径归一（旧模型行不再透出；账本不回写）
    // BUG-20260910-001：归一升级为全量口径（执行端段/旧领取前缀一并归一）
    // BUG-20260910-008：回显按当前「完善完成后自动转入计划」开关分态（实时口径，账本不回写）
    const autoPlanOn = i_refineAutoPlanOn(dataDir);
    const prompt = i_normalizePromptForDisplay(b.prompt, { autoPlan: autoPlanOn });
    const payload = {
      batchId: b.batchId, created,
      queued: queued || undefined, queuePosition,
      mode: b.mode,
      counts: { candidates: b.candidates.length },
      prompt,
    };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    if (created && queued) console.log(`✓ 已创建完善批次 ${b.batchId} 并已加入队列，排第 ${queuePosition} 位`);
    else if (created) console.log(`✓ 已创建完善批次：${b.batchId}（子代理模式）`);
    else if (queued) console.log(`= 已有未结束的完善批次（幂等返回，未新建）：${b.batchId}（排第 ${queuePosition} 位）`);
    else console.log(`= 已有未结束完善批次（幂等返回，未新建）：${b.batchId}`);
    console.log(`  候选 ${b.candidates.length} 项 · 子代理模式（提示词通用，任意 Agent 会话可执行） · ${autoPlanOn ? '条目保持 accepted（已接受），不占实施互斥 · 完善后自动转入计划已开启：done 回执后系统自动 accepted → planned（回显「已自动转入计划」，属预期系统行为，Agent 不得据此暂停）' : '条目保持 accepted（已接受），不占实施互斥'}`);
    console.log('  完整清单已存：agent-team-board/runtime/refine/batches/' + b.batchId + '/batch.json');
    if (prompt) {
      console.log('  主调度提示词（复制后在当前项目的 Agent 会话发送）：');
      console.log('  -----');
      for (const line of prompt.split('\n')) console.log(`  ${line}`);
      console.log('  -----');
    }
    return;
  }

  const needBatch = (opts) => opts.batch
    || (i_queueHeadRefineBatch(dataDir) || {}).batchId
    || f_die('尚无完善批次：请先 atb refine create');

  if (sub === 'next') {
    const { opts } = f_parseOpts(subRest, new Set(['batch', 'by']));
    const batchId = needBatch(opts);
    const r = i_nextRefineItem(dataDir, batchId, { owner: opts.by || undefined });
    if (r.stop) {
      // REQ-20260922-004：满槽 busy 是预期调度态（等待回执），exit 0 明确提示而非报错中断
      if (r.stop === 'busy') {
        if (jsonOut) { console.log(JSON.stringify(r)); return; }
        console.log(`= 完善批次 ${batchId} 未派发：在途已达并行上限（${i_REFINE_PARALLEL_LIMIT}），等待任一子代理回执并核对后补派`);
        if (r.notice) console.log(`  ${r.notice}`);
        console.log(`  计数：${JSON.stringify(r.counts)}`);
        return;
      }
      // REQ-20261129-001：只剩等人工确认分析的条目——队列没有暂停，确认后该条目优先续跑；
      // 提示先逐项指名，再给出与 check 逐字一致的同一句
      const explain = r.stop === 'confirm'
        ? `待人工确认分析：${(r.waiting || []).join('、')}（队列未暂停，确认后优先续跑）`
        : {
          paused: '已暂停后续领取（在途执行不受影响）',
          blocked: '剩余项暂不可完善（不派空 worker）',
          finished: '本批完善范围已处理完毕',
          aborted: '任务已终止：不再派发后续项',
        }[r.stop] || r.stop;
      f_die(`完善批次 ${batchId} 未派发：${explain}${r.notice ? `\n  ${r.notice}` : ''}\n  计数：${JSON.stringify(r.counts)}`);
    }
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已预留 ${r.itemId}（runId: ${r.runId}，owner: ${r.owner}）`);
    console.log(`  条目目录：${r.itemDir}`);
    if (r.worktree) {
      console.log(`  条目工作区：${r.worktree.path}（在此读取代码、修订用例和运行验证）`);
      console.log(f_workdirReceiptLines(r.worktree.path).join('\n'));
    }
    console.log(`  缺失原因：${r.reasons.join('、')}`);
    console.log(`  文档：${(r.docs || []).join(' · ') || '无'}`);
    // BUG-20261129-005：上一轮人工已作答确认的，续跑领取在文本输出里直接带出全部答案——
    // 子代理按提示词原文领取（不带 --json）也能看到，不必读账本，也不该把答过的问题再问一遍
    if (r.continuation) console.log(f_refineContinuationText(r.continuation));
    if (r.testingInstructions) console.log(r.testingInstructions);
    // REQ-20260908-015 / REQ-20260908-021 / BUG-20260908-017：完善口径收敛——需求只补 README（涉及 UI 界面展示须为
    // 可交互 html 演示：条目目录 ui-demo.html + README 界面展示节链接），design/test-cases 留待开发阶段；
    // 涉及 UI 的 Bug 同样须界面展示（演示建议对照缺陷现象与期望修复后状态）
    const target = r.testingInstructions
      ? '补全文档、引入对应 litenvi 依赖并编写可执行的 Blackbox 测试用例'
      : r.type === 'requirement'
      ? '需求只补 README（描述 + 验收标准；涉及 UI 需含界面布局、交互行为、状态反馈与界面展示——创建可交互 ui-demo.html 并在界面展示节链接 ./ui-demo.html）'
      : 'Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须界面展示——创建可交互 ui-demo.html 并在界面展示节链接 ./ui-demo.html）';
    const carry = r.continuation && r.continuation.questions.some((q) => (q.answer || '').trim())
      ? '。本次是续跑：上面已带出人工作答，按作答继续，已答的问题不要再问，只对确实没答过的问题重新挂起'
      : '';
    // REQ-20261201-001 SPEC-01：领取指引带上映射要求——README 列带编号规格清单、用例文档逐项映射，
    // refine done 按提交版本核对（批次提示词里有完整口径）
    const specMapping = '。规格与用例映射：README 的「规格」节列带唯一编号的规格清单，test-cases.md（既有 testcase.md 时沿用）按同一编号与完整规格文字逐项列出用例，每项至少一个 code-ref-js 用例引用——refine done 会按本次提交的版本核对，不一致退回';
    console.log(`  下一步：直接编辑条目 markdown 补全——${target}（未知事实写「待确认」）${specMapping} → refine done → 主会话 refine check${carry}`);
    return;
  }

  if (sub === 'done' || sub === 'fail') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['summary', 'reason', 'by']));
    if (!pos[0]) f_die(`用法：atb refine ${sub} <RUN-ID> --${sub === 'done' ? 'summary 要点' : 'reason 短句'}`);
    const { receipt } = await i_finishRefineRun(dataDir, pos[0], {
      noRedTests: opts['no-red-tests'] === true,
      result: sub === 'done' ? 'done' : 'failed',
      summary: opts.summary || '',
      reason: opts.reason || '',
    });
    if (jsonOut) { console.log(JSON.stringify(receipt)); return; }
    console.log(`✓ 已收尾完善运行 ${pos[0]}（${receipt.result}），回执如下（原样返回主会话）：`);
    // BUG-20261125-001：done 回执回显分析产出的系统提交结果（doc / test 组短 hash；未自动提交时说明原因）
    const landed = receipt.commit;
    if (receipt.result === 'done' && landed) {
      if (landed.status === 'committed') {
        const parts = ['doc', 'test'].filter((group) => landed[group]).map((group) => `${group} ${landed[group]}`);
        // REQ-20261201-001：带独立工作区的条目分析产出提交到条目分支（开发收口合回时并入来源分支），回执注明去向
        const where = landed.reason === 'worktree-branch' ? '（条目分支，待开发收口合回来源分支）' : '';
        console.log(`  分析产出已由系统提交（只 commit 不 push）：${parts.join(' · ')}${where}${landed.leftOver ? `；另有 ${landed.leftOver} 个领取后新增但无归属依据的文件保留在工作区` : ''}`);
      } else {
        console.log(`  ${i_refineCommitResultText(landed)}`);
      }
    }
    // REQ-20260909-010：done 回执在 JSON 前输出流转结果行（成功 / 未转及原因 / 警示），回执本身不因流转失败而失败
    if (receipt.result === 'done' && receipt.autoPlan) {
      if (receipt.autoPlan.transitioned) {
        console.log(`  已自动转入计划：${receipt.itemId}（accepted → planned，进入 AI 开发候选）`);
      } else if (receipt.autoPlan.reason === 'not-enabled') {
        console.log('  未开启自动转入计划：需人工移入计划（设置 → 批量任务 → 完善完成后自动转入计划）');
      } else {
        console.log(`  ${i_autoPlanResultText(receipt.autoPlan)}`);
      }
    }
    console.log(JSON.stringify(receipt));
    return;
  }

  if (sub === 'hold') {
    // REQ-20260914-001 分析挂起：worker 遇到必须人工确认的问题时声明（非人工专属）
    const { pos, opts } = f_parseOpts(subRest, new Set(['reason', 'background', 'by']));
    if (!pos[0] || !opts.reason) f_die('用法：atb refine hold <RUN-ID> --reason "<短句>" (--question "<问题一>")... [--background "<背景>"] [--by 会话]');
    const questions = f_collectRepeated(subRest, 'question', []).map((text) => ({ text }));
    if (!questions.length) f_die('声明必须携带至少一个问题（--question，可重复传入）');
    const r = i_declareRefineHold(dataDir, pos[0], {
      reason: opts.reason,
      background: opts.background || '',
      questions,
      by: opts.by || undefined,
    });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已声明 ${r.itemId} 待人工确认分析（第 ${r.round} 轮，${r.total} 项问题${r.carried ? `，${r.carried} 项沿用上一轮已确认答案、无需重答` : ''}），已挂起该条目、队列继续`);
    console.log('  人工确认视图：Status Board 任务页「待人工确认」· atb confirm list · 运行留痕 agent-team-board/runtime/confirms/confirmations/<ID>.md');
    console.log('  下一步：结束本轮子代理（不写 done）；人工作答确认后，答案会随续跑领取回传当前条目');
    return;
  }

  if (sub === 'release') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['reason']));
    if (!pos[0]) f_die('用法：atb refine release <RUN-ID> [--reason 短句]');
    const r = i_releaseRefineRun(dataDir, pos[0], { reason: opts.reason || '预留释放' });
    console.log(`✓ 已释放完善预留 ${r.runId}（${r.itemId} 保持 accepted，完善状态回置未完善）`);
    if (jsonOut) console.log(JSON.stringify(r));
    return;
  }

  if (sub === 'abort') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = needBatch(opts);
    const r = i_abortRefineBatch(dataDir, batchId);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已终止完善任务 ${batchId}：停止派发后续项，剩余项已出局。`);
    console.log(`  ${r.notice}`);
    console.log(`  计数：${JSON.stringify(r.counts)}`);
    return;
  }

  if (sub === 'check') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const r = i_checkRefineBatch(dataDir, needBatch(opts));
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    // REQ-20260922-004：在途运行列表（并行 ≤3；currents 缺失回退单条 current——存量兼容）
    const actives = (r.currents && r.currents.length ? r.currents : (r.current ? [r.current] : []));
    console.log(`完善批次 ${r.batchId} [${r.status}]  nextAction: ${r.nextAction}`);
    console.log(`  在途执行：${actives.length}/${i_REFINE_PARALLEL_LIMIT}`);
    for (const a of actives) {
      console.log(`  - ${a.itemId}（${a.runId}，owner ${a.owner}，${a.phase}）`);
    }
    console.log(`  计数：总计 ${r.counts.total} · 完成 ${r.counts.done} · 失败 ${r.counts.failed} · 出局 ${r.counts.skipped} · 已释放 ${r.counts.interrupted} · 待处理 ${r.counts.remaining}`);
    for (const declaration of r.declarations || []) console.log(`  ${declaration.itemId} 无红灯声明：${declaration.reason}（待人工核对）`);
    if (r.notice) console.log(`  ${r.notice}`);
    return;
  }

  if (sub === 'summary') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const s = i_refineSummary(dataDir, opts.batch || undefined);
    const payload = {
      batch: i_refineBatchPublicView(s.batch),
      current: s.currentRun,
      counts: s.counts,
      records: s.records,
      nextAction: s.check.nextAction,
      notice: s.check.notice || null,
    };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    // REQ-20260913-003：公开视图不再透出批次号——文本摘要按本轮执行状态输出
    console.log(`完善任务 [${s.batch.status}]（${s.batch.mode}）  nextAction: ${s.check.nextAction}`);
    console.log(`  计数：${JSON.stringify(s.counts)}`);
    if (s.currentRun) console.log(`  当前执行：${s.currentRun.itemId}（${s.currentRun.runId}，${s.currentRun.phase}）`);
    for (const rec of s.records) console.log(`  · ${rec.itemId} ${rec.result} ${rec.at}${rec.summary ? `（${rec.summary}）` : ''}${rec.reason ? `（${rec.reason}）` : ''}`);
    if (s.check.notice) console.log(`  ${s.check.notice}`);
    return;
  }

  if (sub === 'pause') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = needBatch(opts);
    const paused = !opts.off;
    // BUG-20260908-015：已终止/已结束批次不能暂停/恢复——透传明确错误而不是静默成功
    const terminalReason = i_refineBatchTerminalReason(i_getRefineBatch(dataDir, batchId));
    if (terminalReason) f_die(`完善批次 ${batchId} ${terminalReason}`);
    const b = i_pauseRefineBatch(dataDir, batchId, paused);
    if (jsonOut) { console.log(JSON.stringify({ ok: true, batch: i_refineBatchPublicView(b, { autoPlan: i_refineAutoPlanOn(dataDir) }) })); return; }
    console.log(paused
      ? `✓ 已请求暂停后续领取（${batchId}）。在途执行不会被取消。`
      : `✓ 已恢复后续领取（${batchId}）。`);
    return;
  }

  if (sub === 'records') {
    const { opts } = f_parseOpts(subRest, new Set(['batch', 'offset', 'limit']));
    const batchId = needBatch(opts);
    const r = i_listRefineRuns(dataDir, batchId, { offset: Number(opts.offset || 0), limit: Number(opts.limit || 20) });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`完善批次 ${batchId} 执行记录（${r.total} 条，offset ${Number(opts.offset || 0)}）：`);
    for (const rec of r.records) {
      console.log(`  · ${rec.runId}  ${rec.itemId}  ${rec.result}  ${rec.at}${rec.summary ? `（${rec.summary}）` : ''}${rec.reason ? `（${rec.reason}）` : ''}`);
    }
    if (!r.records.length) console.log('  （本页无记录）');
    return;
  }

  f_die(`未知子命令：refine ${sub}\n\n${REFINE_USAGE}`);
}

// ---------- 发布文档 AI 总结（REQ-20260921-008）：summary 子命令 ----------
// 供「AI 总结」提示词派发的技术写作子代理逐文件回执进度（独立锁 summary.lock，与 AI 开发 /
// AI 分析互不占用）；看板轮询同一账本展示进度（文档编写页 / 任务模块 / 全局任务面板）。

const SUMMARY_USAGE = `用法：
  atb summary start --id <BLD-ID> [--by 会话]   启动一轮 AI 总结（默认语言四文件 pending；返回 runId + 提示词）
  atb summary file <RUN-ID> --file <文件名> --state <summarizing|summarized>
                                               逐文件进度回执（正在总结 / 已总结待审核）
  atb summary done <RUN-ID> --summary <要点>    完成回执（本轮待总结文件均进入已总结待审核）
  atb summary fail <RUN-ID> --reason <短句>     中断回执（残留「正在总结」回退，不悬挂）
  atb summary show [RUN-ID]                     进度视图（x/4、当前文件、锁占用；缺省最新 run）

口径：文档编写两阶段（REQ-20260921-012；BUG-20260926-002 起第三阶段去除）的阶段一
「默认语言先行」——只总结默认语言（语言集首语言）四个发布文档；剩余语言文档由阶段二
「AI 翻译」（atb translate）产出；人工审查与 Git 提交在看板「文档编写」页执行。`;

async function f_summaryCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(SUMMARY_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'start') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'by']));
    if (!opts.id) f_die('用法：atb summary start --id <BLD-ID> [--by 会话]');
    const v = i_readVersion(dataDir, opts.id);
    // REQ-20260922-003：自定义文档并入总结账本与提示词清单（与服务端 start 同口径）
    const run = i_createSummaryRun(dataDir, { verId: v.id, owner: opts.by || 'summary', langs: i_docLangsOf(v), customDocs: i_customDocsOf(v) });
    const prompt = i_buildDocSummaryPrompt({
      projectRoot,
      planId: v.id,
      items: v.items,
      runId: run.runId,
      langs: i_docLangsOf(v),
      customDocs: i_customDocsOf(v),
      atbPath: 'node scripts/atb.mjs',
      version: v.version || null,
    });
    const payload = { runId: run.runId, verId: v.id, owner: run.owner, phase: run.phase, prompt };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    console.log(`✓ 已启动 AI 总结执行：${run.runId}（版本 ${v.id}，独立锁 summary.lock）`);
    console.log('  逐文件进度回执：atb summary file <RUN-ID> --file <文件名> --state summarizing|summarized');
    console.log('  提示词（复制后在当前项目的 Agent 会话发送）：');
    console.log('  -----');
    for (const line of prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  if (sub === 'file') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['file', 'state']));
    const runId = pos[0];
    if (!runId || !opts.file || !opts.state) f_die('用法：atb summary file <RUN-ID> --file <文件名> --state <summarizing|summarized>');
    const run = i_markSummaryFile(dataDir, runId, opts.file, opts.state);
    if (jsonOut) { console.log(JSON.stringify(i_summaryRunView(run))); return; }
    console.log(`✓ ${opts.file} → ${opts.state === 'summarizing' ? '正在总结' : '已总结待审核'}（${run.runId}）`);
    return;
  }

  if (sub === 'done' || sub === 'fail') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['summary', 'reason']));
    const runId = pos[0];
    if (!runId) f_die(sub === 'done' ? '用法：atb summary done <RUN-ID> --summary <要点>' : '用法：atb summary fail <RUN-ID> --reason <短句>');
    const run = sub === 'done'
      ? i_finishSummaryRun(dataDir, runId, { result: 'done', summary: opts.summary || '' })
      : i_finishSummaryRun(dataDir, runId, { result: 'failed', reason: opts.reason || '' });
    if (jsonOut) { console.log(JSON.stringify(i_summaryRunView(run))); return; }
    console.log(sub === 'done'
      ? `✓ AI 总结完成（${run.runId}）：待总结文件均进入「已总结待审核」，等待人工审查`
      : `✓ AI 总结中断（${run.runId}）：${run.reason}；文件状态不悬挂「正在总结」，可重新启动续跑`);
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    const run = pos[0] ? i_getSummaryRun(dataDir, pos[0]) : i_latestSummaryRun(dataDir);
    if (!run) {
      if (jsonOut) { console.log(JSON.stringify({ run: null })); return; }
      console.log('（暂无 AI 总结执行：看板「文档编写」页点击 AI 总结，或 atb summary start --id <BLD-ID>）');
      return;
    }
    const view = i_summaryRunView(run);
    if (jsonOut) { console.log(JSON.stringify(view)); return; }
    const PHASE_LABEL = { running: '进行中', done: '已完成', failed: '失败' };
    console.log(`AI 总结 ${run.runId}（版本 ${run.verId}，owner ${run.owner}）：${PHASE_LABEL[run.phase] || run.phase}`);
    console.log(`  进度 ${view.counts.summarized}/${view.counts.total}${view.currentFile ? ` · 当前：${view.currentFile}（正在总结）` : ''}`);
    if (view.reason) console.log(`  原因：${view.reason}`);
    if (view.summary) console.log(`  要点：${view.summary}`);
    console.log('  锁：summary（独立锁，与 AI 分析 / AI 开发互不占用）');
    return;
  }

  f_die(SUMMARY_USAGE);
}

// ---------- 发布文档 AI 翻译（REQ-20260921-012）：translate 子命令 ----------
// 供「AI 翻译」提示词派发的技术翻译子代理逐文件回执进度（独立锁 translate.lock，与 AI
// 总结 / AI 分析 / AI 开发互不占用）；看板轮询同一账本展示进度。启动门禁：默认语言四文件
// 全部已人工审核（evaluateDocsFlow.canTranslate）；基准 = 已审核默认语言文档的当前磁盘内容
//（默认语言文档 mtime 晚于剩余语言文档时按最新基准重新翻译并提示）。

const TRANSLATE_USAGE = `用法：
  atb translate start --id <BLD-ID> [--by 会话] 启动一轮 AI 翻译（剩余语言文件 pending；默认语言
                                                4/4 已审核才可启动；返回 runId + 提示词）
  atb translate file <RUN-ID> --file <文件名> --state <translating|translated>
                                               逐文件进度回执（正在翻译 / 已翻译待审核）
  atb translate done <RUN-ID> --summary <要点>  完成回执（本轮待翻译文件均进入已翻译待审核）
  atb translate fail <RUN-ID> --reason <短句>   中断回执（残留「正在翻译」回退，不悬挂）
  atb translate show [RUN-ID]                   进度视图（x/N、当前文件、锁占用；缺省最新 run）

口径：文档编写两阶段（REQ-20260921-012；BUG-20260926-002 起第三阶段去除）的阶段二
「AI 翻译与审查」——以已审核的默认语言文档为唯一翻译基准，逐文件产出剩余语言（语言集其余
语言）文档；人工审查与 Git 提交在看板「文档编写」页执行。`;

async function f_translateCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(TRANSLATE_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);
  // 基准注入：默认语言文档当前磁盘内容（唯一翻译基准）与 mtime（基准变更检测）
  const i_readDoc = (f) => { try { return fs.readFileSync(path.join(projectRoot, f), 'utf8'); } catch { return null; } };
  const statDoc = (f) => { try { return fs.statSync(path.join(projectRoot, f)).mtimeMs; } catch { return null; } };

  if (sub === 'start') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'by']));
    if (!opts.id) f_die('用法：atb translate start --id <BLD-ID> [--by 会话]');
    const v = i_readVersion(dataDir, opts.id);
    if (v.status === 'merging') f_die('版本合并中，暂不可启动 AI 翻译');
    const flowEval = i_evaluateDocsFlow(
      v,
      i_readDoc,
      {
        ...i_summaryMarksForVer(dataDir, v.id),
        ...i_translateMarksForVer(dataDir, v.id),
      },
      { statFile: statDoc },
    );
    if (!flowEval.canTranslate) {
      // REQ-20260922-002：默认语言组计数含 LICENSE（不分语言），AI 翻译解锁只看默认语言 4 类
      //（translateMissing），缺口提示不用分组分数（避免 4/5 已审核却解锁的歧义）。
      const gap = flowEval.translateMissing.map((m) => `${m.file}（${i_DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、');
      f_die(`AI 翻译未解锁：默认语言尚缺 ${flowEval.translateMissing.length} 个文件审核（${gap || '无文件'}）；请先在看板「文档编写」页完成默认语言文档的人工审核`);
    }
    const langs = i_docLangsOf(v);
    // BUG-20260922-002：自定义文档其余语言份进入 AI 翻译（账本 + 提示词，与标准 4 类同口径）
    const customDocs = i_customDocsOf(v);
    const run = i_createTranslateRun(dataDir, { verId: v.id, owner: opts.by || 'translate', langs, customDocs });
    const prompt = i_buildDocTranslatePrompt({
      projectRoot,
      planId: v.id,
      runId: run.runId,
      langs,
      customDocs,
      atbPath: 'node scripts/atb.mjs',
      version: v.version || null,
    });
    const payload = { runId: run.runId, verId: v.id, owner: run.owner, phase: run.phase, prompt, baselineShift: flowEval.baselineShift };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    console.log(`✓ 已启动 AI 翻译执行：${run.runId}（版本 ${v.id}，独立锁 translate.lock）`);
    if (flowEval.baselineShift.length) {
      console.log(`  ⚠ 基准已更新：${flowEval.baselineShift.length} 个翻译文档将按最新基准重新翻译（${flowEval.baselineShift.join('、')}）`);
    }
    console.log('  逐文件进度回执：atb translate file <RUN-ID> --file <文件名> --state translating|translated');
    console.log('  提示词（复制后在当前项目的 Agent 会话发送）：');
    console.log('  -----');
    for (const line of prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  if (sub === 'file') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['file', 'state']));
    const runId = pos[0];
    if (!runId || !opts.file || !opts.state) f_die('用法：atb translate file <RUN-ID> --file <文件名> --state <translating|translated>');
    const run = i_markTranslateFile(dataDir, runId, opts.file, opts.state);
    if (jsonOut) { console.log(JSON.stringify(i_translateRunView(run))); return; }
    console.log(`✓ ${opts.file} → ${opts.state === 'translating' ? '正在翻译' : '已翻译待审核'}（${run.runId}）`);
    return;
  }

  if (sub === 'done' || sub === 'fail') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['summary', 'reason']));
    const runId = pos[0];
    if (!runId) f_die(sub === 'done' ? '用法：atb translate done <RUN-ID> --summary <要点>' : '用法：atb translate fail <RUN-ID> --reason <短句>');
    const run = sub === 'done'
      ? i_finishTranslateRun(dataDir, runId, { result: 'done', summary: opts.summary || '' })
      : i_finishTranslateRun(dataDir, runId, { result: 'failed', reason: opts.reason || '' });
    if (jsonOut) { console.log(JSON.stringify(i_translateRunView(run))); return; }
    console.log(sub === 'done'
      ? `✓ AI 翻译完成（${run.runId}）：待翻译文件均进入「已翻译待审核」，等待人工审查`
      : `✓ AI 翻译中断（${run.runId}）：${run.reason}；文件状态不悬挂「正在翻译」，可重新启动续跑（已翻译完成的文件保留）`);
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    const run = pos[0] ? i_getTranslateRun(dataDir, pos[0]) : i_latestTranslateRun(dataDir);
    if (!run) {
      if (jsonOut) { console.log(JSON.stringify({ run: null })); return; }
      console.log('（暂无 AI 翻译执行：看板「文档编写」页点击 AI 翻译，或 atb translate start --id <BLD-ID>）');
      return;
    }
    const view = i_translateRunView(run);
    if (jsonOut) { console.log(JSON.stringify(view)); return; }
    const PHASE_LABEL = { running: '进行中', done: '已完成', failed: '失败' };
    console.log(`AI 翻译 ${run.runId}（版本 ${run.verId}，owner ${run.owner}）：${PHASE_LABEL[run.phase] || run.phase}`);
    console.log(`  进度 ${view.counts.translated}/${view.counts.total}${view.currentFile ? ` · 当前：${view.currentFile}（正在翻译）` : ''}`);
    if (view.reason) console.log(`  原因：${view.reason}`);
    if (view.summary) console.log(`  要点：${view.summary}`);
    console.log('  锁：translate（独立锁，与 AI 总结 / AI 分析 / AI 开发互不占用）');
    return;
  }

  f_die(TRANSLATE_USAGE);
}

// ---------- 发布文档 AI 校对（REQ-20260924-001）：docscheck 子命令 ----------
// 供「AI 校对」提示词派发的校对子代理逐文件回执核查结果（独立锁 docscheck.lock，与 AI 总结 /
// AI 翻译 / AI 分析 / AI 开发互不占用）；看板轮询同一账本自动展示结果（文档编写页校对建议栏 / 文档
// 编写页 / 任务模块 / 全局任务面板）。只读口径：校对不修改文档，只回执 pass / fail + issues。

const DOCS_CHECK_USAGE = `用法：
  atb docscheck start --id <BLD-ID> [--by 会话]  启动一轮 AI 校对（默认语言文件 pending；返回 runId + 提示词）
  atb docscheck file <RUN-ID> --file <文件名> --state <checking|pass|fail> [--issues <问题清单>]
                                                逐文件结果回执（fail 必带 issues：行号 / 原文片段与修改建议）
  atb docscheck done <RUN-ID> --summary <要点>   完成回执（核查结果自动上报看板展示）
  atb docscheck fail <RUN-ID> --reason <短句>    中断回执（残留「核查中」回落，不悬挂）
  atb docscheck show [RUN-ID]                    结果视图（pass/fail/pending、问题清单；缺省最新 run）

口径：文档编写自动核对之一（REQ-20260924-001；BUG-20260926-002 起随第三阶段去除重新挂靠）
——默认语言（语言集首语言）发布文档的错别字与语言习惯行文规范核查；校对只读不改文档，
问题清单供人工在校对建议栏逐条复核；剩余语言
文档由 AI 翻译产出、人工审查，人工审核 / 完结 / Git 提交仍在看板「文档编写」页执行。`;

async function f_docsCheckCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(DOCS_CHECK_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'start') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'by']));
    if (!opts.id) f_die('用法：atb docscheck start --id <BLD-ID> [--by 会话]');
    const v = i_readVersion(dataDir, opts.id);
    if (v.status === 'merging') f_die('版本合并中，暂不可启动 AI 校对');
    const run = i_createCheckRun(dataDir, { verId: v.id, owner: opts.by || 'docscheck', langs: i_docLangsOf(v), customDocs: i_customDocsOf(v) });
    const prompt = i_buildDocProofreadPrompt({
      projectRoot,
      planId: v.id,
      runId: run.runId,
      langs: i_docLangsOf(v),
      customDocs: i_customDocsOf(v),
      atbPath: 'node scripts/atb.mjs',
      version: v.version || null,
    });
    const payload = { runId: run.runId, verId: v.id, owner: run.owner, phase: run.phase, prompt };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    console.log(`✓ 已启动 AI 校对执行：${run.runId}（版本 ${v.id}，独立锁 docscheck.lock）`);
    console.log('  逐文件结果回执：atb docscheck file <RUN-ID> --file <文件名> --state checking|pass|fail [--issues "<问题清单>"]');
    console.log('  提示词（复制后在当前项目的 Agent 会话发送）：');
    console.log('  -----');
    for (const line of prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  if (sub === 'file') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['file', 'state', 'issues']));
    const runId = pos[0];
    if (!runId || !opts.file || !opts.state) f_die('用法：atb docscheck file <RUN-ID> --file <文件名> --state <checking|pass|fail> [--issues <问题清单>]');
    const run = i_markCheckFile(dataDir, runId, opts.file, opts.state, opts.issues || '');
    if (jsonOut) { console.log(JSON.stringify(i_checkRunView(run))); return; }
    const label = { checking: '核查中', pass: '通过', fail: '发现问题' }[opts.state] || opts.state;
    console.log(`✓ ${opts.file} → ${label}（${run.runId}）${opts.state === 'fail' ? `\n  问题清单：${run.issues[opts.file]}` : ''}`);
    return;
  }

  if (sub === 'done' || sub === 'fail') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['summary', 'reason']));
    const runId = pos[0];
    if (!runId) f_die(sub === 'done' ? '用法：atb docscheck done <RUN-ID> --summary <要点>' : '用法：atb docscheck fail <RUN-ID> --reason <短句>');
    const run = sub === 'done'
      ? i_finishCheckRun(dataDir, runId, { result: 'done', summary: opts.summary || '' })
      : i_finishCheckRun(dataDir, runId, { result: 'failed', reason: opts.reason || '' });
    if (jsonOut) { console.log(JSON.stringify(i_checkRunView(run))); return; }
    console.log(sub === 'done'
      ? `✓ AI 校对完成（${run.runId}）：核查结果已自动上报，文档编写页校对建议栏可查看 pass / fail 与问题清单`
      : `✓ AI 校对中断（${run.runId}）：${run.reason}；文件状态不悬挂「核查中」，可重新启动续跑`);
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    const run = pos[0] ? i_getCheckRun(dataDir, pos[0]) : i_latestCheckRun(dataDir);
    if (!run) {
      if (jsonOut) { console.log(JSON.stringify({ run: null })); return; }
      console.log('（暂无 AI 校对执行：看板「文档编写」页点击 ③ AI 校对，或 atb docscheck start --id <BLD-ID>）');
      return;
    }
    const view = i_checkRunView(run);
    if (jsonOut) { console.log(JSON.stringify(view)); return; }
    const PHASE_LABEL = { running: '进行中', done: '已完成', failed: '失败' };
    console.log(`AI 校对 ${run.runId}（版本 ${run.verId}，owner ${run.owner}）：${PHASE_LABEL[run.phase] || run.phase}`);
    console.log(`  结果 通过 ${view.counts.pass} · 发现问题 ${view.counts.fail} · 待核查 ${view.counts.pending} / 共 ${view.counts.total}${view.currentFile ? ` · 当前：${view.currentFile}（核查中）` : ''}`);
    for (const [file, issues] of Object.entries(view.issues || {})) {
      console.log(`  · ${file}：${issues}`);
    }
    if (view.reason) console.log(`  原因：${view.reason}`);
    if (view.summary) console.log(`  要点：${view.summary}`);
    console.log('  锁：docscheck（独立锁，与 AI 总结 / AI 翻译 / AI 分析 / AI 开发互不占用）');
    return;
  }

  f_die(DOCS_CHECK_USAGE);
}

// ---------- AI 技能核对（REQ-20261201-007）：skillscheck 子命令 ----------
// 供「AI 技能核对」提示词派发的子代理逐条回执建议（独立锁 skillscheck.lock，与总结 / 翻译 /
// 校对 / 分析 / 开发互不占用）；看板轮询同一账本展示清单状态与建议卡。只读口径：核对不修改
// 技能文档，人工接受的建议由看板在文档合并时校验原文后应用并提交。

const SKILLS_CHECK_USAGE = `用法：
  atb skillscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 技能核对（返回 runId + 提示词；默认语言文档全部已审核才可启动）
  atb skillscheck issue <RUN-ID> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"
                                                回执一条建议（缺失类建议 --orig 可为空串，但不可省略）
  atb skillscheck done <RUN-ID> --summary <要点>  完成回执（建议自动回显到看板，供人工逐条接受 / 拒绝）
  atb skillscheck fail <RUN-ID> --reason <短句>   中断回执（看板显示原因并提供重试入口）
  atb skillscheck show [RUN-ID]                   结果视图（清单 / 建议 / 决断 / 锁占用；缺省最新 run）

口径：文档与翻译的独立一轮（REQ-20261201-007）——以人工已审核的默认语言发布文档为口径，只读
核对项目根 skills/ 下每个含 SKILL.md 的技能目录里的全部 .md；只读核对：不修改、不保存、不提交
任何技能文档。建议经看板人工逐条接受 / 拒绝后，由看板在「文档合并」时校验原文、写盘并单独提交。`;

async function f_skillsCheckCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(SKILLS_CHECK_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'start') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'by']));
    if (!opts.id) f_die('用法：atb skillscheck start --id <BLD-ID> [--by 会话]');
    const v = i_readVersion(dataDir, opts.id);
    // 启动门禁与看板按钮同口径：默认语言非单文件文档全部已审核（i_startSkillsCheck 内校验）
    const readDoc = (f) => { try { return fs.readFileSync(path.join(projectRoot, f), 'utf8'); } catch { return null; } };
    const statDoc = (f) => { try { return fs.statSync(path.join(projectRoot, f)).mtimeMs; } catch { return null; } };
    const flowEval = i_evaluateDocsFlow(
      v,
      readDoc,
      { ...i_summaryMarksForVer(dataDir, v.id), ...i_translateMarksForVer(dataDir, v.id) },
      { statFile: statDoc },
    );
    const started = i_startSkillsCheck(projectRoot, dataDir, { v, owner: opts.by || 'skillscheck', flowEval, items: v.items, atbPath: 'node scripts/atb.mjs' });
    const payload = { runId: started.run.runId, verId: v.id, owner: started.run.owner, phase: started.run.phase, prompt: started.prompt };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    console.log(`✓ 已启动 AI 技能核对执行：${started.run.runId}（版本 ${v.id}，独立锁 skillscheck.lock）`);
    console.log('  逐条回执：atb skillscheck issue <RUN-ID> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"');
    console.log('  提示词（复制后在当前项目的 Agent 会话发送）：');
    console.log('  -----');
    for (const line of started.prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  if (sub === 'issue') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['file', 'type', 'at', 'orig', 'new', 'note']));
    const runId = pos[0];
    if (!runId || !opts.file) f_die('用法：atb skillscheck issue <RUN-ID> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"');
    const run = i_addSkillsCheckIssue(dataDir, runId, { file: opts.file, type: opts.type, at: opts.at, orig: opts.orig, newText: opts.new, note: opts.note });
    if (jsonOut) { console.log(JSON.stringify(i_skillsCheckView(run, run.docs))); return; }
    console.log(`✓ 已回执建议：${opts.file}（${opts.type}）→ ${run.runId}`);
    return;
  }

  if (sub === 'done' || sub === 'fail') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['summary', 'reason']));
    const runId = pos[0];
    if (!runId) f_die(sub === 'done' ? '用法：atb skillscheck done <RUN-ID> --summary <要点>' : '用法：atb skillscheck fail <RUN-ID> --reason <短句>');
    const run = sub === 'done'
      ? i_finishSkillsCheckRun(dataDir, runId, { result: 'done', summary: opts.summary || '' })
      : i_finishSkillsCheckRun(dataDir, runId, { result: 'failed', reason: opts.reason || '' });
    if (jsonOut) { console.log(JSON.stringify(i_skillsCheckView(run, run.docs))); return; }
    console.log(sub === 'done'
      ? `✓ AI 技能核对完成（${run.runId}）：共回执 ${run.issues.length} 条建议，已自动回显到看板「文档与翻译」页，请逐条接受或拒绝`
      : `✓ AI 技能核对中断（${run.runId}）：${run.reason}；看板提供「重试 AI 技能核对」入口`);
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    const run = pos[0] ? i_getSkillsCheckRun(dataDir, pos[0]) : i_latestSkillsCheckRun(dataDir);
    if (!run) {
      if (jsonOut) { console.log(JSON.stringify({ run: null })); return; }
      console.log('（暂无 AI 技能核对执行：看板「文档与翻译」页点击「AI 技能核对」，或 atb skillscheck start --id <BLD-ID>）');
      return;
    }
    const view = i_skillsCheckView(run, run.docs);
    if (jsonOut) { console.log(JSON.stringify(view)); return; }
    const PHASE_LABEL = { running: '进行中', done: '已完成', failed: '中断' };
    console.log(`AI 技能核对 ${run.runId}（版本 ${run.verId}，owner ${run.owner}）：${PHASE_LABEL[run.phase] || run.phase}`);
    console.log(`  技能及配套文档 ${view.docs.length} 份 · 建议 ${view.issues.length} 条 · 待处理 ${view.pending} 条`);
    for (const d of view.docs) console.log(`  · ${d.file}（${d.skill}）：${d.state}`);
    for (const x of view.issues) console.log(`  ${x.type} · ${x.file} · ${x.at || '（无位置）'} · ${x.decision || '待处理'}${x.note ? ` · ${x.note}` : ''}`);
    if (view.reason) console.log(`  原因：${view.reason}`);
    if (view.summary) console.log(`  要点：${view.summary}`);
    console.log('  锁：skillscheck（独立锁，与 AI 总结 / AI 翻译 / AI 校对 / AI 分析 / AI 开发互不占用）');
    return;
  }

  f_die(SKILLS_CHECK_USAGE);
}

// ---------- 提交索引查询（REQ-20260911-009）：commit 子命令 ----------
// REQ-20260911-010：人工触发的批量 commit 命令组（create/next/done/fail/release/check/
// summary/records/pause/abort，原 REQ-20260910-013）已整体回退下线——本地提交唯一路径为
// REQ-20260911-009「开发完成到待测试自动提交」（atb run autocommit 可重试）。旧命令一律
// 明确报错，不产生任何 git 操作、不落任何账本；本命令组仅保留条目 ↔ commit 双向索引查询。

const COMMIT_USAGE = `用法：
  atb commit log <ITEM-ID>                     查该单全部提交（hash+消息；账本与 git 历史合并）
  atb commit which <HASH|消息文本>             从提交反查条目（消息含单号 REQ-/BUG-）

口径：只读查询，不执行任何 git 写操作。人工触发的批量 commit（REQ-20260910-013）已随
REQ-20260911-010 回退下线；本地提交唯一路径为开发完成到待测试的自动提交（REQ-20260911-009，
失败可 atb run autocommit <RUN-ID> 重试）。`;

// 已回退的批量 commit 旧子命令：统一明确提示，不留半可用状态
const ROLLED_BACK_COMMIT_SUBS = new Set(['create', 'next', 'done', 'fail', 'release', 'check', 'summary', 'records', 'pause', 'abort', 'status', 'runs']);

function f_commitRolledBackDie(sub) {
  f_die(`批量 commit 已回退（REQ-20260911-010）：atb commit ${sub} 属人工触发的批量提交流程，已整体下线。\n`
    + '本地 git 提交唯一路径：开发完成到待测试由系统自动提交（REQ-20260911-009；失败可 atb run autocommit <RUN-ID> 重试）。\n'
    + '本命令组仅保留索引查询（log / which）。不产生任何 git 操作。\n\n'
    + COMMIT_USAGE);
}

async function f_commitCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(COMMIT_USAGE);
  if (ROLLED_BACK_COMMIT_SUBS.has(sub)) f_commitRolledBackDie(sub);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  // REQ-20260911-009 条目 ↔ commit 双向索引
  // 单 → 全部提交：账本（经核验）与 git 历史（消息含单号）合并，与看板「已提交」徽标同源
  if (sub === 'log') {
    const [itemId] = subRest;
    if (!itemId) f_die('用法：atb commit log <ITEM-ID>（查该单全部提交：hash + 消息）');
    const rows = i_itemCommitLog(dataDir, projectRoot, itemId);
    if (!rows.length) f_die(`${itemId} 尚无关联提交（自动提交完成后可查）`);
    if (jsonOut) { console.log(JSON.stringify(rows)); return; }
    console.log(`${itemId} 的提交（${rows.length} 个）：`);
    for (const r of rows) console.log(`  · ${r.hash.slice(0, 10)}  ${r.subject || '（消息不可读）'}  [${r.via === 'ledger' ? '账本核验' : 'git 历史'}]`);
    return;
  }

  // commit → 条目：从提交消息中的单号反查（hash 或直接粘贴消息文本均可）
  if (sub === 'which') {
    const [ref] = subRest;
    if (!ref) f_die('用法：atb commit which <HASH|消息文本>（从提交反查条目）');
    const hit = i_itemOfCommit(dataDir, projectRoot, ref);
    if (jsonOut) { console.log(JSON.stringify(hit)); return; }
    if (!hit) f_die('该提交消息不含本看板条目单号（REQ-/BUG-），无法反查');
    console.log(`${hit.itemId} ${hit.title}`);
    return;
  }

  f_die(`未知子命令：commit ${sub}\n\n${COMMIT_USAGE}`);
}

// ---------- 待人工决策承接（REQ-20260911-007）：hold 子命令 ----------
// 声明（declare）与查询（list/show）面向 worker 与人工；作答（answer）/ 复工（resume）/
// 作废（cancel）为人工专属——Agent 的 Bash 调用会被 hooks/state-guard.mjs 拦截（与
// atb status accepted|planned|done 同口径），人工在终端或 Status Board 操作。

const HOLD_USAGE = `用法：
  atb hold declare <ID> (--question 决策问题)... [--reason 短句] [--run RUN-ID] [--by 会话]
                                        worker 声明条目待人工决策（附问题清单，可关联运行）
  atb hold list [--all] [--json]        待人工确认清单（等待时长/未答计数/原因；--all 含已复工/作废/闭环）
  atb hold show <ID>                    单条详情（问题清单、作答进度、事件留痕）
  atb hold answer <ID> --q <问题号> --text <答复> [--note 补充说明] [--by 人工]
                                        人工作答（仅人工；支持部分作答草稿，缺项时复工保持禁用）
  atb hold resume <ID> [--by 人工]      人工复工（决策齐备后条目回已计划队列，被 AI 开发重新取单）
  atb hold cancel <ID> [--note 说明] [--by 人工]
                                        人工作废声明（条目状态不变，按其他方式处理）`;

// BUG-20261129-005：refine next 文本输出里的「人工作答」区块。答案按原文打印（不裁剪、不转义、
// 不截断），每题一段，方便子代理直接照着继续分析。
function f_refineContinuationText(continuation) {
  const lines = [
    `  人工作答（第 ${continuation.round} 轮，人工已确认续跑；下面是上一轮挂起问题的答复，按作答继续）：`,
  ];
  if (continuation.background) lines.push(`    背景：${continuation.background}`);
  if (continuation.reason) lines.push(`    挂起原因：${continuation.reason}`);
  for (const q of continuation.questions || []) {
    lines.push(`    问题 ${q.id}：${q.text}`);
    lines.push(`    答复 ${q.id}：${(q.answer || '').trim() ? q.answer : '（未作答）'}`);
    if (q.note) lines.push(`    补充 ${q.id}：${q.note}`);
  }
  return lines.join('\n');
}

// 可重复值参数收集：--question a --question b → [a, b]（parseOpts 会覆盖重复键，此处手工收集）
function f_collectRepeated(tokens, name, pos, opts) {
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== `--${name}`) continue;
    const v = tokens[i + 1];
    if (v != null && !v.startsWith('--')) { pos.push(v); i++; }
  }
  return pos;
}

async function f_holdCmd(rest) {
  const [sub, ...subRest] = rest;
  const dataDir = i_requireDataDir(cwd);
  if (!sub || sub === 'help' || sub === '--help') {
    console.log(HOLD_USAGE);
    return;
  }

  if (sub === 'declare') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['reason', 'run', 'by']));
    const id = pos[0];
    if (!id) f_die('用法：atb hold declare <ID> (--question 决策问题)... [--reason 短句] [--run RUN-ID] [--by 会话]');
    const questions = f_collectRepeated(subRest, 'question', []);
    const rec = i_declareHold(dataDir, id, {
      questions,
      reason: opts.reason || '',
      runId: opts.run || null,
      by: opts.by || undefined,
    });
    if (jsonOut) { console.log(JSON.stringify({ ok: true, itemId: id, unanswered: i_unansweredCount(rec), round: rec.round })); return; }
    console.log(`✓ 已声明 ${id} 待人工决策（第 ${rec.round} 轮，${rec.questions.length} 项问题，${(rec.declaredBy || '').trim()}）`);
    if (rec.runId) console.log(`  关联运行：${rec.runId}`);
    console.log('  待人工确认视图：Status Board「待人工确认」聚合区 · atb hold list · 运行留痕 agent-team-board/runtime/holds/decisions/<ID>.md');
    console.log('  下一步：交 blocked 回执收尾本次运行（atb run receipt <RUN-ID> --result blocked --reason "待人工决策"），人工补齐决策并复工后条目回到已计划队列');
    return;
  }

  if (sub === 'list') {
    const { opts } = f_parseOpts(subRest, new Set(['all']));
    const r = i_listHolds(dataDir, { all: opts.all === true });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    if (!r.items.length) {
      console.log(opts.all ? '（无待人工决策记录）' : '（当前没有待人工确认的条目）');
      return;
    }
    console.log(`待人工确认（${r.count}）：`);
    for (const it of r.items) {
      console.log(`  ⚠ ${it.itemId}  ${f_truncate(it.title, 30)}  [${it.stateLabel}]  已等待 ${i_waitingText(it.declaredAt)}`);
      console.log(`    未答 ${it.unanswered}/${it.total}${it.reason ? ` · ${f_truncate(it.reason, 40)}` : ''}${it.runId ? ` · 运行 ${it.runId}` : ''}`);
    }
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    if (!pos[0]) f_die(`用法：atb hold show <ID>`);
    const d = i_holdDetail(dataDir, pos[0]);
    if (jsonOut) { console.log(JSON.stringify(d)); return; }
    console.log(`${d.itemId} ${d.title}  [${d.stateLabel}]（第 ${d.round} 轮，历史 ${d.archivedRounds} 轮）`);
    console.log(`  声明：${d.declaredAt}（${d.declaredBy}）${d.runId ? ` · 运行 ${d.runId}` : ''} · 已等待 ${i_waitingText(d.declaredAt)}`);
    if (d.reason) console.log(`  原因：${d.reason}`);
    console.log(`  问题（未答 ${d.unanswered}/${d.total}）：`);
    for (const q of d.questions) {
      console.log(`    ${q.answer ? '✓' : '○'} ${q.id} ${q.text}${q.answer ? ` → ${f_truncate(q.answer, 40)}（${q.answeredBy || '?'}）` : ''}${q.note ? `〔${f_truncate(q.note, 30)}〕` : ''}`);
    }
    for (const e of d.events.slice(-8)) {
      console.log(`    · ${String(e.at).slice(0, 19).replace('T', ' ')} ${e.kind}${e.by ? `（${e.by}）` : ''}${e.note ? `：${f_truncate(e.note, 40)}` : ''}`);
    }
    return;
  }

  if (sub === 'answer') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['q', 'text', 'note', 'by']));
    const id = pos[0];
    if (!id || !opts.q || opts.text == null) f_die(`用法：atb hold answer <ID> --q <问题号> --text <答复> [--note 补充说明] [--by 人工]`);
    const r = i_answerHold(dataDir, id, { answers: [{ q: opts.q, text: opts.text, note: opts.note || '' }], by: opts.by || undefined });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已保存 ${id} 决策草稿（未答 ${r.unanswered}/${r.total}${r.missing ? `，缺 ${r.missing.join(' / ')}` : '，已齐备可复工'}）`);
    return;
  }

  if (sub === 'resume') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['by']));
    const id = pos[0];
    if (!id) f_die('用法：atb hold resume <ID> [--by 人工]');
    const r = i_resumeHold(dataDir, id, { by: opts.by || undefined });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已复工 ${id}：条目回到已计划（planned）队列，可被 AI 开发重新取单；决策记录见 agent-team-board/runtime/holds/decisions/${id}.md`);
    return;
  }

  if (sub === 'cancel') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['note', 'by']));
    const id = pos[0];
    if (!id) f_die('用法：atb hold cancel <ID> [--note 说明] [--by 人工]');
    const r = i_cancelHold(dataDir, id, { note: opts.note || '', by: opts.by || undefined });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已作废 ${id} 的待人工决策声明（条目状态不变，按其他方式处理）`);
    return;
  }

  f_die(`未知子命令：hold ${sub}\n\n${HOLD_USAGE}`);
}

// ---------- REQ-20260914-001 挂起确认（自动提交不完整 / AI 分析问题）：confirm 子命令 ----------
// 只读呈现入口（list / show）：人工操作（重新核验 / 保持挂起 / 作答 / 确认并继续）为 Status Board
// 任务页专属，不经 CLI 提供（与 hold 决策作答同口径：人工专属入口集中、Agent 不可代操作）。

const CONFIRM_USAGE = `用法：
  atb confirm list [--all]        挂起确认清单（缺省仅活动项：待确认/已确认续跑）
  atb confirm show <ID>           单条详情（文件与差异入口 / 问题与作答 / 核验结果）
  atb confirm record-recovery <RUN-ID> --evidence <JSON文件>  登记已审阅的历史处理证据（不确认当前挂起）`;

async function f_confirmCmd(rest) {
  const [sub, ...subRest] = rest;
  const dataDir = i_requireDataDir(cwd);
  if (!sub || sub === 'help' || sub === '--help') {
    console.log(CONFIRM_USAGE);
    return;
  }
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'record-recovery') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['evidence']));
    if (!pos[0] || !opts.evidence) f_die('用法：atb confirm record-recovery <RUN-ID> --evidence <JSON文件>');
    const evidence = JSON.parse(fs.readFileSync(path.resolve(cwd, opts.evidence), 'utf8'));
    const rec = i_recordLegacyRecovery(dataDir, projectRoot, pos[0], evidence);
    console.log(`✓ 历史处理证据已登记：${rec.runId} · ${rec.itemId} · ${rec.type} · ${rec.paths.length} 路径`);
    return;
  }

  if (sub === 'list') {
    const { opts } = f_parseOpts(subRest, new Set(['all']));
    const r = i_listConfirms(dataDir, { all: opts.all === true, projectRoot });
    const legacy = opts.all ? [] : i_legacyConfirmViews(dataDir, projectRoot);
    if (jsonOut) {
      console.log(JSON.stringify({ count: r.count + legacy.length, items: [...r.items, ...legacy] }));
      return;
    }
    if (!r.items.length && !legacy.length) {
      console.log(opts.all ? '（无挂起确认记录）' : '（当前没有待人工确认的挂起条目）');
      return;
    }
    console.log(`待人工确认（活动 ${r.count}${legacy.length ? ` · 历史恢复 ${legacy.length}` : ''}）：`);
    for (const it of [...r.items, ...legacy]) {
      console.log(`  ⚠ ${it.itemId}  ${f_truncate(it.title, 28)}  [${it.kindLabel} · ${it.blockTypeLabel} · ${it.stateLabel}]  已等待 ${confirmStore__waitingText(it.declaredAt)}${it.legacy ? '  (历史账本恢复)' : ''}`);
      if (it.kind === 'develop') {
        // BUG-20260915-003：与面板/核验同源——待人工计数取候选范围扫描，无法扫描显示「待核对」
        const pending = it.pendingCount == null ? '待核对' : `${it.pendingCount} 路径`;
        const parts = it.attributedCount != null && it.uncertainCount != null
          ? `（本单可归属 ${it.attributedCount} · 归属待确认 ${it.uncertainCount}）` : '';
        console.log(`    已提交 ${it.committedCount} 组 · 待人工 ${pending}${parts}${it.reason ? ` · ${f_truncate(it.reason, 44)}` : ''}`);
      } else {
        const miss = Array.isArray(it.unansweredRequired) ? it.unansweredRequired.length : 0;
        console.log(`    必答未答 ${miss}/${it.total}${it.reason ? ` · ${f_truncate(it.reason, 44)}` : ''}`);
      }
    }
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    if (!pos[0]) f_die('用法：atb confirm show <ID>');
    const d = i_confirmDetail(dataDir, pos[0], { projectRoot });
    if (jsonOut) { console.log(JSON.stringify(d)); return; }
    console.log(`${d.itemId} ${d.title}  [${d.kindLabel} · ${d.blockTypeLabel} · ${d.stateLabel}]（第 ${d.round} 轮，历史 ${d.archivedRounds} 轮）`);
    console.log(`  声明：${d.declaredAt}（${d.declaredBy}）${d.runId ? ` · 运行 ${d.runId}` : ''} · 已等待 ${confirmStore__waitingText(d.declaredAt)}`);
    if (d.reason) console.log(`  原因：${d.reason}`);
    if (d.kind === 'develop') {
      if (d.committedCount != null) {
        const pending = d.pendingCount == null ? '待核对' : `${d.pendingCount} 路径`;
        const parts = d.attributedCount != null && d.uncertainCount != null
          ? `（本单可归属 ${d.attributedCount} · 归属待确认 ${d.uncertainCount}）` : '';
        console.log(`  已提交 ${d.committedCount} 组 · 待人工 ${pending}${parts}（补交 ${d.supplementCommits.length} 组）`);
      }
      for (const f of d.files || []) {
        const group = f.group === 'undetermined' ? '归属待确认' : '本单可归属';
        console.log(`    - ${f.path}  ${group} · ${f.kind || '修改'} · ${f.state}`);
      }
      if (d.error) {
        console.log(`  Git 失败摘要：${f_truncate(d.error.summary || '', 80)}`);
        if (d.error.full) console.log(`  完整错误（原始输出保留用于诊断）：\n    ${d.error.full.split('\n').join('\n    ')}`);
        else console.log('  完整错误：登记前已被截断且无原始日志可回溯（信息不足，不据此推断原因）');
      }
      if (d.verify && d.verify.lastCheckAt) {
        console.log(`  最近核验：${d.verify.ok ? '通过' : '未通过'}`);
        for (const rsn of d.verify.reasons || []) console.log(`    - ${rsn}`);
      }
    } else {
      if (d.background) console.log(`  背景：${d.background}`);
      console.log(`  问题（必答未答 ${Array.isArray(d.unansweredRequired) ? d.unansweredRequired.length : d.unansweredRequired}/${d.total}）：`);
      for (const q of d.questions || []) {
        console.log(`    ${q.answer ? '✓' : '○'} ${q.id} ${q.text}${q.required ? '' : '（选答）'}`);
        for (const o of q.options || []) console.log(`        - ${o.label}${o.recommended ? '（推荐）' : ''}${o.impact ? `：${f_truncate(o.impact, 40)}` : ''}`);
        if (q.answer) console.log(`        → ${f_truncate(q.answer, 60)}（${q.answeredBy || '?'}）`);
      }
    }
    for (const e of (d.events || []).slice(-8)) {
      console.log(`    · ${String(e.at).slice(0, 19).replace('T', ' ')} ${e.kind}${e.by ? `（${e.by}）` : ''}${e.note ? `：${f_truncate(e.note, 44)}` : ''}`);
    }
    console.log('  人工操作入口：Status Board 任务页「待人工确认」（重新核验 / 保持挂起 / 确认并继续）');
    return;
  }

  f_die(`未知子命令：confirm ${sub}\n\n${CONFIRM_USAGE}`);
}

// ---------- 批量开发（REQ-20260906-002；REQ-20260908-010 改名）：batch / run 子命令 ----------

const BATCH_USAGE = `用法：
  atb batch create                      创建批次并输出主调度提示词（有未结束批次时入队排队）
  atb batch next [--batch ID] [--by 会话]   worker 领取一项（原子预留 + 项目实施互斥）
  atb batch check [--batch ID]        主调度最小核对（≤2KiB）
  atb batch summary [--batch ID]      批次摘要（当前执行/计数/最近记录/提示词）
  atb batch pause [--off] [--batch ID]  暂停/恢复后续领取
  atb batch abort [--batch ID]          终止任务（停止派发、剩余项出局；在途需人工停止）
  atb batch records [--batch ID] [--offset N] [--limit N]  执行记录分页
  atb batch delete <BATCH-ID>     删除未在执行的批次（在途/待核对会被拒绝）
  atb run receipt <RUN-ID> --result reported --report-ref <文件>  上报回执（--report-ref 必填）
  atb run receipt <RUN-ID> --result blocked|failed --reason <短句>  阻塞/失败回执（--reason 必填）
  atb run receipt <RUN-ID> --result returned --reason <短句>  交回分析回执（REQ-20261125-005：条目退回已接受并停放工作区）
  atb run release <RUN-ID> [--reason 短句]  释放未认领的预留
  atb run autocommit <RUN-ID>  重试到待测试自动提交（幂等；仅 reported 运行可重试）`;

function f_batchPublicView(b) {
  // 主会话/摘要视图：不含 candidates 全队列（上下文载荷合同）；limit 已随上限设置移除（REQ-20260908-019）
  // BUG-20260910-001：prompt 按当前口径归一（存量批次冻结的执行端字样不再透出；账本不回写）
  // REQ-20260910-027：不再透出开发人员字段（存量账本保留不迁移）
  const { batchId, mode, status, pauseRequested, createdAt, lastActivityAt } = b;
  const prompt = i_normalizePromptForDisplay(b.prompt);
  // BUG-20260909-001：公开人工终止口径（Boolean 归一化：存量缺字段 → false，自然结束不误判）
  return {
    batchId, mode, status, pauseRequested, createdAt, lastActivityAt, prompt,
    abortRequested: Boolean(b.abortRequested), aborted: Boolean(b.aborted),
  };
}

async function f_batchCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(BATCH_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'create') {
    const { opts } = f_parseOpts(subRest, new Set());
    if (opts.limit !== undefined) {
      f_die('批次上限设置已移除（REQ-20260908-019）：创建批次默认冻结全部可入批候选，无需 --limit。用法：atb batch create');
    }
    if (opts.dev !== undefined) {
      f_die('开发人员设置已移除（REQ-20260910-027）：创建批次不再需要开发人员。用法：atb batch create');
    }
    // REQ-20260909-011：提示词单一通用版（不再按执行 Agent 分叉）；子代理模型指令固定
    // 「跟随主调度会话」（设置手动覆盖入口已随本需求移除）
    const { batch: b, created, queued, queuePosition, pruned } = i_createBatch(dataDir, {
      projectRoot,
      modelSource: 'follow',
    });
    const blocked = i_blockedCountAtCreate(dataDir, b);
    const prunedCount = created && pruned ? pruned.removed.length : 0;
    // BUG-20260910-001：幂等返回存量批次时回显 prompt 按当前口径归一（新建路径幂等无变化；账本不回写）
    const prompt = i_normalizePromptForDisplay(b.prompt);
    const payload = { batchId: b.batchId, created, queued: queued || undefined, queuePosition, counts: { candidates: b.candidates.length, blocked, pruned: prunedCount }, prompt };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    if (created && queued) {
      console.log(`✓ 已创建批次 ${b.batchId} 并已加入队列，排第 ${queuePosition} 位，当前批次结束后自动开始`);
    } else if (created) {
      console.log(`✓ 已创建批次：${b.batchId}`);
    } else if (queued) {
      console.log(`= 队尾已有相同候选的排队批次（幂等返回，未新建）：${b.batchId}（排第 ${queuePosition} 位，当前批次结束后自动开始）`);
    } else {
      console.log(`= 已有未结束批次（幂等返回，未新建）：${b.batchId}`);
    }
    console.log(`  候选 ${b.candidates.length} · 受依赖阻塞 ${blocked}`);
    if (prunedCount) {
      console.log(`  已清理最旧批次 ${prunedCount} 个（最多保留 ${i_BATCH_RETENTION_MAX} 个）：${pruned.removed.join('、')}`);
    }
    console.log('  完整清单已存：agent-team-board/runtime/dispatch/batches/' + b.batchId + '/batch.json');
    console.log('  提示词（复制后在当前项目的 Agent 会话发送；复制成功不代表已启动，登记运行后才显示执行中）：');
    console.log('  -----');
    for (const line of prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  // 缺省批次解析队首（最早未结束，REQ-20260906-025）：排队批次不被最新批次顶掉；
  // 全部结束时回退最新批次（已结束面板 / 创建下一批语义）。
  const needBatch = (opts) => opts.batch
    || (i_queueHeadBatch(dataDir) || i_latestBatch(dataDir) || {}).batchId
    || f_die('尚无批次：请先 atb batch create');

  if (sub === 'next') {
    const { opts } = f_parseOpts(subRest, new Set(['batch', 'by']));
    const batchId = needBatch(opts);
    const r = i_nextItem(dataDir, batchId, { owner: opts.by || undefined });
    if (r.stop) {
      // REQ-20261129-001：只剩待人工确认提交的条目——队列没有暂停，确认后从收口环节继续；
      // 提示先逐项指名，再给出与 check 逐字一致的同一句
      const explain = r.stop === 'confirm'
        ? `待人工确认提交：${(r.waiting || []).join('、')}（队列未暂停，确认后从收口环节继续）`
        : {
          paused: '已暂停后续领取（在途执行不受影响；立即停止请到 Zcode 原生任务界面操作）',
          blocked: '本批仅余依赖受阻项，暂无可实施候选（不派空 worker）',
          finished: '本批范围已处理完毕（新接受的条目留给下一批）',
        }[r.stop] || r.stop;
      f_die(`批次 ${batchId} 未派发：${explain}${r.notice && r.stop !== 'paused' ? `\n  ${r.notice}` : ''}\n  计数：${JSON.stringify(r.counts)}`);
    }
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已预留 ${r.itemId}（runId: ${r.runId}，owner: ${r.owner}）`);
    console.log(`  条目目录：${r.itemDir}`);
    if (r.worktree) {
      console.log(f_workdirReceiptLines(r.worktree.path).join('\n'));
      // BUG-20261201-007：条目目录取自工作区时明说——看板目录里的同名文档可能只是登记模板，不要读
      if (path.resolve(r.itemDir).startsWith(`${path.resolve(r.worktree.path)}${path.sep}`)) {
        console.log('  上面的「条目目录」和文档清单取自工作区；看板目录里的同名文档可能只是登记模板，不要按它判断。');
      }
    }
    console.log(`  执行规范：${r.workerSpec}`);
    console.log(`  文档：${(r.docs || []).join(' · ') || '无'}`);
    console.log('  下一步：claim 同一 owner → TDD 实施 → report --run → run receipt');
    return;
  }

  if (sub === 'check') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = needBatch(opts);
    const r = i_checkBatch(dataDir, batchId);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    const cur = r.current ? `${r.current.itemId}（${r.current.runId}，owner ${r.current.owner}，${r.current.phase}）` : '—';
    console.log(`批次 ${r.batchId} [${r.status}]  nextAction: ${r.nextAction}`);
    console.log(`  当前执行：${cur}`);
    console.log(`  计数：总计 ${r.counts.total} · 已上报 ${r.counts.reported} · 受阻 ${r.counts.blocked} · 失败 ${r.counts.failed} · 待处理 ${r.counts.remaining}${r.counts.blockedPending ? ` · 受阻待处理 ${r.counts.blockedPending}` : ''}`);
    if (r.notice) console.log(`  ${r.notice}`);
    return;
  }

  if (sub === 'summary') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = opts.batch || undefined;
    const s = i_batchSummary(dataDir, batchId);
    const payload = {
      batch: f_batchPublicView(s.batch),
      current: s.currentRun,
      counts: s.counts,
      blockedCount: s.blockedIds.length,
      records: s.records,
      nextAction: s.check.nextAction,
      notice: s.check.notice || null,
    };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    console.log(`批次 ${s.batch.batchId} [${s.batch.status}]  nextAction: ${s.check.nextAction}`);
    console.log(`  计数：${JSON.stringify(s.counts)} · 受阻 ${s.blockedIds.length} 项`);
    if (s.currentRun) console.log(`  当前执行：${s.currentRun.itemId}（${s.currentRun.runId}，${s.currentRun.phase}）`);
    for (const rec of s.records) console.log(`  · ${rec.itemId} ${rec.result} ${rec.at}${rec.reason ? `（${rec.reason}）` : ''}`);
    if (s.check.notice) console.log(`  ${s.check.notice}`);
    return;
  }

  if (sub === 'pause') {
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = needBatch(opts);
    const paused = !opts.off;
    // BUG-20260908-023：已终止/已结束批次不能暂停/恢复——透传明确错误而不是静默成功
    const terminalReason = i_batchTerminalReason(i_getBatch(dataDir, batchId));
    if (terminalReason) f_die(`批次 ${batchId} ${terminalReason}`);
    const b = i_pauseBatch(dataDir, batchId, paused);
    if (jsonOut) { console.log(JSON.stringify({ ok: true, batch: f_batchPublicView(b) })); return; }
    console.log(paused
      ? `✓ 已请求暂停后续领取（${batchId}）。在途执行不会被取消；立即停止请到 Zcode 原生任务界面操作。`
      : `✓ 已恢复后续领取（${batchId}），worker 可继续领取下一项。`);
    return;
  }

  if (sub === 'abort') {
    // REQ-20260908-020 终止开发任务：停止派发、剩余项出局、在途运行落人工终止 interrupted、锁释放
    const { opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = needBatch(opts);
    const r = i_abortBatch(dataDir, batchId);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已终止开发任务 ${batchId}：停止派发后续项，剩余项已出局。`);
    console.log(`  ${r.notice}`);
    console.log(`  计数：${JSON.stringify(r.counts)}`);
    return;
  }

  if (sub === 'records') {
    const { opts } = f_parseOpts(subRest, new Set(['batch', 'offset', 'limit']));
    const batchId = needBatch(opts);
    const offset = Number(opts.offset || 0);
    const limit = Number(opts.limit || 20);
    const r = i_listRuns(dataDir, batchId, { offset, limit });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`批次 ${batchId} 执行记录（${r.total} 条，offset ${offset}）：`);
    for (const rec of r.records) console.log(`  · ${rec.runId}  ${rec.itemId}  ${rec.result}  ${rec.at}${rec.reason ? `（${rec.reason}）` : ''}`);
    if (!r.records.length) console.log('  （本页无记录）');
    return;
  }

  if (sub === 'delete') {
    // REQ-20260907-013 删除未在执行的批次：破坏性操作必须显式指定批次号，不走缺省解析（防误删队首）
    const { pos, opts } = f_parseOpts(subRest, new Set(['batch']));
    const batchId = pos[0] || opts.batch;
    if (!batchId) f_die(`用法：atb batch delete <BATCH-ID>（或 --batch <ID>）\n只允许删除未在执行的批次；在途运行 / 待人工核对会被拒绝。`);
    const r = i_deleteBatch(dataDir, String(batchId));
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ 已删除批次 ${r.batchId}（仅移除批次账本；条目与运行记录不受影响，队列位次自动前移）`);
    return;
  }

  f_die(`未知子命令：batch ${sub}\n\n${BATCH_USAGE}`);
}

async function f_runCmd(rest) {
  const [sub, runId, ...subRest] = rest;
  if (!sub || !runId) f_die(BATCH_USAGE);
  const dataDir = i_requireDataDir(cwd);

  if (sub === 'receipt') {
    const { opts } = f_parseOpts(subRest, new Set(['result', 'report-ref', 'reason', 'safe-to-continue', 'no-safe-to-continue']));
    let safe = null;
    if (opts['safe-to-continue']) safe = true;
    if (opts['no-safe-to-continue']) safe = false;
    const { receipt } = await i_finishRun(dataDir, runId, {
      result: opts.result,
      reportRef: opts['report-ref'] || null,
      reason: opts.reason || '',
      safeToContinue: safe,
    });
    if (jsonOut) { console.log(JSON.stringify(receipt)); return; }
    console.log(`✓ 已收尾运行 ${runId}（${receipt.result}），回执如下（原样返回主会话）：`);
    console.log(JSON.stringify(receipt));
    return;
  }

  if (sub === 'release') {
    const { opts } = f_parseOpts(subRest, new Set(['reason']));
    const r = i_releaseReservation(dataDir, runId, { reason: opts.reason || '预留释放' });
    console.log(`✓ 已释放预留 ${r.runId}（${r.itemId} 可被重新领取/他人认领）`);
    if (jsonOut) console.log(JSON.stringify(r));
    return;
  }

  // REQ-20260911-009 自动提交重试：到待测试自动提交失败的运行，人工/流程重试（幂等）
  if (sub === 'autocommit') {
    const r = i_retryAutoCommit(dataDir, runId);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    const ac = r.autoCommit;
    if (ac.status === 'committed') {
      console.log(`✓ 已完成 ${r.itemId} 的自动提交（${ac.commits.length} 个提交）：`);
      for (const c of ac.commits) console.log(`  · ${c.hash.slice(0, 10)}  ${c.subject}`);
    } else {
      console.log(`= ${r.itemId} 自动提交跳过/未完成（${ac.status}）：${ac.reason || '无'}`);
    }
    // BUG-20260913-006：待人工路径显式提示，不静默留脏
    if (Array.isArray(ac.pendingManual) && ac.pendingManual.length) {
      console.log(`! ${ac.pendingManual.length} 个预留前已脏且本单动过的路径待人工核对提交：`);
      for (const p of ac.pendingManual) console.log(`  ? ${p}`);
    }
    return;
  }

  f_die(`未知子命令：run ${sub}\n\n${BATCH_USAGE}`);
}

// ---------- serve：一键启动看板服务（REQ-20260902-003） ----------
// 探活经 lite-http 门面（默认原样转发 node:http，生产行为不变）；测试可 mock() 换入内存实现
// 注入错误响应（如 500 模拟心跳接口不可达）——同进程同实例，无需改 f_serveCmd 逻辑。
const http = await import('litenvi-node/lite-http.mjs');

function f_probeHealth(port) {
  return new Promise((resolve) => {
    const req = http.default.request(
      { hostname: '127.0.0.1', port, path: '/api/health', method: 'GET', timeout: 1500 },
      (res) => {
        let data = '';
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve({ ok: res.statusCode === 200, body: data }));
      }
    );
    req.on('error', () => resolve({ ok: false }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false }); });
    req.end();
  });
}

const f_sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- BUG-20260907-017：看板服务版本过旧检测与自动重启 ----------
// 服务是常驻进程（路由集启动时固化），静态前端却实时读盘；代码更新后旧进程缺新接口
// （如 /api/refine/*），新前端调用得 404「未知接口」报错。serve 探活复用前先比对：
// 磁盘服务代码（server.mjs + lib/*.mjs）mtime 新于服务启动时间，或 health 无 startedAt
// （早于本修复的服务）→ 视为过旧，SIGTERM 优雅重启（服务端落账收尾），一条命令自愈。

function f_serverCodeMtime(scriptsDir) {
  let latest = 0;
  const see = (f) => {
    try { const m = fs.statSync(f).mtimeMs; if (m > latest) latest = m; } catch { return; } // 单个文件 stat 失败（不存在/不可读）：跳过该文件，不参与 mtime 比较
  };
  see(path.join(scriptsDir, 'server.mjs'));
  let libFiles = [];
  try {
    libFiles = fs.readdirSync(path.join(scriptsDir, 'lib'));
  } catch { libFiles = []; } // lib 目录不存在/不可读：按空清单处理，仅按 server.mjs mtime 判定新旧
  for (const n of libFiles) {
    if (n.endsWith('.mjs')) see(path.join(scriptsDir, 'lib', n));
  }
  return latest;
}

function f_pidOnPort(port) {
  // health 未暴露 pid 的老服务：借 lsof 按端口定位（macOS/Linux；不可用时返回 null 走手动指引）。
  // REQ-20260916-007 收尾回归（BUG-20260907-017 场景加固）：
  //   · 只取 LISTEN 状态——按端口的裸 lsof 会同时列出客户端连接（如探活/测试进程的 keep-alive
  //     socket，pid 常更小），误取 pids[0] 会把客户端当旧服务杀掉；
  //   · 限时探测失败（部分环境 lsof 冷启动超过 3s，spawnSync 带 timeout 返回 ETIMEDOUT 空结果）
  //     时去超时重试一次，仍失败才判「lsof 不可用」。
  const run = (timeoutMs) => {
    try {
      // lsof 走 liteChildProcess 门面（未 mock 原样透传真实 lsof；lite 世界可注册假 lsof）——
      // 与下方守护 spawn 同机制，进程内执行（黑盒/e2e）时不再依赖宿主真实命令。
      return liteChildProcess.spawnSync('lsof', ['-nP', '-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8', ...(timeoutMs ? { timeout: timeoutMs } : {}) });
    } catch {
      return null;
    }
  };
  let r = run(3000);
  if (!r || r.status !== 0 || !String(r.stdout || '').trim()) r = run(null);
  if (!r || r.status !== 0) return null;
  const pids = String(r.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
  return pids.length ? Number(pids[0]) : null;
}

const f_waitPortFree = async (port, timeoutMs = 10_000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const h = await f_probeHealth(port);
    if (!h.ok) return true;
    await f_sleepMs(200);
  }
  return false;
};

async function f_serveCmd(rest) {
  const { pos, opts } = f_parseOpts(rest, new Set(['port', 'log']));
  if (opts.help || opts.h) {
    console.log('用法：atb serve [--port N] [--open] [--log FILE]\n后台启动看板服务（已运行则复用；版本过旧时自动重启）；--open 同时用系统浏览器打开当前项目看板。');
    return;
  }
  const port = Number(opts.port || process.env.ATB_PORT || 8888);
  const dataDir = i_dataDirFrom(cwd);
  const projectRoot = dataDir ? i_projectRootOfBoard(dataDir) : path.resolve(cwd);
  const scriptsDir = path.dirname(fileURLToPath(import.meta.url));

  // 探活：已运行 → 校验版本（过旧自动重启，否则复用）
  let health = await f_probeHealth(port);
  if (health.ok) {
    let info = null;
    try { info = JSON.parse(health.body || '{}'); } catch { info = null; }
    const diskNew = f_serverCodeMtime(scriptsDir);
    const startedAt = info && info.startedAt ? Date.parse(info.startedAt) : NaN;
    const stale = Number.isFinite(startedAt)
      ? diskNew > startedAt + 1000 // 1s 容差：避免同秒写入/启动的边界误判
      : true; // health 无 startedAt：服务早于本修复，必为过旧
    if (!stale) {
      console.log(`✓ 看板已在运行（复用现有实例）：http://127.0.0.1:${port}`);
      console.log(`  项目：${projectRoot}`);
    } else {
      const oldPid = (info && Number.isFinite(Number(info.pid)) ? Number(info.pid) : null) ?? f_pidOnPort(port);
      console.log(`⚠ 看板服务版本过旧${Number.isFinite(startedAt) ? `（启动于 ${info.startedAt}，磁盘代码已更新）` : '（早于本版本，health 无启动时间）'}，正在自动重启加载新版本…`);
      let replaced = false;
      if (oldPid) {
        // SIGTERM 走 liteProcess 门面（未 mock 原样转发真实 process.kill；lite 世界信号投递
        // 到在册内存子进程）——与守护 spawn/lsof 同机制。
        try { liteProcess.kill(oldPid, 'SIGTERM'); } catch { replaced = false; } // kill 失败（如进程已自行退出）：按未替换处理，交由下方端口释放检测裁决
        if (await f_waitPortFree(port)) replaced = true;
      }
      if (!replaced) {
        console.error(`✗ 无法自动重启过旧服务（未能停止旧进程${oldPid ? ` pid ${oldPid}` : '：未定位到进程，且 lsof 不可用'}）。`);
        console.error(`  请手动执行：kill ${oldPid || `$(lsof -ti tcp:${port})`} && atb serve --port ${port}`);
        liteProcess.exit(1);
      }
      health = await f_probeHealth(port); // 旧进程已停：走下方冷启动分支
    }
  }
  if (!health.ok) {
    const serverPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'server.mjs');
    const logFile = opts.log || '/tmp/agent-team-board.log';
    // 守护进程 spawn 经 lite-child_process 门面（默认真实 spawn，生产行为不变）；测试可 mock()
    // 换入内存实现——不再起真实进程，spawn 参数入账供断言（与 serve 探活的 lite-http 同机制）。
    const child = liteChildProcess.spawn(process.execPath, [serverPath], {
      cwd: projectRoot,
      env: { ...process.env, ATB_PORT: String(port) },
      detached: true,
      stdio: ['ignore', fs.openSync(logFile, 'a'), fs.openSync(logFile, 'a')],
    });
    child.unref();
    let up = false;
    for (let i = 0; i < 25; i++) {
      await f_sleepMs(200);
      if ((await f_probeHealth(port)).ok) { up = true; break; }
    }
    if (!up) {
      console.error(`✗ 服务启动失败，日志：${logFile}`);
      liteProcess.exit(1);
    }
    console.log(`✓ 看板服务已后台启动：http://127.0.0.1:${port}`);
    console.log(`  项目：${projectRoot}`);
    console.log(`  PID：${child.pid}（停止：kill ${child.pid}）· 日志：${logFile}`);
  }

  if (opts.open) {
    const url = `http://127.0.0.1:${port}/?project=${encodeURIComponent(projectRoot)}`;
    const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    try {
      spawn(opener, [url], { detached: true, stdio: 'ignore' }).unref();
      console.log(`✓ 已在系统浏览器打开：${url}`);
      console.log('  提示：ZCode 内置浏览器右侧面板需在会话内用 /board 打开。');
    } catch {
      console.log(`请手动打开：${url}`);
    }
  } else {
    console.log(`  打开：http://127.0.0.1:${port}（或加 --open 自动打开浏览器）`);
  }
}

// CLI 自动执行守卫：作为主模块运行时才进 main；被 import（无 CLI 语境的普通导入）不自动执行
//（argv 经 liteProcess 门面：lite 世界由 lite-cmd-node 安装子进程口径 argv，spawn 内存执行时
// 守卫随之成立——测试世界与真实终端同经 CLI 入口驱动业务）。
// 两侧 realpath 后比较：ESM 加载器对 import.meta.url 已做 realpath（macOS /var → /private/var），
// argv[1] 含符号链接组件的绝对路径不归一即永不匹配——CLI 加载完成却静默空跑。
const f_selfPathOf = (value) => { try { return fs.realpathSync(value); } catch { return value; } };
if (liteProcess.argv[1] && f_selfPathOf(fileURLToPath(import.meta.url)) === f_selfPathOf(path.resolve(liteProcess.argv[1]))) {
try {
  await f_main();
} catch (e) {
  f_die(e.message);
}
}