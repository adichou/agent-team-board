#!/usr/bin/env node
// atb —— Agent Team Board 命令行工具。
// 用法：node atb.mjs <init|new|claim|rename|delete|status|report|list|show|move|prune-locks|deps> [参数]
// 说明：accepted / planned / done 三个人工专属状态在 Agent 的 Bash 工具里会被
//       hooks/state-guard.mjs 拦截；本 CLI 面向用户终端与 Status Board。

import { i_recordLegacyRecovery } from './lib/legacy-recovery.mjs';
// REQ-20261206-002 beta/默认双模式：serve 进程内判定启动模式，缺省端口与守护进程模式结论共用同一口径
import { i_isValidMode, i_launchModeOf, i_modeDefaultPort, i_MODE_ENV, i_stripWrapperLaunchFlag } from './lib/launch-mode.mjs';
// REQ-20261222-006 看板服务单实例互斥：serve 启动前查实例登记（异端口已有实例 / 僵死进程报错退出，
// 同端口与残留登记放行走既有探活流程），判定与报错文案与 server.mjs 共用同一份实现
import { i_assertSingleInstance, i_instanceGateMessage } from './lib/server-instance.mjs';
// REQ-20261221-002 serve 打印当前版本：冷启动出口的版本取执行构建自身 package.json 的 version
//（与 /api/health 下发的 version 同源同口径，BUG-20261218-013 构建身份），读不到按「未知」占位
import { i_executingBuildIdentity } from './lib/build-consistency.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawn, spawnSync } = liteChildProcess;
// 进程环境面门面：cwd/argv/exit 默认透传真实 process（生产行为不变）；lite 世界 liteProcess.mock
// 后走假世界——进程内执行（黑盒/e2e 动态 import 本入口）时 CLI 世界种子与 serve 守护不再
// 落在真实仓库根，冷启动失败也不会 process.exit 杀死宿主测试进程。
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
// REQ-20261211-001：serve 两处等待（启动轮询 25×200ms、探活复探 10×250ms，共用 f_sleepMs）的定时器
// 改走 lite-timer 门面——未 mock 时原样转发原生定时器（线上行为不变），测试 t_mock 进虚拟时钟后
// 等待可被「排空 → 推进 → 排空」虚拟驱动，不再真实等待 5 秒。
import { setTimeout } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_HUMAN_ONLY_TO, i_STATES, i_actor, i_claim, i_createItem, i_dataDirFrom, i_deleteItem, i_editItem, i_getItemDetail, i_initData, i_listItems, i_moveBug, i_projectRootOfBoard, i_pruneLocks, i_renameItem, i_report, i_requireDataDir, i_resolveItemDir, i_returnItemToAnalysis, i_setStatus } from './lib/core.mjs';
// REQ-20261215-003：已合入独立状态——命令启动时的存量迁移（SPEC-06）
import { i_migrateLegacyMergedItems } from './lib/merged-status.mjs';
import { i_registerMergeStabilityRefreshOnMerged } from './lib/release-stability.mjs';
// REQ-20261125-005 独立工作区：认领输出 / 详情视图 / 交回分析停放 / 合回后误写提醒
import { i_cronRunBlock } from './lib/cron-tasks.mjs';
import { i_parkWorktree, i_parkWorktreeForReturnToAccepted, i_readWorktree, i_releaseWorktreeCleanup, i_retryWorktreeCleanup, i_mainRepoStrayOf, i_strayBoardChangesOf, i_worktreeView } from './lib/worktree.mjs';
import { i_finishRun, i_loopAbort, i_loopResume, i_loopNext, i_loopPrompt, i_checkLoopCli, i_releaseReservation, i_retryAutoCommit, i_loopMergeback, i_loopFulltest } from './lib/batch.mjs';
import { i_abortRefineLoop, i_autoPlanResultText, i_checkRefineLoop, i_declareRefineHold, i_finishRefineRun, i_nextRefineItemLoop, i_refineCommitResultText, i_refineParallelLimit, i_releaseRefineRun } from './lib/refine-store.mjs';
import { i_effectiveLitenviEnabled } from './lib/litenvi-policy.mjs';
// 技能统一从 runtime/skills 读取：init / serve / refine next / loop next / loop prompt 先刷新
// 项目内 agent-team-board/runtime/skills/ 再执行主流程（提示词引用的运行时路径先就位）。
import { i_refreshRuntimeSkills } from './lib/skills-runtime.mjs';
// REQ-20260911-010：commit-store（提交规范内核）不再被 CLI 直接引用——批量 commit 命令组已回退，
// 索引查询走 gitFlow（REQ-20260911-009）。
import { i_normalizePromptForDisplay } from './lib/task-settings.mjs';
// REQ-20261216-004 依赖库本地调试：清单识别视图与开关动作（与设置页共用同一核心与落盘通道）
import { i_alignWorktreeDepDebug, i_depDebugView, i_setDepDebug } from './lib/dep-debug.mjs';
// REQ-20261125-004 用例登记检查：report 拦截 / --dry-run 只读试运行（判定与批量回执共用）
import { i_checkCaseRegistration } from './lib/case-registration.mjs';
// REQ-20261201-003 规格映射核对：report（含 --dry-run）在登记检查之后核对 README 规格与用例文档的逐项对应
import { i_checkReportSpecMapping } from './lib/report-spec-mapping.mjs';
// REQ-20261125-001 已确认用例保护：report 与批量成功回执拦截已确认用例的修改 / 删除（判定共用）
import { i_checkConfirmedCases } from './lib/case-protection.mjs';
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
import { i_addApiDocsIssue, i_buildApiDraftPrompt, i_finalizeApiDocs, i_finishApiDocsRun, i_getApiDocsRun, i_latestApiDocsRun, i_apiDocsShow, i_apiDocsView, i_startApiDocs } from './lib/api-docs-store.mjs';
import { i_DOCS_FLOW_LABEL, i_buildDocProofreadPrompt, i_buildDocSummaryPrompt, i_buildDocTranslatePrompt, i_customDocsOf, i_docLangsOf, i_evaluateDocsFlow, i_hasGuideOf } from './lib/publish-flow.mjs';

// REQ-20261206-002：bin/atb 包装器注入的启动标记（--via-wrapper）不属业务参数，装配命令行
// 参数前剔除（原始 argv 含标记，供 i_launchModeOf 口径②识别包装器发起）。
const args = i_stripWrapperLaunchFlag(liteProcess.argv.slice(2));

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
  atb worktree-cleanup <ID> [--at-current]     重试已合回条目的工作区清理；--at-current 在包含原合回提交的当前 dev 上重新复验；
                                               --release --reason "<原因>" 解除清理记录（人工专属）：不再复验，
                                               工作区与分支保留、条目可重新认领后继续开发
  atb return-analysis <ID> --reason 短句 [--by 会话]
                                               交回分析：怀疑已确认用例有误时，
                                               条目退回已接受、工作区停放，重新走 AI 分析
  atb loop next [--by 会话]                    worker 领取一项（原子预留 + 项目实施互斥；领取即开新一轮，队列只看条目状态）
  atb loop check                              主调度最小核对（当前项/计数/nextAction，≤2KiB）
  atb loop prompt [--json]                    输出主调度提示词（复制到 Agent 会话开一轮）
  atb loop abort                              终止本轮（停止派发后续项；在途需人工停止）
  atb loop resume --reason "核对结论"         人工核对失败遗留改动后解除项目暂停（幂等）
  atb loop mergeback [--by 会话]             串行合回子代理：逐条合回待合回条目（并发 > 1 时上报延迟合回）
  atb loop fulltest --rerun                   显式复测：ATB 在项目根重新发起全量测试并留真实结果
  atb loop fulltest --result pass|fail --summary "摘要"   合回后全量测试按真实结果留痕归档（申报须与真实结果一致；留痕后 loop 回空闲）
  atb run receipt <RUN-ID> --result reported --report-ref 文件
                                               上报回执（reported 必带 --report-ref：条目 test-report 相对引用）
  atb run receipt <RUN-ID> --result blocked|failed --reason 短句
                                               [--safe-to-continue|--no-safe-to-continue]
  atb run receipt <RUN-ID> --result returned --reason 短句
                                               交回分析：条目退回已接受、
                                               工作区停放待重新分析
                                               阻塞/失败回执（必带 reason；≤2KiB，详细错误落盘后引用）
  atb run release <RUN-ID> [--reason 短句]     释放未认领的预留（认领冲突换单等）
  atb run autocommit <RUN-ID>                  重试到待测试自动提交（幂等，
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
  atb confirm list [--all]                     挂起确认清单（自动提交不完整 / AI 分析问题）
  atb confirm show <ID>                        单条详情（文件状态 / 问题与作答 / 核验结果 / 事件留痕）
  atb refine hold <RUN-ID> --reason 短句 (--question 问题)... [--background 背景]
                                               worker 声明分析挂起（待人工确认分析；只挂起当前条目，队列继续）
  atb list [--type req|bug] [--status <状态>]  列出条目（--json 输出 JSON）
  atb show <ID>                                查看条目详情（--json 输出 JSON）
  atb deps list [--json]                       列出项目依赖清单与各库调试状态（--json 输出 JSON）
  atb deps debug <库名> --on|--off             打开/关闭依赖库本地调试模式（与设置页同一通道）
  atb deps sync <条目ID>                       把项目根调试中的库对齐进该条目工作区（装完依赖后补救入口）
  atb move <BUG-ID> [--req <REQ-ID>|--standalone]
                                               移动 Bug 归属
  atb prune-locks [--dry-run]                  清理失效认领锁（条目不在办/不存在/已过期的锁）
  atb serve [--port N] [--open] [--log FILE]   后台启动看板服务（本机只允许一个实例）；--open 同时打开系统浏览器

  atb refine next [--by 会话]                子 Agent 领取一项（并行 ≤3：不同子代理同时领取不同条目；在途满 3 提示等待回执；领取即开新一轮）
  atb refine done <RUN-ID> --summary <要点>  完成回执（须真实改过条目文档；无红灯用例须 --no-red-tests --reason 具体原因；
                                               核验通过后系统提交本单文档与登记用例，提交完成才记完善成功）
  atb refine fail <RUN-ID> --reason <短句>   失败回执
  atb refine release <RUN-ID> [--reason 短句] 释放未回执的预留
  atb refine check                           主调度最小核对（≤2KiB；在途列表 + nextAction=continue 即补派）
  atb refine abort                           终止本轮分析（停止派发后续项；在途需在对应子代理会话人工停止）

  atb summary start --id <BLD-ID> [--by 会话]  启动一轮 AI 总结（返回 runId + 提示词）
  atb summary file <RUN-ID> --file <文件名> --state <summarizing|summarized>
                                              逐文件进度回执（正在总结 / 已总结待审核）
  atb summary done <RUN-ID> --summary <要点>   完成回执
  atb summary fail <RUN-ID> --reason <短句>    中断回执（不悬挂「正在总结」，可重启续跑）
  atb summary show [RUN-ID]                    进度视图（x/4、当前文件、锁占用）

  atb translate start --id <BLD-ID> [--by 会话] 启动一轮 AI 翻译（默认语言 4/4 已审核才可启动；
                                                返回 runId + 提示词；基准更新时按最新磁盘基准）
  atb translate file <RUN-ID> --file <文件名> --state <translating|translated>
                                              逐文件进度回执（正在翻译 / 已翻译待审核）
  atb translate done <RUN-ID> --summary <要点>  完成回执（待翻译文件均进入已翻译待审核）
  atb translate fail <RUN-ID> --reason <短句>   中断回执（残留「正在翻译」回退，不悬挂）
  atb translate show [RUN-ID]                   进度视图（x/N、当前文件、锁占用；缺省最新 run）

  atb docscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 校对（默认语言文件 pending；返回 runId + 提示词）
  atb docscheck file <RUN-ID> --file <文件名> --state <checking|pass|fail> [--issues <问题清单>]
                                              逐文件结果回执（fail 必带 issues：行号/原文片段与修改建议）
  atb docscheck done <RUN-ID> --summary <要点>  完成回执（核查结果自动上报看板展示）
  atb docscheck fail <RUN-ID> --reason <短句>   中断回执（残留「核查中」回落，不悬挂）
  atb docscheck show [RUN-ID]                   结果视图（pass/fail/pending、问题清单；缺省最新 run）

  atb skillscheck start --id <BLD-ID> [--by 会话] 启动一轮 AI 技能核对（返回 runId + 提示词；默认语言文档全部已审核才可启动）
  atb skillscheck issue <RUN-ID> --file <技能文档路径> --type <过时|缺失> --at <位置> --orig "<原文片段>" --new "<替换文字>" --note "<说明>"
                                                回执一条建议（缺失类建议 --orig 可为空串，但不可省略）
  atb skillscheck done <RUN-ID> --summary <要点>  完成回执（建议自动回显到看板，供人工逐条接受 / 拒绝）
  atb skillscheck fail <RUN-ID> --reason <短句>   中断回执（看板显示原因并提供重试入口）
  atb skillscheck show [RUN-ID]                   结果视图（清单 / 建议 / 决断 / 锁占用；缺省最新 run）

  atb apidocs start --id <BLD-ID> [--by 会话]   生成 API-export.md / API-bin.md 初稿并返回查漏补缺提示词（runId 形如 api-…）
  atb apidocs issue <RUN-ID> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"
                                                回执一条差异（缺失 = 代码里有、初稿没有或写错；多余 = 初稿里有、代码里没有或已变）
  atb apidocs done <RUN-ID> --summary <要点>    收尾回执（差异自动回显看板，供人工逐条接受 / 拒绝）
  atb apidocs fail <RUN-ID> --reason <短句>     中断回执（看板显示原因并提供重试入口）
  atb apidocs show <RUN-ID>                     视图（初稿全文 / 差异 / 决断 / 状态；缺省最新 run）
  atb apidocs draft-prompt --id <BLD-ID> [--run <RUN-ID>]  重新输出查漏补缺提示词（缺省 --run 用该版本最新 run）
  atb apidocs finalize --id <BLD-ID>            定稿：初稿写入项目根并登记为发布文档（差异全部决断后才可用）

  atb commit log <ITEM-ID>                     查该单全部提交（hash+消息；账本与 git 历史合并）
  atb commit which <HASH|消息文本>             从提交反查条目（消息含单号 REQ-/BUG-）`;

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
    // 复制时机：init 建好看板目录后立即刷新 runtime/skills（板根此前不存在，只能先建目录再复制）。
    i_refreshRuntimeSkills(path.resolve(dir, '..'));
    console.log(`✓ 已初始化看板数据目录：${dir}`);
    console.log('  Git 工作流已就绪：当前分支 dev（开发在 dev 分支进行，到待测试自动提交；仅本地操作不 push）');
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

  // REQ-20261215-003 SPEC-06 存量迁移：atb 命令启动即执行（幂等、零迁移时零写盘）——
  // 「开发中 + 已上报 + 合回账本有已提交记录」的存量条目自动置为已合入（历史留痕
  // 「存量迁移：已合入」），与看板服务启动扫描同一入口。失败不阻断本命令（warn 后照常执行）。
  // BUG-20261219-001：登记「合回落账置为已合入后刷新版本稳定性」钩子（幂等）——CLI 合回
  // （上报收口即合回、loop mergeback、run autocommit 重试与确认补交）不经网页状态流转接口，
  // 旧判定在落账这一刻经此钩子补上首次重判；看板服务侧由 server.mjs 入口各自登记。
  i_registerMergeStabilityRefreshOnMerged();
  if (cmd !== 'init' && cmd !== 'migrate') {
    try {
      const bootDataDir = i_dataDirFrom(cwd);
      if (bootDataDir) {
        const mig = i_migrateLegacyMergedItems(bootDataDir);
        if (mig.migrated.length) console.log(`✓ 存量迁移：已合入 ${mig.migrated.join('、')}（开发中 + 已上报 + 合回账本 → 已合入）`);
      }
    } catch (e) {
      console.warn(`存量已合入迁移失败（不阻断本命令）：${e.message}`);
    }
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
    // REQ-20261216-013：--force 强制删除——人工显式声明放弃工作区内容，跳过工作区的
    // 三类内容级核对（未提交改动 / 未合入独有提交 / 目录无效）一次删净；其余守卫照旧。
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set());
    const id = pos[0];
    if (!id) f_die('用法：atb delete <ID> [--force]');
    const force = opts.force === true;
    const r = i_deleteItem(dataDir, id, { by: i_actor(), force, projectRoot: cwd });
    console.log(force
      ? `✓ 已强制删除 ${r.id}「${r.title}」（待接受，条目目录已整体移除，不可恢复）`
      : `✓ 已删除 ${r.id}「${r.title}」（待接受，条目目录已整体移除，不可恢复）`);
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
    if (!id || !to) f_die('用法：atb status <ID> <submitted|accepted|in-progress|done>（merged 由系统自动置入，不接受本命令设置）');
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
    if (changed) {
      f_printStatusLine(st);
      // REQ-20261204-005：待测试直退已接受（开发中 → 已接受，人工退回、交回分析）——流转成功后
      // 对有工作区记录的条目随退回停放（与 atb return-analysis 同一停放通道），无工作区跳过；
      // 停放失败不阻断已完成的退回（工作区目录与改动原样保留，如实提示）。
      const lastEdge = (st.history || [])[(st.history || []).length - 1];
      if (to === 'accepted' && lastEdge && lastEdge.from === 'in-progress') {
        const park = i_parkWorktreeForReturnToAccepted({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id });
        if (!park.skipped) {
          console.log(park.ok
            ? `  工作区已停放：书签 ${park.bookmark}，目录保留待重新分析`
            : `  ⚠ 书签未建立：${park.error || '未知原因'}（工作区目录与改动原样保留，处理 Git 问题后下次停放或收口会再试）`);
        }
      }
    }
    else console.log(`= ${id} 已处于 ${to}，无变化`);
    if (jsonOut) console.log(JSON.stringify(st, null, 2));
    return;
  }

  if (cmd === 'worktree-cleanup') {
    const dataDir = i_requireDataDir(cwd);
    const { pos, opts } = f_parseOpts(rest, new Set(['reason', 'by']));
    const id = pos[0];
    i_resolveItemDir(dataDir, id);
    const release = opts.release === true;
    const atCurrent = opts['at-current'] === true;
    // BUG-20261204-004：--release 解除清理记录（人工专属，Agent 侧由 state-guard 拦截）——
    // 合回复验失败且修复必须重新开发时的人工出口：不再复验，工作区与分支保留，条目可重新认领。
    if (release) {
      const result = i_releaseWorktreeCleanup({
        dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id,
        reason: typeof opts.reason === 'string' ? opts.reason : undefined,
        by: typeof opts.by === 'string' && opts.by.trim() ? opts.by.trim() : i_actor(),
      });
      if (jsonOut) console.log(JSON.stringify(result));
      else {
        console.log('✓ 已解除清理记录：工作区与分支已保留，条目可重新认领后继续开发');
        console.log(`原因：${result.releasedCleanup.reason}（操作者 ${result.releasedCleanup.by}，原合回提交 ${result.releasedCleanup.mergedTip}）`);
      }
      return;
    }
    // BUG-20261218-013 把收口锁改为异步后本调用返回 Promise：必须 await 拿到真实结果对象，
    // 否则恒报成功、退出码恒 0、确认闭环不触发，action 抛错还会以未处理拒绝崩溃（BUG-20261218-018）。
    const result = await i_retryWorktreeCleanup({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id, atCurrent });
    if (result.verifiedCloseout && !result.reason) i_resolveConfirmAfterMerge(dataDir, id, { commits: result.commits });
    if (jsonOut) console.log(JSON.stringify(result));
    else {
      // BUG-20261129-008：在当前 dev 上重新复验时，如实回显本次核验的提交与原合回提交。
      if (result.verifiedTip && result.verifiedTip !== result.mergedTip) {
        console.log(`本次复验的提交：${result.verifiedTip}（原合回提交 ${result.mergedTip}）`);
      }
      if (!result.reason && atCurrent && result.verifiedTip) console.log('✓ 已在当前 dev 上复验通过，工作区和临时分支已清理');
      else console.log(result.reason || '✓ 工作区和临时分支已清理');
      // BUG-20261222-014：带回解析结果补印——冲突文件已在 reason 点名（含后续动作）；
      // 删除未带回与人工受理的冲突文件在此列明（--json 消费方按 keptMainFiles / resolvedConflicts 字段读取）。
      if (Array.isArray(result.keptMainFiles) && result.keptMainFiles.length) {
        console.log(`以下文件的删除未带回、主仓内容保留：${result.keptMainFiles.join('、')}`);
      }
      if (Array.isArray(result.resolvedConflicts) && result.resolvedConflicts.length) {
        for (const row of result.resolvedConflicts) {
          console.log(`已按主仓现状受理冲突文件 ${row.rel}，工作区版本另存备份：${row.backup}（并入后可删除）`);
        }
      }
    }
    if (result.reason) {
      process.exitCode = 1;
      // BUG-20261204-004：清理记录仍在时给人读的输出补一条解除指引（--json 的 reason 保持失败
      // 原因本身不变，指引走 stderr；复验已通过等失败形态没有可解除的记录，不指引）。
      if (result.worktreeState === 'cleanup-pending') {
        const hint = `修复需要重新开发才能进入 dev 时，请人工执行 atb worktree-cleanup ${id} --release --reason "<原因>"（看板条目详情「解除清理记录」）`;
        if (jsonOut) console.error(hint);
        else console.log(hint);
      }
    }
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
    const registration = i_checkCaseRegistration({ dataDir, itemId: pos[0], dryRun: opts['dry-run'] === true, litenviEnabled: i_effectiveLitenviEnabled(i_projectRootOfBoard(dataDir)) });
    if (opts['dry-run']) {
      // SPEC-06 只读试运行：只输出判定结果，不做任何上报动作（不写报告、不改状态、不动认领锁、不提交），
      // 条目处于任何状态都可执行，用于排查已经开发完的存量条目。
      for (const line of registration.lines) console.log(line);
      process.exitCode = registration.kind === 'blocked' ? 1 : 0;
      // REQ-20261201-003 SPEC-06：登记检查没拦下时，试运行同样列出规格映射问题——按工作区当前文档
      // 核对（不提交），原因行与随后正式上报列出的相同；登记检查先不通过时不进入映射核对。
      // BUG-20261227-003：因坏引用块拦下时同样列出映射问题——BUG-20261226-004 的写法前置拦截
      // 不吞掉 REQ-20260916-008 的规格编号、「登记内容不可解析」与豁免形态反馈；映射本就通过或
      // 无编号规格时不叠加输出，「未登记开发新增用例」的拦下维持现状。
      if (registration.kind !== 'blocked' || registration.badRefs) {
        const mapping = await i_checkReportSpecMapping({ dataDir, itemId: pos[0], dryRun: true });
        if (mapping.kind === 'blocked') {
          console.log(`✗ ${mapping.lines.join('\n')}`);
          process.exitCode = 1;
        } else if (registration.kind !== 'blocked') {
          f_printSpecMapping(mapping);
        }
      }
      if (jsonOut) console.log(JSON.stringify({ itemId: pos[0], dryRun: true, kind: registration.kind, lines: registration.lines }, null, 2));
      return;
    }
    if (confirmed.kind === 'blocked') f_die(confirmed.lines.join('\n'));
    if (confirmed.kind === 'unverified') console.log(confirmed.lines[0]);
    else if (confirmed.kind === 'pass') console.log(`✓ ${confirmed.lines[0]}`);
    if (registration.kind === 'blocked') {
      // BUG-20261227-003：坏引用块拦下时并排给出同一份文档的规格映射判定（只读核对，不提交、
      // 不写报告、不改状态、不动认领锁）——REQ-20260916-008 的规格编号、「登记内容不可解析」
      // 与豁免标准形态不因 BUG-20261226-004 的写法前置拦截丢失；映射未拦下或无编号规格时不
      // 叠加，「未登记开发新增用例」的拦下维持现状（先登记问题、不做映射核对）。
      if (registration.badRefs) {
        const mapping = await i_checkReportSpecMapping({ dataDir, itemId: pos[0], dryRun: true });
        if (mapping.kind === 'blocked') f_die([...registration.lines, ...mapping.lines].join('\n'));
      }
      f_die(registration.lines.join('\n'));
    }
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
      // REQ-20261201-011 MD-4：上报收口前查询定时测试是否运行中——运行中不合回、延后待空闲补做
      //（cronRun 为查询事实，判定与标记落在收口编排内）。
      closeout = await i_closeoutManualReport({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: st.id, cronRun: i_cronRunBlock(dataDir) });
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

  // ---------- 批次机制已退役（REQ-20261201-012 SPEC-06-1）：只给迁移提示 ----------

  if (cmd === 'batch') {
    f_die(
      '批次机制已移除：不再创建/暂停/删除批次，领取即开一轮实时 loop。\n' +
      '  请改用：atb loop check（调度核对）· atb loop next（领取一项）· atb loop abort（终止本轮）· atb loop prompt（调度提示词）；\n' +
      '  回执与收尾不变：atb run receipt / release / autocommit。\n' +
      '  存量批次账本原样保留只读，不再作为调度依据。'
    );
  }

  // ---------- AI 开发 loop（REQ-20261201-012） ----------

  if (cmd === 'loop') {
    await f_loopCmd(rest);
    return;
  }

  // ---------- Oncall 咨询看板（REQ-20260907-001） ----------


  // ---------- 开放式讨论逐轮记录（REQ-20260910-018） ----------


  // ---------- 需求完善（REQ-20260907-003） ----------

  if (cmd === 'refine') {
    await f_refineCmd(rest);
    return;
  }

  // ---------- AI 测试功能已下线（REQ-20261210-011）：test 命令组只给迁移提示 ----------

  if (cmd === 'test') {
    f_die(
      'AI 测试功能已下线：atb test 命令组不再使用，待测试条目由人工测试并在看板确认完成。\n' +
      '  存量运行记录（runtime/test/）原样保留只读，不再作为调度依据。'
    );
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

  // ---------- API 接口文档检测与查漏补缺（REQ-20261201-006） ----------

  if (cmd === 'apidocs') {
    await f_apiDocsCmd(rest);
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

  if (cmd === 'deps') {
    f_depsCmd(rest);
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


  if (cmd === 'serve') {
    await f_serveCmd(rest);
    return;
  }

  f_die(`未知命令：${cmd}\n\n${USAGE}`);
}

// ---------- 需求完善（REQ-20260907-003）：refine 子命令 ----------

const REFINE_USAGE = `用法：
  atb refine next [--by 会话]                   子 Agent 领取一项（并行上限按任务设置「AI 分析并发度」，默认 3：
                                               不同子代理可同时领取不同条目；在途已达上限时返回「等待回执」提示，
                                               退出码 0；领取即开新一轮，无需 create）
  atb refine done <RUN-ID> --summary <要点>     完成回执（须真实改过条目文档；无红灯用例须 --no-red-tests --reason 具体原因；
                                               核验通过后系统提交本单文档与登记用例，提交完成才记完善成功）
  atb refine fail <RUN-ID> --reason <短句>      失败回执
  atb refine hold <RUN-ID> --reason <短句> (--question <问题>)... [--background <背景>]
                                               声明分析挂起（待人工确认分析，只挂起当前条目、队列继续）
  atb refine release <RUN-ID> [--reason 短句]   释放未回执的预留
  atb refine check                              主调度最小核对（≤2KiB；在途列表 + nextAction：continue=可补派）
  atb refine abort                              终止本轮分析（停止派发后续项；在途需人工停止）

完善口径：需求只补 README（描述 + 验收标准；涉及 UI 需含界面布局、
交互行为、状态反馈与界面展示——条目目录内可交互 html 演示 ui-demo.html，README 界面展示节链接
./ui-demo.html 并保留文字说明，单文件、内联 CSS/JS、无外网依赖、无构建步骤、浏览器直接打开可交互；
ASCII 线框仅作可选补充）；design/test-cases 留待开发阶段；Bug 补现象/复现步骤/
期望行为/验收说明——涉及 UI 的 Bug 同样须提供界面展示（界面展示节链接 ./ui-demo.html + 条目目录内
可交互 html 演示，建议对照展示缺陷现象与期望修复后状态）。完善面向已接受（accepted）单，条目保持已接受；
开启「完善完成后自动转入计划」（设置 → 批量任务）时，done 回执核验通过后由系统自动把条目
accepted → planned（回显「已自动转入计划」，属预期系统行为，Agent 不得据此暂停；Agent 自身仍不得改条目状态）；
仅子代理模式（提示词单一通用版，任意 Agent 会话可执行，不再按执行 Agent 分叉）`;

// REQ-20261221-005 SPEC-03：命令入口的栈目录启动门禁（门禁函数、必选方法表、语言清单与
// refine next / loop prompt / serve 三处调用点）已删除——架构检查不属业务入口，改由 lint
// 在开发期与收口期承担（atb-local/stack-api-manifest-consistency，经 npm run lint 检查
// arch/ 清单与栈目录的一致性），坏目录进不了 dev。

async function f_refineCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub || sub === '--help' || sub === 'help') { console.log(REFINE_USAGE); return; }
  const dataDir = i_requireDataDir(cwd);

  if (sub === 'create') {
    f_die(
      '批次机制已移除：AI 分析是一轮实时 loop，直接领取即开新一轮，无需创建。\n' +
      '  请改用：atb refine next（领取一项）· atb refine check（调度核对）· atb refine abort（终止本轮）；\n' +
      '  回执与释放不变：atb refine done / fail / hold / release。'
    );
  }

  if (sub === 'next') {
    const { opts } = f_parseOpts(subRest, new Set(['by']));
    // 复制时机：领取回执的技能路径说明引用 runtime/skills，先刷新再领取。
    i_refreshRuntimeSkills(i_projectRootOfBoard(dataDir));
    const r = i_nextRefineItemLoop(dataDir, { owner: opts.by || undefined });
    if (r.stop) {
      // REQ-20260922-004：满槽 busy 是预期调度态（等待回执），exit 0 明确提示而非报错中断
      if (r.stop === 'busy') {
        if (jsonOut) { console.log(JSON.stringify(r)); return; }
        console.log(`= 未派发：在途已达并行上限（${i_refineParallelLimit(dataDir)}），等待任一子代理回执并核对后补派`);
        if (r.notice) console.log(`  ${r.notice}`);
        console.log(`  计数：${JSON.stringify(r.counts)}`);
        return;
      }
      // REQ-20261129-001：只剩等人工确认分析的条目——队列没有暂停，确认后该条目优先续跑；
      // 提示先逐项指名，再给出与 check 逐字一致的同一句
      const explain = r.stop === 'confirm'
        ? `待人工确认分析：${(r.waiting || []).join('、')}（队列未暂停，确认后优先续跑）`
        : {
          finished: '本轮完善队列已处理完毕（实时队列已取空）',
          aborted: '任务已终止：不再派发后续项',
        }[r.stop] || r.stop;
      f_die(`未派发：${explain}${r.notice && r.stop !== 'aborted' ? `\n  ${r.notice}` : ''}\n  计数：${JSON.stringify(r.counts)}`);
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
    // 涉及 UI 的 Bug 同样须界面展示（演示建议对照缺陷现象与期望修复后状态）。
    // BUG-20261212-008：REQ-20261211-010 后 v1 / v2 项目都带技能路径说明，原来的三元分支让所有项目
    // 都走通用版，把按条目类型的文档范围与界面演示要求盖掉了——现在两样都给：文档范围按条目类型必给
    // （v2 的需求口径与 i_applyLitenviPrompt 的提示词改写一致），仅 v2 前置 litenvi 通用要求
    // （v1 不引入 litenvi 依赖，不能照搬那句）；技能路径说明照旧在上方单独打印。
    const litenviOn = i_effectiveLitenviEnabled(i_projectRootOfBoard(dataDir));
    const docScope = r.type === 'requirement'
      ? (litenviOn
        ? '需求补 README 与测试用例（背景、痛点、规格，含可验证验收条件；涉及 UI 需含界面布局、交互行为、状态反馈与界面展示——创建可交互 ui-demo.html 并在界面展示节链接 ./ui-demo.html）'
        : '需求只补 README（描述 + 验收标准；涉及 UI 需含界面布局、交互行为、状态反馈与界面展示——创建可交互 ui-demo.html 并在界面展示节链接 ./ui-demo.html）')
      // BUG-20261215-003：指引行写明「不涉及界面改动」保护写法，被启发式误判的条目按提示即可自助放行
      : 'Bug 补现象/复现步骤/期望行为/验收说明（涉及 UI 的 Bug 同样须界面展示——创建可交互 ui-demo.html 并在界面展示节链接 ./ui-demo.html；如条目实际不涉及界面改动，可在界面展示节写明「不涉及界面改动」放行）';
    const target = litenviOn
      ? `补全文档、引入对应 litenvi 依赖并编写可执行的 Blackbox 测试用例——${docScope}`
      : docScope;
    const carry = r.continuation && r.continuation.questions.some((q) => (q.answer || '').trim())
      ? '。本次是续跑：上面已带出人工作答，按作答继续，已答的问题不要再问，只对确实没答过的问题重新挂起'
      : '';
    // REQ-20261201-001 SPEC-01：领取指引带上映射要求——README 列带编号规格清单、用例文档逐项映射，
    // refine done 按提交版本核对（批次提示词里有完整口径）；REQ-20260916-008：每项规格条目还要有
    // 自己的用例说明块，确无必要的写豁免行
    const specMapping = '。规格与用例映射：README 的「规格」节列带唯一编号的规格清单，test-cases.md（既有 testcase.md 时沿用）按同一编号与完整规格文字逐项列出用例，每项至少一个 code-ref-js 用例引用，且该规格条目内写「##### SC-数字」用例说明块（确无必要的写一行「豁免专用用例：理由」豁免）——refine done 会按本次提交的版本核对，不一致退回';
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
    const r = i_abortRefineLoop(dataDir);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log('✓ 已终止本轮 AI 分析 loop：停止派发后续项。');
    console.log(`  ${r.notice}`);
    return;
  }

  if (sub === 'check') {
    const r = i_checkRefineLoop(dataDir);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    // REQ-20260922-004：在途运行列表（并行上限随任务设置「AI 分析并发度」生效值，缺省 3）
    const actives = (r.currents && r.currents.length ? r.currents : []);
    console.log(`AI 分析 loop [${r.status}]  nextAction: ${r.nextAction}`);
    console.log(`  在途执行：${actives.length}/${i_refineParallelLimit(dataDir)}`);
    for (const a of actives) {
      console.log(`  - ${a.itemId}（${a.runId}，owner ${a.owner}，${a.phase}）`);
    }
    console.log(`  计数：总计 ${r.counts.total} · 完成 ${r.counts.done} · 失败 ${r.counts.failed} · 待处理 ${r.counts.remaining}`);
    if (r.notice) console.log(`  ${r.notice}`);
    return;
  }

  if (sub === 'summary' || sub === 'pause' || sub === 'records') {
    f_die(
      `批次机制已移除：refine ${sub} 不再使用。\n` +
      '  请改用：atb refine check（调度核对与计数）· atb refine next（领取）· atb refine abort（终止本轮）；\n' +
      '  执行记录请在 Status Board 任务页「AI 分析 loop」分区查看。'
    );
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

口径：文档编写两阶段的阶段一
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
    // REQ-20260922-003：自定义文档并入总结账本与提示词清单（与服务端 start 同口径）；
    // REQ-20261201-008：带教程计划（v.guide）GUIDE.md 并入清单与教程写法约束
    const run = i_createSummaryRun(dataDir, { verId: v.id, owner: opts.by || 'summary', langs: i_docLangsOf(v), customDocs: i_customDocsOf(v), guide: i_hasGuideOf(v) });
    const prompt = i_buildDocSummaryPrompt({
      projectRoot,
      planId: v.id,
      items: v.items,
      runId: run.runId,
      langs: i_docLangsOf(v),
      customDocs: i_customDocsOf(v),
      atbPath: 'node scripts/atb.mjs',
      version: v.version || null,
      guide: i_hasGuideOf(v),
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

口径：文档编写两阶段的阶段二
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
    // BUG-20260922-002：自定义文档其余语言份进入 AI 翻译（账本 + 提示词，与标准 4 类同口径）；
    // REQ-20261201-008：带教程计划 GUIDE 其余语言份同口径进入
    const customDocs = i_customDocsOf(v);
    const run = i_createTranslateRun(dataDir, { verId: v.id, owner: opts.by || 'translate', langs, customDocs, guide: i_hasGuideOf(v) });
    const prompt = i_buildDocTranslatePrompt({
      projectRoot,
      planId: v.id,
      runId: run.runId,
      langs,
      customDocs,
      atbPath: 'node scripts/atb.mjs',
      version: v.version || null,
      guide: i_hasGuideOf(v),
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

口径：文档编写自动核对之一——默认语言（语言集首语言）发布文档的错别字与语言习惯行文规范核查；校对只读不改文档，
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
    // REQ-20261201-008：带教程计划 GUIDE.md 并入校对账本与提示词清单
    const run = i_createCheckRun(dataDir, { verId: v.id, owner: opts.by || 'docscheck', langs: i_docLangsOf(v), customDocs: i_customDocsOf(v), guide: i_hasGuideOf(v) });
    const prompt = i_buildDocProofreadPrompt({
      projectRoot,
      planId: v.id,
      runId: run.runId,
      langs: i_docLangsOf(v),
      customDocs: i_customDocsOf(v),
      atbPath: 'node scripts/atb.mjs',
      version: v.version || null,
      guide: i_hasGuideOf(v),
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

口径：文档与翻译的独立一轮——以人工已审核的默认语言发布文档为口径，只读
核对项目根 skills/ 下含 SKILL.md 的技能目录与 skills/references/ 共用文档里的全部 .md；只读核对：不修改、不保存、不提交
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

// ---------- API 接口文档检测与查漏补缺（REQ-20261201-006）：apidocs 子命令 ----------

const API_DOCS_USAGE = `用法：
  atb apidocs start --id <BLD-ID> [--by 会话]   生成 API-export.md / API-bin.md 初稿并返回查漏补缺提示词（runId 形如 api-…）
  atb apidocs issue <RUN-ID> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"
                                                回执一条差异（缺失 = 代码里有、初稿没有或写错；多余 = 初稿里有、代码里没有或已变）
  atb apidocs done <RUN-ID> --summary <要点>    收尾回执（差异自动回显看板，供人工逐条接受 / 拒绝）
  atb apidocs fail <RUN-ID> --reason <短句>     中断回执（看板显示原因并提供重试入口）
  atb apidocs show <RUN-ID>                     视图（初稿全文 / 差异 / 决断 / 状态；缺省最新 run）
  atb apidocs draft-prompt --id <BLD-ID> [--run <RUN-ID>]  重新输出查漏补缺提示词（缺省 --run 用该版本最新 run）
  atb apidocs finalize --id <BLD-ID>            定稿：初稿写入项目根并登记为发布文档（差异全部决断后才可用）
（检测：项目根 package.json + scripts/tests/{export,bin} 目录存在性；初稿写在版本运行目录 api-docs/ 下，
 不进发布文档清单；独立锁 apidocs.lock，与总结/翻译/校对/技能核对/分析/开发互不占用）`;

async function f_apiDocsCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub) f_die(API_DOCS_USAGE);
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'start') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'by']));
    if (!opts.id) f_die('用法：atb apidocs start --id <BLD-ID> [--by 会话]');
    const v = i_readVersion(dataDir, opts.id);
    const started = await i_startApiDocs(projectRoot, dataDir, { v, owner: opts.by || 'apidocs', atbPath: 'node scripts/atb.mjs' });
    const payload = { runId: started.run.runId, verId: v.id, owner: started.run.owner, phase: started.run.phase, prompt: started.prompt };
    if (jsonOut) { console.log(JSON.stringify(payload)); return; }
    console.log(`✓ 已生成初稿并启动 API 文档查漏补缺：${started.run.runId}（版本 ${v.id}，独立锁 apidocs.lock）`);
    console.log('  逐条回执：atb apidocs issue <RUN-ID> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"');
    console.log('  提示词（复制后在当前项目的 Agent 会话发送）：');
    console.log('  -----');
    for (const line of started.prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  if (sub === 'issue') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['file', 'type', 'symbol', 'new', 'note']));
    const runId = pos[0];
    if (!runId || !opts.file) f_die('用法：atb apidocs issue <RUN-ID> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"');
    const run = i_addApiDocsIssue(dataDir, runId, { file: opts.file, type: opts.type, symbol: opts.symbol, new: opts.new, note: opts.note });
    if (jsonOut) { console.log(JSON.stringify(i_apiDocsView(run))); return; }
    console.log(`✓ 已回执差异：${opts.file}（${opts.type} · ${opts.symbol}）→ ${run.runId}`);
    return;
  }

  if (sub === 'done' || sub === 'fail') {
    const { pos, opts } = f_parseOpts(subRest, new Set(['summary', 'reason']));
    const runId = pos[0];
    if (!runId) f_die(sub === 'done' ? '用法：atb apidocs done <RUN-ID> --summary "<一两句要点>"' : '用法：atb apidocs fail <RUN-ID> --reason "<短句原因>"');
    const run = sub === 'done'
      ? i_finishApiDocsRun(dataDir, runId, { result: 'done', summary: opts.summary || '' })
      : i_finishApiDocsRun(dataDir, runId, { result: 'failed', reason: opts.reason || '' });
    if (jsonOut) { console.log(JSON.stringify(i_apiDocsView(run))); return; }
    console.log(sub === 'done'
      ? `✓ API 文档查漏补缺完成（${run.runId}）：共回执 ${run.issues.length} 条差异，已自动回显到看板「文档与翻译」页，请逐条接受或拒绝`
      : `✓ API 文档查漏补缺中断（${run.runId}）：${run.reason}；看板提供「重试 AI 查漏补缺」入口`);
    return;
  }

  if (sub === 'show') {
    const { pos } = f_parseOpts(subRest, new Set());
    const run = pos[0] ? i_getApiDocsRun(dataDir, pos[0]) : i_latestApiDocsRun(dataDir);
    if (!run) {
      if (jsonOut) { console.log(JSON.stringify({ run: null })); return; }
      console.log('（暂无 API 文档查漏补缺执行：看板「文档与翻译」页点「AI 查漏补缺」，或 atb apidocs start --id <BLD-ID>）');
      return;
    }
    const view = i_apiDocsShow(dataDir, run);
    if (jsonOut) { console.log(JSON.stringify(view)); return; }
    const PHASE_LABEL = { running: '进行中', done: '已完成', failed: '中断' };
    console.log(`API 文档查漏补缺 ${run.runId}（版本 ${run.verId}，owner ${run.owner}）：${PHASE_LABEL[run.phase] || run.phase}`);
    for (const d of view.files) console.log(`  · ${d.file}（${d.kind}）：${d.state}`);
    for (const x of view.issues) console.log(`  ${x.type} · ${x.file} · ${x.symbol} · ${x.decision || '待处理'}${x.note ? ` · ${x.note}` : ''}`);
    if (view.reason) console.log(`  原因：${view.reason}`);
    if (view.summary) console.log(`  要点：${view.summary}`);
    console.log('  锁：apidocs（独立锁，与 AI 总结 / AI 翻译 / AI 校对 / AI 技能核对 / AI 分析 / AI 开发互不占用）');
    return;
  }

  if (sub === 'draft-prompt') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'run']));
    if (!opts.id) f_die('用法：atb apidocs draft-prompt --id <BLD-ID> [--run <RUN-ID>]');
    const latest = i_latestApiDocsRun(dataDir, opts.id);
    const runId = opts.run || (latest ? latest.runId : null);
    if (!runId) f_die('（暂无 API 文档查漏补缺执行：先 atb apidocs start --id <BLD-ID>）');
    const prompt = i_buildApiDraftPrompt(projectRoot, dataDir, { verId: opts.id, runId });
    if (jsonOut) { console.log(JSON.stringify({ runId, prompt })); return; }
    console.log(prompt);
    return;
  }

  if (sub === 'finalize') {
    const { opts } = f_parseOpts(subRest, new Set(['id', 'by']));
    if (!opts.id) f_die('用法：atb apidocs finalize --id <BLD-ID> [--by 会话]');
    const v = i_finalizeApiDocs(projectRoot, dataDir, { v: i_readVersion(dataDir, opts.id), by: opts.by || 'apidocs' });
    if (jsonOut) { console.log(JSON.stringify({ ok: true, customDocs: i_customDocsOf(v) })); return; }
    console.log(`✓ 接口文档已定稿并加入发布文档：${i_customDocsOf(v).filter((k) => k.startsWith('API-')).join('、')}（语言变体随既有翻译与审核流程）`);
    return;
  }

  f_die(API_DOCS_USAGE);
}

// ---------- 提交索引查询（REQ-20260911-009）：commit 子命令 ----------
// REQ-20260911-010：人工触发的批量 commit 命令组（create/next/done/fail/release/check/
// summary/records/pause/abort，原 REQ-20260910-013）已整体回退下线——本地提交唯一路径为
// REQ-20260911-009「开发完成到待测试自动提交」（atb run autocommit 可重试）。旧命令一律
// 明确报错，不产生任何 git 操作、不落任何账本；本命令组仅保留条目 ↔ commit 双向索引查询。

const COMMIT_USAGE = `用法：
  atb commit log <ITEM-ID>                     查该单全部提交（hash+消息；账本与 git 历史合并）
  atb commit which <HASH|消息文本>             从提交反查条目（消息含单号 REQ-/BUG-）

口径：只读查询，不执行任何 git 写操作。人工触发的批量 commit 已回退下线；本地提交唯一路径为开发完成到待测试的自动提交（失败可 atb run autocommit <RUN-ID> 重试）。`;

// 已回退的批量 commit 旧子命令：统一明确提示，不留半可用状态
const ROLLED_BACK_COMMIT_SUBS = new Set(['create', 'next', 'done', 'fail', 'release', 'check', 'summary', 'records', 'pause', 'abort', 'status', 'runs']);

function f_commitRolledBackDie(sub) {
  f_die(`批量 commit 已回退：atb commit ${sub} 属人工触发的批量提交流程，已整体下线。\n`
    + '本地 git 提交唯一路径：开发完成到待测试由系统自动提交（失败可 atb run autocommit <RUN-ID> 重试）。\n'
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

// ---------- 依赖库本地调试（REQ-20261216-004）：deps 子命令 ----------
// Agent 与人工共用的查询与开关通道：list 输出当前项目依赖清单与各库调试状态；debug 打开 /
// 关闭某库的本地调试模式，与设置页「依赖库调试」开关同一落盘、同一机制命令（npm install
// --no-save / npm install / swift package edit / end-edit）；sync 把项目根调试中的库对齐进
// 条目工作区（BUG-20261222-016：工作区自己的 node_modules 会遮蔽存放根共享链接，认领时刻
// 已自动补一次，装完依赖后的补救靠本命令）。识别与机制细节在 lib/dep-debug.mjs。

const DEPS_USAGE = `用法：
  atb deps list [--json]            列出当前项目依赖清单与各库调试状态（--json 输出与
                                    GET /api/dep-debug/list 同构的 JSON）
  atb deps debug <库名> --on|--off  打开 / 关闭该库的本地调试模式（与设置页同一通道；
                                    成功回显执行结果，失败输出人话原因并以非 0 退出码结束）
  atb deps sync <条目ID>            把「项目根处于调试中 ∩ 工作区清单声明」的库经统一应用通道
                                    对齐进该条目工作区（主仓根执行；在条目工作区内安装或重装
                                    依赖后调用；失败点名库并附手动指引，非 0 退出）`;

const f_depStackLabel = (stack) => (stack === 'node' ? 'Node' : 'SwiftPM');

function f_depsCmd(rest) {
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);
  const { pos, opts } = f_parseOpts(rest, new Set());
  const sub = pos.shift();

  // 清单查询：文本形态逐库一行（库名、栈、开发目录、调试开/关）；--json 为机器合同
  if (sub === 'list') {
    const view = i_depDebugView(projectRoot, dataDir);
    if (jsonOut) {
      console.log(JSON.stringify(view, null, 2));
      return;
    }
    if (view.xcodeOnly) console.log('xcode 项目暂不支持依赖库本地调试（仅检出 .xcodeproj / .xcworkspace 工程）');
    else if (!view.stacks.length) console.log('未识别到 js/ts/swift 技术栈：项目根没有 package.json 或 Package.swift');
    if (!view.deps.length) {
      if (view.stacks.length) console.log('依赖清单为空');
    } else {
      for (const d of view.deps) {
        console.log(`${d.name}  ${f_depStackLabel(d.stack)}  ${d.devDir ? `开发目录 ${d.devDir}` : '未识别到开发目录'}  调试${d.debug ? '开' : '关'}`);
      }
    }
    return;
  }

  // 开关动作：与设置页同一通道（同一落盘、同一机制命令）；失败经 f_die 以非 0 退出码结束
  if (sub === 'debug') {
    const name = pos[0];
    const on = opts.on && !opts.off ? true : opts.off && !opts.on ? false : null;
    if (!name || on === null) f_die(DEPS_USAGE);
    const dep = i_setDepDebug(projectRoot, dataDir, name, on);
    // 机制名按实际执行如实标注（BUG-20261217-027）：磁盘已是要的状态（如关闭一个本来就没有
    // 本地链接的库）时零命令直接成功，不虚报执行了 npm install / swift package end-edit
    const mechanism = dep.stack === 'node' ? (on ? 'npm install --no-save' : 'npm install') : (on ? 'swift package edit' : 'swift package end-edit');
    const detail = dep.applied === false ? `${f_depStackLabel(dep.stack)} · 磁盘已是要的状态，无需执行命令` : `${f_depStackLabel(dep.stack)} · ${mechanism}`;
    console.log(`✓ 已${on ? '开启' : '关闭'} ${dep.name} 的调试模式（${detail}）`);
    return;
  }

  // 工作区对齐（BUG-20261222-016）：在主仓根执行，把项目根调试中的库装进条目工作区——
  // Agent 在工作区内安装或重装依赖（npm install / npm ci）后的补救入口。对齐动作、回读
  // 校验与失败点名都在 i_alignWorktreeDepDebug（与项目根同一机制通道）；失败经 f_die 非 0 退出。
  if (sub === 'sync') {
    const id = pos[0];
    if (!id) f_die(DEPS_USAGE);
    const wt = i_readWorktree(dataDir, id);
    if (!wt?.path) f_die(`${id} 没有独立的条目工作区（未认领过或非 git 项目），无需对齐`);
    if (!fs.existsSync(wt.path)) f_die(`条目工作区目录不存在：${wt.path}（已停放或已清理时无需对齐；复工认领后目录会重建）`);
    const r = i_alignWorktreeDepDebug({ projectRoot, worktreePath: wt.path, dataDir });
    if (r.action === 'align') console.log(`✓ 已把 ${r.on.join('、')} 的本地调试链接对齐进工作区 ${wt.path}`);
    else if (r.reason === 'no-node-modules') console.log('无需对齐：工作区还没有自己的 node_modules（依赖解析沿存放根共享链接已能看到调试链接）');
    else console.log(`无需对齐：${r.detail}`);
    return;
  }

  f_die(`未知子命令：deps ${sub || ''}\n\n${DEPS_USAGE}`);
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
      // REQ-20261220-004：受保护路径挂起详情（SPEC-02）——受保护文件与差异摘要（+新增 −删除）、
      // 普通改动一并呈现；人工按 Status Board 的「确认合回 / 退回修改」处置。
      if (d.protectedBlock) {
        const pb = d.protectedBlock;
        // BUG-20261224-001 / REQ-20261224-004：listPath 为空 = 内置人工确认（项目没有清单）——
        // 按命中的内置来源如实标注（ESLint 配置 / package.json，可同时命中），不虚构清单路径。
        // 历史记录无 builtins 字段时按旧口径回退为 ESLint 配置（当时唯一的内置来源）。
        const builtins = Array.isArray(pb.builtins) && pb.builtins.length
          ? pb.builtins
          : (pb.listPath ? [] : ['eslint']);
        const hasEslint = builtins.includes('eslint');
        const hasManifest = builtins.includes('manifest');
        const sourceLabel = hasEslint && hasManifest
          ? 'ESLint 配置与 package.json'
          : (hasManifest ? 'package.json' : 'ESLint 配置');
        const policyLabel = hasEslint && hasManifest
          ? '按工作区版配置与清单执行'
          : (hasManifest ? '按工作区版清单执行' : '按工作区版配置执行');
        console.log(pb.listPath
          ? `  受保护改动（清单 ${pb.listPath}${pb.unparsable ? `，无法解析${pb.parseError ? `：${pb.parseError}` : ''}——宁可误拦，整体转确认` : ''}${hasEslint ? '；含 ESLint 配置内置确认' : ''}${hasManifest ? '；含 package.json 内置确认' : ''}）：`
          : `  受保护改动（${sourceLabel}，内置人工确认；确认后合回前验证${policyLabel}）：`);
        for (const f of pb.files || []) {
          console.log(`    - ${f.path}  ${f.kind}${f.adds == null ? '  行数待核对' : `  +${f.adds} −${f.dels}`}`);
        }
        if ((pb.others || []).length) {
          console.log('  普通改动（整体一并确认，不拆分合回）：');
          for (const p of pb.others) console.log(`    - ${p}`);
        }
      }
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

// ---------- AI 开发 loop（REQ-20261201-012）：批次机制退役，loop next/check/prompt/abort + run 子命令 ----------

const BATCH_USAGE = `用法：
  atb loop next [--by 会话]              worker 领取一项（原子预留 + 项目实施互斥；队列只看条目状态）
  atb loop check                       主调度最小核对（≤2KiB）
  atb loop prompt [--json]             输出主调度提示词（复制到 Agent 会话开一轮）
  atb loop abort                       终止本轮（停止派发后续项；在途需人工停止）
  atb loop resume --reason "核对结论"  人工核对失败遗留改动后解除项目暂停（幂等）
  atb loop mergeback [--by 会话]             串行合回子代理：逐条合回待合回条目（并发 > 1 时上报延迟合回）
  atb loop fulltest --rerun                   显式复测：ATB 在项目根重新发起全量测试并留真实结果
  atb loop fulltest --result pass|fail --summary "摘要"   合回后全量测试按真实结果留痕归档（申报须与真实结果一致；留痕后 loop 回空闲）
  atb run receipt <RUN-ID> --result reported --report-ref <文件>  上报回执（--report-ref 必填）
  atb run receipt <RUN-ID> --result blocked|failed --reason <短句>  阻塞/失败回执（--reason 必填）
  atb run receipt <RUN-ID> --result returned --reason <短句>  交回分析回执（条目退回已接受并停放工作区）
  atb run release <RUN-ID> [--reason 短句]  释放未认领的预留
  atb run autocommit <RUN-ID>  重试到待测试自动提交（幂等；仅 reported 运行可重试）`;

// 私有：worker 领取回执的文本输出（loop next；与旧 batch next 同一口径）。
function f_printLoopNextReceipt(r) {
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
}

// AI 开发 loop 命令（REQ-20261201-012）：启动即开一轮（不需要 create），领到队列取空为止。
async function f_loopCmd(rest) {
  const [sub, ...subRest] = rest;
  if (!sub || sub === '--help' || sub === 'help') { console.log(BATCH_USAGE); return; }
  const dataDir = i_requireDataDir(cwd);
  const projectRoot = i_projectRootOfBoard(dataDir);

  if (sub === 'next') {
    const { opts } = f_parseOpts(subRest, new Set(['by']));
    // 复制时机：先刷新 runtime/skills，再执行领取主流程（领取回执引用的技能路径先就位）。
    i_refreshRuntimeSkills(projectRoot);
    // SPEC-03-4：本轮被人工终止后 loop next 一律返回 stop aborted、不再派发；
    // 终止标记只由面板「开始 / 启动新一轮」（POST /api/batch/create）清除后再开新一轮
    const r = i_loopNext(dataDir, { owner: opts.by || undefined });
    if (r.stop) {
      // SPEC-04：取空即停是预期调度态——stop 结果按退出码 0 返回，调度会话据此收尾
      if (jsonOut) { console.log(JSON.stringify(r)); return; }
      const explain = r.stop === 'confirm'
        ? `待人工确认提交：${(r.waiting || []).join('、')}（队列未暂停，确认后从收口环节继续）`
        : {
          aborted: '任务已终止：不再派发后续项',
          finished: '本轮队列已处理完毕（实时队列已取空）',
          busy: '当前不可领取：按下方说明处理（在途执行未收尾 / 并发已满 / 串行合回或全量测试未完成）',
          blocked: '剩余条目暂不可实施（不派空 worker）',
        }[r.stop] || r.stop;
      console.log(`= 未派发：${explain}`);
      if (r.notice && r.stop !== 'aborted') console.log(`  ${r.notice}`);
      console.log(`  计数：${JSON.stringify(r.counts)}`);
      return;
    }
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    f_printLoopNextReceipt(r);
    return;
  }

  if (sub === 'check') {
    // BUG-20261217-001：核对输出走裁剪入口（i_checkLoopCli）——数据永远完整，超限只在命令行
    // 输出层裁剪并注明「另有 N 条」；--json 与文本两种输出取同一份裁剪结果。
    const r = i_checkLoopCli(dataDir);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`AI 开发 loop [${r.status}]  nextAction: ${r.nextAction}`);
    console.log(`  在途执行：${r.currents && r.currents.length ? r.currents.map((c) => `${c.itemId}（${c.runId}，owner ${c.owner}，${c.phase}）`).join('；') : '—'}`);
    console.log(`  计数：总计 ${r.counts.total} · 已上报 ${r.counts.reported} · 受阻 ${r.counts.blocked} · 失败 ${r.counts.failed} · 待处理 ${r.counts.remaining} · 待合回 ${r.counts.pendingMerge} · 合回失败 ${r.counts.mergeFailed}`);
    if (r.mergeQueue && r.mergeQueue.length) {
      console.log('  合回清单：');
      for (const e of r.mergeQueue) console.log(`    · ${e.itemId}（${e.runId}，owner ${e.owner}）${e.state}${e.reason ? `：${e.reason}` : ''}`);
    }
    if (r.mergeQueueNote) console.log(`  合回清单${r.mergeQueueNote}`);
    if (r.notice) console.log(`  ${r.notice}`);
    return;
  }

  if (sub === 'prompt') {
    // 复制时机：提示词引用 runtime/skills 路径，路径必须先就位——生成前先刷新。
    i_refreshRuntimeSkills(projectRoot);
    const prompt = i_normalizePromptForDisplay(i_loopPrompt(dataDir, { projectRoot, modelSource: 'follow' }));
    if (jsonOut) { console.log(JSON.stringify({ prompt })); return; }
    console.log('  调度提示词（复制后在当前项目的 Agent 会话发送；领取即开新一轮，无需创建）：');
    console.log('  -----');
    for (const line of prompt.split('\n')) console.log(`  ${line}`);
    console.log('  -----');
    return;
  }

  // REQ-20261212-001 SPEC-06：合回子代理入口——逐条串行合回待合回条目，一条失败不阻塞后续
  // BUG-20261217-014：合回失败的条目在场而本轮未处理任何条目时，汇总行不再只给
  // 「成功 0 条 · 失败 0 条」或「合回已完成 / 已处理完」——如实列出未合回条目与处理入口。
  if (sub === 'mergeback') {
    const { opts } = f_parseOpts(subRest, new Set(['by']));
    const r = await i_loopMergeback(dataDir, { owner: opts.by || undefined });
    if (r.stop) {
      if (jsonOut) { console.log(JSON.stringify(r)); return; }
      const unmergedHead = Array.isArray(r.unmerged) && r.unmerged.length
        ? `${r.unmerged.length} 条合回失败未处理，待人工处理`
        : null;
      console.log(`= 未开始合回：${unmergedHead || (r.stop === 'fulltest' ? '合回已完成，待全量测试' : '等待在途清零且无活跃分析')}`);
      console.log(`  ${r.notice}`);
      return;
    }
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    const failedNow = r.results.filter((e) => e.state === 'failed');
    if (r.results.length) {
      console.log(`✓ 串行合回已处理完：成功 ${r.merged} 条 · 失败 ${r.failed} 条`);
      for (const e of r.results) {
        console.log(`  · ${e.itemId}（${e.runId}）${e.state === 'merged' ? '已合回' : `合回失败：${e.reason}`}`);
        // BUG-20261226-004：失败条目下缩进打印完整原因（含异常堆栈），能看出是哪一步出错
        if (e.state === 'failed' && e.errorFull) console.log(e.errorFull.split('\n').map((line) => `      ${line}`).join('\n'));
      }
    }
    if (Array.isArray(r.unmerged) && r.unmerged.length) {
      const processedBefore = failedNow.map((e) => `${e.itemId}（${e.runId}）`);
      const leftover = r.unmerged.filter((e) => !processedBefore.includes(`${e.itemId}（${e.runId}）`));
      if (leftover.length) {
        console.log(`⚠ ${leftover.length} 条合回失败未处理（${r.results.length ? '往轮遗留，' : '本轮未合回任何条目，'}被测 dev 不含这些条目）：`);
        for (const e of leftover) console.log(`  · ${e.itemId}（${e.runId}）${e.reason ? `：${e.reason}` : ''}`);
      }
    }
    if (failedNow.length || (Array.isArray(r.unmerged) && r.unmerged.length)) {
      console.log('  处理入口：atb run autocommit <RUN-ID> 逐条重试合回，或到任务页「待人工确认」确认并继续');
    }
    console.log(`  ${r.notice}`);
    return;
  }

  // REQ-20261212-001 SPEC-07 + BUG-20261212-010：合回后全量测试留痕（--rerun 显式复测）
  if (sub === 'fulltest') {
    const { opts } = f_parseOpts(subRest, new Set(['result', 'summary', 'by']));
    const r = await i_loopFulltest(dataDir, { result: opts.result || null, summary: opts.summary || '', by: opts.by || undefined, rerun: opts.rerun === true });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    if (r.rerun) {
      console.log(`✓ 已由 ATB 重新发起全量测试，真实结果：${r.fulltest ? r.fulltest.status : '未知'}`);
    } else {
      console.log(`✓ 全量测试结果已留痕（${r.result}）：${r.summary}`);
    }
    console.log(`  ${r.notice}`);
    return;
  }

  if (sub === 'abort') {
    const r = i_loopAbort(dataDir);
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log('✓ 已终止本轮 AI 开发 loop：停止派发后续项。');
    console.log(`  ${r.notice}`);
    return;
  }

  // BUG-20261216-004：人工核对失败遗留改动后解除项目暂停占用（幂等，无暂停时同样成功）
  if (sub === 'resume') {
    const { opts } = f_parseOpts(subRest, new Set(['reason']));
    const r = i_loopResume(dataDir, { reason: opts.reason || '' });
    if (jsonOut) { console.log(JSON.stringify(r)); return; }
    console.log(`✓ ${r.notice}`);
    return;
  }

  f_die(`未知子命令：loop ${sub}\n\n${BATCH_USAGE}`);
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
    const r = await i_retryAutoCommit(dataDir, runId);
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
// REQ-20261222-006 单实例互斥：本机同一时刻只允许一个看板服务实例——启动前先查实例登记
// （~/.agent-team-board/server.json，ATB_SERVER_REGISTRY 可覆盖；判定与报错文案与 server.mjs
// 共用 lib/server-instance.mjs）：异端口已有实例或僵死进程（登记进程号存在但不响应健康检查）
// 报错退出、不起第二个；端口相同（已运行则复用 / 版本过旧自动重启，行为不变）与残留登记
// （进程号已不存在，由新实例覆盖登记）放行。并发启动的原子性由守护进程的登记认领闸兜底。
// 探活经 lite-http 门面（默认原样转发 node:http，生产行为不变）；测试可 mock() 换入内存实现
// 注入错误响应（如 500 模拟心跳接口不可达）——同进程同实例，无需改 f_serveCmd 逻辑。
const http = await import('litenvi-node/lite-http.mjs');

// BUG-20261127-002：探活结局三态区分（原实现把超时/失败/拒绝折叠成 { ok:false }，
// 导致「已有看板但没应答」被当成「端口空闲」而盲目冷启动）：
//   · kind 'ok'         —— 200 健康响应；
//   · kind 'responded'  —— 端口上有服务应答但非 200（健康检查未通过，端口已被监听）；
//   · kind 'unconfirmed'—— 请求超时（可能有慢服务在监听，无法确认可用）；
//   · kind 'refused'    —— 连接错误（大概率端口空闲，可安全冷启动）。
function f_probeHealth(port) {
  return new Promise((resolve) => {
    const req = http.default.request(
      { hostname: '127.0.0.1', port, path: '/api/health', method: 'GET', timeout: 1500 },
      (res) => {
        let data = '';
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve({ ok: res.statusCode === 200, kind: res.statusCode === 200 ? 'ok' : 'responded', status: res.statusCode, body: data }));
      }
    );
    req.on('error', () => resolve({ ok: false, kind: 'refused' }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, kind: 'unconfirmed' }); });
    req.end();
  });
}

// BUG-20261127-002：探活失败但非「连接拒绝」时，短暂复探确认——给慢看板恢复的机会，
// 也让「端口已有监听但健康持续失败」的最终报错建立在多次确认之上（而非一次偶发失败）。
async function f_confirmProbe(port, tries = 10, gapMs = 250) {
  let health = { ok: false, kind: 'unconfirmed' };
  for (let i = 0; i < tries; i++) {
    await f_sleepMs(gapMs);
    health = await f_probeHealth(port);
    if (health.ok || health.kind === 'refused') return health; // 复用成功或确认端口空闲，提前结束
  }
  return health;
}

// 等待统一走 lite-timer 的 setTimeout（REQ-20261211-001）：未 mock 原样转发原生定时器，线上不变；
// 测试虚拟时钟下可被逐轮推进驱动（启动轮询与探活复探两处等待同用本函数）。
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
    console.log('用法：atb serve [--port N] [--open] [--log FILE]\n后台启动看板服务（已运行则复用；版本过旧时自动重启；本机同一时刻只允许一个实例，发现另一端口的实例直接报错）；--open 同时用系统浏览器打开当前项目看板。');
    return;
  }
  // REQ-20261206-002：模式在 serve 进程内判定（源码启动=beta、命令启动=default，口径见
  // lib/launch-mode.mjs；argv 传原始参数供口径②识别 bin/atb 包装器标记）；缺省端口按模式
  // 区分（beta 7777 / default 8888），显式 --port 与 ATB_PORT 仍优先于缺省值（既有优先级不变）。
  const mode = i_launchModeOf(fileURLToPath(import.meta.url), process.env, liteProcess.argv.slice(2));
  const port = Number(opts.port || process.env.ATB_PORT || i_modeDefaultPort(mode));
  const dataDir = i_dataDirFrom(cwd);
  const projectRoot = dataDir ? i_projectRootOfBoard(dataDir) : path.resolve(cwd);
  // 复制时机：serve 先刷新 runtime/skills（看板生成的提示词引用项目内运行时技能路径），再探活启动。
  if (dataDir) i_refreshRuntimeSkills(projectRoot);
  const scriptsDir = path.dirname(fileURLToPath(import.meta.url));

  // REQ-20261222-006：单实例闸门——本机同一时刻只允许一个看板服务实例。登记指向的已有实例
  // 与本次端口不同（或登记进程存活但不响应健康检查的僵死进程）时直接报错退出，不另起第二个；
  // 端口相同与残留登记（进程已死）放行，走下方既有探活流程（已运行则复用 / 版本过旧自动重启）。
  // 并发窗口的最终裁决由守护进程在登记认领闸内重做（lib/server-instance.mjs）。
  const instanceGate = await i_assertSingleInstance({ port });
  if (!instanceGate.ok) {
    console.error(i_instanceGateMessage(instanceGate));
    liteProcess.exit(1);
  }

  // 探活：已运行 → 校验版本（过旧自动重启，否则复用）
  let health = await f_probeHealth(port);
  if (!health.ok && health.kind !== 'refused') {
    // BUG-20261127-002：探活失败 ≠ 端口空闲——端口上可能有慢看板/健康暂未通过的服务，
    // 先短暂复探确认，避免把「已有看板」误判为「没人听」而盲目冷启动。
    health = await f_confirmProbe(port);
  }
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
      // REQ-20261221-002：复用时打印的是运行实例健康载荷里的 version（正在运行的看板版本，
      // 不是本次命令所在构建的版本）；旧实例未下发 version 按「未知」占位，复用不受影响。
      console.log(`  版本：${info && info.version ? String(info.version) : '未知'}`);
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
    if (health.kind !== 'refused') {
      // BUG-20261127-002：多次复探后仍无法确认可用，但端口确定已有监听——明确报告真实处境，
      // 不再盲目另起注定绑不上端口的守护进程（原实现只给通用「服务启动失败」，且日志里留下端口占用报错）。
      console.error(`✗ 端口 ${port} 已有监听，但健康检查未通过（${health.status ? `HTTP ${health.status}` : '响应超时'}），无法确认已有看板是否可用。`);
      console.error(`  未另起新实例。请检查端口 ${port} 上的服务，或查看其日志确认状态：${logFile}`);
      liteProcess.exit(1);
    }
    // 守护进程 spawn 经 lite-child_process 门面（默认真实 spawn，生产行为不变）；测试可 mock()
    // 换入内存实现——不再起真实进程，spawn 参数入账供断言（与 serve 探活的 lite-http 同机制）。
    const child = liteChildProcess.spawn(process.execPath, [serverPath], {
      cwd: projectRoot,
      // REQ-20261206-002：模式结论经环境传给守护进程（health 的 mode 字段与页面徽标据此呈现），
      // 守护进程不必重复判定；ATB_MODE 值恒为合法集合内的 'beta' | 'default'。
      // REQ-20261126-002：服务日志路径随环境传入（反馈渠道的 Bug 日志采集按此路径读末尾内容）。
      env: { ...process.env, ATB_PORT: String(port), ATB_SERVICE_LOG: logFile, [i_MODE_ENV]: i_isValidMode(mode) ? mode : 'default' },
      detached: true,
      stdio: ['ignore', fs.openSync(logFile, 'a'), fs.openSync(logFile, 'a')],
    });
    child.unref();
    // 启动轮询：每 200 毫秒探测一次健康接口，最多 25 次，25 次耗尽即按下方口径报「服务启动失败」
    // （REQ-20261217-008 回退 BUG-20261217-005 留下的真实时间预算——放弃判据恢复为只按 25 次
    // 探测判定；测试侧冻结时钟的装配等待由共享解冻窗口在真实时钟下驱动，与本口径无关）。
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
    // REQ-20261221-002：冷启动出口打印本次启动构建自身的 version（版本过旧自动重启成功后走同
    // 一出口，随本条一并满足）；清单缺失等读不到时按「未知」占位，不因版本行阻断或新增失败。
    console.log(`  版本：${i_executingBuildIdentity().version || '未知'}`);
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