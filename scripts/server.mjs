#!/usr/bin/env node
import { i_buildPublishApi } from './lib/build-publish-api.mjs';
import { i_readManifestLanguage } from './lib/stack-support/lang-router.mjs';
import { i_withBrowserVendorResource } from './lib/browser-timer-resource.mjs';
// Status Board 本地服务 —— 零依赖 Node http，默认端口 8888。
// 单服务多项目：所有数据 API 支持 ?project=<项目根绝对路径>，
// 未传时用默认项目（注册表第一项，首启以启动目录播种）。
// 人工专属状态（accepted / planned / done）通过本服务的 API 由人在网页上操作；
// Agent 侧的 Bash 调用会被 hooks/state-guard.mjs 拦截。
// REQ-20261222-006 单实例互斥：本机同一时刻只允许一个看板服务实例（atb serve 与直接启动本文件
// 同受约束）——启动前查实例登记（~/.agent-team-board/server.json，ATB_SERVER_REGISTRY 可覆盖；
// 判定与报错文案在 lib/server-instance.mjs）：异端口已有实例或僵死进程（登记进程号存在但不响应
// 健康检查）报错退出；端口相同与残留登记（进程号已不存在）放行。listen 成功后写入本实例登记，
// 优雅关停（SIGINT/SIGTERM）时清除；并发启动经登记认领闸（O_EXCL 锁）原子化，最终只有一个实例。

// http 经 lite-http 门面（默认原样转发 node:http，生产行为不变）；测试 mock() 时服务落
// 内存路由——spawn 内存执行本入口后，loopback 探活/请求直接拿到真实路由代码的回包。
import liteServer from 'litenvi-node/lite-server.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import crypto from 'node:crypto';

import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawn, spawnSync } = liteChildProcess;
// 定时器显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生，测试冻结时钟后
// 服务端定时器由测试推进。时间读取保持全局 Date（真实时钟）：健康接口的 startedAt 与磁盘代码
// mtime 同用一条真实时钟线比较版本新旧，落到虚拟时钟会把正常服务误判为版本过旧。
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
// 进程环境面门面：cwd 默认透传真实 process.cwd()（生产行为不变）；lite 世界 liteProcess.mock 后
// 返回虚拟根——本服务经 lite-cmd-node 进程内执行时，默认项目的启动目录播种落在假根世界。
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { fileURLToPath } from 'node:url';
import { i_parkWorktreeForReturnToAccepted, i_readWorktree, i_releaseWorktreeCleanup, i_retryWorktreeCleanupAsync, i_worktreeItemDirOf, i_worktreeView } from './lib/worktree.mjs';
// REQ-20261220-004 受保护路径：设置页只读展示清单位置与当前生效的模式（叶子模块）。
import { i_loadProtectedList, i_protectedListRel } from './lib/protected-paths.mjs';
import { i_AtbError, i_BOARD_SORTS, i_DATA_REL_DIR, i_attachmentMime, i_boardData, i_cancelMerge, i_cancelPublish, i_createItem, i_dataDirFrom, i_deleteItem, i_editItem, i_getItemDetail, i_gitRootFrom, i_initData, i_listItems, i_orderedDocs, i_projectRootOfBoard, i_readDoc, i_readDocMtime, i_readItemAttachment, i_readStatus, i_renameItem, i_resolveItemDir, i_setStatus, i_sortBoardItems } from './lib/core.mjs';
// REQ-20261215-003：已合入独立状态——服务启动 / 看板轮询时的存量迁移（SPEC-06）
import { i_migrateLegacyMergedItems } from './lib/merged-status.mjs';
// REQ-20261126-002 反馈渠道：整单不落回滚时按条目目录反查状态文件（基础层公开接口，与 core 同源）
import { i_statusFileOfItemDir } from './lib/core-base.mjs';
// REQ-20261211-007 需求特性开关：登记清单只读接口（版本计划创建面板提示区数据源）
import { i_readFeatureFlagRegistry } from './lib/feature-flags.mjs';
import { i_candidateItems, i_checkLoop, i_forceCloseoutRun, i_loopAbort, i_loopBrief, i_loopPrompt, i_loopStart, i_listLoopRuns, i_resumeAfterConfirm, i_resumeAfterConfirmCancel } from './lib/batch.mjs';
import { i_commitItemCreation, i_commitItemDeletion, i_ensureDevWorkflow, i_fileDiffText, i_fileDiffTextBetween, i_gitBranchState, i_itemCommitStatusIndexAsync, i_resolveMainBranch } from './lib/git-flow.mjs';
import { i_getRun, i_lastRunForItem, i_listModelPending, i_listRuns as dispatchStore__listRuns, i_loadSettings, i_readLog, i_runDir, i_saveSettings } from './lib/dispatch-store.mjs';
import { i_BuildConflictError, i_TARGET_BRANCH, i_VERSION_STATUS_LABEL, i_addCustomDoc, i_assertUnpublished, i_createVersion, i_deleteVersion, i_isReleased, i_listVersions, i_mutateVersion, i_publishedByBld, i_readVersion, i_recordDocsCommit, i_recordDocsMerge, i_recordDocsReview, i_recordDocsSkillsCommit, i_recordPushSuccess, i_recordSiteScan, i_recoverMerging, i_removeCustomDoc, i_saveDocLangs } from './lib/build-store.mjs';
import { i_assertOnDev, i_commitPublishDocs, i_commitSkillDocs, i_isGitRepo, i_listBranches, i_mergeDocsCommitIntoMain, i_pushMainBranch, i_siteEvidenceReachable, i_siteMainLog } from './lib/build-git.mjs';
// BUG-20261218-013：构建身份（构建根 + git 提交 / 脏标记 + package.json 真实版本）经 /api/health
// 下发，与 CLI 侧同源同口径（调度执行入口的同源校验以 health.build.root 为服务侧对照面）。
import { i_executingBuildIdentity } from './lib/build-consistency.mjs';
// REQ-20261215-004：版本稳定性判定 / 发布检查需求 / 清单对比与变更记录引用（服务端事实源）。
import { i_backfillVersionStability, i_evaluateVersionStability, i_mergedContext, i_mergedScope, i_registerMergeStabilityRefreshOnMerged, i_sweepVersionStability } from './lib/release-stability.mjs';
import { i_changelogSection, i_declareFiles, i_releaseAnchorsOf, i_releaseDiffFileText, i_releaseDiffOfProject, i_releaseDiffOfVersion, i_releaseDiffPreviewDir, i_releaseDiffPreviewDirOfProject, i_releaseDiffPrompt, i_undeclareFiles } from './lib/release-inspect.mjs';
import { i_readConfig, i_releaseTargetOf } from './lib/build-publish-store.mjs';
import { i_DOCS_FLOW_LABEL, i_buildDocProofreadPrompt, i_buildDocSummaryPrompt, i_buildDocTranslatePrompt, i_buildSiteWritingPrompt, i_customDocFilesOf, i_customDocsOf, i_docLangsOf, i_evaluateDocsFlow, i_evaluateDocsState, i_hasGuideOf, i_isPublishDocFile, i_publishDocFiles, i_publishScopeFingerprint, i_publishStepsState, i_readmeDocLinks, i_scanSiteCommitsForPlan, i_versionNumberOf } from './lib/publish-flow.mjs';
// REQ-20260929-004：版本计划内测（TestFlight）与上架（ASC）流程（六步页签 / 发布检测项）。
import { i_assertBetaRebuildable, i_assertPlanVersion, i_betaView, i_completeBeta, i_createBetaAdapter, i_fixBetaCapabilities, i_planVersionOf, i_recoverBeta, i_runBetaPush, i_runStorefront, i_storefrontView, i_syncWhatsNewFromChangelog } from './lib/beta-flow.mjs';
import { i_layoutState, i_migrateLayout as migrateLayout__migrateLayout } from './lib/migrate-layout.mjs';
import { i_abortRefineLoop, i_checkRefineLoop, i_latestAnalysisTestResult, i_listRefineLoopRuns, i_refineLoopBrief, i_refineAutoPlanOn, i_refineCandidates, i_refineLoopPrompt, i_refineParallelLimit, i_resetRefineLoop, i_resumeAfterAnalysisConfirm } from './lib/refine-store.mjs';
import { i_createSummaryRun, i_finishSummaryRun, i_getSummaryRun, i_latestSummaryRun, i_summaryBrief, i_summaryMarksForVer, i_summaryRunView, i_unfinishedSummaryRuns } from './lib/docs-summary-store.mjs';
// REQ-20260921-012：发布文档 AI 翻译执行账本（独立锁 translate.lock，与总结/分析/开发互斥隔离）。
import { i_createTranslateRun, i_finishTranslateRun, i_getTranslateRun, i_latestTranslateRun, i_translateBrief, i_translateMarksForVer, i_translateRunView, i_unfinishedTranslateRuns } from './lib/docs-translate-store.mjs';
// REQ-20260924-001：发布文档 AI 校对执行账本（独立锁 docscheck.lock）。
import { i_checkBrief, i_checkRunView, i_createCheckRun, i_latestCheckRun, i_recordCheckDecision, i_supersededCheckDecisionCount, i_unfinishedCheckRuns } from './lib/docs-check-store.mjs';
// REQ-20261201-007：技能文档检测 + AI 技能核对执行账本（独立锁 skillscheck.lock）。
import { i_detectSkillDocs, i_latestSkillsCheckRun, i_markSkillsStale, i_recordSkillsDecision, i_skillsCheckView, i_skillsMergeGate, i_startSkillsCheck } from './lib/skills-check-store.mjs';
// REQ-20261201-006：API 接口文档检测 + AI 查漏补缺执行账本（独立锁 apidocs.lock；初稿生成 / 决断 / 定稿）。
import { i_apiDocsView, i_buildApiDraftPrompt, i_detectApiDocs, i_finalizeApiDocs, i_latestApiDocsRun, i_recordApiDecision, i_startApiDocs } from './lib/api-docs-store.mjs';
// REQ-20260922-005：主流开源协议目录（弹框「选择开源协议」静态数据源，含 SPDX 标准文本）。
import { i_licenseCatalogView } from './lib/license-catalog.mjs';
// REQ-20260911-010：commit-store（提交规范内核/已提交索引）不再被服务端直接引用——
// /api/commit/item-status 已换源至 gitFlow.itemCommitStatusIndex（REQ-20260911-009 索引）。
import { i_readRefineStates, i_refineStateOf } from './lib/refine-states.mjs';
import { i_activeHoldOf, i_readHolds, i_unansweredCount } from './lib/hold-states.mjs';
import { i_answerHold, i_cancelHold, i_holdDetail, i_listHolds, i_readHoldAnswersFile, i_resumeHold } from './lib/hold-store.mjs';
import { i_answerAnalysisConfirm, i_confirmAnalysisContinue, i_confirmCommitContinue, i_confirmDetail, i_confirmOf, i_confirmTestTimeoutMs, i_declareCommitConfirm, i_keepConfirm, i_legacyConfirmViews, i_listConfirms, i_readConfirmAnswersFile, i_releaseCommitConfirm, i_returnProtectedConfirm, i_runProjectTestsAsync, i_verifyCommitConfirm, i_resolveConfirmAfterMerge } from './lib/confirm-store.mjs';
import { i_confirmTaskOf, i_readConfirms, i_saveConfirmTask } from './lib/confirm-states.mjs';
import { i_recoverAbandonedConfirmTask, i_recoverConfirmTasks } from './lib/confirm-recovery.mjs';
// BUG-20261202-007 收口复验异步任务账本（worktree-cleanup 后台任务的账本、互斥恢复与重启收场）
import { i_cleanupTaskOf, i_recoverAbandonedCleanupTask, i_recoverCleanupTasks, i_saveCleanupTask } from './lib/cleanup-tasks.mjs';
import { i_loadTaskSettings, i_normalizePromptForDisplay, i_saveTaskSettings } from './lib/task-settings.mjs';
// REQ-20261214-004 V1/V2 模式分区：展示分区（enabled/mode/source）与保存后的代办方向判定
import { i_litenviPartitionView, i_litenviRequirementResult } from './lib/litenvi-policy.mjs';
// REQ-20261216-004 依赖库本地调试：清单识别视图与开关动作（与 atb deps 命令共用同一核心模块）
import { i_applyDepDebug, i_depDebugView, i_setDepDebug } from './lib/dep-debug.mjs';
// REQ-20260920-004 命令模块：命令注册表（白名单唯一事实源，测试校验与 atb.mjs 命令面同步）
import { i_EXCLUDED_PREFIXES, i_validateRunRequest, i_visibleGroups } from './lib/cli-registry.mjs';
// REQ-20261007-001 开发测试规范 API：独立模块路由（createServer 回调在跨站防护后优先分派；
// 静态导入保证 VM 内装配与宿主一致，handleApi 单体函数不改动——覆盖率口径见条目 design.md）
import { i_handleTestingApiRoutes } from './lib/testing-routes.mjs';
import { i_handleCaseApiRoutes } from './lib/case-routes.mjs';
import { i_handleDemoEmbedApiRoutes } from './lib/demo-embed-routes.mjs';
// BUG-20261211-003 项目深链解析收敛：注册表基础读写与 ?project= 唯一判定收进共享模块，
// server.mjs 宽口径与三个严口径路由模块不再各判各的（已移出项目统一拒绝）
import { i_assertProjectAllowedByMode, i_isAtbProjectRoot, i_loadProjectRegistry, i_registerProject as i_registerProjectBase, i_removedProjects, i_resolveProjectDeepLink, i_saveProjectRegistry, i_setProjectRegistryPath, i_setProjectResolveMode } from './lib/project-resolve.mjs';
import { i_detectWorkspaceApps } from './lib/dispatch.mjs';
import { i_createScheduler, i_createHub, i_detectCli, i_probeCliVersion,  } from './lib/scheduler.mjs';
// REQ-20261030-001 定时任务能力：任务 CRUD / 到期触发 / 执行账本 / 延后与终止（服务端受控执行）
import { i_abortCronRun, i_createCronTask, i_cronGlobalView, i_cronIdleCatchUp, i_cronRunDetailView, i_cronRunningView, i_cronTaskScriptGaps, i_cronTasksView, i_deleteCronTask, i_ensureCronLoop, i_ensureIdleCatchUpLoop, i_killActiveCronChildren, i_readTaskConfig, i_registerSlowCaseException, i_revokeSlowCaseException, i_setupCronTaskScriptsAndCreate, i_slowCaseExceptionView, i_triggerCronRun, i_updateCronTask, i_updateSlowCaseException, i_validateCronTaskInput } from './lib/cron-tasks.mjs';
import { i_scheduledReleaseState, i_scheduledReleaseTick } from './lib/scheduled-release.mjs';
import { i_startCodexExec, i_classifyFailure } from './lib/codex-adapter.mjs';
import { i_checkCodexEnvironment } from './lib/codex-preflight.mjs';
import {
  i_effectiveSelection, i_readModelConfigLayers, i_resolveInheritedModel,
  i_buildModelSnapshot, i_loadModelCatalog, i_normalizeModelSelection,
} from './lib/codex-model-config.mjs';
// BUG-20261203-005 诊断日志：慢请求 / 同步命令 / 服务阻塞统一记 perf.log（并终端输出）。
import { i_beginPerfRequest, i_endPerfRequest, i_installSyncCommandLogging, i_runInRequest, i_startPerfBlockWatch } from './lib/perf-log.mjs';
// REQ-20261206-002 beta/默认双模式：serve 把判定结论经环境传入，未拿到有效结论时按同口径兜底自判
import { i_isValidMode, i_launchModeOf, i_MODE_ENV } from './lib/launch-mode.mjs';
// REQ-20261222-006 看板服务单实例互斥：启动闸门（异端口已有实例 / 僵死进程报错退出）、启动成功
// 写实例登记、正常退出清除登记——判定与报错文案与 atb serve 共用同一份实现（lib/server-instance.mjs）
import { i_assertSingleInstance, i_clearServerRegistration, i_instanceGateMessage, i_registerServerInstance, i_serverRegistryPath } from './lib/server-instance.mjs';

const HOST = process.env.ATB_HOST || '127.0.0.1';
const cwd = liteProcess.cwd();
const SERVER_STARTED_AT = new Date().toISOString(); // BUG-20260907-017：health 暴露，供 atb serve 判定服务新旧
const SERVER_PID = process.pid; // 实例身份在启动时固定，与 startedAt 配对，不随请求执行上下文改变。
const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web');
const ATB_CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'atb.mjs'); // 看板服务下发给 Agent 的提示词中的统一回执 CLI（绝对路径）
// BUG-20261211-003：注册表路径随 lib/project-resolve.mjs 逐请求解析（原模块加载期常量退场，
// 与三个路由模块共用同一份 i_projectRegistryPath 口径；BUG-20261211-002 复工合并：本文件装配
// 期把入口 env 的 ATB_REGISTRY 注入 lib 作请求期回退——spawn 出的看板请求期读不到入口 env，
// 详见 lib 同名注释）
// REQ-20261126-002 反馈渠道：看板服务日志路径——serve 守护 spawn 经 ATB_SERVICE_LOG 传入
// （--log 指定值或缺省 /tmp/agent-team-board.log），直接启动 server.mjs 的少见路径用同一缺省值。
const SERVICE_LOG_PATH = process.env.ATB_SERVICE_LOG || '/tmp/agent-team-board.log';

// ---------- REQ-20261206-002 beta/默认双模式 ----------
// 模式结论：serve 命令进程判定后经 ATB_MODE 传入（launch-mode.mjs 同一口径）；守护进程直接
// 采信有效值，未拿到（如直接 node scripts/server.mjs 启动）时按同口径以自身入口路径自判，
// 判定失败按默认模式兜底——模式异常不拒绝启动。页面经 /api/health 的 mode 字段读取结论。
const SERVER_MODE = (() => {
  const passed = process.env[i_MODE_ENV];
  if (i_isValidMode(passed)) return passed;
  try {
    return i_launchModeOf(fileURLToPath(import.meta.url), process.env);
  } catch {
    return 'default';
  }
})();

// BUG-20261211-003：模式结论装配期注入 lib/project-resolve——?project= 深链、/api/register、
// /api/init 的模式闸门与宽口径共用同一份结论（路由模块不按各自模块路径重复判定）。
i_setProjectResolveMode(SERVER_MODE);
// BUG-20261211-002 复工合并：注册表路径装配期注入 lib/project-resolve（入口加载期 spawn env
// 可见、请求期 handler 读不到——与模式结论同一装配口径；每个服务实例注入自己的 ATB_REGISTRY）。
i_setProjectRegistryPath(process.env.ATB_REGISTRY);

// REQ-20260908-004：回退 CI Board 的端口持久化，端口恢复 ATB_PORT 环境变量 > 模式缺省值
//（REQ-20261206-002：beta 7777 / default 8888——serve 经 ATB_PORT 显式传入守护进程，此处
// 模式缺省值只兜底「未带 ATB_PORT 直接启动 server.mjs」的少见路径，与 serve 口径一致）。
const PORT = Number(process.env.ATB_PORT) || (SERVER_MODE === 'beta' ? 7777 : 8888);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', // ES module（web/actions/ 桥与 action 层，浏览器按 JS MIME 执行）
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
};

function f_sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

// BUG-20261219-009：版本稳定性重判定挪到响应返回之后执行——新建条目、条目状态流转两个接口
// 此前同步等全部版本的合入判定跑完才回包（逐提交 Git 检查年代曾达 30 秒级，判定期间看板单进程
// 全部请求排队）。setTimeout(…, 0) 把清扫排到当前请求处理完、响应已写回之后的下一轮事件循环
// 执行（lite-timer 门面不提供 setImmediate，0ms 延时等效；lint 禁直接调全局定时器），接口在
// 判定完成前即可返回（README SC-6 / SC-8）；判定不被取消，结果照常落盘，失败留日志、
// 由下一次读取的兜底判定自愈（BUG-20261219-001 口径不变）。
function f_sweepStabilityAfterResponse(dataDir, root, why) {
  setTimeout(() => {
    try {
      i_sweepVersionStability(dataDir, root);
    } catch (error) {
      console.error(`版本稳定性重判定失败（${why}，不阻断，待读取兜底）：${error && error.message ? error.message : error}`);
    }
  });
}

// REQ-20261218-001 SPEC-03 / REQ-20261218-014 SPEC-07：项目技术栈识别（每次现算、不落盘）——
// 项目根有 package.json 认 node；先读 package.json 的 atb.language 显式声明（js → 仅 node，
// ts → node + typescript，并标记 languageDeclared=true），无声明或非法声明时回落按
// dependencies / devDependencies 是否声明 typescript 判断；有 Package.swift 或
// *.xcodeproj / *.xcworkspace 认 swift。清单损坏 / 目录不可读按未识别处理，不在识别层放大故障。
function f_detectTaskStacks(projectRoot) {
  const stacks = [];
  let languageDeclared = false;
  let pkg = null;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  } catch {
    pkg = null; // 无清单或损坏：不识别 node / typescript
  }
  if (pkg && typeof pkg === 'object' && !Array.isArray(pkg)) {
    stacks.push('node');
    const langInfo = i_readManifestLanguage(projectRoot);
    if (langInfo.declared === 'js') {
      languageDeclared = true;
    } else if (langInfo.declared === 'ts') {
      stacks.push('typescript');
      languageDeclared = true;
    } else {
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (Object.hasOwn(deps, 'typescript')) stacks.push('typescript');
    }
  }
  let hasSwift = false;
  try {
    hasSwift = fs.existsSync(path.join(projectRoot, 'Package.swift'))
      || fs.readdirSync(projectRoot).some((name) => /\.(xcodeproj|xcworkspace)$/.test(name));
  } catch (e) {
    // 目录不可读：不识别 swift，不在识别层放大故障（留痕后按未识别处理）
    console.warn(`技术栈识别读取项目目录失败（按未识别 swift 处理）：${e.message}`);
  }
  if (hasSwift) stacks.push('swift');
  return { stacks, languageDeclared };
}

// ---------- BUG-20260907-005：/api/* 跨站防护（CSRF / DNS rebinding） ----------
// 本服务绑定回环地址、无鉴权，承担人工专属状态流转（accepted/done/驳回），必须确保
// 请求只能来自同源看板页面或本机非浏览器客户端（curl / Electron 探活等，不带 Origin/Referer）。
// 恶意网页的跨站 fetch/表单 POST（含 text/plain 简单请求，无预检）浏览器必带 Origin，
// 与本服务源不符即 403；Origin 缺席时看 Referer；DNS rebinding 场景 Host 头会变成攻击者
// 域名，非回环 Host 一律 403。非浏览器客户端两个头都不带，保持原有可用性。

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

function f_hostNameOf(hostHeader) {
  const h = String(hostHeader || '').trim().toLowerCase();
  if (!h) return '';
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1); // IPv6 形如 [::1]:8888
  return h.split(':')[0];
}

// Host 白名单：默认部署只认回环主机名；显式 ATB_HOST 时按绑定值放宽（0.0.0.0 = 明示局域网共享）
function f_hostAllowed(hostname) {
  if (LOOPBACK_HOSTS.has(hostname)) return true;
  const bind = String(process.env.ATB_HOST || '').toLowerCase();
  return !!bind && (bind === hostname || bind === '0.0.0.0' || bind === '::');
}

// 同源或回环别名（localhost/[::1] 打开的看板页，端口与本服务一致）放行
function f_originAllowed(origin, hostHeader) {
  const o = String(origin).toLowerCase();
  if (o === `http://${String(hostHeader || '').toLowerCase()}`) return true;
  let u;
  try { u = new URL(o); } catch { return false; }
  const portOk = u.port === String(PORT) || (!u.port && PORT === 80);
  return LOOPBACK_HOSTS.has(u.hostname.toLowerCase()) && portOk;
}

// 返回 null 放行；否则返回拒绝原因（调用方回 403）
function f_apiGuardReason(req) {
  const hostHeader = String(req.headers.host || '');
  const hostname = f_hostNameOf(hostHeader);
  if (!f_hostAllowed(hostname)) return `可疑 Host 头：${hostHeader || '(缺失)'}`;
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin) {
    if (origin === 'null' || !f_originAllowed(origin, hostHeader)) return `跨站 Origin：${origin}`;
    return null;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer) {
    let o;
    try { o = new URL(referer).origin; } catch {
      return `非法 Referer：${referer.slice(0, 100)}`;
    }
    if (o && o !== 'null' && !f_originAllowed(o, hostHeader)) return `跨站 Referer：${o}`;
  }
  return null;
}

// REQ-20260910-027：开发人员设置已移除——git user.name 首次预填函数与
// /api/batch/current 无批次响应的预填字段随创建表单输入框一并删除。

// ---------- 项目注册表（已知项目列表，供前端切换器使用） ----------

// 注册表读写委托 lib/project-resolve.mjs（BUG-20261211-003：路径逐请求解析，与三个路由模块同源）
function f_loadRegistry() {
  return i_loadProjectRegistry();
}

function f_saveRegistry(reg) {
  i_saveProjectRegistry(reg);
}

function f_realPath(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
}

// REQ-20260910-005：项目管理接口共用的路径校验——绝对路径、目录存在，返回 realpath
function f_resolveProjectPath(raw) {
  if (typeof raw !== 'string' || !raw) {
    throw new i_AtbError('path 必须是项目根的绝对路径，得到：(空)');
  }
  if (!path.isAbsolute(raw)) {
    throw new i_AtbError(`path 必须是项目根的绝对路径，得到：${raw}`);
  }
  const abs = f_realPath(path.resolve(raw));
  let st = null;
  try {
    st = fs.statSync(abs);
  } catch { st = null; } // 目录不存在或不可读：走下方统一报错
  if (!st || !st.isDirectory()) {
    throw new i_AtbError(`项目目录不存在：${raw}`);
  }
  return abs;
}

// REQ-20260910-010：目录存在性分类——只读检测已登记项目根路径。
// exists=目录存在；missing=根目录已不可用（ENOENT 整目录删除、ENOTDIR 上级不是目录、
// 断开的符号链接、路径处变成普通文件——注册根必为目录，非目录即“根目录不存在”）；
// error=其他 stat 失败（EACCES/EPERM/EIO 等，无法确定存在性）→ 前端显示「检测失败/待确认」，
// 不纳入批量移出候选（宁可漏移不可误移）。
function f_classifyProjectRoot(root) {
  let st = null;
  let err = null;
  try {
    st = fs.statSync(root);
  } catch (e) {
    err = e;
  }
  if (st) {
    if (st.isDirectory()) return { state: 'exists', reason: null };
    return { state: 'missing', reason: '路径不是目录（可能是普通文件），项目根目录不存在' };
  }
  if (err && err.code === 'ENOENT') {
    let brokenLink = false; // 断开的符号链接：lstat 可见链接本身、stat 找不到目标
    try { brokenLink = fs.lstatSync(root).isSymbolicLink(); } catch { brokenLink = false; } // lstat 失败：按非断链处理，reason 保持缺省文案
    return { state: 'missing', reason: brokenLink ? '断开的符号链接，目标目录不存在' : null };
  }
  if (err && err.code === 'ENOTDIR') {
    return { state: 'missing', reason: '上级路径不是目录，项目根目录不存在' };
  }
  const why = err && err.code ? `stat 失败（${err.code}）` : 'stat 失败（未知原因）';
  return { state: 'error', reason: `${why}，无法确定目录是否存在` };
}

// REQ-20260910-010：单项移出路径解析——不再要求目录存在（已删除/迁移的注册记录可清理）。
// 存在的路径仍 realpath 对齐注册表 canonical 根；不存在的路径原样规范化
//（注册根在登记时即已 realpath，canonical 路径按原串即可匹配）。
function f_resolveProjectRemovePath(raw) {
  if (typeof raw !== 'string' || !raw) {
    throw new i_AtbError('path 必须是项目根的绝对路径，得到：(空)');
  }
  if (!path.isAbsolute(raw)) {
    throw new i_AtbError(`path 必须是项目根的绝对路径，得到：${raw}`);
  }
  return f_realPath(path.resolve(raw));
}

// REQ-20260910-005：removed 记录被用户显式移出的真实路径——只用于两处闸门：
// ① 深链解析拒绝（BUG-20261211-003 收敛后由 lib/project-resolve 唯一判定，已移出项目一律拒绝）；
// ② defaultProjectRoot 空表播种跳过（启动目录自身被移出时不再自动播种）。
// 显式入口（导入 register / 初始化 init）是用户意图，成功时从 removed 清除（重新导入语义）。
function f_removedProjects(reg) {
  return i_removedProjects(reg);
}

// 登记委托 lib/project-resolve.mjs（同一份去重追加 + explicit 清除 removed 语义）
function f_registerProject(root, opts = {}) {
  i_registerProjectBase(root, opts);
  // REQ-20261211-009 SPEC-03b：登记时即为已初始化项目常驻延后合回补做定时器（导入 / 初始化 /
  // 播种统一入口；幂等 ensure，未初始化项目 dataDir 为空跳过）。主刷新离开需求模块停止后，
  // 补做检查不能只靠看板轮询顺带触发。
  try {
    const dd = i_dataDirFrom(root);
    if (dd) i_ensureIdleCatchUpLoop({ projectRoot: root, dataDir: dd });
  } catch (e) { console.warn(`延后合回补做定时器登记失败（${root}）：${e.message}`); }
}

// REQ-20260910-005 移出：仅改注册表（projects → removed），不触碰磁盘项目数据、
// 批次账本与运行中的任务；之后可通过导入（register）恢复展示。
function f_unregisterProject(root) {
  const reg = f_loadRegistry();
  const i = reg.projects.indexOf(root);
  if (i === -1) throw new i_AtbError(`该项目不在列表中：${root}`);
  reg.projects.splice(i, 1);
  reg.removed = [...new Set([...f_removedProjects(reg), root])];
  f_saveRegistry(reg);
}

// BUG-20261211-002：默认项目解析与下发列表同一口径——默认模式跳过 agent-team-board 项目
// （过滤只作用于解析结果，不读写注册表文件）；beta 模式原样取第一个。注册表非空但全部被
// 模式过滤时返回 null（不回播启动目录、不写注册表，交由无项目空态通道承接）；注册表为空
// 的播种路径沿用既有行为，启动目录不满足模式口径时同样保持空态。
function f_defaultProjectRoot() {
  const reg = f_loadRegistry();
  const visible = f_visibleProjectsByMode();
  if (visible.length) return visible[0];
  if (reg.projects.length) return null;
  const seeded = f_realPath(path.resolve(cwd));
  if (f_removedProjects(reg).includes(seeded)) return null; // 启动目录已被用户移出：保持空态，不回播
  if (SERVER_MODE !== 'beta' && f_isAtbProjectRoot(seeded)) return null; // 默认模式启动目录是 agent-team-board 本体：保持空态
  f_registerProject(seeded);
  return seeded;
}

// ---------- REQ-20261206-002 模式项目闸门（BUG-20261211-002 调整 beta 项目范围） ----------
// agent-team-board 项目 = 项目根 package.json 的 name 字段为 agent-team-board（源码检出即满足）；
// package.json 缺失 / 不可读 / 解析失败一律按普通项目处理。判定失败极端情况按默认模式兜底，
// 不拒启动（模式本身在启动时已兜底为 default，此处仅按结论分流）。
// BUG-20261211-003：判定实现（含目录判定与模式结论）收进 lib/project-resolve.mjs，
// ?project= 深链与显式导入（/api/register、/api/init）共用一份口径。

// 私有：目录是否为 agent-team-board 项目（BUG-20261211-003：判定收进 lib/project-resolve.mjs，
// 本文件薄代理保持既有调用点不变）。
function f_isAtbProjectRoot(root) {
  return i_isAtbProjectRoot(root);
}

// 私有：下发列表按模式过滤（BUG-20261211-002）——beta 模式可查看和使用所有项目，原样全列；
// 默认模式不含 agent-team-board 项目。只作用于下发结果（/api/health 的 projects 与默认项目
// 解析），不增删注册表文件 projects 与 removed，切换回 beta 后全部项目照常列出。
function f_visibleProjectsByMode() {
  const projects = f_loadRegistry().projects;
  if (SERVER_MODE === 'beta') return projects;
  return projects.filter((root) => !f_isAtbProjectRoot(root));
}

// 私有：导入类入口（/api/register、/api/init、?project= 深链）按模式分流——判定与模式结论
// 均收进 lib/project-resolve.mjs 唯一实现（BUG-20261211-003），beta 项目范围放开与默认模式
// 拒绝 agent-team-board 项目的语义（BUG-20261211-002）在 lib 同一闸门生效。
// 抛 i_AtbError → 统一 400 错误回包，调用方保证被拒请求不写注册表、不创建目录数据。
function f_assertProjectAllowedByMode(abs, raw) {
  i_assertProjectAllowedByMode(abs, raw);
}

// ---------- REQ-20261126-002 默认模式反馈渠道（识别 / 采集 / 跨项目落单） ----------

// 反馈目标识别标准（条目 README SC-05）：项目根下同时存在 scripts/atb.mjs、name 字段为
// agent-team-board 的 package.json、已初始化的 agent-team-board/data 三项。只认「ATB 开发仓库
// 签名」，名字相近的普通项目不算；读取失败一律按不满足处理。
const FEEDBACK_LOG_TAIL_LINES = 500; // 单来源日志末尾行数上限
const FEEDBACK_LOG_NAME = 'feedback-logs.log'; // 条目目录 logs/ 下的日志附件固定名（每条反馈独立目录，不碰撞）
const FEEDBACK_LOG_UNREADABLE = '（无内容或不可读）'; // 来源缺失/为空时小节的占位标注

// 私有：逐项核对反馈目标识别标准（只读 stat / 读 package.json，不改任何文件）。
function f_isFeedbackTargetRoot(root) {
  try {
    if (!fs.statSync(path.join(root, 'scripts', 'atb.mjs')).isFile()) return false;
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    if (!pkg || pkg.name !== 'agent-team-board') return false;
    return fs.statSync(path.join(root, 'agent-team-board', 'data')).isDirectory();
  } catch {
    return false;
  }
}

// 私有：按注册表顺序返回全部满足识别标准的项目根；第一个即反馈提交目标（多命中取注册表顺序）。
function f_feedbackTargetRoots() {
  return f_loadRegistry().projects.filter((root) => f_isFeedbackTargetRoot(root));
}

// 私有：读文本文件末尾最多 maxLines 行（只读，不改原文件）。缺失 / 为空 / 不可读返回 null；
// 超长截断时 truncated=true，调用方在该来源的头部标注已截断。
function f_readTailLines(file, maxLines = FEEDBACK_LOG_TAIL_LINES) {
  let text = null;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  if (!text) return null;
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop(); // 末尾换行产生的空尾段不算一行内容
  if (!lines.length) return null;
  if (lines.length <= maxLines) return { text: lines.join('\n'), truncated: false };
  return { text: lines.slice(-maxLines).join('\n'), truncated: true };
}

// 私有：采集 Bug 反馈的日志附件文本——头部标注采集时间，逐来源标注路径并抄录末尾内容；
// 单来源缺失/为空时该来源小节照常存在并标注「（无内容或不可读）」。只读两处来源：
// 看板服务日志（SERVICE_LOG_PATH）与当前项目板根 runtime/logs/perf.log。
function f_collectFeedbackLogs(currentRoot) {
  const sources = [
    { cap: '看板服务日志', file: SERVICE_LOG_PATH },
    {
      cap: '当前项目 perf 日志',
      file: path.join(i_dataDirFrom(currentRoot) || path.join(currentRoot, 'agent-team-board'), 'runtime', 'logs', 'perf.log'),
    },
  ];
  const parts = ['agent-team-board 反馈日志附件', `采集时间：${new Date().toISOString()}`, ''];
  for (const s of sources) {
    const tail = f_readTailLines(s.file);
    const mark = tail
      ? `（末尾最多 ${FEEDBACK_LOG_TAIL_LINES} 行${tail.truncated ? `，已截断：仅保留末尾 ${FEEDBACK_LOG_TAIL_LINES} 行` : ''}）`
      : '';
    parts.push(`日志来源：${s.cap} ${s.file}${mark}`);
    parts.push(tail ? tail.text : FEEDBACK_LOG_UNREADABLE);
    parts.push('');
  }
  return parts.join('\n');
}

// 私有：反馈复制文本里的 agent-team-board 版本号——取服务端所在安装的 package.json 的 version
// （源码启动读本仓、npm 安装读安装包同一字段）；缺失或不可读以「未知」占位，不阻断复制。
function f_feedbackVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json'), 'utf8'));
    return String(pkg.version || '未知');
  } catch {
    return '未知';
  }
}

// 私有：整理复制反馈纯文本（SC-09）——依次为反馈头、类型（需求 / Bug）、标题、描述（可留空不落行）、
// agent-team-board 版本号与采集时间；Bug 类型末尾附「日志」小节（复用 f_collectFeedbackLogs，与
// SC-04 附件同口径：两来源末尾内容、缺失或为空标注「（无内容或不可读）」），需求类型不附。
// 表单校验与 f_submitFeedback 同口径（type 枚举、标题必填）；全程只读，不创建条目、不写任何文件。
function f_buildFeedbackText({ root, body }) {
  const type = body.type === 'bug' ? 'bug' : body.type === 'req' || body.type === 'requirement' ? 'requirement' : null;
  if (!type) throw new i_AtbError('type 必须是 requirement 或 bug');
  const title = String(body.title || '').trim();
  if (!title) throw new i_AtbError('标题不能为空');
  const description = String(body.description || '').trim();
  const parts = [
    '【agent-team-board 反馈】',
    `类型：${type === 'bug' ? 'Bug' : '需求'}`,
    `标题：${title}`,
  ];
  if (description) parts.push(`描述：${description}`);
  parts.push(`agent-team-board 版本：${f_feedbackVersion()}`);
  parts.push(`采集时间：${new Date().toISOString()}`);
  if (type === 'bug') parts.push(f_collectFeedbackLogs(root));
  return parts.join('\n');
}

// 私有：反馈跨项目落单——在识别出的 agent-team-board 项目数据目录创建条目（状态 submitted，
// 不提供创建并接受），Bug 类型同时把日志附件写入条目目录 logs/ 并在 README 现象节末尾带附件
// 引用行（引用行随描述在创建时一次写入）。创建与日志写入一次完成：日志写失败即回滚删除本次
// 条目目录与状态文件（整单不落，无半成品条目），再抛错给页面。走既有单号计数器与创建留痕通道。
function f_submitFeedback({ root, body }) {
  const type = body.type === 'bug' ? 'bug' : body.type === 'req' || body.type === 'requirement' ? 'requirement' : null;
  if (!type) throw new i_AtbError('type 必须是 requirement 或 bug');
  const title = String(body.title || '').trim();
  if (!title) throw new i_AtbError('标题不能为空');
  if ([...title].length > 120) throw new i_AtbError('标题过长（不超过 120 字）');
  const description = String(body.description || '').trim();
  const targets = f_feedbackTargetRoots();
  if (!targets.length) {
    throw new i_AtbError('未找到 agent-team-board 项目：请在「管理项目」导入或初始化 agent-team-board 项目后再提交反馈');
  }
  const targetRoot = targets[0];
  const targetDataDir = i_dataDirFrom(targetRoot);
  if (!targetDataDir) throw new i_AtbError(`agent-team-board 项目看板数据不可读：${targetRoot}`);
  const isBug = type === 'bug';
  // 日志附件先采集后落单（纯只读）；附件引用行随描述写进 README 现象节末尾
  const logText = isBug ? f_collectFeedbackLogs(root) : null;
  const descBody = isBug
    ? `${description ? `${description}\n\n` : ''}日志附件：logs/${FEEDBACK_LOG_NAME}（看板服务日志与当前项目 perf 日志末尾内容，采集时间见附件头部）`
    : description;
  // REQ-20261210-008：反馈截图随单透传——attachments 形态与 /api/new 一致（{ name, dataBase64 }），
  // 校验（张数 / 白名单 / 8MB / 防穿越）、按字节落盘 attachments/ 与 README 引用行全部由
  // i_createItem 既有逻辑完成；任一非法在占号前整单拒绝（400），不留半成品条目。
  // 缺省 / 非数组按无截图处理（旧客户端与无截图提交行为不变，不产生 attachments 目录）。
  const st = i_createItem(targetDataDir, {
    type,
    title,
    description: descBody,
    parent: null,
    by: 'board',
    attachments: Array.isArray(body.attachments) ? body.attachments : [],
  });
  const { dir } = i_resolveItemDir(targetDataDir, st.id);
  if (isBug) {
    try {
      fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'logs', FEEDBACK_LOG_NAME), logText);
    } catch (e) {
      // 整单不落：删除条目目录与 runtime/status 状态文件后再报错（计数器不回退，与防碰撞跳号同口径）
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (cleanupError) { console.error(`反馈条目回滚删除目录失败（不影响整单不落结论）：${cleanupError.message}`); }
      try { fs.rmSync(i_statusFileOfItemDir(dir), { force: true }); } catch (cleanupError) { console.error(`反馈条目回滚删除状态文件失败（不影响整单不落结论）：${cleanupError.message}`); }
      throw new i_AtbError(`反馈提交失败：日志附件写入未完成（${e.message}），本次反馈未创建条目，请重试`);
    }
  }
  // REQ-20260927-001：创建即留痕——与 /api/new 同通道在目标项目 git 提交新条目目录；失败不阻断创建
  const gc = i_commitItemCreation({ projectRoot: targetRoot, itemId: st.id, itemDir: dir });
  return { st, gitCommit: gc };
}

// ---------- REQ-20260910-003 全局任务看板：跨项目只读聚合 ----------

// 批次账本目录下解析失败的 batch.json 扫描（listBatches 会静默跳过坏账本；全局视图须显式
// 把「该项目读取失败」暴露出来——行内标注原因，不阻塞其他项目）。返回损坏批次号数组。
function f_corruptBatchIds(batchesDir) {
  const out = [];
  let names = [];
  try {
    names = fs.readdirSync(batchesDir);
  } catch {
    return out; // 目录不存在 = 该项目没有这类批次，不是错误
  }
  for (const n of names) {
    const file = path.join(batchesDir, n, 'batch.json');
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!j || !j.batchId) out.push(n);
    } catch {
      out.push(n);
    }
  }
  return out;
}

// 单项目聚合：开发批次 + 完善批次 + AI 总结 / AI 翻译 run 简报（均为只读 brief，不触发核对/结算/锁）。
// REQ-20260913-003：去批次概念——简报不再透出批次号，也不补「排队中」标记（存量排队账本
// 仍逐条入列，前端按状态归「待启动」档展示；同一时间只有一轮执行）。
// REQ-20260911-010：批量 Commit（CMT）批次简报随人工批量提交流程回退移除。
// REQ-20260921-008：AI 总结（独立锁 summary.lock）进入全局聚合——进行中展示、收尾移出。
// REQ-20260921-012：AI 翻译（独立锁 translate.lock）同口径进入全局聚合。
function f_projectTaskRows(root) {
  const dataDir = i_dataDirFrom(root);
  if (!dataDir) return []; // 未初始化注册项目：按「该项目无任务」处理而非报错（README 边界）
  const sumRuns = i_unfinishedSummaryRuns(dataDir);
  const trRuns = i_unfinishedTranslateRuns(dataDir);
  const chkRuns = i_unfinishedCheckRuns(dataDir);
  const rows = [];
  // REQ-20261201-012：开发 / 分析各是一个实时 loop——全局总览按运行账本在途状态出简报，
  // 不再读批次账本（存量批次账本保留只读，不作为任何调度与展示依据）。
  const devLoop = i_loopBrief(dataDir);
  if (devLoop) rows.push(devLoop);
  const rfLoop = i_refineLoopBrief(dataDir);
  if (rfLoop) rows.push(rfLoop);
  sumRuns.forEach((r) => rows.push(i_summaryBrief(r)));
  trRuns.forEach((r) => rows.push(i_translateBrief(r)));
  // REQ-20260924-001：AI 校对（独立锁 docscheck.lock）同口径进入全局聚合——进行中展示、收尾移出。
  chkRuns.forEach((r) => rows.push(i_checkBrief(r)));
  return rows;
}

// 逐项目容错聚合：任何读盘异常（目录已不存在 / 账本损坏 / 权限等）只降级为该项目错误行。
function f_aggregateGlobalTasks() {
  return f_loadRegistry().projects.map((root) => {
    const row = { root, name: f_shortProjectDirName(root), status: 'ok', error: null, tasks: [] };
    try {
      let st = null;
      try {
        st = fs.statSync(root);
      } catch { st = null; } // 目录不存在或不可读：走下方统一「项目目录不存在」错误行
      if (!st || !st.isDirectory()) {
        row.status = 'error';
        row.error = `项目目录不存在（该项目可能已迁移）：${root}`;
        return row;
      }
      const dataDir = i_dataDirFrom(root);
      if (dataDir) {
        const corrupt = [
          ...f_corruptBatchIds(path.join(dataDir, 'runtime', 'dispatch', 'batches')),
          ...f_corruptBatchIds(path.join(dataDir, 'runtime', 'refine', 'batches')),
          // REQ-20260911-010：commits/batches（CMT 批次账本）不再纳入——人工批量提交流程已回退，
          // 存量账本目录仅作历史数据保留，不再影响全局看板
        ];
        if (corrupt.length) {
          row.status = 'error';
          row.error = `批次账本 JSON 损坏：${corrupt.slice(0, 3).join('、')}${corrupt.length > 3 ? ` 等 ${corrupt.length} 个` : ''}`;
          return row;
        }
      }
      row.tasks = f_projectTaskRows(root);
    } catch (e) {
      row.status = 'error';
      row.error = `读取失败：${e && e.message ? e.message : '未知原因'}`;
    }
    return row;
  });
}

function f_shortProjectDirName(root) {
  const parts = String(root).split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(root);
}


// 解析 ?project= 参数：无参走默认项目（注册表第一项，空表按启动目录播种，回播闸门保留）；
// 显式深链统一走 lib/project-resolve.mjs 唯一判定（BUG-20261211-003：目录存在 → 模式闸门 →
// removed 清单统一拒绝（projectRemoved 标记，文案含「移出」「重新导入」，不再「过期深链按
// 现状展示」）；清单外目录按既有口径隐式登记后放行——登记机制被既有下发流程用例锁定，保留；
// 重新加入走管理面板的导入/初始化显式入口，重新导入语义：清除 removed 标记）。
function f_resolveProject(u) {
  const raw = u.searchParams.get('project');
  if (!raw) return { root: f_defaultProjectRoot(), explicit: false };
  // REQ-20261206-002：深链显式指向的项目同样过模式闸门（默认模式 ?project= 指向
  // agent-team-board 项目一律 400；beta 项目范围放开后普通项目放行——BUG-20261211-002，
  // 闸门与 removed 拒绝、隐式登记均走 lib/project-resolve.mjs 唯一判定——BUG-20261211-003）。
  return { root: i_resolveProjectDeepLink(raw, { registerUnknown: true }), explicit: true };
}

// ---------- 请求体 ----------

// BUG-20260907-004：上限对齐附件场景 —— 前端单张图片附件 ≤8MB（app.js readAttachFile，
// 与条目附件读取的 ATTACHMENT_MAX_BYTES 一致），base64 内嵌 JSON 后 ≈10.7MB，故放宽至 12MB。
// REQ-20261208-006：上限旋钮 ATB_BODY_LIMIT_BYTES——模块加载期读取（与 ATB_PORT 同口径，装配
// 服务前写入即生效）；值为正整数时作为字节数上限，未设置或不是正整数时回退默认 12 MiB——
// 界面测试用小上限即可验证「超限被拒」，不再传十几 MiB 的大文件。
const f_BODY_LIMIT_DEFAULT_BYTES = 12 * 1024 * 1024;
const f_BODY_LIMIT_KNOB = Number(process.env.ATB_BODY_LIMIT_BYTES);
const BODY_MAX_BYTES = Number.isInteger(f_BODY_LIMIT_KNOB) && f_BODY_LIMIT_KNOB > 0 ? f_BODY_LIMIT_KNOB : f_BODY_LIMIT_DEFAULT_BYTES;

function f_readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let overflowed = false;
    req.on('data', (c) => {
      if (overflowed) return; // 已判超限：继续读干剩余字节但不累积，保证 400 响应可送达（不 destroy 连接）
      size += c.length;
      if (size > BODY_MAX_BYTES) {
        overflowed = true;
        chunks.length = 0;
        // 上限展示按量级取整：默认 12 MiB 显示 MB，测试旋钮调到小字节时显示字节数
        const limitLabel = BODY_MAX_BYTES >= 1024 * 1024 ? `${Math.round(BODY_MAX_BYTES / 1024 / 1024)}MB` : `${BODY_MAX_BYTES}B`;
        reject(new i_AtbError(`请求体过大（>${limitLabel}）`));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function f_serveFile(res, rel) {
  const file = path.resolve(webRoot, rel);
  if (!(file + path.sep).startsWith(webRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    // 本地看板始终取最新资源，避免浏览器启发式缓存旧版样式
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(file).pipe(res);
}

// ---------- BUG-20260908-021：条目交互演示 HTML 端点（/api/item/:id/demo/:name，只读） ----------

const DEMO_HTML_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(html|htm)$/i;
const DEMO_HTML_MAX_BYTES = 2 * 1024 * 1024;
// 沙箱口径：演示约定为单文件、内联 CSS/JS、无外网依赖——只放行内联脚本/样式与 data: 资源；
// fetch/XHR 随 default-src 'none' 收敛被禁，演示页无法触达看板管理 API；base-uri/form-action/
// frame-ancestors 一并收紧。既有防护（防穿越、MIME 白名单、/api/fs/raw 的图片 CSP）一概不放宽。
const DEMO_HTML_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  'font-src data:',
  'media-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function f_escapeHtmlText(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// 演示端点错误页：该端点会被浏览器直接导航打开，JSON 错误对人不友好——
// 返回人读 HTML 提示页，同样带 nosniff + 收敛 CSP（无脚本可执行，页面惰性）。
function f_sendDemoHtmlPage(res, code, message) {
  const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>演示打开失败</title></head>
<body style="font:14px/1.7 -apple-system,'PingFang SC',sans-serif;color:#57606a;padding:32px">
<h2 style="margin:0 0 12px;font-size:17px;color:#24292f">交互演示打开失败</h2>
<p>${f_escapeHtmlText(message)}</p>
<p>可回到看板条目详情确认演示文件是否仍在，或用系统浏览器直接打开条目目录下的该文件。</p>
<p><a href="/">← 返回看板</a></p>
</body></html>`;
  res.writeHead(code, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'Cache-Control': 'no-store',
  });
  res.end(body);
  return { streamed: true };
}

// BUG-20260909-005：API 路由未命中兜底的人读页（仅浏览器直接导航形态：GET 且 Accept 含
// text/html；fetch 默认 Accept 为 */*，仍走 JSON「未知接口」契约）。常驻进程路由集在启动时
// 固化而静态前端实时读盘，直接导航的链接（如条目演示页）在旧进程上会落到兜底——给人读
// 「版本过旧 + atb serve 自愈」指引，而不是一段裸 JSON（同 sendDemoHtmlPage 的收敛口径）。
function f_sendApiMissHtmlPage(res, pathname) {
  const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>接口不可用</title></head>
<body style="font:14px/1.7 -apple-system,'PingFang SC',sans-serif;color:#57606a;padding:32px">
<h2 style="margin:0 0 12px;font-size:17px;color:#24292f">接口不可用</h2>
<p>接口 ${f_escapeHtmlText(pathname)} 在当前看板服务上未命中。</p>
<p>若这是看板页面上的链接，通常是看板服务进程版本过旧（页面已更新、常驻服务尚未重启）：
请在终端运行 <code>atb serve</code> 自动重启过旧服务，然后回到看板刷新页面重试。</p>
<p><a href="/">← 返回看板</a></p>
</body></html>`;
  res.writeHead(404, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'Cache-Control': 'no-store',
  });
  res.end(body);
  return { streamed: true };
}

// ---------- File Board：项目内只读文件访问（防穿越、排除依赖目录） ----------

const FS_EXCLUDE = new Set(['node_modules', '.git']);
const FS_MAX_BYTES = 1024 * 1024;
// REQ-20260906-010：图片原始字节端点仅放行图片后缀（白名单），独立 8MB 上限
// （截图常超文本预览的 1MB；超大素材仅提示不预览，避免拖垮本地服务）
const FS_RAW_MAX_BYTES = 8 * 1024 * 1024;
const FS_RAW_IMAGE_MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.bmp': 'image/bmp', '.avif': 'image/avif',
};

function f_resolveSafeFsPath(root, rel) {
  if (typeof rel !== 'string' || path.isAbsolute(rel)) {
    throw new i_AtbError('path 必须是项目内相对路径');
  }
  const segs = rel.split('/').filter(Boolean);
  if (segs.some((s) => s === '..' || s.startsWith('.') || FS_EXCLUDE.has(s))) {
    throw new i_AtbError(`非法或受限路径：${rel || '(空)'}`);
  }
  const abs = segs.length ? path.resolve(root, ...segs) : path.resolve(root);
  let real;
  try {
    real = fs.realpathSync(abs);
  } catch {
    throw new i_AtbError(`路径不存在：${rel}`);
  }
  const realRoot = fs.realpathSync(path.resolve(root));
  if (real !== realRoot && !(real + path.sep).startsWith(realRoot + path.sep)) {
    throw new i_AtbError(`路径越出项目根：${rel}`);
  }
  return real;
}

async function f_handleFsApi(req, res, u, pathname, root) {
  const rel = u.searchParams.get('path') || '';

  if (req.method === 'GET' && pathname === '/api/fs') {
    const abs = f_resolveSafeFsPath(root, rel);
    let st = null;
    try { st = fs.statSync(abs); } catch { st = null; } // 目录不存在或不可读：走下方统一报错
    if (!st || !st.isDirectory()) throw new i_AtbError(`不是目录：${rel || '(项目根)'}`);
    const entries = [];
    for (const name of fs.readdirSync(abs)) {
      if (name.startsWith('.') || FS_EXCLUDE.has(name)) continue;
      let s = null;
      try { s = fs.statSync(path.join(abs, name)); } catch { continue; }
      entries.push({
        name,
        dir: s.isDirectory(),
        size: s.isDirectory() ? null : s.size,
        mtime: s.mtime.toISOString(),
      });
    }
    entries.sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
    return f_sendJson(res, 200, { path: rel, parent: rel ? rel.split('/').slice(0, -1).join('/') : null, entries });
  }

  if (req.method === 'GET' && pathname === '/api/fs/file') {
    if (!rel) throw new i_AtbError('缺少 path 参数');
    const abs = f_resolveSafeFsPath(root, rel);
    let st = null;
    try { st = fs.statSync(abs); } catch { st = null; } // 文件不存在或不可读：走下方统一报错
    if (!st || st.isDirectory()) throw new i_AtbError(`不是文件：${rel}`);
    if (st.size > FS_MAX_BYTES) {
      throw new i_AtbError(`文件 ${(st.size / 1024 / 1024).toFixed(1)}MB，超过 1MB 上限，不在线预览`);
    }
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) throw new i_AtbError('二进制文件，不支持在线预览');
    return f_sendJson(res, 200, {
      path: rel,
      name: path.basename(rel),
      ext: path.extname(rel).slice(1).toLowerCase(),
      size: st.size,
      content: buf.toString('utf8'),
    });
  }

  // REQ-20260906-010：图片原始字节（供 <img> 预览）。防穿越规则与 /api/fs/file 一致；
  // nosniff + 收紧 CSP（default-src 'none'）——svg 被直接导航打开也无法执行脚本。
  if (req.method === 'GET' && pathname === '/api/fs/raw') {
    if (!rel) throw new i_AtbError('缺少 path 参数');
    const abs = f_resolveSafeFsPath(root, rel);
    const mime = FS_RAW_IMAGE_MIME[path.extname(rel).toLowerCase()];
    if (!mime) {
      throw new i_AtbError(`仅支持图片预览（png/jpg/jpeg/gif/webp/svg/ico/bmp/avif）：${rel}`);
    }
    let st = null;
    try { st = fs.statSync(abs); } catch { st = null; } // 文件不存在或不可读：走下方统一报错
    if (!st || st.isDirectory()) throw new i_AtbError(`不是文件：${rel}`);
    if (st.size > FS_RAW_MAX_BYTES) {
      throw new i_AtbError(`图片 ${(st.size / 1024 / 1024).toFixed(1)}MB，超过 8MB 上限，不在线预览`);
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': st.size,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(abs).pipe(res);
    return { streamed: true };
  }

  return null;
}

// 网页（人工）允许执行的流转（REQ-20260903-001 回退：认领即实施，网页不做对齐确认；
// REQ-20260908-010：accepted ↔ planned 置计划/移出计划均为人工排期操作；
// REQ-20260927-003：in-progress → planned 人工退回已计划——活跃 hold 由 core.setStatus 拦截；
// REQ-20261204-005：in-progress → accepted 待测试直退已接受（交回分析）——未上报的开发中
// 条目由 core.setStatus 拦截，白名单只看 from/to）
function f_boardTransitionAllowed(from, to) {
  if (from === 'submitted' && to === 'accepted') return true;
  // BUG-20261128-004：重复「移入已计划」幂等放行——setStatus 对同状态直接返回 changed:false，
  // 不写历史、不重复闭环确认记录（终端同状态本就幂等成功，网页端同口径）。
  if (from === 'planned' && to === 'planned') return true;
  if (from === 'accepted' && to === 'planned') return true; // 人工置计划（REQ-20260908-010）
  if (from === 'planned' && to === 'accepted') return true; // 人工移出计划（REQ-20260908-010）
  if (from === 'accepted' && to === 'submitted') return true; // 人工驳回接受（REQ-20260907-011）
  if (from === 'in-progress' && to === 'done') return true;
  if (from === 'in-progress' && to === 'planned') return true; // 人工退回已计划（REQ-20260927-003）
  if (from === 'in-progress' && to === 'accepted') return true; // 待测试直退已接受（REQ-20261204-005，仅已上报条目）
  // REQ-20261210-012：done → in-progress（驳回完成）边移除，已完成条目回退走「取消发布」
  return false;
}

// ---------- REQ-20260906-015 全局搜索：条目（id/标题）、条目文档正文、项目文件名 ----------

const SEARCH_MAX_HITS = 50;          // 每类结果上限，超限标记 truncated
const SEARCH_DOC_SNIPPET = 160;      // 文档命中摘要截断长度
const SEARCH_FS_MAX_DEPTH = 16;      // 文件递归深度上限（兜底防深路径/链接环）
const SEARCH_FS_MAX_ENTRIES = 20000; // 文件扫描条目上限（兜底防大项目拖垮本地服务）

// 文件名搜索：从项目根 DFS，忽略 FS_EXCLUDE（node_modules/.git）、隐藏条目与符号链接
function f_searchFiles(root, needle) {
  const hits = [];
  let scanned = 0;
  let truncated = false;
  const walk = (rel, depth) => {
    if (truncated) return;
    let names;
    try { names = fs.readdirSync(rel ? path.join(root, rel) : root); } catch { return; }
    for (const name of names) {
      if (truncated) return;
      if (name.startsWith('.') || FS_EXCLUDE.has(name)) continue;
      if (++scanned > SEARCH_FS_MAX_ENTRIES) return; // 扫描上限兜底：静默停止，不算命中截断
      const childRel = rel ? `${rel}/${name}` : name;
      let st;
      try { st = fs.lstatSync(path.join(root, childRel)); } catch { continue; }
      if (st.isSymbolicLink()) continue; // 防链接环
      if (st.isDirectory()) {
        if (depth < SEARCH_FS_MAX_DEPTH) walk(childRel, depth + 1);
        continue;
      }
      if (!st.isFile()) continue;
      if (!name.toLowerCase().includes(needle)) continue;
      hits.push({ path: childRel, size: st.size, mtime: st.mtime.toISOString() });
      if (hits.length >= SEARCH_MAX_HITS + 1) { truncated = true; return; } // 多取 1 条用于判定截断
    }
  };
  walk('', 0);
  return { hits: hits.slice(0, SEARCH_MAX_HITS), truncated };
}

// 条目文档正文搜索：跳过每篇首行 H1（单号与标题的冗余元信息），取首个匹配行
function f_searchDocs(dataDir, needle) {
  if (!dataDir) return { hits: [], truncated: false };
  const hits = [];
  let truncated = false;
  for (const st of i_listItems(dataDir)) {
    if (truncated) break;
    let dir;
    try { dir = i_resolveItemDir(dataDir, st.id).dir; } catch { continue; }
    let docs;
    try { docs = i_orderedDocs(dir); } catch { continue; }
    for (const name of docs) {
      if (truncated) break;
      let content;
      try { content = fs.readFileSync(path.join(dir, name), 'utf8'); } catch { continue; }
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith('# ')) continue; // H1 = 标题冗余，不算内容命中
        if (!lines[i].toLowerCase().includes(needle)) continue;
        hits.push({
          id: st.id,
          name,
          line: i + 1,
          text: (lines[i].trim().length > SEARCH_DOC_SNIPPET ? lines[i].trim().slice(0, SEARCH_DOC_SNIPPET) + '…' : lines[i].trim()),
        });
        if (hits.length >= SEARCH_MAX_HITS + 1) { truncated = true; break; }
        break; // 每篇文档只取首个匹配行
      }
    }
  }
  return { hits: hits.slice(0, SEARCH_MAX_HITS), truncated };
}

// 条目搜索：id 或标题大小写不敏感子串命中
function f_searchItems(dataDir, needle) {
  if (!dataDir) return { hits: [], truncated: false };
  const matched = i_listItems(dataDir)
    .filter((st) => st.id.toLowerCase().includes(needle) || String(st.title || '').toLowerCase().includes(needle))
    .map((st) => ({ id: st.id, type: st.type, title: st.title, status: st.status }));
  return { hits: matched.slice(0, SEARCH_MAX_HITS), truncated: matched.length > SEARCH_MAX_HITS };
}

function f_handleSearchApi(res, u, root, dataDir) {
  const q = String(u.searchParams.get('q') || '').trim();
  const lower = q.toLowerCase();
  if (!lower) return f_sendJson(res, 200, { q, items: [], docs: [], files: [], truncated: [] });

  const items = f_searchItems(dataDir, lower);
  const docs = f_searchDocs(dataDir, lower);
  const files = f_searchFiles(root, lower);
  const truncated = [
    ...(items.truncated ? ['items'] : []),
    ...(docs.truncated ? ['docs'] : []),
    ...(files.truncated ? ['files'] : []),
  ];
  return f_sendJson(res, 200, {
    q,
    items: items.hits,
    docs: docs.hits,
    files: files.hits,
    truncated,
  });
}


// ---------- Codex 自动派发（REQ-20260906-003）：调度器中心 ----------

const HUB = i_createHub();               // 首期全服务自动实施并发固定 1
const schedulers = new Map();          // 项目根 → scheduler（懒建 + 建即恢复核对）
const ATB_CLI_ABS = fileURLToPath(new URL('./atb.mjs', import.meta.url));

// REQ-20260920-004 命令模块：per-root 单在途执行（会话内内存口径，服务重启即丢）。
// stdout / stderr 各上限 512 KiB（超限截断并标记，防长输出撑爆内存与响应体）。
const cliRuns = new Map(); // 项目根 → 最近一次执行 job（running 期间占位实现同项目互斥）
const CLI_OUTPUT_MAX_BYTES = 512 * 1024;

function f_schedulerFor(root) {
  if (!schedulers.has(root)) {
    const dataDir = i_dataDirFrom(root);
    if (!dataDir) throw new i_AtbError(`项目未初始化看板，无法使用自动派发：${root}`);
    const s = i_createScheduler({
      projectRoot: root,
      dataDir,
      hub: HUB,
      atbCliPath: ATB_CLI_ABS,
      cli: {}, // 生产形态：目标 CLI 取自项目设置（settings.codex.cliPath / 自动探测）
      tickMs: Number(process.env.ATB_TICK_MS || 4000),
      cancelGraceMs: Number(process.env.ATB_CANCEL_GRACE_MS || 10_000),
      settleMs: Number(process.env.ATB_SETTLE_MS || 1500),
    });
    s.recover(); // 服务重启后先核对账本/锁/进程/上报，再决定是否继续取单
    s.start();
    schedulers.set(root, s);
  }
  return schedulers.get(root);
}

// 静态预检（不发模型请求）：CLI/版本/项目/工具/配置
function f_staticPreflight(root, dataDir) {
  const settings = i_loadSettings(dataDir);
  const cliPath = settings.codex.cliPathExplicit ? settings.codex.cliPath : i_detectCli();
  const checks = i_checkCodexEnvironment({ cliPath, projectRoot: root, dataDir, allowNonGit: settings.codex.allowNonGit });
  const cliOk = checks.find((c) => c.id === 'cli').ok;
  checks.push({ id: 'project', ok: !!dataDir && fs.existsSync(root), label: '项目与看板数据目录', detail: root });
  let atbOk = false;
  try { atbOk = fs.statSync(ATB_CLI_ABS).isFile(); } catch { atbOk = false; } // 探测失败（入口缺失/不可读）：按检查不通过处理，预检结果如实呈现
  checks.push({ id: 'atb-cli', ok: atbOk, label: 'atb 工具入口', detail: ATB_CLI_ABS });
  const c = settings.codex;
  const validConf = Number.isInteger(c.timeoutMin) && c.timeoutMin >= 5 && c.timeoutMin <= 240
    && Number.isInteger(c.retries) && c.retries >= 0 && c.retries <= 3;
  checks.push({ id: 'config', ok: validConf, label: '运行配置合法', detail: `单项时限 ${c.timeoutMin} 分钟 · 网络重试 ${c.retries} 次 · 重启续跑 ${c.resumeAfterRestart ? '开' : '关'}` });
  return { checks, cliPath: cliOk ? cliPath : null, allOk: checks.every((x) => x.ok), note: '以上为静态检查，不向模型发送请求，也未验证登录、CLI 沙箱写入权限和模型可达性；模型可达性请用「验证模型可达」按钮单独触发' };
}

// 最小模型验证（REQ-20260906-024 升级）：真实发起一次极小 codex exec（用户显式触发才调用，消耗一次模型请求）。
// 与正式运行共用同一解析与参数构造（M07）：待验证选择 → 解析快照 → startCodexExec 显式传参；
// 验证结果绑定模型/强度/配置指纹持久化，配置变化后前端标注「需要重新验证」。
async function f_modelPreflight(root, dataDir, cliPath, bodySelection = null) {
  const started = Date.now();
  const settings = i_loadSettings(dataDir);
  const allowNonGit = settings.codex.allowNonGit;
  // 解析优先级与调度一致：请求携带选择 > 项目设置 > 继承（不因验证放宽规则）
  const eff = i_effectiveSelection({ projectSelection: bodySelection || settings.codex.modelSelection });
  const catalog = i_loadModelCatalog({ cliPath, cwd: root, noCache: true });
  let model = null;
  if (eff.selection.mode === 'explicit') {
    const snap = i_buildModelSnapshot({ selection: eff.selection, source: eff.source, catalog, cliVersion: i_probeCliVersion(cliPath) });
    if (!snap.ok) return { ok: false, error: snap.error, stage: 'resolve' };
    model = snap;
  } else {
    const layers = i_readModelConfigLayers({ projectRoot: root });
    const inherit = i_resolveInheritedModel(layers);
    const snap = i_buildModelSnapshot({ selection: { mode: 'inherit' }, source: 'inherit', inherit, catalog, layers, cliVersion: i_probeCliVersion(cliPath) });
    if (!snap.ok) return { ok: false, error: snap.error, stage: 'resolve' };
    model = snap;
  }
  const snapshot = model.snapshot;
  const finalFile = path.join(os.tmpdir(), `atb-model-preflight-${process.pid}.md`);
  const handle = i_startCodexExec({
    cliPath,
    projectRoot: root,
    allowNonGit,
    prompt: '请只回复两个字：可达',
    finalMessageFile: finalFile,
    model: snapshot.modelId,
    reasoningEffort: snapshot.reasoningEffort,
    timeoutMs: 90_000,
    cancelGraceMs: 5000,
    settleMs: 1000,
  });
  const res = await handle.promise;
  const finalMsg = fs.existsSync(finalFile) ? fs.readFileSync(finalFile, 'utf8').trim() : '';
  try { fs.unlinkSync(finalFile); } catch (error) { console.error(`模型验证临时文件清理失败（不阻断，验证结果照常返回）：${error && error.message ? error.message : error}`); }
  const cls = (!res.spawnError && res.code !== 0) ? i_classifyFailure(res.stderr, res.code) : null;
  const ok = !res.spawnError && res.code === 0 && !!finalMsg;
  const error = res.spawnError ? res.spawnError.message
    : res.code !== 0 ? String(res.stderr || '').split('\n').filter(Boolean).slice(-3).join('\n') : null;
  // 持久化验证结果（非敏感；绑定配置指纹，仅明确点击触发，保存/轮询不会写这里）
  try {
    const cur = i_loadSettings(dataDir);
    i_saveSettings(dataDir, {
      codex: {
        ...cur.codex,
        lastVerification: {
          modelId: snapshot.modelId, reasoningEffort: snapshot.reasoningEffort,
          configFingerprint: snapshot.configFingerprint, ok, at: new Date().toISOString(),
          error: ok ? null : String(error || '').slice(0, 800), note: cls ? `分类：${cls.kind}` : null,
        },
      },
    });
  } catch (error) { console.error(`验证结果落盘失败（不影响验证本身，结果照常返回）：${error && error.message ? error.message : error}`); }
  return {
    ok,
    stage: 'exec',
    durationMs: Date.now() - started,
    exitCode: res.code,
    threadId: res.threadId,
    model: { modelId: snapshot.modelId, reasoningEffort: snapshot.reasoningEffort, configFingerprint: snapshot.configFingerprint },
    failureKind: cls ? cls.kind : null,
    finalMessage: finalMsg || null,
    error,
  };
}

async function f_handleDispatchApi(req, res, u, pathname, root, dataDir) {
  if (req.method === 'GET' && pathname === '/api/dispatch/settings') {
    return f_sendJson(res, 200, { settings: i_loadSettings(dataDir), detectedCli: i_detectCli(), atbCli: ATB_CLI_ABS });
  }

  if (req.method === 'POST' && pathname === '/api/dispatch/settings') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    return f_sendJson(res, 200, { settings: i_saveSettings(dataDir, { codex: body.codex || {} }) });
  }

  if (req.method === 'GET' && pathname === '/api/dispatch/preflight') {
    return f_sendJson(res, 200, f_staticPreflight(root, dataDir));
  }

  if (req.method === 'POST' && pathname === '/api/dispatch/preflight/model') {
    const pre = f_staticPreflight(root, dataDir);
    if (!pre.allOk) return f_sendJson(res, 400, { error: '运行环境不可用，请先通过静态检查', checks: pre.checks });
    // REQ-20260906-024：验证使用待验证配置（请求可携带 modelSelection；缺省用项目设置/继承）
    const body = JSON.parse((await f_readBody(req)) || '{}');
    let selection = null;
    if (body.modelSelection !== undefined && body.modelSelection !== null) {
      const n = i_normalizeModelSelection(body.modelSelection);
      if (!n.ok) return f_sendJson(res, 400, { error: `modelSelection 非法：${n.error}` });
      selection = n.value;
    }
    const result = await f_modelPreflight(root, dataDir, pre.cliPath, selection);
    return f_sendJson(res, result.stage === 'resolve' && !result.ok ? 400 : 200, result);
  }

  // REQ-20260906-024：模型目录（只读能力 codex debug models；列表存在 ≠ 账户可用，不为候选逐个发请求）
  if (req.method === 'GET' && pathname === '/api/dispatch/codex/models') {
    const settings = i_loadSettings(dataDir);
    const cliPath = settings.codex.cliPathExplicit ? settings.codex.cliPath : i_detectCli();
    const catalog = i_loadModelCatalog({ cliPath, cwd: root, noCache: u.searchParams.get('refresh') === '1' });
    return f_sendJson(res, 200, {
      ...catalog,
      note: '目录来自 CLI 只读能力，代表已知模型与档位，不等于当前账户可用；账户可用性需用「验证所选模型」真实触发。',
    });
  }

  // REQ-20260906-024：继承解析展示（只读配置层；刷新按钮触发，不发模型请求）
  if (req.method === 'GET' && pathname === '/api/dispatch/codex/model-inherit') {
    const settings = i_loadSettings(dataDir);
    const cliPath = settings.codex.cliPathExplicit ? settings.codex.cliPath : i_detectCli();
    const layers = i_readModelConfigLayers({ projectRoot: root });
    const inherit = i_resolveInheritedModel(layers);
    const catalog = i_loadModelCatalog({ cliPath, cwd: root });
    return f_sendJson(res, 200, {
      inherit,
      layers: layers.map((x) => ({ kind: x.kind, path: x.path, exists: x.exists })),
      catalogOk: catalog.ok,
      catalogReason: catalog.reason || null,
      cliVersion: cliPath ? i_probeCliVersion(cliPath) : null,
      resolvedAt: new Date().toISOString(),
    });
  }

  // REQ-20260906-024：待处理记录（持久提示：刷新/切换项目/重启后仍可找到；服务重启自动恢复）
  if (req.method === 'GET' && pathname === '/api/dispatch/pending') {
    const items = i_listModelPending(dataDir, { onlyOpen: true });
    return f_sendJson(res, 200, { count: items.length, items });
  }

  if (req.method === 'POST' && pathname === '/api/dispatch/codex/toggle') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    if (body.enabled) {
      const pre = f_staticPreflight(root, dataDir);
      if (!pre.allOk) {
        return f_sendJson(res, 400, { error: '运行环境未通过检查，不能开启自动派发', checks: pre.checks });
      }
      if (!i_loadSettings(dataDir).codex.cliPathExplicit && pre.cliPath) {
        i_saveSettings(dataDir, { codex: { cliPath: pre.cliPath } });
      }
    }
    const s = f_schedulerFor(root);
    if (body.enabled) s.enable();
    else s.disable();
    return f_sendJson(res, 200, { ok: true, status: s.status() });
  }

  if (req.method === 'GET' && pathname === '/api/dispatch/status') {
    return f_sendJson(res, 200, f_schedulerFor(root).status());
  }

  if (req.method === 'POST' && pathname === '/api/dispatch/codex/stop') {
    return f_sendJson(res, 200, f_schedulerFor(root).stopCurrent());
  }

  if (req.method === 'POST' && pathname === '/api/dispatch/codex/resume-item') {
    // BUG-20260906-008：恢复必须绑定请求方当前查看的 runId，不再接受空请求体代选
    const body = JSON.parse((await f_readBody(req)) || '{}');
    if (typeof body.runId !== 'string' || !body.runId.trim()) {
      throw new i_AtbError('缺少 runId：恢复必须绑定当前查看的执行');
    }
    return f_sendJson(res, 200, f_schedulerFor(root).resumeItem(body.runId));
  }

  // REQ-20260906-024 M12：以新配置重试本项（用户主动切换模型；保存/验证不会自动触发本接口）
  if (req.method === 'POST' && pathname === '/api/dispatch/codex/retry-item') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    if (typeof body.runId !== 'string' || !body.runId.trim()) {
      throw new i_AtbError('缺少 runId：重试必须绑定当前查看的执行');
    }
    return f_sendJson(res, 200, f_schedulerFor(root).retryItemWithConfig({
      runId: body.runId,
      modelSelection: body.modelSelection ?? null,
    }));
  }

  if (req.method === 'GET' && pathname === '/api/dispatch/runs') {
    const limit = Math.min(Number(u.searchParams.get('limit') || 20) || 20, 100);
    const offset = Math.max(Number(u.searchParams.get('offset') || 0) || 0, 0);
    return f_sendJson(res, 200, dispatchStore__listRuns(dataDir, { limit, offset }));
  }

  const runMatch = pathname.match(/^\/api\/dispatch\/runs\/(run-[0-9a-zA-Z-]+)$/);
  if (runMatch && req.method === 'GET') {
    const run = i_getRun(dataDir, runMatch[1]);
    let finalSize = 0;
    try { finalSize = fs.statSync(path.join(i_runDir(dataDir, run.runId), 'final-message.md')).size; } catch { finalSize = 0; } // final-message.md 尚未生成（执行中/无最终消息）：按 0 处理
    return f_sendJson(res, 200, { ...run, finalSize });
  }

  const logMatch = pathname.match(/^\/api\/dispatch\/runs\/(run-[0-9a-zA-Z-]+)\/log$/);
  if (logMatch && req.method === 'GET') {
    const name = u.searchParams.get('name') || 'events';
    const offset = Number(u.searchParams.get('offset') || 0) || 0;
    const limit = Math.min(Number(u.searchParams.get('limit') || 64 * 1024) || 64 * 1024, 256 * 1024);
    return f_sendJson(res, 200, i_readLog(dataDir, logMatch[1], name, { offset, limit }));
  }

  return null;
}

// ---------- 需求完善（REQ-20260907-003）：codex 逐项后台执行器 + HTTP API ----------
// 完善只编辑条目 markdown（涉及 UI 的需求另可建约定的 ui-demo.html 演示，REQ-20260908-021）：
// 不占项目实施互斥（impl.lock），与实施批次/Codex 实施互不影响；
// refine 互斥（refine.lock）与 zcode 子 Agent 共用（被占时稍后重试）；项目内 codex 完善并发 1。

const refineRunners = new Map(); // 项目根 → runner





// REQ-20260913-001 构建模块接口（版本管理 + 分支浏览与同步；绑定 ?project=）：
// REQ-20261215-004 起版本计划按版本号组织：候选 / 手选条目 / 挑选合并机制整体删除
//（GET /api/build/candidates、POST /api/build/version/{save,items,merge} 端点不再注册，
// 请求落入未知接口统一 404），版本范围自动为当前已合入条目。
//   GET  /api/build/state             汇总：initialized / isRepo / currentBranch / versions（merging 恢复后读取；
//                                    BUG-20260917-001：每版本附 release 发布汇总，任一 succeeded 发布运行 → published；
//                                    REQ-20261215-004：每版本附 stability 稳定性落盘结果（无落盘时按
//                                    「创建即观察」口径补判定，SPEC-10）；未发布版本 items 动态装配为
//                                    当前已合入条目、已发布版本读 items.json（SPEC-03 / SPEC-24））
//   GET  /api/build/changelog         REQ-20261215-004（SPEC-05 / SPEC-06）：?id= 版本计划编号，
//                                    可选 &lang=en；按版本号取项目根 CHANGELOG.md（英文
//                                    CHANGELOG_en.md）对应段；没有该版本号段返回 missing:true
//   GET  /api/build/release-diff      REQ-20261215-004（SPEC-17 / SPEC-18）：?id= 版本计划编号；
//                                    以 main 为基准列 dev 相对 main 的发布文件对比，按
//                                    配置变更 / 公开接口变更 / 产品文档变更三类分组；
//                                    REQ-20261216-018：三类识别改为技术栈默认规则（读项目
//                                    package.json / Package.swift）+ 手动补充，另返回
//                                    extra（未归类变更文件）/ manual（补充清单）/ stack（识别
//                                    结果与提示）；可选 &path= 取单文件行内差异
//   POST /api/build/release-diff/prompt  REQ-20261216-017（SPEC-02）：body { id=版本计划编号 }；
//                                    服务端按版本计划生成变更分析提示词，返回 { prompt }
//                                    （前端不自行拼装业务事实；编号非法 / 不存在 → 400）
//   POST /api/build/release-diff/declare    REQ-20261216-018：补充 / 改分类（{ paths, category }）；
//                                    REQ-20261218-017：看板条目数据目录（agent-team-board/data）
//                                    下的路径拒绝（400）
//   POST /api/build/release-diff/undeclare  REQ-20261216-018：移出补充清单（{ paths }）
//   POST /api/build/release-diff/preview-dir REQ-20261218-017（SPEC-02 / SPEC-03）：按目录
//                                    预览变更文件（{ id, directory } → { directory, paths,
//                                    total }，含子目录；清单对比同源、看板数据目录已排除；
//                                    无匹配返回空清单，不写任何数据）
//   GET  /api/build/feature-flags     REQ-20261211-007 特性开关登记清单（只读）：登记文件缺失按
//                                    空清单（{ flags: [] }）；损坏返回 200 + { error }（面板
//                                    失败态，不阻断版本计划创建）
//   POST /api/build/version           创建版本计划（REQ-20261215-004 SPEC-01 ～ SPEC-03：只填版本号；
//                                    范围自动为当前已合入条目；创建即判定稳定性并落盘，稳定触发
//                                    第 1 次发布检查需求）
//   POST /api/build/version/delete    删除版本（REQ-20260913-004 显式确认后调用；draft/failed/merged 可删，
//                                    merging 409 拒绝；整目录移除，前端删除后统一刷新）
//   （REQ-20261220-008：/api/build/branches、/api/build/branch-log、/api/build/sync、
//    /api/build/push 四个分支浏览专属端点随页签退役，未命中走静态资源未命中 404 口径）
async function f_handleBuildApi(req, res, u, pathname, root, dataDir) {
  const notFound = () => f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  // 冲突类（409）：合并重入 / 锁定态操作
  const runPost = async (fn) => {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      // 所有版本写接口共用成功发布校验，陈旧页面与已打开表单也不能绕过。
      // REQ-20260929-002：已发布守卫迁至 build-store（确认动作直接写版本计划发布态）。
      if (dataDir && body.id) i_assertUnpublished(dataDir, body.id);
      return await fn(body);
    } catch (e) {
      if (e instanceof i_BuildConflictError) {
        return f_sendJson(res, 409, { error: e.message, conflict: true });
      }
      throw e; // AtbError → 外层统一 400；其余 → 500
    }
  };
  const requireBoard = () => {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    return dataDir;
  };
  // REQ-20261215-004：已发布版本条目清单固化文件（items.json）读取——缺失 / 损坏返回 null，
  // 读取方回退版本记录自带清单（不虚构固化结果）。
  const f_readVersionItemsJson = (board, id) => {
    try {
      const raw = fs.readFileSync(path.join(board, 'runtime', 'builds', 'versions', String(id || ''), 'items.json'), 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.items) ? parsed.items : null;
    } catch { return null; }
  };

  if (req.method === 'GET' && pathname === '/api/build/state') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    try { i_recoverMerging(dataDir); } catch (error) { console.error(`合并中断恢复跳过（数据目录异常，不阻塞读取）：${error && error.message ? error.message : error}`); }
    const branches = i_listBranches(root);
    // BUG-20260917-001：按 bldId 附各版本发布汇总（→ release.published）；读取异常降级为无标识。
    let releaseMap = new Map();
    try { releaseMap = i_publishedByBld(dataDir); } catch { releaseMap = new Map(); }
    // REQ-20261215-004（SPEC-10）：读取兜底——stability 落盘缺失（按「创建即观察」口径补判定，
    // 稳定同样触发第 1 次发布检查需求）或与当前条目状态不一致（陈旧，BUG-20261219-001：典型为
    // CLI 合回落账遗留的旧未稳定判定）时重新判定并落盘；判定一致时零写入（stability.at 与版本
    // 记录 updatedAt 保持原值），单版本失败不阻塞读取。（SPEC-03 / SPEC-24）未发布版本的范围
    // 自动为当前已合入条目（动态装配）；已发布版本读版本计划目录 items.json 固化结果（缺失回退
    // 版本记录自带清单）。BUG-20261219-009：整次读取共用一份项目级判定上下文（关联索引与
    // dev 可达集合各查一次，合入判定为项目级结论），项目级 Git 查询次数不随版本数增长。
    const ctx = i_mergedContext(dataDir, root);
    const versions = [];
    for (const v0 of i_listVersions(dataDir)) {
      let v = v0;
      try { v = i_backfillVersionStability(dataDir, root, v0, { ctx }) || v0; } catch (error) { console.error(`版本 ${v0 && v0.id} 稳定性兜底判定失败（不阻塞读取）：${error && error.message ? error.message : error}`); }
      const released = i_isReleased(v, dataDir);
      let items = v.items;
      if (!released) {
        try { items = i_mergedScope(dataDir, root, ctx); } catch (error) { console.error(`版本 ${v.id} 范围装配失败（保留计划清单）：${error && error.message ? error.message : error}`); }
      } else {
        const fixed = f_readVersionItemsJson(dataDir, v.id);
        if (fixed) items = fixed;
      }
      versions.push({
        ...v,
        items,
        released,
        // REQ-20260922-006 发布时间：顶层 releasedAt（存量已推送计划按 release.pushedAt 回退）。
        releasedAt: v.releasedAt || (v.release && v.release.pushedAt) || null,
        release: releaseMap.get(v.id) || null,
      });
    }
    return f_sendJson(res, 200, {
      initialized: true,
      isRepo: branches.isRepo,
      currentBranch: branches.current,
      versions,
      statusLabels: i_VERSION_STATUS_LABEL,
    });
  }
  // REQ-20261211-007（SC-4）：特性开关登记清单只读接口——版本计划创建面板的提示区数据源。
  // 文件缺失按空清单（面板空态不显示提示区）；文件损坏不当作接口故障（200 + error 字段，
  // 面板显示失败态且不阻断版本计划创建，README SC-4 异常流程口径）。
  if (req.method === 'GET' && pathname === '/api/build/feature-flags') {
    const board = requireBoard();
    const registry = i_readFeatureFlagRegistry(board);
    if (registry.state === 'broken') return f_sendJson(res, 200, { error: registry.reason });
    return f_sendJson(res, 200, { flags: registry.flags });
  }
  // REQ-20261215-004（SPEC-01 ～ SPEC-03）：创建版本计划只填版本号——不再填名称、不再手选
  // 条目；范围自动为当前已合入条目（待测试中已合入，含全部关联提交）。创建即判定稳定性并
  // 落盘（SPEC-10）；创建时就已稳定的同样触发第 1 次发布检查需求（SPEC-11）。判定失败不
  // 阻断创建（留日志，下一次条目状态变化或读取兜底重新判定）。
  if (req.method === 'POST' && pathname === '/api/build/version') {
    return runPost(async (body) => {
      const board = requireBoard();
      if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再创建版本计划');
      const scope = i_mergedScope(board, root);
      const version = i_createVersion(board, {
        items: scope,
        // REQ-20260916-005：版本计划合并目标按主分支解析结果记录（仅 master 历史仓库
        // 为 'master'；两者皆无时缺省 main，发布合并按补建口径处理）。
        targetBranch: i_resolveMainBranch(root) || i_TARGET_BRANCH,
        // REQ-20260922-006：版本号（x.y.z）可选传入；空 / 缺省由数据层自动分配，
        // 非法格式与重复由数据层校验报错（AtbError → 400）。
        version: body.version,
        by: 'board',
      });
      try { i_evaluateVersionStability(board, root, version, { atCreate: true }); } catch (error) { console.error(`版本 ${version.id} 创建时稳定性判定失败（不阻断创建）：${error && error.message ? error.message : error}`); }
      return f_sendJson(res, 200, { version: i_readVersion(board, version.id) });
    });
  }
  // REQ-20261215-004（SPEC-05 / SPEC-06）：变更记录引用——按版本号取项目根 CHANGELOG.md
  //（英文界面读 CHANGELOG_en.md）对应段；只读引用、不提供编辑。没有该版本号段返回
  // missing:true（页面显示「变更记录尚未生成」），不带任何变更内容。
  // REQ-20261218-015：对应语言文件不存在时按语言回退读另一语言文件（数据层口径见
  // i_changelogSection）；成功响应带 file 字段（实际读到的文件名），页面标题的来源文件名据此展示。
  if (req.method === 'GET' && pathname === '/api/build/changelog') {
    const board = requireBoard();
    const id = u.searchParams.get('id') || '';
    const lang = u.searchParams.get('lang') || '';
    const v = i_readVersion(board, id);
    const section = i_changelogSection(root, v.version, lang);
    if (section.missing) return f_sendJson(res, 200, { missing: true });
    return f_sendJson(res, 200, { text: section.text, file: section.file });
  }
  // REQ-20261215-004（SPEC-17 / SPEC-18）：清单对比——以 main 为基准列 dev 相对 main 的
  // 发布文件对比，按 配置变更 / 公开接口变更 / 产品文档变更 三类分组；内部实现与开发用
  // 测试不列入。可选 &path= 取单文件行内差异（面板内直接展示，不用弹层）。
  // BUG-20261218-021：比较基准经 i_releaseAnchorsOf 解析——未发布版本保持「目标分支 vs dev」
  // 实时口径；已发布版本按发布锚点（发布前 main 提交 / 相邻版本标签）还原发布时差异，
  // 无法还原时单文件差异返回空串（无可比内容，页面由提示行说明）。
  // 版本计划编号非法 / 不存在由数据层报错（400）。
  if (req.method === 'GET' && pathname === '/api/build/release-diff') {
    const board = requireBoard();
    const id = u.searchParams.get('id') || '';
    const filePath = u.searchParams.get('path');
    if (filePath != null) {
      const v = i_readVersion(board, id);
      const anchors = i_releaseAnchorsOf(board, root, v);
      const text = anchors.mode === 'unavailable' ? '' : i_releaseDiffFileText(root, { mainRef: anchors.mainRef, devRef: anchors.devRef, path: filePath });
      return f_sendJson(res, 200, { path: filePath, text });
    }
    return f_sendJson(res, 200, i_releaseDiffOfVersion(board, root, id));
  }

  // REQ-20261216-017（SPEC-02）：清单对比「复制分析提示词」——服务端按版本计划生成变更分析
  // 提示词，返回 { prompt }；版本计划编号非法 / 不存在由数据层报错（400，与 GET release-diff
  // 同口径）。只读生成、无写副作用，不走 runPost 的已发布守卫（已发布版本在界面随只读锁
  // 禁用入口；接口本身不修改任何数据）。
  if (req.method === 'POST' && pathname === '/api/build/release-diff/prompt') {
    const board = requireBoard();
    const body = JSON.parse((await f_readBody(req)) || '{}');
    return f_sendJson(res, 200, i_releaseDiffPrompt(board, root, String(body.id || '')));
  }

  // REQ-20261216-018（SPEC-05 ～ SPEC-07）：清单对比手动补充声明——按项目落盘、跨版本沿用。
  //   POST /api/build/release-diff/declare    { paths: [...], category } 添加 / 改分类
  //   POST /api/build/release-diff/undeclare  { paths: [...] } 移出补充清单
  // 路径只收仓库根相对（绝对 / 含 .. 拒绝 400）；补充清单不绑定版本计划，与已发布校验无关。
  if (req.method === 'POST' && pathname === '/api/build/release-diff/declare') {
    return runPost((body) => {
      const board = requireBoard();
      return f_sendJson(res, 200, i_declareFiles(board, root, Array.isArray(body.paths) ? body.paths : [], String(body.category || '')));
    });
  }
  if (req.method === 'POST' && pathname === '/api/build/release-diff/undeclare') {
    return runPost((body) => {
      const board = requireBoard();
      return f_sendJson(res, 200, i_undeclareFiles(board, root, Array.isArray(body.paths) ? body.paths : []));
    });
  }

  // REQ-20261218-017（SPEC-02 ～ SPEC-03）：清单对比「按目录批量添加」的目录预览——
  // body { id=版本计划编号, directory=仓库根相对目录 }，返回 { directory, paths, total }
  //（新增 / 修改 / 删除沿用对比里的路径与状态，含子目录与删除文件旧路径；看板数据目录已在
  // 对比层排除）。只读、无写副作用，不走 runPost 的已发布守卫（同 prompt 口径）；空值 /
  // 越界 / 看板目录 / 目录不存在由数据层报错（400），目录存在但无匹配变更返回空清单
  //（界面显示空态、确认不可用）。
  // REQ-20261220-009（SPEC-01）：id 省略时为项目级口径（main..dev，无版本计划上下文）——
  // 设置「清单对比补充文件」分区的目录预览复用同一接口，行为契约与版本计划口径一致。
  if (req.method === 'POST' && pathname === '/api/build/release-diff/preview-dir') {
    const board = requireBoard();
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const verId = String(body.id || '');
    return f_sendJson(res, 200, verId
      ? i_releaseDiffPreviewDir(board, root, verId, String(body.directory || ''))
      : i_releaseDiffPreviewDirOfProject(board, root, String(body.directory || '')));
  }

  // REQ-20261220-009（SPEC-01）：设置「清单对比补充文件」分区的数据读取——项目级未归类候选
  //（与清单对比 extra 同源：同一 f_releaseDiff、同一排除规则，main..dev 口径）+ 补充清单
  //（含「仓库中暂无此路径」标注所需的 exists）。只读、无写副作用。
  if (req.method === 'GET' && pathname === '/api/build/release-diff/declares') {
    const board = requireBoard();
    return f_sendJson(res, 200, i_releaseDiffOfProject(board, root));
  }

  // REQ-20260913-004 删除版本：POST + JSON 范式（对齐 /api/batch/delete）。透传数据层结果与
  // 错误（BuildConflictError → 409，经 runPost）；删除后的最新版本状态由前端统一刷新 /state。
  if (req.method === 'POST' && pathname === '/api/build/version/delete') {
    return runPost((body) => {
      const board = requireBoard();
      return f_sendJson(res, 200, i_deleteVersion(board, String(body.id || '')));
    });
  }

  /* ---------- REQ-20260929-004 版本计划内测（TestFlight）与上架（ASC）流程 ----------
     仅上架目标为 App Store 时有意义（目标为「不涉及」时推送 / 自动配置接口直接 400 提示）。
     推送为 fire-and-forget 异步执行（内存 active 防重复触发），进度经 publish-plan 轮询读取
    （状态落版本记录，服务重启后 recover 置 failed 可重试，不重复执行已开始的阶段）。
     已发布锁定由 runPost 的 assertUnpublished 统一承担（body.id → 409）。 */

  const betaTargetOf = () => {
    let config = {};
    try { config = i_readConfig(); } catch { config = {}; } // 配置读取失败：按空配置处理，releaseTargetOf 落默认 none
    return i_releaseTargetOf(config, path.basename(root || ''));
  };

  if (req.method === 'POST' && pathname === '/api/build/version/beta/push') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, String(body.id || ''));
      if (betaTargetOf() !== 'app-store') throw new i_AtbError('上架目标位置为「不涉及」，无需内测（设置 → 上架目标切换为 App Store）');
      // REQ-20260930-003：版本号锁定版本计划——服务端强制取计划值，请求携带不同 version
      // 一律拒绝（防绕过界面直改）；不再接收外部 whatsNew（What's New 由 CHANGELOG 自动同步）。
      const version = i_planVersionOf(v);
      if (!version) throw new i_AtbError('版本计划缺少版本号（x.y.z），无法推送内测：请先在版本计划中填写版本号');
      i_assertPlanVersion({ given: body.version, plan: version });
      // 异步启动（不 await）：进度与结果经 publish-plan 轮询读取；阶段失败已由 runBetaPush 落
      // v.beta.error（不 reject），此处兜底捕获防未处理拒绝。
      void i_runBetaPush({
        dataDir: board, verId: v.id, projectRoot: root,
        version, build: body.build ?? null,
        adapter: i_createBetaAdapter(),
      }).catch(() => {});
      return f_sendJson(res, 200, { ok: true, beta: i_betaView(i_readVersion(board, v.id)) });
    });
  }

  // REQ-20260930-004 重新上传新构建（testing / failed 态）：前置校验同步执行（未推送过 /
  // 已完成 / 执行中 → 4xx 明确反馈，不静默吞掉——fire-and-forget 的异步错误不进响应），
  // 版本号锁定版本计划与 push 同口径；不接收外部 build（构建号自动生成、必异于上一构建号）。
  if (req.method === 'POST' && pathname === '/api/build/version/beta/rebuild') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, String(body.id || ''));
      if (betaTargetOf() !== 'app-store') throw new i_AtbError('上架目标位置为「不涉及」，无需内测（设置 → 上架目标切换为 App Store）');
      const version = i_planVersionOf(v);
      if (!version) throw new i_AtbError('版本计划缺少版本号（x.y.z），无法推送内测：请先在版本计划中填写版本号');
      i_assertPlanVersion({ given: body.version, plan: version });
      i_assertBetaRebuildable(board, v.id);
      // 异步启动（不 await）：阶段进度经 publish-plan 轮询读取；上一构建号 / uploadId 由
      // runBetaPush 轮替成功时落 v.beta.buildHistory 留痕。
      void i_runBetaPush({
        dataDir: board, verId: v.id, projectRoot: root,
        version, rebuild: true,
        adapter: i_createBetaAdapter(),
      }).catch(() => {});
      return f_sendJson(res, 200, { ok: true, beta: i_betaView(i_readVersion(board, v.id)) });
    });
  }

  if (req.method === 'POST' && pathname === '/api/build/version/beta/info') {
    return runPost(async (body) => {
      const board = requireBoard();
      const v = i_readVersion(board, String(body.id || ''));
      // REQ-20260930-003：版本信息同步改为 CHANGELOG 驱动——版本号服务端强制取版本计划值
      //（拒不同值），What's New 自动解析项目根 CHANGELOG.md 当前版本小节写入 ASC（未找到
      // 小节如实提示、不写空文本；失败可重试）。
      const version = i_planVersionOf(v);
      if (!version) throw new i_AtbError('版本计划缺少版本号（x.y.z），无法同步版本信息：请先在版本计划中填写版本号');
      i_assertPlanVersion({ given: body.version, plan: version });
      await i_syncWhatsNewFromChangelog({
        dataDir: board, verId: v.id, projectRoot: root, version,
        adapter: i_createBetaAdapter(),
      });
      return f_sendJson(res, 200, { ok: true, beta: i_betaView(i_readVersion(board, v.id)) });
    });
  }

  if (req.method === 'POST' && pathname === '/api/build/version/beta/complete') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_completeBeta(board, String(body.id || ''));
      return f_sendJson(res, 200, { ok: true, version: v, beta: i_betaView(v) });
    });
  }

  // REQ-20260930-002 签名能力预检失败的一键修复：显式确认门槛（confirm=true 由前端确认弹窗
  // 带出，流程函数内再校验——无确认不发生任何账号变更）；修复后自动重跑预检，通过且无人工项
  // 才自动续跑内测推送（沿用上次推送的版本号 / build / What's New）。
  if (req.method === 'POST' && pathname === '/api/build/version/beta/fix-capabilities') {
    return runPost(async (body) => {
      const board = requireBoard();
      const v = i_readVersion(board, String(body.id || ''));
      if (betaTargetOf() !== 'app-store') throw new i_AtbError('上架目标位置为「不涉及」，无需内测（设置 → 上架目标切换为 App Store）');
      const fix = await i_fixBetaCapabilities({
        dataDir: board, verId: v.id, projectRoot: root, confirm: body.confirm === true,
        adapter: i_createBetaAdapter(),
      });
      if (fix.autoContinue === true) {
        const prev = i_readVersion(board, v.id).beta || {};
        // REQ-20260930-003：续跑版本号同取版本计划值（锁定口径）；build 沿用上次构建号。
        const resumeVersion = i_planVersionOf(v) || prev.version;
        void i_runBetaPush({
          dataDir: board, verId: v.id, projectRoot: root,
          version: resumeVersion, build: prev.build ?? null,
          adapter: i_createBetaAdapter(),
        }).catch(() => {});
      }
      return f_sendJson(res, 200, { ok: true, fix, beta: i_betaView(i_readVersion(board, v.id)) });
    });
  }

  if (req.method === 'POST' && pathname === '/api/build/version/storefront/run') {
    return runPost(async (body) => {
      const board = requireBoard();
      const v = i_readVersion(board, String(body.id || ''));
      if (betaTargetOf() !== 'app-store') throw new i_AtbError('上架目标位置为「不涉及」，无需自动配置上架（设置 → 上架目标切换为 App Store）');
      const storefront = await i_runStorefront({ dataDir: board, verId: v.id, adapter: i_createBetaAdapter() });
      return f_sendJson(res, 200, { ok: true, storefront });
    });
  }

  /* ---------- REQ-20260920-003 发布流程：计划总览 / 文档 / 正式发布 ---------- */

  const docReadFile = (f) => {
    try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return null; }
  };
  // REQ-20260921-012 基准变更检测注入：磁盘 mtimeMs（读不到 → null 不回退）。
  const docStatFile = (f) => {
    try { return fs.statSync(path.join(root, f)).mtimeMs; } catch { return null; }
  };
  // REQ-20260921-012 统一装配：两阶段七态求值（AI 总结 + AI 翻译账本标记 + mtime 基准检测）。
  // 所有文档编写步求值入口（publish-plan / docs / langs / review / save / commit / 轮询）
  // 共用同一口径，检测随每次求值读盘发生，不依赖审查界面保存按钮。
  const docsFlowOf = (board, v) => i_evaluateDocsFlow(
    v,
    docReadFile,
    {
      ...i_summaryMarksForVer(board, v.id),
      ...i_translateMarksForVer(board, v.id),
    },
    { statFile: docStatFile },
  );

  // BUG-20260925-002：校对 run 视图 + 决断持久化字段（decisions，前端重播种事实源）+
  // 上一轮已决断数（supersededDecided：新 run 旧决断失效的前端可感知提示依据）。
  const docsCheckView = (dir, verId) => {
    const run = i_latestCheckRun(dir, verId);
    if (!run) return null;
    return {
      ...i_checkRunView(run),
      supersededDecided: i_supersededCheckDecisionCount(dir, verId, run.runId),
    };
  };
  // REQ-20261201-007 技能文档视图：检测清单（每次求值读盘，文件增减即时反映）+ 该版本最新一轮
  // AI 技能核对（建议 / 决断 / 每行状态）。没有技能时 docs 为空数组、前端按空态渲染。
  const skillsViewOf = (dir, verId) => {
    const docs = i_detectSkillDocs(root);
    return { docs, check: i_skillsCheckView(i_latestSkillsCheckRun(dir, verId), docs) };
  };

  // REQ-20261201-006：API 接口文档块视图——检测清单 + 该版本最新一轮查漏补缺视图；
  // 定稿行状态按版本计划 customDocs 里是否已登记对应 KEY 判定（精确大小写 API-export / API-bin）。
  const apiDocsViewOf = (dir, v) => {
    const detect = i_detectApiDocs(root);
    const finalized = i_customDocsOf(v);
    const finalizedFiles = { 'API-export': 'API-export.md', 'API-bin': 'API-bin.md' };
    const done = Object.entries(finalizedFiles).filter(([key]) => finalized.includes(key)).map(([, file]) => file);
    return i_apiDocsView(i_latestApiDocsRun(dir, v.id), detect, { finalizedFiles: done });
  };

  // GET /api/build/publish-plan?id=：五步导航装配（版本号 / 步骤门禁 / 文档状态 / AI 总结与
  // 官网提示词 / 合并影响分析 / 当前分支与主分支 / 发布状态），只读。
  // REQ-20260921-008：新增 docsFlow（八文件四态求值：未总结/正在总结/已总结待审核/已审核）与
  // summary（该版本最新 AI 总结 run 视图）；docsPrompt 移除（提示词改由 docs-summary/start
  // 按需生成——须带回执 runId）。
  if (req.method === 'GET' && pathname === '/api/build/publish-plan') {
    const board = requireBoard();
    // REQ-20260929-004 内测中断恢复（惰性）：pushing / processing 且无内存活动 → 置 failed
    //（可重试；重试先查询已有上传，不重复上传），再读最新版本记录装配。
    try { i_recoverBeta(board); } catch (error) { console.error(`内测中断恢复跳过（不阻塞总览，版本记录读取由下方兜底）：${error && error.message ? error.message : error}`); }
    let v = i_readVersion(board, String(u.searchParams.get('id') || ''));
    const docsEval = i_evaluateDocsState(v, docReadFile);
    // REQ-20261215-004：逐提交合并影响分析随「挑选合并」机制删除——本装配不再计算，
    // mergeAnalysis / analysisError 恒空（发布改由一键发布十三步动作清单执行）。
    const mergeAnalysis = null;
    const analysisError = null;
    const branches = i_listBranches(root);
    let config = {};
    try { config = i_readConfig(); } catch { config = {}; } // 配置读取失败：按空配置处理（上架目标缺省 none），不阻塞总览
    // REQ-20260929-004 上架目标：按项目读取全局配置（缺省 none，行为与现状一致）；目标为
    // App Store 时页签为六步（内测）并透出内测 / 上架状态视图供前端渲染。恢复可能已改写
    // 版本记录（v.beta 状态），重读一次再装配。
    const releaseTarget = i_releaseTargetOf(config, path.basename(root || ''));
    v = i_readVersion(board, v.id);
    return f_sendJson(res, 200, {
      version: v,
      // REQ-20260922-006：版本号优先取计划的 x.y.z 字段；存量计划（无 version 字段）
      // 回退计划编号派生口径（YYYYMMDD-NNN）。
      versionNumber: v.version || i_versionNumberOf(v.id),
      langs: i_docLangsOf(v), // REQ-20260921-010 文档语言集（缺省 cn,en）
      customDocs: i_customDocsOf(v), // REQ-20260922-003 自定义文档清单（缺省空，回显）
      // REQ-20261201-008 包含教程标记（新建计划 true；存量计划 false——前端清单 / 文案按它展开）
      guide: i_hasGuideOf(v),
      // BUG-20260928-015：门禁 released 以 isReleased(v, board) 兜底口径传入（确认运行
      // failed / canceled 不锁范围）；REQ-20260929-004 第四参：六步门禁（App Store 目标）
      // + 内测完成门禁（v.beta.completedAt）。
      steps: i_publishStepsState(v, docsEval, i_isReleased(v, board), {
        releaseTarget,
        betaDone: !!(v.beta && v.beta.completedAt),
      }),
      // REQ-20260929-004：上架目标 / 内测任务视图 / 上架区域视图（六步联动数据源）。
      releaseTarget,
      beta: i_betaView(v),
      storefront: i_storefrontView(v),
      docs: docsEval,
      docsFlow: docsFlowOf(dataDir, v),
      summary: i_summaryRunView(i_latestSummaryRun(dataDir, v.id)),
      // REQ-20260921-012：AI 翻译 run 视图（阶段二进度，文档编写页 / 任务模块）
      translate: i_translateRunView(i_latestTranslateRun(dataDir, v.id)),
      // REQ-20260924-001：AI 校对 run 视图（默认语言错别字与行文规范核查结果，BUG-20260926-002）；
      // BUG-20260925-002：decisions（决断账本）与 supersededDecided（上一轮决断数）随视图透出
      docsCheck: docsCheckView(dataDir, v.id),
      // REQ-20261201-007：技能及配套文档清单 + AI 技能核对视图（文档与翻译页技能文档块 / 合并步门禁提示）
      skillsDocs: skillsViewOf(dataDir, v.id).docs,
      skillsCheck: skillsViewOf(dataDir, v.id).check,
      // REQ-20261201-006：API 接口文档块视图（检测清单 + 最新查漏补缺轮 + 定稿状态；初稿不入发布文档清单）
      apiDocs: apiDocsViewOf(dataDir, v),
      // BUG-20260928-006：官网提示词版本号同源——传入计划 x.y.z version（存量计划无该字段时
      // 由构建函数回退计划编号派生口径），与 versionNumber 展示口径一致（REQ-20260922-006）。
      sitePrompt: config.homepageRepoRoot
        ? i_buildSiteWritingPrompt({ projectRoot: root, siteRoot: config.homepageRepoRoot, planId: v.id, baseline: v.merge?.mainSha || null, version: v.version || null })
        : null,
      siteRepoRoot: config.homepageRepoRoot || null,
      // REQ-20260926-002：隔离分析不再有 blocked / exempted（混合提交阻断移除）；shared
      // 如实透传（共享提交按 hash 去重只执行一次），perItem 保留未选祖先明细（只读参考，
      // 不再渲染为必须纳入的依赖）。REQ-20260927-004：docAncestors（发布文档祖先，按 hash
      // 去重附归属条目）随响应透出，前端折叠行单独展示（随「文档合并」步处理，不随挑选合并）。
      mergeAnalysis: mergeAnalysis ? { notes: mergeAnalysis.notes, perItem: mergeAnalysis.perItem, shared: mergeAnalysis.shared, docAncestors: mergeAnalysis.docAncestors } : null,
      analysisError,
      currentBranch: branches.current,
      mainBranch: branches.mainBranch,
      remotes: branches.remotes || [],
      release: v.release || null,
    });
  }

  // GET /api/build/docs?id=&file=：单个文档内容 + 语言集全文件状态（file 缺省 README.md）；
  // 白名单与 README 链接提示按版本语言集判定（REQ-20260921-010）。
  if (req.method === 'GET' && pathname === '/api/build/docs') {
    const board = requireBoard();
    const v = i_readVersion(board, String(u.searchParams.get('id') || ''));
    const file = String(u.searchParams.get('file') || 'README.md');
    if (!i_isPublishDocFile(file, i_docLangsOf(v), i_customDocsOf(v), i_hasGuideOf(v))) return f_sendJson(res, 400, { error: `非发布文档文件：${file}` });
    const docsEval = i_evaluateDocsState(v, docReadFile);
    return f_sendJson(res, 200, {
      file,
      content: docReadFile(file),
      // REQ-20261201-008：带教程计划 README 链接提示追加同语言 GUIDE
      links: i_readmeDocLinks(file, i_hasGuideOf(v)),
      docs: docsEval,
      docsFlow: docsFlowOf(board, v),
    });
  }

  // GET /api/build/doc-licenses：REQ-20260922-005 主流开源协议目录（元数据 + SPDX 标准文本）。
  // 静态内置数据，不依赖看板 / 版本状态与网络（弹框「选择开源协议」打开时拉取一次）；
  // 写入不设新接口——前端确认后走既有 /api/build/docs/save 白名单通道（file=LICENSE，单文件类恒无扩展名）。
  if (req.method === 'GET' && pathname === '/api/build/doc-licenses') {
    return f_sendJson(res, 200, { licenses: i_licenseCatalogView() });
  }

  // POST /api/build/docs/langs {id, langs}：REQ-20260921-010 设置文档语言集（逗号分隔缩写，
  // 如 cn,en,fr；保存到版本记录，缺省 cn,en）。merging / 已正式发布锁定；非法值 400 不改盘。
  // 语言集是文档清单唯一事实源：文件命名（首语言无后缀，其余 KEY_lang.md）、门禁、提交
  // pathspec 与 AI 总结提示词均随其展开。
  if (req.method === 'POST' && pathname === '/api/build/docs/langs') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_saveDocLangs(board, String(body.id || ''), { langs: body.langs });
      return f_sendJson(res, 200, {
        ok: true,
        langs: v.langs,
        version: v,
        docs: i_evaluateDocsState(v, docReadFile),
        docsFlow: docsFlowOf(board, v),
      });
    });
  }

  // POST /api/build/docs/custom {id, op: add|remove, name|key}：REQ-20260922-003 自定义发布
  // 文档增删（可多份；BUG-20260922-002 起添加一次随语言集自动展开、移除整份删全部语种）。
  // 命名 / 去重 / 上限 / 展开重名校验（normalizeCustomDocName 权威口径）失败 400 不改盘；
  // merging / 已正式发布（pushed）锁定 409；op=remove 在 AI 总结运行中拦截 400（进行中
  // run 的账本与提示词清单不变，自定义文档移除须等总结收尾）。remove 同步删除项目根该 KEY
  // 全部语言文件并返回 removedFiles（不残留退出 pathspec 的孤儿文件）。成功返回最新
  // customDocs / version / docs / docsFlow，前端据此联动文件列表、计数、门禁与提示词预览。
  if (req.method === 'POST' && pathname === '/api/build/docs/custom') {
    return runPost((body) => {
      const board = requireBoard();
      const op = String(body.op || '');
      if (op === 'add') {
        const v = i_addCustomDoc(board, String(body.id || ''), { name: body.name });
        return f_sendJson(res, 200, {
          ok: true,
          customDocs: i_customDocsOf(v),
          version: v,
          docs: i_evaluateDocsState(v, docReadFile),
          docsFlow: docsFlowOf(board, v),
        });
      }
      if (op === 'remove') {
        const v0 = i_readVersion(board, String(body.id || ''));
        const active = i_unfinishedSummaryRuns(board).find((r) => r.verId === v0.id);
        if (active) {
          throw new i_AtbError(`AI 总结运行中（${active.runId}），暂不可移除自定义文档：请先完成或收尾当前总结任务后再移除`);
        }
        const key = String(body.key || '').trim().toUpperCase();
        // 移除前记录在盘文件（响应 removedFiles 供前端提示；store 层负责删除）
        const targetFiles = i_customDocsOf(v0).includes(key)
          ? i_customDocFilesOf(key, i_docLangsOf(v0)).map((f) => f.file)
          : [];
        const removedFiles = targetFiles.filter((f) => docReadFile(f) != null);
        const v = i_removeCustomDoc(board, String(body.id || ''), { key, projectRoot: root });
        return f_sendJson(res, 200, {
          ok: true,
          customDocs: i_customDocsOf(v),
          removedFiles,
          version: v,
          docs: i_evaluateDocsState(v, docReadFile),
          docsFlow: docsFlowOf(board, v),
        });
      }
      throw new i_AtbError('op 必须是 add | remove');
    });
  }

  // REQ-20260921-008 AI 总结流水线：启动一轮逐文件总结（独立锁 summary.lock，与 AI 分析 /
  // AI 开发互不占用）；返回 runId 与提示词（含 atb summary 逐文件进度回执指令），前端复制到
  // 剪贴板交给 AI Agent 执行。
  if (req.method === 'POST' && pathname === '/api/build/docs-summary/start') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可启动 AI 总结');
      // REQ-20260922-003：自定义文档并入总结账本与提示词清单（与标准 4 类并列逐文件回执）；
      // REQ-20261201-008：带教程计划（v.guide）GUIDE.md 并入清单与教程写法约束
      const run = i_createSummaryRun(board, { verId: v.id, owner: 'summary', langs: i_docLangsOf(v), customDocs: i_customDocsOf(v), guide: i_hasGuideOf(v) });
      const prompt = i_buildDocSummaryPrompt({
        projectRoot: root,
        planId: v.id,
        items: v.items,
        runId: run.runId,
        langs: i_docLangsOf(v),
        customDocs: i_customDocsOf(v),
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
        version: v.version || null,
        guide: i_hasGuideOf(v),
      });
      return f_sendJson(res, 200, { ok: true, runId: run.runId, prompt, run: i_summaryRunView(run) });
    });
  }

  // REQ-20260921-008 AI 总结进度：最新 run 视图 + 该版本求值（文档编写页 15s 轮询一次
  // 更新进度与文件状态；任务模块只消费 run）；可选 id= 过滤指定版本，缺省取项目内最新（任意版本）。
  // REQ-20260921-012：响应增加 translate（该版本最新 AI 翻译 run 视图）——文档编写页单次
  // 轮询同时吸收总结 / 翻译进度与阶段求值（阶段门禁 / 基准变更自动刷新）。
  if (req.method === 'GET' && pathname === '/api/build/docs-summary/current') {
    const board = requireBoard();
    const idParam = u.searchParams.get('id');
    const latest = i_latestSummaryRun(board, idParam);
    const verId = idParam || latest?.verId || null;
    let docsFlow = null;
    let translate = null;
    if (verId) {
      try {
        const v = i_readVersion(board, verId);
        docsFlow = docsFlowOf(board, v);
        translate = i_translateRunView(i_latestTranslateRun(board, verId));
      } catch { docsFlow = null; translate = null; } // 版本记录读取失败：按空态降级（null），不阻塞进度轮询展示
    }
    // REQ-20260924-001：单次轮询同吸总结 / 翻译 / 校对进度与阶段求值；
    // BUG-20260925-002：docsCheck 视图带决断字段（decisions / supersededDecided）
    const docsCheckRun = verId ? docsCheckView(board, verId) : null;
    // REQ-20261201-007：技能核对进度随同一轮询吸收（Agent 经 atb skillscheck 回执后页面自动回显）
    const skills = verId ? skillsViewOf(board, verId) : { docs: [], check: null };
    return f_sendJson(res, 200, { run: i_summaryRunView(latest), translate, docsCheck: docsCheckRun, docsFlow, skillsDocs: skills.docs, skillsCheck: skills.check });
  }

  // REQ-20260921-012 AI 翻译启动：门禁 = 非 merging、默认语言四文件全部已审核（canTranslate，
  // 否则 400 带缺口明细）、语言集存在剩余语言；启动前求值基准变更检测（mtime 对比），检出
  // 默认语言文档更新时响应带 baselineShift 与提示（BUG-20260923-003 起提示词不内嵌基准全文，
  // 子代理翻译时自行读盘 = 按翻译时点最新基准翻译）。
  // 返回 runId + 翻译提示词（含按文件并行派发与 atb translate 逐文件回执指令），前端复制到
  // 剪贴板交给 AI Agent 执行；独立锁 translate.lock 与 AI 总结 / AI 分析 / AI 开发互不占用。
  if (req.method === 'POST' && pathname === '/api/build/docs-translate/start') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可启动 AI 翻译');
      const flowEval = docsFlowOf(board, v);
      if (!flowEval.canTranslate) {
        // REQ-20260922-002：默认语言组计数含 LICENSE（不分语言），AI 翻译解锁只看默认语言
        // 4 类文件——缺口提示按 translateMissing 计数，不用分组分数（避免 4/5 已审核却解锁的歧义）。
        const gap = flowEval.translateMissing.map((m) => `${m.file}（${i_DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、');
        throw new i_AtbError(
          `AI 翻译未解锁：默认语言尚缺 ${flowEval.translateMissing.length} 个文件审核（${gap || '无文件'}）；请先在「审查」中完成默认语言文档的人工审核`,
        );
      }
      const langs = i_docLangsOf(v);
      // BUG-20260922-002：自定义文档其余语言份进入 AI 翻译（账本 + 提示词与标准 4 类同口径）；
      // REQ-20261201-008：带教程计划 GUIDE 其余语言份同口径进入
      const customDocs = i_customDocsOf(v);
      const run = i_createTranslateRun(board, { verId: v.id, owner: 'translate', langs, customDocs, guide: i_hasGuideOf(v) });
      const prompt = i_buildDocTranslatePrompt({
        projectRoot: root,
        planId: v.id,
        runId: run.runId,
        langs,
        customDocs,
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
        version: v.version || null,
        guide: i_hasGuideOf(v),
      });
      const baselineShift = flowEval.baselineShift;
      return f_sendJson(res, 200, {
        ok: true,
        runId: run.runId,
        prompt,
        run: i_translateRunView(run),
        baselineShift,
        baselineNotice: baselineShift.length
          ? `基准已更新：${baselineShift.length} 个翻译文档将按最新基准重新翻译（${baselineShift.join('、')}）`
          : '',
      });
    });
  }

  // REQ-20260924-002 AI 翻译进度：最新 run 视图 + 该版本阶段求值（任务模块「AI 翻译」页签
  // 随轮询刷新；可选 id= 过滤指定版本，缺省取项目内最新）。
  if (req.method === 'GET' && pathname === '/api/build/docs-translate/current') {
    const board = requireBoard();
    const idParam = u.searchParams.get('id');
    const latest = i_latestTranslateRun(board, idParam);
    const verId = idParam || latest?.verId || null;
    let docsFlow = null;
    if (verId) {
      try {
        const v = i_readVersion(board, verId);
        docsFlow = docsFlowOf(board, v);
      } catch { docsFlow = null; } // 版本记录读取失败：按空态降级（null），不阻塞进度轮询展示
    }
    return f_sendJson(res, 200, { run: i_translateRunView(latest), docsFlow });
  }

  // REQ-20260924-002 终止 AI 总结 / AI 翻译任务（人工，二次确认后调用）：走既有 fail 收尾口径——
  // run 置 failed（reason 带「人工终止」，≤200 字）、残留「正在总结 / 正在翻译」回退 pending 不悬挂、
  // 已完成文件保留跨 run 可续跑、释放独立锁 summary.lock / translate.lock（finishXxxRun 统一处理，
  // 锁无超时自动接管，不收尾即悬挂、无法启动新一轮）；全局任务面板随收尾自动移出该 run。
  // 在途执行子代理会话不受远端影响，需人工到对应会话停止（前端确认弹层提示，与 AI 开发 /
  // AI 分析终止提示口径一致）。目标 run 解析：body.runId 优先（须进行中），缺省取唯一进行中 run。
  const DOCS_ABORT_REASON = '人工终止任务：看板「终止任务」收尾（在途执行子代理需在对应 Agent 会话人工停止）';
  const runningDocsRunId = (runs, runId, label) => {
    const active = runs.filter((r) => r.phase === 'running');
    if (runId) {
      const hit = active.find((r) => r.runId === String(runId));
      if (!hit) throw new i_AtbError(`AI ${label}任务不在进行中（可能已收尾）：${runId}`);
      return hit.runId;
    }
    if (!active.length) throw new i_AtbError(`尚无进行中的 AI ${label}任务`);
    return active[active.length - 1].runId;
  };
  if (req.method === 'POST' && pathname === '/api/build/docs-summary/abort') {
    return runPost((body) => {
      const board = requireBoard();
      const runId = runningDocsRunId(i_unfinishedSummaryRuns(board), body.runId, '总结');
      i_assertUnpublished(board, i_getSummaryRun(board, runId).verId);
      const r = i_finishSummaryRun(board, runId, { result: 'failed', reason: DOCS_ABORT_REASON });
      return f_sendJson(res, 200, {
        ok: true,
        runId: r.runId,
        run: i_summaryRunView(r),
        notice: '残留「正在总结」已回退，已总结文件保留可续跑；独立锁 summary 已释放，可立即重新启动',
      });
    });
  }
  if (req.method === 'POST' && pathname === '/api/build/docs-translate/abort') {
    return runPost((body) => {
      const board = requireBoard();
      const runId = runningDocsRunId(i_unfinishedTranslateRuns(board), body.runId, '翻译');
      i_assertUnpublished(board, i_getTranslateRun(board, runId).verId);
      const r = i_finishTranslateRun(board, runId, { result: 'failed', reason: DOCS_ABORT_REASON });
      return f_sendJson(res, 200, {
        ok: true,
        runId: r.runId,
        run: i_translateRunView(r),
        notice: '残留「正在翻译」已回退，已翻译文件保留可续跑；独立锁 translate 已释放，可立即重新启动',
      });
    });
  }

  // REQ-20260921-008 人工通过审核（审查对话框「通过审核」）：固化当前磁盘内容 hash；
  // 内容此后再变（内部编辑 / 外部 IDE 修改）由求值自动回退「已总结待审核」。
  if (req.method === 'POST' && pathname === '/api/build/docs/review') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可审核文档');
      const file = String(body.file || '');
      if (!i_isPublishDocFile(file, i_docLangsOf(v), i_customDocsOf(v), i_hasGuideOf(v))) throw new i_AtbError(`非发布文档文件：${file || '（空）'}（仅语言集内文档可审核）`);
      const text = docReadFile(file);
      if (text == null) throw new i_AtbError(`${file} 不存在或不可读：先编写并保存再通过审核`);
      const hash = crypto.createHash('sha256').update(text).digest('hex');
      i_recordDocsReview(board, body.id, { file, hash });
      return f_sendJson(res, 200, {
        ok: true,
        file,
        docsFlow: docsFlowOf(board, i_readVersion(board, body.id)),
      });
    });
  }

  // POST /api/build/docs/save {id, file, content}：保存单个发布文档（白名单限定，≤ 2 MiB）。
  // REQ-20260921-008：响应附 docsFlow（审查对话框保存后前端即时更新四态——已审核文件编辑
  // 保存即回退「已总结待审核」）。
  if (req.method === 'POST' && pathname === '/api/build/docs/save') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可修改文档');
      const file = String(body.file || '');
      if (!i_isPublishDocFile(file, i_docLangsOf(v), i_customDocsOf(v), i_hasGuideOf(v))) throw new i_AtbError(`非发布文档文件：${file || '（空）'}（仅语言集内文档可编辑）`);
      const content = String(body.content ?? '');
      if (Buffer.byteLength(content, 'utf8') > 2 * 1024 * 1024) throw new i_AtbError('文档内容过大（上限 2 MiB）');
      fs.writeFileSync(path.join(root, file), content);
      const v2 = i_readVersion(board, body.id);
      return f_sendJson(res, 200, {
        ok: true,
        file,
        docs: i_evaluateDocsState(v2, docReadFile),
        docsFlow: docsFlowOf(board, v2),
      });
    });
  }

  // POST /api/build/docs/commit {id}：提交文档到 Git（pathspec 限定语言集内文档，不夹带业务
  // 源码；无变化不空提交——BUG-20260926-004 起范围过期恢复时在既有提交记录上重固化入账；
  // 成功返回 hash 并固化范围快照；失败保留内容可重试）。
  // REQ-20261208-002 SPEC-01/02/03：应用已接受的技能文档建议——文档提交与文档合并两个入口
  // 共用同一个函数（不写两份）。先逐条校验每条已接受建议的原文片段在当前磁盘文件里恰好出现
  // 一次——任何一条对不上就整批停下，把这些建议标为「过期」并提示重新核对，不写任何文件、
  // 不产生提交；全部通过才在 dev 上写盘并单独提交一笔「docs: 技能文档 <计划号>」（被拒绝 /
  // 未决断的建议不应用，不在建议范围内的文件不动）。同一轮核对已应用过（v.docsSkills.runId
  // 相同）则不重复应用，只把既有提交交给合并重放（SPEC-04）。返回 { commitHash, files } 或
  // null（没有需要应用的改动）；validateOnly=true 时只做校验（stale 同样标过期并抛错），不写
  // 盘不提交——文档提交入口用它在发布文档提交之前完成校验（SPEC-02：校验不过连发布文档一起
  // 拦下，不产生半完成状态）。前置：当前分支必须是 dev（写盘前 assertOnDev）。
  function i_applyAcceptedSkills(root, board, v, { validateOnly = false } = {}) {
    const run = i_latestSkillsCheckRun(board, v.id);
    if (!run || run.phase !== 'done') return null;
    const applied = v.docsSkills || null;
    if (applied && applied.commitHash && applied.runId === run.runId) {
      return { commitHash: applied.commitHash, files: applied.files || [] };
    }
    const accepted = (run.issues || []).filter((x) => (run.decisions || {})[`${x.file}|${x.idx}`] === 'accepted');
    if (!accepted.length) return null;
    i_assertOnDev(root);
    const byFile = new Map();
    for (const x of accepted) {
      if (!byFile.has(x.file)) byFile.set(x.file, docReadFile(x.file));
      if (byFile.get(x.file) == null) byFile.set(x.file, null);
    }
    const staleKeys = [];
    const changes = [];
    for (const [file, content] of byFile) {
      const issues = accepted.filter((x) => x.file === file).sort((a, b) => a.idx - b.idx);
      // 文件缺失：全部建议过期（技能文档在核对后被删 / 移走）
      if (content == null) { for (const x of issues) staleKeys.push(`${file}|${x.idx}`); continue; }
      let text = content;
      for (const x of issues) {
        if (x.type === '缺失') {
          // 缺失类：在 --at 指定的行（章节标题等，恰好出现一次）之后插入；--at 为空或找不到时追加到文末
          const lines = text.split('\n');
          const hits = x.at ? lines.map((l, i) => (l.trim() === String(x.at).trim() ? i : -1)).filter((i) => i >= 0) : [];
          if (!x.at || hits.length === 0) {
            text = text.endsWith('\n') ? `${text}${x.new}\n` : `${text}\n${x.new}\n`;
          } else if (hits.length === 1) {
            lines.splice(hits[0] + 1, 0, x.new);
            text = lines.join('\n');
          } else {
            staleKeys.push(`${file}|${x.idx}`);
          }
          continue;
        }
        const count = text.split(x.orig).length - 1;
        if (count !== 1) { staleKeys.push(`${file}|${x.idx}`); continue; }
        text = text.replace(x.orig, () => x.new);
      }
      if (!issues.some((x) => staleKeys.includes(`${file}|${x.idx}`))) changes.push({ file, content: text });
    }
    if (staleKeys.length) {
      i_markSkillsStale(board, run.runId, staleKeys);
      const files = [...new Set(staleKeys.map((k) => k.split('|')[0]))].join('、');
      throw new i_AtbError(`原文已变化：${files} 的技能文档在核对后被改过（原文片段找不到或出现不止一次），已暂停应用、未改写任何文件；请重新核对 AI 技能核对后再提交或合并`);
    }
    if (validateOnly) return null;
    const committed = i_commitSkillDocs(root, { message: `docs: 技能文档 ${v.id}`, changes });
    if (committed.noop) return null;
    i_recordDocsSkillsCommit(board, v.id, { commitHash: committed.commitHash, runId: run.runId, files: committed.files });
    return { commitHash: committed.commitHash, files: committed.files };
  }

  // POST /api/build/docs/commit {id}：提交文档到 Git（pathspec 限定语言集内文档，不夹带业务
  // 源码；无变化不空提交——BUG-20260926-004 起范围过期恢复时在既有提交记录上重固化入账；
  // 成功返回 hash 并固化范围快照；失败保留内容可重试）。
  // REQ-20260921-008 前置：① 语言集内全部文件「已审核」（BUG-20260926-002 起不再叠加
  // 整体审查完结条件；BUG-20260926-004 起「已审核」含审核基于当前范围的时点校验——本端点
  // 以提交时点复算结果为准，审核过程中范围再变则拦截并如实提示重新核对）；② 当前分支必须
  // 是 dev（assertOnDev，不在 dev 阻止并提示自行切换——沿用发布模块「不自动切分支」口径）。
  // REQ-20261208-002 SPEC-01：已接受且未应用的技能文档建议随同一操作落地——先校验（不过走
  // SPEC-02 整批停下，发布文档也不提交），发布文档提交之后再写盘并单独提交技能文档（相邻两
  // 笔、发布在前）；返回带 skillsCommit（技能文档提交信息）。边界：技能核对没做 / 进行中 /
  // 中断 / 还有待决断建议时不拦、不应用（发布文档照常提交，技能文档由合并兜底应用，SPEC-03）。
  if (req.method === 'POST' && pathname === '/api/build/docs/commit') {
    return runPost(async (body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可提交文档');
      if (!v.items.length) throw new i_AtbError('版本暂无关联条目：请先关联条目再编写并提交文档');
      const flowEval = docsFlowOf(board, v);
      if (!flowEval.canCommit) {
        if (flowEval.baselineShift.length) {
          throw new i_AtbError(`默认语言文档已更新（基准变更）：${flowEval.baselineShift.join('、')} 需重新 AI 翻译并审核后再提交`);
        }
        const detail = flowEval.missing
          .map((m) => `${m.file}（${i_DOCS_FLOW_LABEL[m.state] || m.state}）`)
          .join('、');
        // BUG-20260926-004：scopeStale 时如实附范围变化上下文——审核可恢复（重新逐文件通过
        // 审核即生效），不再是「提示路径走不通」的死循环文案
        const staleTail = flowEval.scopeStale
          ? `；发布范围已变化（${v.docs?.staleReason || '条目或提交变化'}），既有审核已失效，请重新逐文件核对后再提交`
          : '';
        throw new i_AtbError(`文档未全部通过审查（${flowEval.reviewedCount}/${flowEval.files.length} 已审核）：${detail || '无文件'}；请在「审查」中逐文件通过审核后再提交${staleTail}`);
      }
      i_assertOnDev(root);
      // REQ-20261208-002 SPEC-01 边界：技能核对没做 / 进行中 / 中断 / 还有待决断建议时——不拦、
      // 不应用（发布文档照常提交，技能文档由 SPEC-03 兜底在合并时应用，合并的技能核对门禁不变）。
      // 只有「最新一轮已收尾、全部决断、还有已接受建议」时才随本次提交校验并应用。
      const skcRun = i_latestSkillsCheckRun(board, v.id);
      const skcApplicable = !!(skcRun && skcRun.phase === 'done') && i_skillsCheckView(skcRun).pending === 0;
      // SPEC-01 / SPEC-02：校验在发布文档提交之前——任一已接受建议的原文对不上就整批停下
      //（i_applyAcceptedSkills 标过期并抛「原文已变化」，发布文档与技能文档都不提交）；
      // 全部通过（含本轮已应用过、validateOnly 直接放行）才继续。同一轮已应用过时不重复校验。
      if (skcApplicable) i_applyAcceptedSkills(root, board, v, { validateOnly: true });
      // REQ-20260921-010：提交范围按语言集展开（4 类 × N），pathspec 限定不夹带业务源码；
      // REQ-20260922-003：自定义文档随清单进入 pathspec 与范围指纹。
      const langs = i_docLangsOf(v);
      const customDocs = i_customDocsOf(v);
      // REQ-20261201-008：带教程计划 GUIDE.md 随清单进入提交 pathspec 与范围指纹
      const guide = i_hasGuideOf(v);
      const docFiles = i_publishDocFiles(langs, customDocs, guide).map((f) => f.file);
      const r = i_commitPublishDocs(root, { message: `docs: 发布文档 ${v.id}`, files: docFiles });
      // SPEC-01：发布文档落地后紧接应用技能文档（写盘 + dev 单独提交，两笔先后相邻、发布在
      // 前）；本轮已应用过（SPEC-04）或无可应用建议时返回既有提交 / null，不重复应用。
      const skillsCommit = skcApplicable ? i_applyAcceptedSkills(root, board, v) : null;
      if (r.noop) {
        // BUG-20260926-004 范围过期恢复路径：文档内容与最近一次文档提交一致（无新 git 提交
        // 可造）但发布范围已变化（scopeStale）时，「重新提交」语义为重确认——复用既有
        // commitHash、按提交时点磁盘内容重固化文档记录（刷新 scopeFp / committedAt，清除
        // scopeStale / staleReason / scopeChangedAt），不制造空提交；无既有文档记录时维持
        // 原 noop 口径（无变化不入账）。
        let version = i_readVersion(board, body.id);
        if (version.docs?.commitHash) {
          const hashes = {};
          for (const f of r.files) {
            const text = docReadFile(f);
            if (text != null) hashes[f] = crypto.createHash('sha256').update(text).digest('hex');
          }
          const scopeFp = i_publishScopeFingerprint(version.items, docReadFile, langs, customDocs, guide);
          version = i_recordDocsCommit(board, body.id, { commitHash: version.docs.commitHash, files: hashes, scopeFp });
        }
        // REQ-20261208-002 SPEC-05：重新提交（发布文档无变化 → 空操作）同样应用本轮技能文档
        return f_sendJson(res, 200, { ok: true, noop: true, files: r.files, version, skillsCommit });
      }
      const scopeFp = i_publishScopeFingerprint(v.items, docReadFile, langs, customDocs, guide);
      const version = i_recordDocsCommit(board, body.id, { commitHash: r.commitHash, files: r.hashes, scopeFp });
      return f_sendJson(res, 200, { ok: true, commitHash: r.commitHash, files: r.files, version, skillsCommit });
    });
  }

  // REQ-20260926-002 POST /api/build/docs/merge {id}：文档合并（第四步）——审核通过的发布
  // 文档提交（dev 上 docs: 提交，直接关联 BLD 计划号）cherry-pick 重放合入 main，证据经
  // build-store.recordDocsMerge 落账到 v.docsMerge（提交 / 重放提交 / main 头 / 重放明细，
  // history 累积、replays 按 original 去重）。前置：文档已提交且基于当前范围（evaluateDocsState
  // overall=committed）；重试幂等——既有重放证据显示该文档提交已在 main 时 alreadyIncluded
  // 直接返回，不重复执行；合并失败保留已完成结果可重试。
  if (req.method === 'POST' && pathname === '/api/build/docs/merge') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可合并文档');
      if (i_isReleased(v, board)) throw new i_BuildConflictError('已正式发布，范围锁定（如需调整请新建版本）');
      if (!v.docs || !v.docs.commitHash) throw new i_AtbError('发布文档尚未提交：请先完成「文档与翻译」并提交文档，再执行文档合并');
      const docsEval = i_evaluateDocsState(v, docReadFile);
      if (docsEval.overall !== 'committed') {
        throw new i_AtbError(`文档未就绪，暂不可合并：${docsEval.reasons[0] || '请先提交最新文档'}`);
      }
      // REQ-20261201-007 技能核对门禁：项目有技能文档时，未核对 / 核对进行中（或中断）/ 还有未决断
      // 建议一律不合并（与页面按钮禁用原因同文案）；没有技能文档的项目不设这道门禁。
      const skillsGate = i_skillsMergeGate(root, board, v.id);
      if (skillsGate) throw new i_AtbError(skillsGate);
      // REQ-20261208-002 SPEC-03 兜底：提交时还没有可应用建议（或核对后于提交才收尾）的轮次，
      // 合并时照旧先应用（与改动前行为一致）；已在提交时应用过的轮次返回既有提交、不重复应用。
      const skillsCommit = i_applyAcceptedSkills(root, board, v);
      const r = i_mergeDocsCommitIntoMain(root, {
        versionId: v.id,
        commitHash: v.docs.commitHash,
        replays: (v.docsMerge && v.docsMerge.replays) || [],
        // 文档白名单（语言集 + 自定义文档展开；REQ-20261201-008 起带教程计划含 GUIDE）：
        // 兜底重放按其从文档提交树中检出内容，防止把 dev 上的业务文件带进 main
        docFiles: i_publishDocFiles(i_docLangsOf(v), i_customDocsOf(v), i_hasGuideOf(v)).map((f) => f.file),
        // REQ-20261201-007：技能文档提交（dev 上单独一笔）随文档提交一起重放进 main
        extraCommits: skillsCommit ? [{ hash: skillsCommit.commitHash, files: skillsCommit.files, label: '技能文档' }] : [],
      });
      if (r.alreadyIncluded) {
        // 幂等：该文档提交（或其重放提交）已在 main——补一次落账容错（历史记录缺失时回填）
        let version = v;
        if (!v.docsMerge || !v.docsMerge.commitHash) {
          version = i_recordDocsMerge(board, v.id, { commitHash: r.commitHash, replayedHash: r.replayedHash, replays: r.replays });
        }
        return f_sendJson(res, 200, { ok: true, alreadyIncluded: true, version });
      }
      const version = i_recordDocsMerge(board, v.id, {
        commitHash: r.commitHash,
        replayedHash: r.replayedHash,
        mainSha: r.mainSha,
        replays: r.replays,
      });
      return f_sendJson(res, 200, { ok: true, version });
    });
  }

  // REQ-20261201-007 AI 技能核对启动（独立一轮，独立锁 skillscheck.lock）：门禁 = 非 merging +
  // 检测到技能文档 + 默认语言非单文件文档全部已审核 + 没有进行中的核对；返回 runId + 提示词
  //（与 atb skillscheck start 同一份），前端复制给 AI Agent 执行。
  if (req.method === 'POST' && pathname === '/api/build/docs-skills/start') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      const flowEval = docsFlowOf(board, v);
      const started = i_startSkillsCheck(root, board, {
        v,
        owner: 'skillscheck',
        flowEval,
        items: v.items,
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
      });
      const skills = skillsViewOf(board, v.id);
      return f_sendJson(res, 200, { ok: true, runId: started.run.runId, prompt: started.prompt, run: skills.check, skillsDocs: skills.docs });
    });
  }

  // REQ-20261201-007 技能核对建议决断落库：接受 / 拒绝逐条持久化（all=true 为「全部采纳建议」）。
  // 校验：run 属本版本、已收尾、file 在检测清单、idx 在该文件建议数内、decision 二值；
  // 非法一律 400 不记决断。决断只是记录，不改磁盘文件（应用发生在文档合并时）。
  if (req.method === 'POST' && pathname === '/api/build/docs-skills/decision') {
    return runPost((body) => {
      const board = requireBoard();
      const verId = String(body.id || '');
      i_readVersion(board, verId); // 版本不存在 → AtbError → 400
      const run = i_recordSkillsDecision(board, {
        verId,
        runId: String(body.runId || ''),
        file: String(body.file || ''),
        idx: body.idx,
        decision: String(body.decision || ''),
        all: body.all === true,
      });
      return f_sendJson(res, 200, { ok: true, run: i_skillsCheckView(run, i_detectSkillDocs(root)) });
    });
  }

  // REQ-20261201-006 API 接口文档查漏补缺启动（独立一轮，独立锁 apidocs.lock）：门禁 = 非
  // merging + Node 项目 + 检测出至少一类接口文档 + 没有进行中的轮次；先生成初稿（覆盖旧稿）
  // 再返回 runId + 提示词（与 atb apidocs start 同一份），前端复制给 AI Agent 执行。
  if (req.method === 'POST' && pathname === '/api/build/docs-api/start') {
    return runPost(async (body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      const started = await i_startApiDocs(root, board, { v, owner: 'apidocs', atbPath: `node ${JSON.stringify(ATB_CLI)}` });
      return f_sendJson(res, 200, { ok: true, runId: started.run.runId, prompt: started.prompt, run: apiDocsViewOf(board, v) });
    });
  }

  // REQ-20261201-006 API 查漏补缺差异决断落库：接受 / 拒绝逐条持久化（all=true 为「全部采纳
  // 建议」）。校验：run 属本版本、已收尾（done）、file 在本轮清单、idx 在该文件差异数内、
  // decision 二值；非法一律 400 不记决断。决断只是记录，不改初稿、不改源码。
  if (req.method === 'POST' && pathname === '/api/build/docs-api/decision') {
    return runPost((body) => {
      const board = requireBoard();
      const verId = String(body.id || '');
      const v = i_readVersion(board, verId); // 版本不存在 → AtbError → 400
      const run = i_recordApiDecision(board, {
        verId,
        runId: String(body.runId || ''),
        file: String(body.file || ''),
        idx: body.idx,
        decision: String(body.decision || ''),
        all: body.all === true,
      });
      return f_sendJson(res, 200, { ok: true, run: apiDocsViewOf(board, v) });
    });
  }

  // REQ-20261201-006 改稿提示词生成（有已接受差异且全部决断后）：返回提示词，前端复制给 AI
  // 按确认的方案直接改运行目录里的初稿；看板不做机械替换。
  if (req.method === 'POST' && pathname === '/api/build/docs-api/draft-prompt') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      const latest = i_latestApiDocsRun(board, v.id);
      const prompt = i_buildApiDraftPrompt(root, board, { verId: v.id, runId: String(body.runId || (latest ? latest.runId : '')) });
      return f_sendJson(res, 200, { ok: true, prompt });
    });
  }

  // REQ-20261201-006 定稿：把运行目录里改好的初稿写入项目根并登记进版本计划 customDocs
  //（KEY 精确大小写 API-export / API-bin，语言变体由既有展开与翻译机制接管）；防重复登记
  //（已登记 400「已加入发布文档」）；成功返回最新 apiDocs 视图与版本记录，前端联动文件列表。
  if (req.method === 'POST' && pathname === '/api/build/docs-api/finalize') {
    return runPost((body) => {
      const board = requireBoard();
      // 定稿结果（customDocs 清单）必须落盘：经 i_mutateVersion 读改写整份 version.json，
      // 否则刷新后 finalizedFiles 丢失、行状态与按钮回退（BUG 口径：定稿持久化）。
      const v = i_mutateVersion(board, body.id, (vv) => i_finalizeApiDocs(root, board, { v: vv, by: 'board' }));
      return f_sendJson(res, 200, { ok: true, customDocs: i_customDocsOf(v), version: v, docs: i_evaluateDocsState(v, docReadFile), docsFlow: docsFlowOf(board, v), apiDocs: apiDocsViewOf(board, v) });
    });
  }

  // REQ-20260924-001 AI 校对启动（默认语言错别字与行文规范核查，提示词
  // 派发 Agent 核查、结果经 docscheck 账本自动上报）：门禁 = 非 merging + 默认语言非单文件
  // 文件全部已审核（与 AI 翻译解锁同口径，缺口 400 明细）；创建 run 返回 runId + 提示词，
  // 前端复制给 AI Agent 执行；独立锁 docscheck.lock 与 AI 总结 / 翻译 / 分析 / 开发互不占用。
  if (req.method === 'POST' && pathname === '/api/build/docs-proofread/start') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') throw new i_BuildConflictError('版本合并中，暂不可启动 AI 校对');
      const flowEval = docsFlowOf(board, v);
      const defFiles = flowEval.defaultFiles.filter((f) => !f.single);
      const missing = defFiles.filter((f) => f.state !== 'reviewed');
      if (missing.length) {
        const gap = missing.map((m) => `${m.file}（${i_DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、');
        throw new i_AtbError(
          `AI 校对未解锁：默认语言尚缺 ${missing.length} 个文件审核（${gap}）；请先在「审查」中完成默认语言文档的人工审核`,
        );
      }
      const langs = i_docLangsOf(v);
      const customDocs = i_customDocsOf(v);
      // REQ-20261201-008：带教程计划 GUIDE.md 并入校对账本与提示词清单
      const run = i_createCheckRun(board, { verId: v.id, owner: 'docscheck', langs, customDocs, guide: i_hasGuideOf(v) });
      const prompt = i_buildDocProofreadPrompt({
        projectRoot: root,
        planId: v.id,
        runId: run.runId,
        langs,
        customDocs,
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
        version: v.version || null,
        guide: i_hasGuideOf(v),
      });
      // BUG-20260925-002：回执 run 视图带 supersededDecided（新 run 旧决断失效提示依据）
      return f_sendJson(res, 200, { ok: true, runId: run.runId, prompt, run: docsCheckView(board, v.id) });
    });
  }

  // REQ-20260924-001 AI 校对进度：最新 run 视图（结果 pass / fail + issues）+ 该版本阶段
  // 求值（文档编写页轮询；可选 id= 过滤指定版本，缺省取项目内最新）。
  if (req.method === 'GET' && pathname === '/api/build/docs-proofread/current') {
    const board = requireBoard();
    const idParam = u.searchParams.get('id');
    const latest = i_latestCheckRun(board, idParam);
    const verId = idParam || latest?.verId || null;
    let docsFlow = null;
    if (verId) {
      try {
        const v = i_readVersion(board, verId);
        docsFlow = docsFlowOf(board, v);
      } catch { docsFlow = null; } // 版本记录读取失败：按空态降级（null），不阻塞进度轮询展示
    }
    // BUG-20260925-002：docsCheck 视图带决断字段（decisions / supersededDecided）
    return f_sendJson(res, 200, { run: verId ? docsCheckView(board, verId) : null, docsFlow });
  }

  // BUG-20260925-002 校对建议决断落库：接受 / 拒绝 / 过期逐条持久化到校对 run 账本
  //（run.json decisions），publish-plan / current 视图随带——整页刷新 / 版本切换重进后
  // 前端重播种，决断不丢、④ 门禁不回退。校验：run 属本版本、file 在 run 账本、idx 在该
  // 文件 issues 行数内、decision 三值、run 已收尾（done）才可记；后写覆盖（最后一次为准）。
  if (req.method === 'POST' && pathname === '/api/build/docs-check/decision') {
    return runPost((body) => {
      const board = requireBoard();
      const verId = String(body.id || '');
      i_readVersion(board, verId); // 版本不存在 → AtbError → 400
      const run = i_recordCheckDecision(board, {
        verId,
        runId: String(body.runId || ''),
        file: String(body.file || ''),
        idx: body.idx,
        decision: String(body.decision || ''),
      });
      return f_sendJson(res, 200, { ok: true, run: docsCheckView(board, run.verId) });
    });
  }

  // POST /api/build/docs/open-ide {id, app}：用 TRAE CN / TRAE 打开当前项目根目录；未安装 /
  // 启动失败明确提示并保留手动打开路径（打开 IDE 不等于已完成写作）。
  if (req.method === 'POST' && pathname === '/api/build/docs/open-ide') {
    return runPost((body) => {
      const board = requireBoard();
      i_readVersion(board, body.id);
      const apps = { 'trae-cn': 'TRAE CN', trae: 'TRAE' };
      const appName = apps[String(body.app || '')];
      if (!appName) throw new i_AtbError('app 必须是 trae-cn 或 trae');
      const r = liteChildProcess.spawnSync('/usr/bin/open', ['-a', appName, root], { encoding: 'utf8', timeout: 15000 });
      if (r.status !== 0) {
        const detail = String(r.stderr || r.stdout || '').split('\n').filter(Boolean).slice(0, 2).join('；');
        throw new i_AtbError(`打开 ${appName} 失败（可能未安装或无法启动）：${detail}。可手动打开 ${appName} 后进入项目目录 ${root} 编辑文档（打开 IDE 不等于已完成写作）`.slice(0, 400));
      }
      return f_sendJson(res, 200, { ok: true, message: `已请求 ${appName} 打开当前项目（${root}）；请在其内编辑发布文档，保存后回到本页刷新状态` });
    });
  }

  // POST /api/build/release/push {id, remote}：发布（最后一步）动作一——推送主分支（只推
  // main/master 解析结果，不推 dev、不强推）；成功持久保存推送完成时间（官网检测时间窗口起点）。
  // REQ-20260926-002 发布门禁：文档未合并入 main（v.docsMerge 无落账）前推送被拦——
  // 区分本地 main 已合入 / 远端已推送 / 官网资料已更新，不把本地合入等同于远端发布。
  // BUG-20260928-005：推送只是事实落账（pushedAt），不构成正式发布、不锁定版本范围——正式
  // 发布以「发布」按钮二次确认（release.confirmedAt）为准。
  if (req.method === 'POST' && pathname === '/api/build/release/push') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status !== 'merged') throw new i_AtbError('请先完成「挑选合并」，再推送主分支');
      if (!v.docsMerge || !v.docsMerge.commitHash) {
        throw new i_AtbError('发布文档尚未合并入 main：请先完成「文档合并」步骤，再推送主分支（文档合并以 docsMerge 落账为准）');
      }
      // 推送前重新检查 dev 前置（与合并同一口径，不自动切分支）
      i_assertOnDev(root);
      const r = i_pushMainBranch(root, { remote: body.remote });
      const version = i_recordPushSuccess(board, body.id, { remote: r.remote, sha: r.sha });
      return f_sendJson(res, 200, { ok: true, pushed: r, version });
    });
  }

  // 官网检测：POST /api/build/release/site-scan {id, force}。读取已配置官网仓库本地主分支
  //（不 fetch），仅核对提交者时间不早于推送成功时间的提交并精确匹配完整计划号；每 60 秒
  // 一轮（force = 立即检测）；未配置 / 读取失败显示失败及原因，不误报完成；命中证据失效
  //（官网历史改写）退回等待并解释。常驻提示随响应返回（不代表已推送或网站已部署）。
  const SITE_SCAN_INTERVAL_MS = 60_000;
  const siteScanNotice = '每分钟检查官网本地主分支；匹配仅表示本地提交已同步，不代表已推送或网站已部署';
  if (req.method === 'POST' && pathname === '/api/build/release/site-scan') {
    return runPost(async (body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      const rel = v.release || {};
      const persist = (scan) => i_recordSiteScan(board, body.id, scan).release.site;
      if (v.status !== 'merged') {
        return f_sendJson(res, 200, { site: { status: 'waiting', reason: '请先完成合并并推送主分支，再检测官网同步' }, notice: siteScanNotice });
      }
      if (!rel.pushedAt) {
        // 存量计划：缺少可信推送成功时间 → 待核对，不猜测起点、不做全历史兜底扫描
        return f_sendJson(res, 200, { site: persist({ status: 'waiting', reason: '缺少推送完成时间，待核对（不使用猜测起点，不做全历史扫描）' }), notice: siteScanNotice });
      }
      if (!body.force && rel.site?.nextScanAt && Date.now() < Date.parse(rel.site.nextScanAt)) {
        return f_sendJson(res, 200, { site: rel.site, skipped: true, notice: siteScanNotice });
      }
      let config = {};
      try { config = i_readConfig(); } catch (e) {
        return f_sendJson(res, 200, { site: persist({ status: 'failed', reason: `官网配置读取失败：${String(e.message || e).slice(0, 160)}`, since: rel.pushedAt }), notice: siteScanNotice });
      }
      const siteRoot = config.homepageRepoRoot;
      if (!siteRoot) {
        return f_sendJson(res, 200, { site: persist({ status: 'failed', reason: '未配置官网仓库：请先在设置中配置官网仓库根目录', since: rel.pushedAt }), notice: siteScanNotice });
      }
      // 命中证据仍可达且未要求立即检测：沿用既有证据（不重复读取），失效则退回等待
      if (!body.force && rel.site?.status === 'hit' && rel.site.evidence?.hash) {
        let reachable = false;
        try { reachable = i_siteEvidenceReachable(siteRoot, rel.site.evidence.hash, rel.site.branch); } catch { reachable = false; }
        if (reachable) return f_sendJson(res, 200, { site: rel.site, notice: siteScanNotice });
        return f_sendJson(res, 200, {
          site: persist({ status: 'waiting', reason: '官网历史变化，原命中证据已失效，重新检测中', since: rel.pushedAt, nextScanAt: null }),
          notice: siteScanNotice,
        });
      }
      const BUDGET = 200;
      let log = null;
      let readError = null;
      try { log = i_siteMainLog(siteRoot, { limit: BUDGET + 1 }); } catch (e) { readError = String(e.message || e).slice(0, 200); }
      if (!log) {
        return f_sendJson(res, 200, { site: persist({ status: 'failed', reason: `官网提交读取失败：${readError}`, since: rel.pushedAt }), notice: siteScanNotice });
      }
      const scan = i_scanSiteCommitsForPlan(log.commits, { planId: v.id, sinceIso: rel.pushedAt, budget: BUDGET });
      const checkedHead = log.commits[0]?.hash || null;
      const site = persist({
        ...scan,
        branch: log.branch,
        checkedHead,
        since: rel.pushedAt,
        lastScanAt: new Date().toISOString(),
        nextScanAt: new Date(Date.now() + SITE_SCAN_INTERVAL_MS).toISOString(),
      });
      return f_sendJson(res, 200, { site, siteRepoRoot: siteRoot, notice: siteScanNotice });
    });
  }
  return notFound();
}

// ---------- BUG-20260915-008 核验/确认测试复验异步任务（防同步阻塞冻结面板） ----------
// 原缺陷：verify/continue 在 HTTP 处理路径同步 spawnSync('npm test')（上限 600 秒），
// Node 单进程模型下整个事件循环停摆——面板轮询停摆、其他操作排队丢弃、无进度提示。
// 修复：POST 立即返回任务句柄，测试异步执行；进度（阶段/开始时间/超时上限）落
// confirms/tasks.json 供前端 2 秒轮询渲染；同条目互斥（跨条目不互斥）；服务重启时
// 遗留 running 任务标记 interrupted 并在确认记录留痕（挂起保持 waiting，可重新触发）。
const confirmTaskChildren = new Set(); // 运行中测试子进程（优雅关停时终止，防孤儿）

function f_confirmTaskView(task) {
  if (!task) return null;
  const startedMs = Date.parse(task.startedAt);
  return {
    taskId: task.taskId,
    itemId: task.itemId,
    action: task.action, // verify（重新核验）| continue（确认并继续）
    status: task.status, // running | done | failed | interrupted
    stage: task.stage || null, // verify | supplement | test | restore | done | null
    startedAt: task.startedAt,
    updatedAt: task.updatedAt || null,
    finishedAt: task.finishedAt || null,
    timeoutMs: task.timeoutMs,
    by: task.by || 'board',
    result: task.result ?? null,
    error: task.error || null,
    reason: task.reason || null,
    elapsedMs: Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : null,
    // REQ-20261101-001：测试用例进度（{ seq, pass, fail, recent }）；没识别到用例 / 旧任务为 null
    testProgress: task.testProgress || null,
  };
}

const CONFIRM_TASK_ACTION_LABEL = { verify: '重新核验', continue: '确认并继续' };

// REQ-20261101-001 测试用例进度落任务账本的节流间隔
const CONFIRM_TEST_PROGRESS_FLUSH_MS = 500;
// REQ-20261101-001 进度里保留的最近用例行数（页面「最近用例」列表的数据源）
const CONFIRM_TEST_PROGRESS_RECENT_MAX = 8;

// REQ-20261101-001 测试用例进度（只读旁路）：测试执行器每识别一条 TAP 用例行回调一次
// onTestCase，这里累计「通过 / 失败计数 + 最近几条用例」并经 touch 落任务账本，供既有任务
// 轮询透到卡片与侧拉面板。tasks.json 是整文件原子写、node --test 全量上千行，因此节流：
// 首条用例立即落账（页面尽早看到进度开始），其后每 ≥500ms 落一次；任务终态由 finalize 并入
// 同一次 touch 写入终值。写盘失败只放弃进度（不影响测试执行与任务终态）；过期写回守卫沿用
// touch 自身口径——任务已不是本任务或已离开 running 时只更新内存，进度不会复活任务。
function f_confirmTestProgress(touch) {
  const progress = { seq: 0, pass: 0, fail: 0, recent: [] };
  let pending = false; // 有尚未落账的增量
  let timer = null;
  let closed = false; // 任务已终态或进度已放弃：之后的回调一律忽略
  let failed = false; // 进度写盘失败过：终态写入不再夹带进度，落账语义回到没有进度时的样子
  const f_snapshot = () => ({ seq: progress.seq, pass: progress.pass, fail: progress.fail, recent: progress.recent.map((c) => ({ name: c.name, ok: c.ok })) });
  const f_flush = () => {
    timer = null;
    if (!pending) return;
    pending = false;
    try {
      touch({ testProgress: f_snapshot() });
    } catch (error) {
      closed = true;
      failed = true;
      console.warn('测试用例进度落账失败（不影响测试执行与任务终态），已放弃进度', error);
    }
  };
  return {
    onTestCase({ name, ok }) {
      if (closed) return;
      progress.seq += 1;
      if (ok) progress.pass += 1;
      else progress.fail += 1;
      progress.recent.push({ name, ok });
      if (progress.recent.length > CONFIRM_TEST_PROGRESS_RECENT_MAX) progress.recent.shift();
      pending = true;
      if (timer != null) return;
      if (progress.seq === 1) { f_flush(); return; }
      timer = setTimeout(f_flush, CONFIRM_TEST_PROGRESS_FLUSH_MS);
      if (typeof timer.unref === 'function') timer.unref();
    },
    // 终态补丁：清掉未触发的节流定时器，把已见进度随终态一次写入（没有进度或已放弃则为空）
    finalize() {
      closed = true;
      if (timer != null) { clearTimeout(timer); timer = null; }
      return progress.seq && !failed ? { testProgress: f_snapshot() } : {};
    },
  };
}

// 启动核验/确认任务：互斥冲突返回 { conflict, task }；成功落账本并立即返回（不等待完成）
function f_startConfirmTask({ dataDir, root, itemId, action, params }) {
  const cur = i_confirmTaskOf(dataDir, itemId);
  if (cur && cur.status === 'running') {
    // BUG-20261023-001：遗留 running 任务的归属实例已确认退出时，先恢复落账再接受新任务，
    // 不再永久互斥；归属存活或历史无归属（无法核对）仍按互斥拒绝。
    if (!i_recoverAbandonedConfirmTask(dataDir, cur)) return { conflict: true, task: cur };
  }
  const task = {
    taskId: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    itemId,
    action,
    status: 'running',
    stage: 'verify',
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    // BUG-20260918-004：确认/核验测试超时与批次执行同口径（run.timeoutMin → 项目设置
    // settings.timeoutMin → 默认 60 分钟），取代历史硬编码（登记时 600 秒 / 临时缓解 10 小时）。
    timeoutMs: i_confirmTestTimeoutMs(dataDir, itemId, i_loadSettings(dataDir).codex.timeoutMin),
    // BUG-20261023-001：绑定执行实例归属（pid + 启动时间，与 /api/health 同源，现场取证口径
    // 一致）——其他实例启动恢复时据此核对原实例是否仍存活，不得把存活实例的任务判为中断。
    ownerPid: SERVER_PID,
    ownerStartedAt: SERVER_STARTED_AT,
    by: 'board',
    result: null,
    error: null,
    reason: null,
  };
  i_saveConfirmTask(dataDir, task);
  const touch = (patch) => {
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    // BUG-20260922-004 过期进程写回守卫：服务重启后恢复逻辑（recoverConfirmTasks）已把遗留
    // running 任务标记 interrupted，或同条目已被新任务覆盖——旧进程滞留的异步回调不得复活
    // 或覆盖任务账本。盘上任务已非本任务（taskId 不符）或状态已离开 running 时只更新内存
    // 视角、不落盘；确认记录侧的过期写回守卫在 confirm-store（合并写回 / 幂等拒绝）。
    const disk = i_confirmTaskOf(dataDir, itemId);
    if (!disk || disk.taskId !== task.taskId || disk.status !== 'running') return;
    i_saveConfirmTask(dataDir, task);
  };
  // 异步执行（不 await）：结果 / 异常 / 阶段推进全部落任务账本，前端轮询回填
  const testProgress = f_confirmTestProgress(touch);
  void (async () => {
    try {
      const testRunner = (projectRoot, testFiles) => i_runProjectTestsAsync(projectRoot, {
        timeoutMs: task.timeoutMs,
        onSpawn: (child) => {
          confirmTaskChildren.add(child);
          child.on('exit', () => confirmTaskChildren.delete(child));
        },
        // REQ-20261101-001：测试用例逐条上报（节流落任务账本 testProgress）
        onTestCase: testProgress.onTestCase,
        // REQ-20261110-002：只跑本单涉及用例——确认闭环现算的测试文件列表经 testFiles 透传
        // （执行器按文件类型分组选运行器；无涉及用例时执行器自行 skipped）
        testFiles,
        // REQ-20261216-009：TypeScript 测试命令取项目任务设置声明（留空跟随清单 tsx 推断）；
        // REQ-20261218-001 起 Python 运行命令配置随 Python 运行器下线移除（.py 按「没有对应
        // 运行器」跳过）
        tsTestCommand: i_loadTaskSettings(dataDir).testing.tsTestCommand,
      });
      const onStage = (stage) => touch({ stage });
      let r;
      if (action === 'verify') {
        r = await i_verifyCommitConfirm(dataDir, itemId, {
          projectRoot: root, runTests: params.runTests !== false, by: 'board', onStage, testRunner,
        });
      } else {
        r = await i_confirmCommitContinue(dataDir, itemId, {
          projectRoot: root,
          fingerprint: params.fingerprint && typeof params.fingerprint === 'object' ? params.fingerprint : null,
          note: params.note || '',
          by: 'board',
          include: Array.isArray(params.include) ? params.include : null,
          onStage,
          testRunner,
        });
        if (r.ok && r.batchId) {
          try {
            i_resumeAfterConfirm(dataDir, r.batchId);
          } catch (error) { console.warn(`确认后队列恢复跳过（批次已删除/终止，占用已在终止时释放，不阻断）：${error && error.message ? error.message : error}`); }
        }
      }
      touch({ status: 'done', stage: 'done', finishedAt: new Date().toISOString(), result: r, ...testProgress.finalize() });
    } catch (e) {
      touch({ status: 'failed', stage: null, finishedAt: new Date().toISOString(), error: String(e.message || e).slice(0, 400), ...testProgress.finalize() });
    }
  })();
  return { conflict: false, task };
}

// ---------- BUG-20261202-007 收口复验异步任务（防同步 lint/测试冻结看板服务） ----------
// 原缺陷：POST /api/item/<编号>/worktree-cleanup 在 HTTP 处理路径同步执行 lint 与登记用例
//（spawnSync 上限 300 秒，lint 实测 56～66 秒），事件循环停摆期间整个看板服务不响应。
// 修复：POST 立即返回任务句柄，复验经异步 spawn 后台执行（i_retryWorktreeCleanup 已异步化），
// 阶段（lint / test）与结论落 cleanup-tasks 账本供页面轮询；同条目互斥（重复请求返回进行中
// 冲突不启动第二次复验）；服务重启时遗留 running 任务按实例归属核对后标记 interrupted——
// 复验不记成通过、「收口待处理」不关闭、条目可直接再次复验（恢复原语：lib/cleanup-tasks.mjs）。

// 任务视图（页面轮询与详情载荷的回包形态；结果对象随 result 透传，与同步版返回结构一致）
function f_cleanupTaskView(task) {
  if (!task) return null;
  const startedMs = Date.parse(task.startedAt);
  return {
    taskId: task.taskId,
    itemId: task.itemId,
    action: task.action, // reverify（在当前 dev 上重新复验）| retry（重试收口，只跑登记用例）
    atCurrent: task.atCurrent === true,
    status: task.status, // running | done | failed | interrupted
    stage: task.stage || null, // lint | test | null
    startedAt: task.startedAt,
    updatedAt: task.updatedAt || null,
    finishedAt: task.finishedAt || null,
    by: task.by || 'board',
    result: task.result ?? null,
    error: task.error || null,
    reason: task.reason || null,
    elapsedMs: Number.isFinite(startedMs) ? Math.max(0, Date.now() - startedMs) : null,
  };
}

// 启动收口复验任务：互斥冲突返回 { conflict, task, reason }；成功落账本并立即返回（不等待完成）。
// 后台执行 i_retryWorktreeCleanup（lint 与登记用例 spawn 后台跑，onStage 上报阶段），结论口径与
// 同步版一致：通过时照旧触发 i_resolveConfirmAfterMerge；过期写回守卫与确认任务同型（BUG-20260922-004
// 口径）——盘上任务已非本任务或已离开 running 时只更新内存视角、不落盘。
function f_startCleanupTask({ dataDir, root, itemId, atCurrent }) {
  const cur = i_cleanupTaskOf(dataDir, itemId);
  if (cur && cur.status === 'running') {
    // 归属实例已确认退出的遗留 running 任务先恢复落账再接受新任务；归属存活或历史无归属仍拒绝。
    if (!i_recoverAbandonedCleanupTask(dataDir, cur, { pid: SERVER_PID, startedAt: SERVER_STARTED_AT })) {
      return { conflict: true, task: f_cleanupTaskView(cur), reason: '该条目的收口复验已在进行中，请等待完成后再发起' };
    }
  }
  const task = {
    taskId: `wt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    itemId,
    action: atCurrent ? 'reverify' : 'retry',
    atCurrent: atCurrent === true,
    status: 'running',
    stage: null,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ownerPid: SERVER_PID,
    ownerStartedAt: SERVER_STARTED_AT,
    by: 'board',
    result: null,
    error: null,
    reason: null,
  };
  i_saveCleanupTask(dataDir, task);
  const touch = (patch) => {
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    const disk = i_cleanupTaskOf(dataDir, itemId);
    if (!disk || disk.taskId !== task.taskId || disk.status !== 'running') return;
    i_saveCleanupTask(dataDir, task);
  };
  // 异步执行（不 await 接口响应）：结果 / 异常 / 阶段推进全部落任务账本，前端轮询回填
  void (async () => {
    try {
      const result = await i_retryWorktreeCleanupAsync({ dataDir, projectRoot: root, itemId, atCurrent, onStage: (stage) => touch({ stage }) });
      if (result.verifiedCloseout && !result.reason) {
        try { i_resolveConfirmAfterMerge(dataDir, itemId, { commits: result.commits }); }
        catch (error) { console.warn(`收口后确认动作失败（复验结论不受影响）：${error && error.message ? error.message : error}`); }
      }
      touch({ status: result.reason ? 'failed' : 'done', stage: null, finishedAt: new Date().toISOString(), result, reason: result.reason || null });
    } catch (e) {
      touch({ status: 'failed', stage: null, finishedAt: new Date().toISOString(), error: String(e.message || e).slice(0, 400) });
    }
  })();
  return { conflict: false, task };
}

// 服务重启恢复：账本遗留 running = 归属实例已退出（任务结果不可能再落账）时明确标记
// interrupted 并在确认记录留痕；归属实例仍存活的任务不得误伤（BUG-20261023-001，含历史
// 无归属记录的兼容口径）。恢复原语与冲突路径共用：lib/confirm-recovery.mjs。

// ---------- REQ-20261030-001 定时任务 API（任务 CRUD / 列表视图 / 人工终止） ----------
// 校验失败返回 4xx 并带可读原因（AtbError → 400）；GET 只读不启动到期循环（避免只读浏览
// 即拉起后台执行）；创建/编辑等变更入口 ensure 循环——任务经 API 落地后到期检查即在跑。
async function f_handleCronApi(req, res, u, pathname, root, dataDir) {
  if (req.method === 'GET' && pathname === '/api/cron-tasks') {
    return f_sendJson(res, 200, { ...i_cronTasksView(dataDir), project: root });
  }
  // REQ-20261204-002 运行结果区：按需读取某一轮运行的完整明细（只读；任务列表数据里更早各轮
  // 只带历史行要显示的字段，明细等用户点开再读）。运行不存在或已被裁剪时抛可读原因，
  // 经统一错误处理返回 400 与 error 文案，前端据此显示「运行明细读取失败：<原因>」与「重试」
  const cronRunMatch = req.method === 'GET' ? pathname.match(/^\/api\/cron-tasks\/([^/]+)\/runs\/([^/]+)$/) : null;
  if (cronRunMatch) {
    const run = i_cronRunDetailView(dataDir, decodeURIComponent(cronRunMatch[1]), decodeURIComponent(cronRunMatch[2]));
    return f_sendJson(res, 200, { ok: true, run });
  }
  // REQ-20261211-004 用例耗时例外清单 API（须在下方按任务 id 的通配路由之前匹配）：
  // GET 清单视图；POST 登记（重复登记返回 409 与引导提示，不创建重复条目）；PUT 修改上限 / 理由；
  // DELETE 撤销。校验失败（AtbError）经统一错误处理返回 400 与可读原因，清单保持不变（SPEC-07）；
  // 登记 / 修改 / 撤销成功保存清单后各产生一次 Git 留痕提交，留痕失败不回滚保存（traced /
  // traceError 随响应下发，界面提示「Git 留痕未完成」，SPEC-05/08）。
  const slowExcMatch = pathname.match(/^\/api\/cron-tasks\/slow-case-exceptions(?:\/([^/]+))?$/);
  if (slowExcMatch) {
    const excId = slowExcMatch[1] ? decodeURIComponent(slowExcMatch[1]) : null;
    if (req.method === 'GET' && !excId) {
      return f_sendJson(res, 200, { ok: true, exceptions: i_slowCaseExceptionView(dataDir) });
    }
    if (req.method === 'POST' && !excId) {
      const body = JSON.parse((await f_readBody(req)) || '{}');
      const r = i_registerSlowCaseException({ projectRoot: root, dataDir, file: body.file, name: body.name, limitMs: body.limitMs, reason: body.reason });
      return f_sendJson(res, r.duplicate ? 409 : 200, r);
    }
    if (req.method === 'PUT' && excId) {
      const body = JSON.parse((await f_readBody(req)) || '{}');
      const r = i_updateSlowCaseException({ projectRoot: root, dataDir, id: excId, limitMs: body.limitMs, reason: body.reason });
      return f_sendJson(res, 200, r);
    }
    if (req.method === 'DELETE' && excId) {
      const r = i_revokeSlowCaseException({ projectRoot: root, dataDir, id: excId });
      return f_sendJson(res, 200, r);
    }
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }
  if (req.method === 'POST' && pathname === '/api/cron-tasks') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // timezone 可选（IANA 名称）：变异测试的昨日窗口按任务时区取日界（REQ-20261127-001）。
    // REQ-20261214-003 SPEC-02 / SPEC-08：名称 / cron / 时区校验通过后按运行时同口径检测项目
    // 脚本——缺脚本不落任务，返回 409 与缺失详情（missingScripts 每项 key/command/purpose；
    // package.json 缺失或损坏时 pkgAvailable=false 并带 pkgUnavailable 标记），等用户确认后走
    // setup-scripts 补写；脚本齐全照旧创建（SPEC-01 既有行为不变）。检测在服务端创建入口，
    // 绕过界面直调同样被拦（SPEC-08）
    i_validateCronTaskInput(body);
    const gaps = i_cronTaskScriptGaps(root);
    if (gaps.missingScripts.length) {
      return f_sendJson(res, 409, {
        error: gaps.pkgAvailable
          ? '项目缺少定时测试需要的 npm 脚本（lint 与 test:coverage），确认后可自动添加'
          : '无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本',
        ...gaps,
      });
    }
    const task = i_createCronTask(dataDir, { name: body.name, cron: body.cron, enabled: body.enabled, timezone: body.timezone });
    return f_sendJson(res, 201, { ok: true, task });
  }
  // REQ-20261214-003 SPEC-03：确认后补写缺失脚本并创建任务（body 与创建相同；缺失集合按服务端
  // 实时检测结果取，不信任客户端上送）。写入失败（AtbError → 400，含系统错误码）不创建任务、
  // 文件保持原样，可重试；成功 201 返回 { ok, task, addedScripts }——addedScripts 为本次实际
  // 写入的键，可为空数组（脚本已齐全时直接创建）。须在下方按任务 id 的通配路由之前匹配
  if (req.method === 'POST' && pathname === '/api/cron-tasks/setup-scripts') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const r = i_setupCronTaskScriptsAndCreate({ projectRoot: root, dataDir, name: body.name, cron: body.cron, enabled: body.enabled, timezone: body.timezone });
    return f_sendJson(res, 201, { ok: true, task: r.task, addedScripts: r.addedScripts });
  }
  const cronTaskMatch = pathname.match(/^\/api\/cron-tasks\/([^/]+)(\/(?:abort|run))?$/);
  if (cronTaskMatch) {
    const id = decodeURIComponent(cronTaskMatch[1]);
    if (req.method === 'PUT' && !cronTaskMatch[2]) {
      const body = JSON.parse((await f_readBody(req)) || '{}');
      const patch = {};
      if (body.name !== undefined) patch.name = body.name;
      if (body.cron !== undefined) patch.cron = body.cron;
      if (body.timezone !== undefined) patch.timezone = body.timezone;
      if (body.enabled !== undefined) patch.enabled = body.enabled === true;
      const task = i_updateCronTask(dataDir, id, patch);
      return f_sendJson(res, 200, { ok: true, task });
    }
    if (req.method === 'DELETE' && !cronTaskMatch[2]) {
      i_deleteCronTask(dataDir, id);
      return f_sendJson(res, 200, { ok: true });
    }
    if (req.method === 'POST' && cronTaskMatch[2] === '/run') {
      const result = i_triggerCronRun({ projectRoot: root, dataDir, taskId: id });
      return f_sendJson(res, result.ok ? 200 : 409, result);
    }
    if (req.method === 'POST' && cronTaskMatch[2] === '/abort') {
      const r = i_abortCronRun(dataDir);
      return f_sendJson(res, r.ok ? 200 : 409, r);
    }
  }
  return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
}

async function f_handleApi(req, res, u, pathname) {
  // ---- 与项目无关 ----
  if (req.method === 'GET' && pathname === '/api/health') {
    // BUG-20261218-013 构建身份：构建根（scripts/ 上级的真实路径）+ git 提交 / 脏标记 +
    // package.json 真实版本，与本仓库 CLI 侧同源同口径（scripts/lib/build-consistency.mjs）——
    // 同机多构建并存时（同版本号、行为不同），health 从此可区分「这个服务来自哪份代码」。
    const buildIdentity = i_executingBuildIdentity();
    return f_sendJson(res, 200, {
      ok: true,
      port: PORT,
      // BUG-20261218-013：version 改读构建自身 package.json 的真实版本（读不到为 null），
      // 替代写死的 0.1.1——旧值与 package.json 版本和实际代码都无关，无法区分两份构建。
      version: buildIdentity.version,
      // BUG-20261218-013：构建身份随健康载荷下发，调度执行入口与人工排障以此为对照面。
      build: { root: buildIdentity.root, commit: buildIdentity.commit, dirty: buildIdentity.dirty },
      // BUG-20260907-017：暴露进程 pid 与启动时间——服务为常驻进程、路由集启动时固化，
      // 静态前端却实时读盘；代码更新后旧进程缺新接口（如 /api/refine/*）而前端已更新，
      // 出现「未知接口」报错。atb serve 据此识别版本过旧并自动重启。
      pid: SERVER_PID,
      startedAt: SERVER_STARTED_AT,
      // REQ-20261206-002：运行模式（beta=源码启动 / default=命令安装启动）——页面徽标与
      // 下游工具读取同一结论；判定口径见 lib/launch-mode.mjs 与条目 README「模式判定口径」。
      mode: SERVER_MODE,
      // REQ-20261126-002 反馈渠道：目标识别结果随健康载荷下发——target 为提交目标（注册表顺序
      // 第一个满足识别标准的项目，null=没有可识别目标）；atbRoots 供前端判断「当前项目是否
      // ATB 项目」以显隐反馈入口（SC-02 / SC-08），入口显示不依赖 target 是否可识别（SC-05）。
      feedback: (() => {
        const roots = f_feedbackTargetRoots();
        return { target: roots.length ? { root: roots[0], name: 'agent-team-board' } : null, atbRoots: roots };
      })(),
      // BUG-20261211-002：下发列表与默认项目按模式同口径——默认模式过滤 agent-team-board
      // 项目（defaultProject 同口径，被过滤空时为 null）；beta 模式全列所有项目。
      projects: f_visibleProjectsByMode(),
      defaultProject: f_defaultProjectRoot(),
    });
  }

  // REQ-20260920-004 命令模块：命令清单（与项目无关，只读）——注册表序列化是前端清单唯一
  // 来源（分组 / 命令 / 参数元数据 / 高危 / 禁用 / serve 标记），杜绝前端手抄清单漂移。
  // 恒定排除 Oncall 咨询 / 讨论 / 增长三组（EXCLUDED_PREFIXES，测试断言恒不出现）。
  // REQ-20260922-001：下发 visibleGroups（agentOnly 分组 / 命令过滤后的副本）——AI Agent
  // 工作流命令（batch / run / refine / summary / translate 全组与 claim / report /
  // hold declare）不在看板呈现；注册表本体与 CLI 同步口径不变（agentOnly 命令经
  // /api/cli/run 由 validateRunRequest 一并拒绝，防绕过界面直接调接口）。
  if (req.method === 'GET' && pathname === '/api/cli/commands') {
    return f_sendJson(res, 200, { groups: i_visibleGroups(), excluded: i_EXCLUDED_PREFIXES });
  }

  // REQ-20260916-007 数据布局迁移（旧 docs/agent-team-board/ → agent-team-board/{data,runtime}）：
  // 只读探测 + 一键迁移，均不依赖 ?project= 已初始化（旧项目 dataDir 为空态也要能用设置页入口）。
  if (req.method === 'POST' && pathname === '/api/layout/state') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const abs = f_resolveProjectPath(body.path);
    const st = i_layoutState(abs);
    return f_sendJson(res, 200, {
      ok: true,
      root: abs,
      legacy: st.legacy,
      modern: st.modern,
      hint: st.legacy
        ? '检测到旧布局（docs/agent-team-board/）：可一键迁移到新布局（条目文档进 data/ 并保留 git 历史，运行数据迁 runtime/ 并停止提交）'
        : st.modern
          ? '已是新布局（agent-team-board/data 用户数据 + runtime 应用数据）'
          : '未检测到看板数据：请用「初始化项目」新建',
    });
  }

  if (req.method === 'POST' && pathname === '/api/migrate') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const abs = f_resolveProjectPath(body.path);
    // 本仓库特例：batch-execution.md 迁 skills/atb-req/（2026-09-17 人工确认，
    // 机制文档属用户数据；REQ-20261211-010 随技能改名更新目标目录）；其他项目该文件归 runtime 共享文档
    const skillsTarget = path.basename(abs) === 'agent-team-board'
      ? path.join(abs, 'skills', 'atb-req')
      : null;
    const r = migrateLayout__migrateLayout(abs, { skillsDir: skillsTarget });
    if (r.changed) {
      try { f_registerProject(abs, { explicit: true }); } catch (error) { console.error(`迁移后项目登记失败（迁移本身已完成，不阻断）：${error && error.message ? error.message : error}`); }
    }
    return f_sendJson(res, 200, { ok: true, ...r });
  }

  // REQ-20260910-003 全局任务看板：聚合全部注册项目「在工作」的批量任务（只读、与 ?project= 无关）。
  // 在工作口径 = unfinishedBatches / unfinishedRefineBatches（status !== finished），再排除已终止
  //（aborted）——已结束/已终止不出现，收尾后下一轮轮询自然移出；单项目读盘失败只影响该项目行。
  if (req.method === 'GET' && pathname === '/api/batch/global') {
    return f_sendJson(res, 200, { ok: true, projects: f_aggregateGlobalTasks() });
  }

  // ---------- REQ-20261030-001 定时测试结果全局聚合（跨项目只读，与 ?project= 无关）：
  // 只列出配置了定时任务的项目；每项目给最近一次运行展示面、更早历史（倒序）与最近一次
  // 到点被延后的说明输入。单项目读盘失败只影响该项目行（error 字段），不拖垮整体。
  if (req.method === 'GET' && pathname === '/api/cron/global') {
    const projects = f_loadRegistry().projects.map((p) => {
      const dir = i_dataDirFrom(p);
      if (!dir) return { root: p, name: f_shortProjectDirName(p), taskCount: 0 };
      return { ...i_cronGlobalView([{ root: p, dataDir: dir, name: f_shortProjectDirName(p) }])[0] };
    }).filter((x) => x && (x.taskCount > 0 || x.error));
    return f_sendJson(res, 200, { ok: true, projects });
  }

  // ---------- REQ-20260910-005 项目管理（初始化 / 导入 / 移出） ----------
  // 全部放在 resolveProject 之前：注册表清空（全部移出）的空态下这些入口必须可用，
  // 且不得受 ?project= 隐式登记（removed 闸门）影响——目标一律由 body.path 显式指定。

  if (req.method === 'POST' && pathname === '/api/project/preview') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const abs = f_resolveProjectPath(body.path);
    const dataDir = i_dataDirFrom(abs);
    const gitRoot = i_gitRootFrom(abs) || abs; // initData 的写入目标口径（git 根优先）
    return f_sendJson(res, 200, {
      ok: true,
      root: abs, // realpath：子目录 / 符号链接都明确显示解析后的目标
      name: f_shortProjectDirName(abs),
      dataDir, // 向上解析到的已有数据目录（可能在上级或仓库根），null = 未初始化
      wouldWrite: path.join(gitRoot, i_DATA_REL_DIR), // 初始化将写入的实际位置
      initialized: !!dataDir,
    });
  }

  if (req.method === 'POST' && pathname === '/api/project/remove') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // REQ-20260910-010：放宽存在性校验——目录已不存在的注册记录也可移出（否则失效记录永远清不掉）
    const abs = f_resolveProjectRemovePath(body.path);
    f_unregisterProject(abs); // 不在列表中 → AtbError → 400；只改注册表，不触碰磁盘与任务
    const def = f_defaultProjectRoot(); // 先解析默认（可能重播种），再取一致快照
    // BUG-20261212-004：响应 projects 与 /api/health 同口径（默认模式过滤 agent-team-board 项目），
    // 只作用于下发结果、不写注册表——否则前端写回后列表「回现」被过滤项目。
    return f_sendJson(res, 200, { ok: true, removed: abs, projects: f_visibleProjectsByMode(), defaultProject: def });
  }

  // REQ-20260910-010 目录存在性检测（只读）：逐项分类 + 汇总计数。
  // 不写注册表、不播种默认项目、不解析 ?project=（注册表级接口，空态下也可用）。
  if (req.method === 'POST' && pathname === '/api/project/scan') {
    // BUG-20261212-004：扫描下发与 /api/health 同一口径——rows 只映射可见项目（默认模式不含
    // agent-team-board 项目），summary 随可见口径计数；defaultProject 取可见列表首项，纯读取
    // （不触发空表播种，保持检测只读），注册表文件不读写。
    const visible = f_visibleProjectsByMode();
    const rows = visible.map((root) => ({ path: root, ...f_classifyProjectRoot(root) }));
    const summary = {
      total: rows.length,
      missing: rows.filter((r) => r.state === 'missing').length,
      error: rows.filter((r) => r.state === 'error').length,
    };
    return f_sendJson(res, 200, {
      ok: true,
      projects: rows,
      summary,
      defaultProject: visible[0] ?? null, // 纯读取（不触发空表播种，保持检测只读），与 /api/health 同口径
    });
  }

  // REQ-20260910-010 批量移出不存在的目录：确认时在服务端逐项重新核实候选——
  // 已恢复存在 / 已不在注册表（其他窗口已移出）/ 状态无法确定 一律跳过并说明原因，
  // 只移出仍判 missing 的候选；绝不扩大到请求范围之外的项目（注册表其他项原样保留）。
  if (req.method === 'POST' && pathname === '/api/project/remove-missing') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const paths = body.paths;
    if (!Array.isArray(paths) || !paths.length) {
      throw new i_AtbError('paths 必须是待移出项目根路径的非空数组');
    }
    for (const p of paths) {
      if (typeof p !== 'string' || !p || !path.isAbsolute(p)) {
        throw new i_AtbError(`paths 中的路径必须是绝对路径，得到：${p}`);
      }
    }
    const registered = new Set(f_loadRegistry().projects);
    const removed = [];
    const skipped = [];
    const failed = [];
    for (const raw of paths) {
      const root = f_resolveProjectRemovePath(raw);
      if (!registered.has(root)) {
        skipped.push({ path: root, reason: '不在当前项目列表中（可能已被其他窗口移出）' });
        continue;
      }
      const c = f_classifyProjectRoot(root);
      if (c.state === 'exists') {
        skipped.push({ path: root, reason: '目录已恢复存在，不再作为不存在目录移出' });
        continue;
      }
      if (c.state === 'error') {
        skipped.push({ path: root, reason: `状态无法确定（${c.reason || '检测失败'}），已跳过` });
        continue;
      }
      try {
        f_unregisterProject(root); // 仍判 missing → 仅改注册表（projects → removed），不触碰磁盘与任务
        removed.push(root);
      } catch (e) {
        failed.push({ path: root, reason: e && e.message ? e.message : '未知原因' });
      }
    }
    const def = f_defaultProjectRoot(); // 先解析默认（可能重播种），再取一致快照
    return f_sendJson(res, 200, {
      ok: true,
      removed,
      skipped,
      failed,
      projects: f_visibleProjectsByMode(), // BUG-20261212-004：下发与 /api/health 同口径，只作用于响应、不写注册表
      defaultProject: def,
    });
  }

  if (req.method === 'POST' && pathname === '/api/register') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const abs = f_resolveProjectPath(body.path);
    // REQ-20261206-002：模式项目闸门（beta 项目范围放开 / 默认模式拒绝导入 agent-team-board
    // 项目——BUG-20261211-002），先于看板数据检查——被限项目不进入后续任何登记路径
    f_assertProjectAllowedByMode(abs, body.path);
    // 导入语义（REQ-20260910-005）：要求目录已有看板数据；未初始化明确提示改用初始化
    if (body.requireInitialized && !i_dataDirFrom(abs)) {
      throw new i_AtbError(`该目录没有看板数据（${i_DATA_REL_DIR}）：如需新建请用「初始化项目」；若数据在上级目录，请导入对应项目根`);
    }
    f_registerProject(abs, { explicit: true }); // 显式导入：清除 removed 标记（重新导入语义）
    // BUG-20261212-004：响应 projects 与 /api/health 同口径（默认模式过滤 agent-team-board 项目），
    // 只作用于下发结果、不写注册表——前端把该列表写回切换器与管理面板共用状态。
    return f_sendJson(res, 200, { ok: true, root: abs, projects: f_visibleProjectsByMode() });
  }

  if (req.method === 'POST' && pathname === '/api/init') {
    // 兼容旧签名 ?project=（multi-project M3 与旧前端初始化按钮），新入口 body.path（管理面板）
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const raw = typeof body.path === 'string' && body.path ? body.path : u.searchParams.get('project');
    const abs = f_resolveProjectPath(raw);
    // REQ-20261206-002：模式项目闸门先于建数据——默认模式对 agent-team-board 项目的初始化
    // 一律 400，不创建目录数据、不写注册表（beta 项目范围放开后普通项目放行——BUG-20261211-002）
    f_assertProjectAllowedByMode(abs, raw);
    const dir = i_initData(abs); // 已有数据（含向上解析到仓库根/上级）→ AtbError，不覆盖
    // 部分完成兜底：数据已落盘但登记失败时，明确告知已完成的步骤并指引用导入恢复（禁止重复覆盖数据）
    try {
      f_registerProject(abs, { explicit: true });
    } catch (e) {
      throw new i_AtbError(`初始化已完成（${dir}），但加入项目列表失败：${e && e.message ? e.message : '未知原因'}；请在「管理项目」中改用「导入项目」恢复`);
    }
    // BUG-20261212-004：响应 projects 与 /api/health 同口径（同 /api/register，只作用于下发结果）。
    return f_sendJson(res, 200, { ok: true, dataDir: dir, root: abs, projects: f_visibleProjectsByMode() });
  }

  const { root } = f_resolveProject(u);
  // REQ-20260910-005：注册表为空且无可播种默认项目（全部被移出）→ 无项目空态。
  // 看板接口给出 noProject 载荷（前端渲染引导），其余数据接口 400 指引到管理入口。
  if (!root) {
    if (req.method === 'GET' && pathname === '/api/board') {
      return f_sendJson(res, 200, {
        noProject: true,
        initialized: false,
        dataDir: null,
        projectRoot: null,
        generatedAt: new Date().toISOString(),
        items: [],
      });
    }
    throw new i_AtbError('当前没有已注册项目：请通过右上「管理项目」初始化或导入项目');
  }
  const dataDir = i_dataDirFrom(root);

  // REQ-20261210-013 定时发布：到期检查挂在看板请求上（含轮询 GET）——路由处理前先跑一次
  // 到点 / 错过判定。tick 幂等且轻量：未启用或同一触发分钟已处理时只读两份小文件 + 日期运算
  // 即返回；到点才装配候选并创建（与「新建版本」同一数据层）。检查失败不阻塞本次请求
  //（留警告，下个请求按同一判定重试）；错过不补跑的留痕语义在 scheduled-release 模块内。
  if (dataDir) {
    try {
      const scheduled = i_scheduledReleaseTick({ projectRoot: root, dataDir });
      // REQ-20261215-004（SPEC-10）：定时发布新建版本计划同样触发稳定性判定与落盘
      //（创建即稳定时触发第 1 次发布检查需求；失败留日志不阻断本次请求）。
      if (scheduled && scheduled.handled && scheduled.created) {
        try { i_sweepVersionStability(dataDir, root); } catch (e) { console.warn(`定时发布计划稳定性判定失败（${root}）：`, e && e.message ? e.message : e); }
      }
    } catch (e) {
      console.warn(`定时发布到期检查失败（${root}）：`, e && e.message ? e.message : e);
    }
  }

  // ---------- REQ-20260920-004 命令模块：白名单下发（同一 CLI 入口，--dir 绑定当前项目） ----------
  // 安全边界（条目 README「安全与权限边界」）：
  // - 白名单下发：仅命令清单内命令可执行（cli-registry.validateRunRequest），未注册一律拒绝；
  //   参数以数组逐个传递给子进程（不经 shell 字符串拼接），本模块不构成任意命令执行通道；
  // - --dir 由服务端强制注入（args 携带 --dir 即拒绝），下发目标不可篡改；
  // - 并发：同一项目同一时间仅一个命令在途（per-root 内存互斥），在途再下发 409；
  // - 执行记录仅存内存（会话内口径）：服务重启即丢，前端对在途判「结果未知」不悬挂；
  // - 状态铁律不变：网页是人工入口，经本模块执行人工专属命令等同人工在终端执行；
  //   Agent 侧权限边界（PreToolUse 状态守卫、认领锁）不因本模块放宽。
  if (req.method === 'POST' && pathname === '/api/cli/run') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const v = i_validateRunRequest(body);
    if (!v.ok) throw new i_AtbError(v.error);
    const prev = cliRuns.get(root);
    if (prev && prev.running) {
      return f_sendJson(res, 409, {
        error: `该项目已有命令在执行中（${prev.name}），完成后才能再次下发`,
        conflict: true,
        runningName: prev.name,
      });
    }
    const runId = `cli-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    // 展示与下发严格同构：argv 即实际传给子进程的完整参数（atb 语义 + 注入的 --dir）
    const argv = [ATB_CLI_ABS, ...v.tokens, ...v.args, '--dir', root];
    const display = ['atb', ...v.tokens, ...v.args, '--dir', root];
    const job = {
      runId,
      name: v.spec.name,
      argv: display,
      startedAt: new Date().toISOString(),
      running: true,
      exitCode: null,
      signal: null,
      stdout: '',
      stderr: '',
      durationMs: null,
      truncated: false,
      spawnError: null,
    };
    cliRuns.set(root, job);
    const startedAt = Date.now();
    const collect = (chunk, key) => {
      if (job[key].length >= CLI_OUTPUT_MAX_BYTES) { job.truncated = true; return; }
      job[key] += chunk.toString('utf8');
      if (job[key].length > CLI_OUTPUT_MAX_BYTES) {
        job[key] = job[key].slice(0, CLI_OUTPUT_MAX_BYTES);
        job.truncated = true;
      }
    };
    const finish = (exitCode, signal, spawnError) => {
      job.running = false;
      job.exitCode = exitCode;
      job.signal = signal || null;
      job.durationMs = Date.now() - startedAt;
      if (spawnError) job.spawnError = String(spawnError.message || spawnError);
    };
    try {
      const child = liteChildProcess.spawn(process.execPath, argv, { cwd: root });
      child.stdout.on('data', (c) => collect(c, 'stdout'));
      child.stderr.on('data', (c) => collect(c, 'stderr'));
      child.on('error', (e) => finish(null, null, e)); // 拉起失败（如解释器不可用）落失败态，不悬挂
      child.on('close', (code, signal) => finish(code, signal));
    } catch (e) {
      finish(null, null, e);
    }
    // 立即返回（异步执行）：长耗时命令不阻塞看板轮询与其他模块操作
    return f_sendJson(res, 200, { ok: true, runId, name: v.spec.name, argv: display });
  }

  // 在途 / 最近一次执行结果（前端 1s 轮询收敛；无记录 404 = 服务重启丢失，前端判结果未知）
  if (req.method === 'GET' && pathname === '/api/cli/run-status') {
    const job = cliRuns.get(root);
    if (!job) {
      return f_sendJson(res, 404, { error: '该项目没有命令执行记录（服务可能已重启；此前在途执行的结果未知）' });
    }
    return f_sendJson(res, 200, { ...job });
  }

  // ---------- REQ-20260911-009 Git 工作流（设置页「Git 工作流」分区）：只读状态 + 人工初始化 dev ----------
  // branch-state 只读（进入设置页即加载）；init-dev 为人工网页操作（按需创建 dev 并整体切换，
  // 幂等；非 git 项目明确拒绝，不出现可点击但必然失败的入口）。
  if (req.method === 'GET' && pathname === '/api/git/branch-state') {
    return f_sendJson(res, 200, { ok: true, ...i_gitBranchState(root) });
  }
  if (req.method === 'POST' && pathname === '/api/git/init-dev') {
    const before = i_gitBranchState(root);
    if (!before.isRepo) {
      throw new i_AtbError('项目不是 git 仓库：请先在终端完成 git 初始化（或经 atb init 新项目初始化），再启用 dev 分支工作流');
    }
    const r = i_ensureDevWorkflow(root);
    return f_sendJson(res, 200, { ok: true, before, after: r.after, devCreated: r.devCreated, switched: r.switched });
  }

  // File Board 只读文件 API（与项目参数绑定）；handleFsApi 返回 null 表示未命中
  const fsResult = await f_handleFsApi(req, res, u, pathname, root);
  if (fsResult !== null) return fsResult;
  if (pathname.startsWith('/api/fs')) {
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // ---------- 批量开发（REQ-20260906-002；REQ-20260908-010 改名）：批次/运行账本接口，绑定 ?project= ----------
  // REQ-20261124-004：条目依赖与本项模型已下线，/api/item/{编号}/policy 不再注册，落到末尾「未知接口」404

  if (req.method === 'POST' && pathname === '/api/batch/create') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    void body; // REQ-20261201-012：loop 无需创建——body.ids 等遗留参数忽略
    // SPEC-03 / SPEC-03-1：启动即开一轮，不建批次账本；队列已空时不进入运行态。
    // SPEC-03-2：已有一轮在执行（在途运行，或本轮已开始未终止且还有可领条目）时拒绝重复启动。
    // SPEC-03-4：上一轮被终止（含在途未收尾或已收尾、队列里还有待领条目）时允许再开新一轮——
    // 终止态由 i_loopStart 内的重置步骤清除，不因 aborted 的 stop 误拒。
    // 三种判定与重置顺序收敛在 batch.i_loopStart（先拦截，后重置标记）。
    const started = i_loopStart(dataDir);
    return f_sendJson(res, 200, {
      ok: true,
      created: true,
      agent: 'subagent',
      counts: { candidates: started.candidates },
      prompt: i_normalizePromptForDisplay(i_loopPrompt(dataDir, { projectRoot: root, modelSource: 'follow' })),
    });
  }

  // REQ-20260908-020 沿革 → REQ-20261201-012：终止本轮 AI 开发 loop（人工，二次确认后调用）
  // REQ-20261206-001：任务面板人工强制收尾在途运行（二次确认 + 必填原因后调用）。收尾逻辑在
  // batch.i_forceCloseoutRun；这里只解析参数，参数不合法时抛 400、不改任何数据。
  if (req.method === 'POST' && pathname === '/api/batch/run/force-closeout') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const runId = String(body.runId ?? '').trim();
    if (!runId) throw new i_AtbError('缺少 runId：请指明要强制收尾的运行');
    const r = await i_forceCloseoutRun(dataDir, runId, { reason: body.reason });
    return f_sendJson(res, 200, {
      ok: true,
      runId,
      itemId: r.run.itemId,
      phase: r.run.phase,
      ...(r.run.worktree ? { worktree: r.run.worktree } : {}),
    });
  }

  if (req.method === 'POST' && pathname === '/api/batch/abort') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const r = i_loopAbort(dataDir);
    return f_sendJson(res, 200, r);
  }

  // REQ-20260910-002：任务模块「提示词」页签工作区入口可用性（只读探测，无副作用；
  // 探测不到 ≠ 深链必然失败，前端仅据此「禁用 + 说明」如实反馈）
  if (req.method === 'GET' && pathname === '/api/workspace/apps') {
    return f_sendJson(res, 200, i_detectWorkspaceApps());
  }

  // REQ-20260908-020 批量任务设置：Agent 展示 + 「任务类型 × Agent」四路子代理模型/智能档位
  if (req.method === 'GET' && pathname === '/api/tasks/settings') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const settings = i_loadTaskSettings(dataDir);
    // REQ-20261214-004：读取带出 V1/V2 模式分区——人工指定值 enabled 之外补当前生效模式 mode
    // 与来源 source（清单推导现算，不落盘）；读取不产生任何代办创建
    // REQ-20261218-001 SPEC-03：响应顶层带技术栈识别结果 stacks（现算不落盘，取值 'node' /
    // 'typescript' / 'swift'）——设置页「测试运行器」分区按识别结果决定显示哪些配置项
    const detected = f_detectTaskStacks(root);
    return f_sendJson(res, 200, {
      settings: { ...settings, litenvi: i_litenviPartitionView(root, settings.litenvi.enabled) },
      stacks: detected.stacks,
      languageDeclared: detected.languageDeclared,
    });
  }
  if (req.method === 'POST' && pathname === '/api/tasks/settings') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // REQ-20260909-011：agents / models 键保留但忽略（兼容旧客户端不报错，不落盘——按 Agent 的
    // 配置已随设置精简移除）；保存完善流转开关，省略的分区保留既有值。litenvi 分区自
    // REQ-20261214-004 起承载 V1/V2 模式人工指定值（enabled：true=V2、false=V1、null=跟随项目
    // 依赖）——省略时保留既有值，enabled 非布尔且非 null 时由保存层整体拒绝（不产生半截配置）。
    const settings = i_saveTaskSettings(dataDir, {
      refine: body.refine ?? undefined,
      // REQ-20261203-001：测试运行器分区（声明测试目录 / Swift target / TypeScript 测试命令；
      // scheme / destination 等隐藏字段省略时保留既有值，非法值由保存层整体拒绝）
      testing: body.testing ?? undefined,
      // REQ-20261210-013：定时发布分区（enabled + intervalWeeks 1～4 周）——省略时保留既有值，
      // 非法值由保存层整体拒绝（不产生半截配置，既有分区不受影响——SC-11）
      scheduledRelease: body.scheduledRelease ?? undefined,
      // REQ-20261214-004：V1/V2 模式人工指定值——省略时保留既有值，非法值整体拒绝
      litenvi: body.litenvi ?? undefined,
      // REQ-20261216-003：并发度分区（AI 分析 / 开发两路 1～10，子键可局部提交）——省略时保留
      // 既有值，任一路非法由保存层整体拒绝（不产生半截配置，既有分区不受影响）
      concurrency: body.concurrency ?? undefined,
      // REQ-20261216-004：依赖库调试分区（三方库父目录 + 各库开关，子键可局部提交）——省略时
      // 保留既有值，父目录非字符串或开关值非布尔由保存层整体拒绝（400 说明指明 depDebug，
      // 不落盘、既有分区不受影响）
      depDebug: body.depDebug ?? undefined,
    });
    // REQ-20261214-004：代办只在「保存了模式」时判定——本次请求携带 litenvi 分区才按保存后的
    // 生效模式对照清单实际做方向判定（需要引入 add / 移除 remove 时带出草稿，看板前端经既有
    // 公开通通道 POST /api/new 自动创建；一致时 needsRequirement 为 null、零创建）；其余分区
    // 的保存不附带代办判定（打开设置页或读取设置也不产生任何创建）
    const litenviSaved = body.litenvi !== undefined && body.litenvi !== null;
    return f_sendJson(res, 200, {
      ok: true,
      settings: { ...settings, litenvi: i_litenviPartitionView(root, settings.litenvi.enabled) },
      ...(litenviSaved ? { litenviResult: i_litenviRequirementResult(root, settings.litenvi.enabled) } : {}),
    });
  }

  // REQ-20261216-004 依赖库本地调试：清单识别（只读，识别结果现算不落盘）——设置页「依赖库
  // 调试」面板与 atb deps list --json 共用同一视图（stacks / xcodeOnly / deps 同构）。
  if (req.method === 'GET' && pathname === '/api/dep-debug/list') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    return f_sendJson(res, 200, { ok: true, ...i_depDebugView(root, dataDir) });
  }
  // 开关动作（与设置页开关、atb deps debug 同一通道）：按需执行机制命令（npm install --no-save /
  // npm install / swift package edit / end-edit；磁盘已是要的状态时零命令直接成功——
  // BUG-20261217-027）再落盘 depDebug.deps；失败（含前置不满足）抛
  // i_AtbError → 统一 400 人话说明，开关保持原状。
  if (req.method === 'POST' && pathname === '/api/dep-debug/toggle') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) throw new i_AtbError('缺少库名 name：请指明要切换调试模式的依赖库');
    if (typeof body.on !== 'boolean') throw new i_AtbError('on 必须是布尔值（true=打开调试模式，false=关闭调试模式）');
    const dep = i_setDepDebug(root, dataDir, name, body.on);
    return f_sendJson(res, 200, { ok: true, dep });
  }
  // 统一应用（设置页「保存」入口，BUG-20261217-022）：请求体 deps 是「打算调试哪些库」的完整表态
  // { 库名: true/false }，没提到的库沿用已保存的开关。Node 栈所有要打开的库放进同一条
  // npm install --no-save，避免逐库执行时后一条冲掉前一条的链接；执行后回读校验，有库不是链接
  // 则整批不落盘（统一 400 人话说明，点名库名）。
  if (req.method === 'POST' && pathname === '/api/dep-debug/apply') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const deps = body && body.deps;
    if (!deps || typeof deps !== 'object' || Array.isArray(deps)) throw new i_AtbError('缺少调试开关 deps：请传入 { 库名: true/false }');
    return f_sendJson(res, 200, { ok: true, ...i_applyDepDebug(root, dataDir, deps) });
  }

  // REQ-20261210-013 提醒状态查询（只读，SC-7）：未发布定时发布计划的 pending / plan 与当前
  // 在途的 AI 分析 / AI 开发运行 activeRun，供看板轮询侧提醒判定（SC-5 / SC-6 以该接口为准）。
  if (req.method === 'GET' && pathname === '/api/scheduled-release/state') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    return f_sendJson(res, 200, i_scheduledReleaseState({ dataDir, projectRoot: root }));
  }

  if (req.method === 'GET' && pathname === '/api/batch/prompt') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    // REQ-20261201-012：提示词实时生成（领取即开一轮，无批次账本可读）
    return f_sendJson(res, 200, { prompt: i_normalizePromptForDisplay(i_loopPrompt(dataDir, { projectRoot: root, modelSource: 'follow' })) });
  }

  if (req.method === 'GET' && pathname === '/api/batch/current') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    // REQ-20261201-012：loop 视图——运行状态只由运行账本与条目状态推导，不再读批次账本
    const check = i_checkLoop(dataDir);
    const loopIdle = !check.current && check.counts.reported + check.counts.blocked + check.counts.failed + check.counts.returned === 0;
    // BUG-20261212-007 方案 C：顶层 cronRun 随响应携带定时测试运行状态（与 /api/cron-tasks 的
    // running 同形，无运行时为 null）——AI 开发页签横幅据它显示 / 消失，不再请求定时任务接口；
    // 「没有当前轮」的精简响应同样携带（横幅取数走本接口，不区分有无当前轮）。
    const cronRun = i_cronRunningView(dataDir);
    if (loopIdle) {
      return f_sendJson(res, 200, { batch: null, stats: { candidates: check.counts.remaining }, cronRun });
    }
    let current = null;
    if (check.current) {
      let title = '';
      try { title = i_readStatus(i_resolveItemDir(dataDir, check.current.itemId).dir).title; } catch { title = ''; }
      current = {
        runId: check.current.runId,
        itemId: check.current.itemId,
        owner: check.current.owner,
        phase: check.current.phase,
        createdAt: check.current.at,
        title,
      };
    }
    const records = i_listLoopRuns(dataDir, { offset: 0, limit: 5 });
    const pending = i_candidateItems(dataDir).slice(0, 20).map((x) => ({ id: x.id, title: x.title }));
    return f_sendJson(res, 200, {
      batch: {
        mode: 'subagent',
        status: check.current ? 'running' : (check.nextAction === 'stop' ? 'finished' : 'running'),
        pauseRequested: false, // 暂停功能已随批次机制取消（README 修订说明第 8 条）
        createdAt: records.records.length ? records.records[records.records.length - 1].at : null,
        lastActivityAt: records.records.length ? records.records[0].at : null,
        abortRequested: check.status === 'aborted',
        aborted: check.status === 'aborted',
        prompt: i_normalizePromptForDisplay(i_loopPrompt(dataDir, { projectRoot: root, modelSource: 'follow' })),
      },
      current,
      counts: {
        total: check.counts.total,
        reported: check.counts.reported,
        failed: check.counts.failed,
        interrupted: 0,
        remaining: check.counts.remaining,
        blockedRuns: check.counts.blocked,
        // BUG-20261217-001：合回计数随核对状态如实下发（README EXPECT-02 / SC-03）——
        // 只补 counts 内两个数值字段，不追加顶层字段、面板不新增控件。
        pendingMerge: check.counts.pendingMerge,
        mergeFailed: check.counts.mergeFailed,
      },
      records: records.records,
      recordsTotal: records.total,
      pending,
      nextAction: check.nextAction,
      notice: check.notice || null,
      cronRun,
    });
  }

  // REQ-20261201-012：批次专属操作随批次机制取消——条目恢复可领状态后自动出现在实时队列
  if (req.method === 'POST' && (pathname === '/api/batch/retry' || pathname === '/api/batch/continue' || pathname === '/api/batch/pause' || pathname === '/api/batch/delete')) {
    throw new i_AtbError('批次机制已移除：「重新执行 / 续接 / 暂停 / 删除批次」不再使用——条目恢复已计划且未认领后，下一次 loop next 自动领取');
  }

  if (req.method === 'GET' && pathname === '/api/batch/records') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const offset = Math.max(0, Number(u.searchParams.get('offset') || 0) || 0);
    const limit = Math.min(100, Math.max(1, Number(u.searchParams.get('limit') || 20) || 20));
    const r = i_listLoopRuns(dataDir, { offset, limit });
    return f_sendJson(res, 200, { ...r });
  }

  // ---------- 需求完善（REQ-20260907-003）：待接受条目批量补文档（不进状态机、不占实施互斥） ----------

  if (req.method === 'GET' && pathname === '/api/refine/candidates') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    let cands = i_refineCandidates(dataDir);
    const ids = u.searchParams.get('ids');
    if (ids) {
      const want = new Set(ids.split(',').map((s) => s.trim()).filter(Boolean));
      cands = cands.filter((c) => want.has(c.id));
    }
    return f_sendJson(res, 200, { candidates: cands });
  }

  if (req.method === 'POST' && pathname === '/api/refine/create') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    void body; // REQ-20261201-012：loop 无需创建——body.ids / body.mode 等遗留参数忽略
    // SPEC-02 / SPEC-03：领取即开一轮，不建批次账本；没有可完善候选时提示不进入运行态
    // BUG-20261204-002：候选非空、确定开出新一轮时清除上一轮终止标记——与开发侧
    // /api/batch/create（i_loopStart）同位置同顺序（先拦截无候选，后重置标记）；
    // 无候选报错分支保留标记，清除点不放 refine next（后台残留调度不得自行解除人工终止）
    if (!i_refineCandidates(dataDir).length) {
      throw new i_AtbError('当前没有可完善候选：已接受条目均已完善（或尚无已接受条目）');
    }
    i_resetRefineLoop(dataDir);
    return f_sendJson(res, 200, {
      ok: true,
      created: true,
      mode: 'subagent',
      agent: 'subagent',
      counts: { candidates: i_refineCandidates(dataDir).length },
      prompt: i_normalizePromptForDisplay(i_refineLoopPrompt(dataDir, { projectRoot: root, modelSource: 'follow' }), { autoPlan: i_refineAutoPlanOn(dataDir) }),
    });
  }

  if (req.method === 'POST' && pathname === '/api/refine/abort') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const r = i_abortRefineLoop(dataDir);
    return f_sendJson(res, 200, r);
  }

  if (req.method === 'GET' && pathname === '/api/refine/current') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const stats = { candidates: i_refineCandidates(dataDir).length };
    const check = i_checkRefineLoop(dataDir);
    const loopIdle = (!check.currents || !check.currents.length) && check.counts.done + check.counts.failed + check.counts.interrupted === 0;
    // BUG-20261212-007 方案 C：顶层 cronRun 随响应携带定时测试运行状态（与 /api/cron-tasks 的
    // running 同形，无运行时为 null）——AI 分析页签横幅据它显示 / 消失，不再请求定时任务接口；
    // 「没有当前轮」的精简响应同样携带（横幅取数走本接口，不区分有无当前轮）。
    const cronRun = i_cronRunningView(dataDir);
    // REQ-20261216-003：AI 分析并发度生效值随响应下发生命（任务页「在途子代理 X/Y」分母与
    // 悬停说明按生效值展示，不再用前端写死常量）
    const refineConcurrency = i_refineParallelLimit(dataDir);
    if (loopIdle) return f_sendJson(res, 200, { batch: null, stats, cronRun, refineConcurrency });
    const actives = (check.currents || []).map((a) => {
      let title = '';
      try { title = i_readStatus(i_resolveItemDir(dataDir, a.itemId).dir).title; } catch { title = ''; }
      return { ...a, title };
    });
    const records = i_listRefineLoopRuns(dataDir, { offset: 0, limit: 5 });
    return f_sendJson(res, 200, {
      batch: {
        mode: 'subagent',
        status: actives.length ? 'running' : 'finished',
        pauseRequested: false,
        createdAt: records.records.length ? records.records[records.records.length - 1].at : null,
        lastActivityAt: records.records.length ? records.records[0].at : null,
        abortRequested: check.status === 'aborted',
        aborted: check.status === 'aborted',
        prompt: i_normalizePromptForDisplay(i_refineLoopPrompt(dataDir, { projectRoot: root, modelSource: 'follow' }), { autoPlan: i_refineAutoPlanOn(dataDir) }),
      },
      current: actives[actives.length - 1] || null,
      activeRuns: actives,
      counts: check.counts,
      records: records.records,
      recordsTotal: records.total,
      nextAction: check.nextAction,
      notice: check.notice ?? null,
      stats,
      cronRun,
      refineConcurrency,
    });
  }

  if (req.method === 'GET' && pathname === '/api/refine/records') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const offset = Math.max(0, Number(u.searchParams.get('offset') || 0) || 0);
    const limit = Math.min(100, Math.max(1, Number(u.searchParams.get('limit') || 20) || 20));
    const r = i_listRefineLoopRuns(dataDir, { offset, limit });
    return f_sendJson(res, 200, { ...r });
  }

  // REQ-20261201-012：批次专属操作随批次机制取消
  if (req.method === 'POST' && (pathname === '/api/refine/pause' || pathname === '/api/refine/retry')) {
    throw new i_AtbError('批次机制已移除：分析侧不再有「暂停 / 重新执行」——条目恢复可领状态后，下一次 refine next 自动领取');
  }

  // ---------- 已完成条目提交状态（BUG-20260910-014 保留部分；REQ-20260911-010 换源） ----------
  // 批量 Commit（CMT）面板路由 /api/commit/current|create|pause|abort|records 已随
  // REQ-20260911-010 回退移除（未知接口统一 404）；本地提交唯一路径为 REQ-20260911-009
  // 的「开发完成到待测试自动提交」。本接口纯只读，浏览页面不执行任何 git 写操作。

  // 条目提交状态索引：REQ-20260911-009 索引（自动提交账本 ∪ git 历史消息含单号，一次
  // log 扫描）；一个 commit 可关联多个单号、一个单号可关联多个 commit（doc/test/业务分组）。
  // 索引整体为空时 statuses={}（全部「未提交」，不报错）。
  // BUG-20261219-013：换异步缓存版索引——本接口挂「已完成 / 已合入」档 2 秒轮询链，原同步
  // 全量 git log 占满事件循环、git 挂起时冻结服务；改 await 异步扫描（HEAD 变化失效的进程内
  // 缓存，命中零 git log），git 失败 / 超时降级为仅账本聚合（perf.log kind:"degrade" 留痕）。
  if (req.method === 'GET' && pathname === '/api/commit/item-status') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    // BUG-20261220-019：前端主轮询链的请求带 poll=1 查询参数标记后台取数——这类请求的
    // 失效重建走限频预算（连续失效不逐拍全量重扫）；用户主动刷新（切档立即拉取 / 重试 /
    // 详情展开，不带标记）不受预算约束，失效即时重建。
    const background = u.searchParams.get('poll') === '1';
    const statuses = {};
    for (const rec of (await i_itemCommitStatusIndexAsync(dataDir, root, { background })).values()) {
      statuses[rec.itemId] = { commits: rec.commits, lastCommittedAt: rec.lastCommittedAt };
    }
    return f_sendJson(res, 200, { statuses });
  }
  if (req.method === 'GET' && pathname === '/api/board') {
    // REQ-20261215-003 SPEC-06：看板每次聚合前跑一次存量迁移（幂等、零迁移时零写盘）——
    // 服务启动后的首轮轮询即可把「开发中 + 已上报 + 合回账本」的存量条目归位到已合入档；
    // 与启动时的全项目迁移同一入口（启动扫描之外的迟到落账由这里兜底）。
    if (dataDir) {
      try { i_migrateLegacyMergedItems(dataDir); } catch (error) { console.warn(`存量已合入迁移失败（不阻塞看板读取）：${error.message}`); }
    }
    const data = i_boardData(root);
    // REQ-20261220-001：合回后全量测试「运行中」随看板载荷下发——事实源 runtime/dispatch/loop.json
    // 的 fulltestRun.status === "running"，与 atb loop check 的既有口径一致（不做陈旧性判定：
    // 测试进程中断遗留的 running 留痕如实显示，直到重新发起合回产生新留痕或按真实结果留痕为止）。
    // 轻量直读（单文件一次 readFileSync）：文件不存在 / 解析失败 / 无 fulltestRun 字段都不下发
    // 字段；纯只读派生，读取失败按「无本轮运行」处理，不阻断看板读取。
    if (dataDir) {
      try {
        const loopState = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'dispatch', 'loop.json'), 'utf8'));
        if (loopState?.fulltestRun?.status === 'running') data.fulltestRunning = true;
      } catch (error) {
        // 无 loop 账本（ENOENT）属常态：按「无本轮运行」处理（REQ-20261220-001 SPEC-03）；
        // 其余读取 / 解析失败同样不阻断看板读取，但留痕以便排查。
        if (error?.code !== 'ENOENT') console.warn(`全量测试运行状态读取失败（不阻塞看板读取，按无本轮运行处理）：${error.message}`);
      }
    }
    // REQ-20261211-009 SPEC-03b：深链登记等未经 f_registerProject 的项目首次看板请求也把
    // 服务端补做定时器补齐（幂等 ensure，已在跑则原样返回）。
    if (dataDir) i_ensureIdleCatchUpLoop({ projectRoot: root, dataDir });
    // REQ-20260913-003：去批次概念——「已入批次」（batchEntry）不再下发（与 /api/board 同口径）。
    if (dataDir) {
      // REQ-20261201-011 MD-4：看板轮询即一次空闲检查——定时测试结束后延后的合回在此补做。
      // 异步触发不阻塞本次回包；无延后时开销仅为运行账本与目录的探测，失败只留痕不阻断看板读取。
      // BUG-20261210-001：补做改走异步合回（i_cronIdleCatchUp 为 async），经 .catch 接住拒绝，
      // lint 与登记用例 spawn 后台执行，不再阻塞服务事件循环。
      setTimeout(() => {
        i_cronIdleCatchUp({ projectRoot: root, dataDir }).catch((e) => {
          console.warn(`延后合回空闲补做失败（${root}）：`, e && e.message ? e.message : e);
        });
      }, 0).unref?.();
      // REQ-20260908-020：已接受条目附加完善三态（未完善/完善中/已完善），徽标随轮询刷新
      const rstates = i_readRefineStates(dataDir);
      // REQ-20260911-007：活动待人工决策条目附加徽标数据（列表「⚠ 等人工决策」角标与聚合区共用）
      const holds = i_readHolds(dataDir);
      // BUG-20261202-002：确认账本整份只读一次，循环内按条目编号取值（与上方 holds 同口径）。
      // 此前逐条目调用 i_confirmOf，每次都把整份账本读出并解析——单次列表请求的开销是
      //「条目数 × 账本大小」（本仓库约 650 个条目 × 750 KB，每轮 1.5~2.8 秒 CPU），页面 2 秒
      // 轮询一次即占满一个核。账本读取失败沿用既有口径：按「无记录」处理，全部条目不带徽标。
      const confirms = i_readConfirms(dataDir);
      for (const it of data.items) {
        if (it.status === 'accepted') {
          const rec = rstates[it.id];
          it.refineState = rec ? rec.state : 'unrefined'; // 无记录按未完善展示
        }
        const holdRec = holds.items[it.id];
        if (holdRec && holdRec.state === 'holding') {
          it.hold = {
            state: 'holding',
            unanswered: i_unansweredCount(holdRec),
            total: holdRec.questions.length,
            declaredAt: holdRec.declaredAt,
            declaredBy: holdRec.declaredBy,
            runId: holdRec.runId || null,
          };
        }
        // REQ-20260914-001：挂起确认徽标（待人工确认提交 / 待人工确认分析）随看板呈现
        const confirmRec = confirms.items[it.id] || null;
        if (confirmRec && (confirmRec.state === 'waiting' || confirmRec.state === 'confirmed')) {
          it.confirm = {
            state: confirmRec.state,
            kind: confirmRec.kind,
            blockType: confirmRec.blockType,
            reason: confirmRec.reason || null,
            declaredAt: confirmRec.declaredAt,
            runId: confirmRec.runId || null,
            // REQ-20261220-004：受保护路径挂起标记——列表卡片「等待确认受保护改动」琥珀徽标
            // 与「待人工确认提交」紫色提示旗的区分依据（文件清单与差异经确认详情接口取）。
            // 仅受保护挂起携带该键（普通挂起不带，徽标载荷形状对既有账本一致）。
            ...(confirmRec.protectedBlock ? { protected: true } : {}),
          };
        }
      }
      // REQ-20261215-003：已合入 / 未合入徽标随独立状态上线整体取消——列表卡片不再下发
      // mergeState 推算字段（已合入由状态本身表达，未合入就是开发中）。
    }
    // REQ-20261211-009 SPEC-01：列表接口只下发卡片用到的字段——每个条目剥离 history 与
    // lastReport（列表页代码不读这两个字段，条目越多它们占载荷的比例越高；本仓库 795 条目
    // 实测占 80%）。完整历史与最近报告仍经详情接口 /api/item/<单号> 取到（详情抽屉显示与
    // 瘦身前一致）；「看板尚未初始化」「没有登记任何项目」两种空载荷 items 为空数组不受影响。
    // 排序只用时间与单号字段，瘦身不改变排序结果。
    for (const it of data.items) {
      delete it.history;
      delete it.lastReport;
    }
    // 列表排序下沉服务端：?sort=<core.BOARD_SORTS 枚举>；缺省或非法值保持原有顺序（向后兼容）
    const sort = u.searchParams.get('sort') || '';
    if (i_BOARD_SORTS.includes(sort)) data.items = i_sortBoardItems(data.items, sort);
    return f_sendJson(res, 200, data);
  }

  // ---------- REQ-20260911-007 待人工决策（hold）：聚合清单只读 + 人工决策/复工/作废 ----------
  // 决策/复工/作废为人工专属：Agent 的 curl 调用会被 state-guard 拦截（与人工状态接口同口径）。
  if (req.method === 'GET' && pathname === '/api/holds') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const r = i_listHolds(dataDir, { all: u.searchParams.get('all') === '1' });
    return f_sendJson(res, 200, r);
  }

  const holdActMatch = pathname.match(/^\/api\/hold\/([^/]+)\/(answer|resume|cancel)$/);
  if (holdActMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(holdActMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    let r;
    if (holdActMatch[2] === 'answer') {
      r = i_answerHold(dataDir, id, {
        answers: Array.isArray(body.answers) ? body.answers : [],
        by: 'board',
      });
    } else if (holdActMatch[2] === 'resume') {
      r = i_resumeHold(dataDir, id, { by: 'board' });
    } else {
      r = i_cancelHold(dataDir, id, { note: body.note || '', by: 'board' });
    }
    return f_sendJson(res, 200, r);
  }

  const holdMatch = pathname.match(/^\/api\/hold\/([^/]+)$/);
  if (holdMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(holdMatch[1]);
    return f_sendJson(res, 200, i_holdDetail(dataDir, id));
  }

  // REQ-20261207-003 加载答案（人工专属，与 /api/hold 同口径）：读条目问题文件 hold-answers.md
  // 按问题 ID 解析答复与补充说明，前端回填面板输入框；只读不写决策记录。与分析确认面板的
  // confirm-answers.md 分开（两面板问题 ID 都从 q1 起编，共用会串题）。
  const holdAnswersFileMatch = pathname.match(/^\/api\/hold\/([^/]+)\/answers-file$/);
  if (holdAnswersFileMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(holdAnswersFileMatch[1]);
    return f_sendJson(res, 200, i_readHoldAnswersFile(dataDir, id));
  }

  // ---------- REQ-20260914-001 挂起确认（自动提交不完整 / AI 分析问题）----------
  // 只读：清单（含历史账本恢复视图）/ 详情 / 单文件差异；写操作（answer|verify|keep|continue|cancel）
  // 为人工专属：Agent 的 curl 调用会被 state-guard 拦截（与 /api/hold 同口径）。
  if (req.method === 'GET' && pathname === '/api/confirms') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const all = u.searchParams.get('all') === '1';
    const r = i_listConfirms(dataDir, { all, projectRoot: root });
    const legacy = all ? [] : i_legacyConfirmViews(dataDir, root);
    // BUG-20260915-008：开发侧条目附带最近一次核验/确认任务运行态（卡片进度数据源，
    // 随面板 2 秒轮询刷新：阶段 / 已运行时长 / 超时上限）；分析侧不涉及。
    const items = [...r.items, ...legacy].map((it) => (it.kind === 'develop'
      ? { ...it, task: f_confirmTaskView(i_confirmTaskOf(dataDir, it.itemId)) }
      : it));
    return f_sendJson(res, 200, { count: r.count + legacy.length, items });
  }

  // BUG-20260915-008：单条目核验/确认任务运行态（前端轮询回填结论与进度）
  const confirmTaskMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/task$/);
  if (confirmTaskMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmTaskMatch[1]);
    return f_sendJson(res, 200, { itemId: id, task: f_confirmTaskView(i_confirmTaskOf(dataDir, id)) });
  }

  // BUG-20261128-006 解除挂起（人工专属）：不核验、不补交、不跑测试，直接作废一条「待人工确认提交」。
  // 背景：此前面板只有 关闭 / 保持挂起 / 重新核验 / 确认并继续——后两者都会重跑合回前验证，实现
  // 没完成时必然失败，没有任何入口能关掉这条挂起，整个项目的派发与认领被它卡住。
  // 互斥：该条目的核验 / 确认任务运行中返回 409（与重新触发核验同口径）——任务会写回同一条记录，
  // 运行中作废会出现「结论覆盖作废」的竞态；遗留 running 任务先按恢复口径核对归属实例是否仍存活。
  // 拒绝：没有记录 / 非提交挂起 / 已闭环记录经 AtbError → 400（分析问题挂起不提供解除）。
  // 成功后沿用「确认并继续」的恢复通路：没有别的条目还在等人工确认提交时，解除该挂起给来源
  // 批次设下的暂停。全程不启动确认任务——不写 tasks.json、不写核验结论，条目状态不变。
  const confirmCancelMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/cancel$/);
  if (confirmCancelMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmCancelMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const cur = i_confirmTaskOf(dataDir, id);
    if (cur && cur.status === 'running' && !i_recoverAbandonedConfirmTask(dataDir, cur)) {
      return f_sendJson(res, 409, {
        ok: false,
        error: `${id} 核验/确认任务运行中（${CONFIRM_TASK_ACTION_LABEL[cur.action] || cur.action}，开始于 ${String(cur.startedAt || '').slice(11, 19)}）：完成后再解除挂起`,
        task: f_confirmTaskView(cur),
      });
    }
    const r = i_releaseCommitConfirm(dataDir, id, { note: body.note || '', by: 'board' });
    i_resumeAfterConfirmCancel(dataDir, r);
    return f_sendJson(res, 200, r);
  }

  // REQ-20261220-004 SPEC-04 退回修改（人工专属）：受保护路径挂起的人工处置之二——填写原因后退回，
  // 挂起作废（闭环关闭），条目保持开发中、工作区现场保留，开发方可修改后重新上报；退回留痕条目
  // 历史。与「解除挂起」同口径互斥：核验/确认任务运行中返回 409。原因必填由 i_returnProtectedConfirm
  // 校验（空原因经 AtbError → 400）。
  const confirmReturnMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/protected-return$/);
  if (confirmReturnMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmReturnMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const cur = i_confirmTaskOf(dataDir, id);
    if (cur && cur.status === 'running' && !i_recoverAbandonedConfirmTask(dataDir, cur)) {
      return f_sendJson(res, 409, {
        ok: false,
        error: `${id} 核验/确认任务运行中（${CONFIRM_TASK_ACTION_LABEL[cur.action] || cur.action}，开始于 ${String(cur.startedAt || '').slice(11, 19)}）：完成后再退回`,
        task: f_confirmTaskView(cur),
      });
    }
    const r = i_returnProtectedConfirm(dataDir, id, { reason: body.reason || '', by: 'board' });
    i_resumeAfterConfirmCancel(dataDir, r);
    return f_sendJson(res, 200, r);
  }

  const confirmActMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/(answer|verify|keep|continue)$/);
  if (confirmActMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmActMatch[1]);
    const act = confirmActMatch[2];
    const body = JSON.parse((await f_readBody(req)) || '{}');
    let r;
    if (act === 'answer') {
      r = i_answerAnalysisConfirm(dataDir, id, {
        answers: Array.isArray(body.answers) ? body.answers : [],
        by: 'board',
      });
    } else if (act === 'verify') {
      // BUG-20260915-008：重新核验改异步任务——立即返回任务句柄，测试运行期间面板可正常
      // 轮询与操作其他条目；同条目运行中重复触发被互斥拒绝（409）。
      const started = f_startConfirmTask({ dataDir, root, itemId: id, action: 'verify', params: { runTests: body.runTests !== false } });
      if (started.conflict) {
        return f_sendJson(res, 409, {
          ok: false,
          error: `${id} 核验任务运行中（${CONFIRM_TASK_ACTION_LABEL[started.task.action] || started.task.action}，开始于 ${String(started.task.startedAt || '').slice(11, 19)}）：完成后才能再次触发，进度见卡片`,
          task: f_confirmTaskView(started.task),
        });
      }
      return f_sendJson(res, 200, { ok: true, accepted: true, itemId: id, task: f_confirmTaskView(started.task) });
    } else if (act === 'keep') {
      r = i_keepConfirm(dataDir, id, { note: body.note || '', by: 'board' });
    } else if (i_confirmOf(dataDir, id) && i_confirmOf(dataDir, id).kind === 'analyze') {
      // 分析确认：必答齐备 + 版本未过期 → confirmed，答案回传当前条目续跑（队首重排）
      r = i_confirmAnalysisContinue(dataDir, id, {
        version: body.version || '', by: 'board',
      });
      if (r.ok && r.runId) {
        try {
          i_resumeAfterAnalysisConfirm(dataDir, r.runId);
        } catch (e) {
          r = { ok: false, itemId: id, reasons: [`续跑排队失败（答案已保留可重试）：${String(e.message || e).slice(0, 120)}`] };
        }
      }
    } else {
      // 提交确认：指纹核验 → 授权补交 → 完整性与测试复验 → 恢复队列
      let rec = i_confirmOf(dataDir, id);
      if (!rec && body.legacy) {
        // 历史账本恢复视图的人工操作：先物化为本轮确认记录再走同一闭环
        const i_runDir = path.join(dataDir, 'runtime', 'dispatch', 'runs', String(body.runId || ''));
        let run = null;
        let ac = null;
        try {
          run = JSON.parse(fs.readFileSync(path.join(i_runDir, 'run.json'), 'utf8'));
          ac = JSON.parse(fs.readFileSync(path.join(i_runDir, 'auto-commit.json'), 'utf8'));
        } catch { run = null; ac = null; } // run.json / auto-commit.json 缺失或损坏（runId 无效）：保持 null，由下方确认入口统一报错
        if (run && ac) {
          rec = i_declareCommitConfirm(dataDir, {
            run, batch: null, autoCommit: ac, projectRoot: root, legacy: true, by: 'board',
          });
        }
      }
      void rec;
      // BUG-20260915-008：确认并继续同样改异步任务（补交后的测试复验不再冻结面板）；
      // 同条目与重新核验共用互斥（一个条目同一时刻只有一个核验/确认任务）。
      const started = f_startConfirmTask({
        dataDir, root, itemId: id, action: 'continue',
        params: { fingerprint: body.fingerprint, note: body.note || '', include: body.include },
      });
      if (started.conflict) {
        return f_sendJson(res, 409, {
          ok: false,
          error: `${id} 确认任务运行中（${CONFIRM_TASK_ACTION_LABEL[started.task.action] || started.task.action}，开始于 ${String(started.task.startedAt || '').slice(11, 19)}）：完成后才能再次触发，进度见卡片`,
          task: f_confirmTaskView(started.task),
        });
      }
      return f_sendJson(res, 200, { ok: true, accepted: true, itemId: id, task: f_confirmTaskView(started.task) });
    }
    return f_sendJson(res, 200, r);
  }

  // REQ-20261203-004 加载答案：读取条目问题文件 confirm-answers.md（Agent 按复制提示词写入的人工
  // 答复），按问题 ID 解析后返回给面板回填。只读文件、不写确认记录；文件缺失 / 格式不合法经
  // AtbError → 400（前端如实反馈，表单不动，可重试）。
  const confirmAnswersFileMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/answers-file$/);
  if (confirmAnswersFileMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmAnswersFileMatch[1]);
    return f_sendJson(res, 200, i_readConfirmAnswersFile(dataDir, id));
  }

  const confirmDiffMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/diff$/);
  if (confirmDiffMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmDiffMatch[1]);
    const p = String(u.searchParams.get('path') || '');
    if (!p) return f_sendJson(res, 400, { error: '缺少 path 查询参数' });
    // REQ-20261220-004：条目在独立工作区时差异按工作区读——受保护挂起的改动还在工作区里，
    // 主仓工作树看不到这些路径（非工作区条目照旧按主仓读）。
    const wtRec = i_readWorktree(dataDir, id);
    const diffRoot = wtRec && wtRec.path && fs.existsSync(path.join(wtRec.path, '.git')) ? wtRec.path : root;
    let diff = i_fileDiffText(diffRoot, p);
    // BUG-20261224-001：受保护挂起前现场保存已把工作区改动收编进工作分支——工作区相对 HEAD
    // 干净时按「认领基点 → HEAD」兜底读，人工看到的仍是挂起的本单改动，不误报「无差异」。
    // 基点不是 HEAD 祖先（记录过期等）时不动，照旧呈现空差异提示。
    if (diff != null && !String(diff).trim() && wtRec && wtRec.path === diffRoot && wtRec.baseCommit
        && liteChildProcess.spawnSync('git', ['merge-base', '--is-ancestor', String(wtRec.baseCommit), 'HEAD'],
          { cwd: diffRoot, encoding: 'utf8', timeout: 15000 }).status === 0) {
      const baseDiff = i_fileDiffTextBetween(diffRoot, wtRec.baseCommit, p);
      if (baseDiff != null && String(baseDiff).trim()) diff = baseDiff;
    }
    // BUG-20260915-003：读取失败（null）明确报错并可重试——不冒充「无差异」（空字符串）
    // 只表示工作区与 Git 基线一致（如已补交入库）。
    if (diff == null) {
      return f_sendJson(res, 500, {
        error: `差异读取失败：无法读取 ${p} 与 Git 基线的差异（非 git 仓库 / 文件不可读 / git 执行失败），请重试`,
      });
    }
    return f_sendJson(res, 200, { itemId: id, path: p, diff });
  }

  const confirmMatch = pathname.match(/^\/api\/confirms\/([^/]+)$/);
  if (confirmMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmMatch[1]);
    const d = i_confirmDetail(dataDir, id, { projectRoot: root });
    // BUG-20260915-008：详情附带核验/确认任务运行态（侧拉面板进度数据源）
    if (d.kind === 'develop') d.task = f_confirmTaskView(i_confirmTaskOf(dataDir, id));
    return f_sendJson(res, 200, d);
  }

  // REQ-20261220-004：项目设置「受保护路径」只读展示数据源——清单文件位置与当前生效的路径
  // 模式；清单缺失时 exists=false（页面提示未配置、上报照常自动合回），损坏时 ok=false 并带
  // 解析错误。清单位置的终态与可编辑形态由 REQ-20261221-011 确定，本单只读。
  if (pathname === '/api/protected-paths' && req.method === 'GET') {
    const list = i_loadProtectedList(root);
    return f_sendJson(res, 200, {
      listPath: i_protectedListRel(),
      exists: list.exists,
      ok: list.ok,
      parseError: list.ok ? null : (list.error || null),
      patterns: list.patterns,
    });
  }


  // REQ-20260913-001 构建模块：版本计划（合并入 main）与分支浏览同步（不进 REQ/BUG 状态机）
  if (pathname.startsWith('/api/build-publish')) {
    const body = req.method === 'POST' ? JSON.parse((await f_readBody(req)) || '{}') : {};
    return f_sendJson(res, 200, await i_buildPublishApi({ method: req.method, pathname, body, root, dataDir }));
  }

  if (pathname.startsWith('/api/build')) {
    const r = await f_handleBuildApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // REQ-20260906-015 全局搜索（只读，不触碰状态机；未初始化项目仍可搜文件）
  if (req.method === 'GET' && pathname === '/api/search') {
    return f_handleSearchApi(res, u, root, dataDir);
  }

  // ---------- Codex 自动派发（REQ-20260906-003）：配置/预检/开关/状态/运行账本/增量日志 ----------

  if (pathname.startsWith('/api/dispatch/')) {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const r = await f_handleDispatchApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // ---------- REQ-20261030-001 定时任务：任务 CRUD / 运行视图 / 人工终止 ----------
  // 变更入口（POST/PUT/DELETE/abort）ensure 到期循环：任务落地后触发检查即在服务端运行；
  // GET 只读不 ensure（打开页面浏览不拉起后台执行）。
  if (pathname === '/api/cron-tasks' || pathname.startsWith('/api/cron-tasks/')) {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    if (req.method !== 'GET') i_ensureCronLoop({ projectRoot: root, dataDir });
    return f_handleCronApi(req, res, u, pathname, root, dataDir);
  }

  if (req.method === 'POST' && pathname === '/api/new') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const type = body.type === 'bug' ? 'bug' : body.type === 'req' || body.type === 'requirement' ? 'requirement' : null;
    if (!type) return f_sendJson(res, 400, { error: 'type 必须是 req 或 bug' });
    // REQ-20260908-009：Bug 一律独立创建（归属需求选项已去掉），源单写 design.md 引入来源节。
    if (body.parent) {
      return f_sendJson(res, 400, {
        error: 'Bug 不再支持创建时归属需求（一律独立 Bug）；引入来源（源单）请写入 design.md「引入来源」节',
      });
    }
    const st = i_createItem(dataDir, {
      type,
      title: body.title,
      description: body.description || '',
      parent: null,
      by: 'board',
      // REQ-20260909-009：截图随创建一次提交（形态沿用讨论单 dataBase64）；
      // core 侧先全量校验（张数/白名单/8MB/防穿越）再落盘，任一非法整单拒绝（400）
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
      // REQ-20260910-015：创建并接受（弹窗「创建并接受」一步直达 accepted）；
      // 仅严格布尔 true 生效，缺省 / 非法值与旧客户端行为完全一致（落 submitted）
      accept: body.accept === true,
    });
    // REQ-20260927-001：创建即留痕——同步提交新条目目录（与终端 atb new / 删除留痕同口径：
    // 只 commit 不 push、路径限定不卷入其他改动；失败不阻断创建，201 照常返回，reason 随响应下发）
    const gc = i_commitItemCreation({ projectRoot: root, itemId: st.id, itemDir: i_resolveItemDir(dataDir, st.id).dir });
    // REQ-20261215-004（SPEC-10）：新建条目（待接受，不影响稳定）同样触发一次稳定性重判定
    //（事件驱动口径的创建事件；判定失败不阻断创建，留日志）。BUG-20261219-009 起判定挪到
    // 响应返回之后执行，新建接口不再等判定跑完才回包。
    f_sweepStabilityAfterResponse(dataDir, root, '新建条目后');
    return f_sendJson(res, 201, {
      ...st,
      gitCommit: gc.status === 'committed'
        ? { status: gc.status, shortHash: gc.shortHash, subject: gc.commit.subject }
        : { status: gc.status, reason: gc.reason },
    });
  }

  // REQ-20261126-002 默认模式反馈渠道：跨项目落单到 agent-team-board 项目（?project= 绑定的仍是
  // 当前项目，用于 Bug 日志采集的「当前项目」口径；目标项目由服务端按识别标准在注册表内定位，
  // 不经 ?project= 深链——默认模式的导入闸门不适用于这条服务端内部通道）。目标不可识别、校验
  // 不通过或日志写入失败一律 i_AtbError 400 整单拒绝，不在任何项目目录留下半成品。
  if (req.method === 'POST' && pathname === '/api/feedback') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const r = f_submitFeedback({ root, body });
    return f_sendJson(res, 201, {
      id: r.st.id,
      type: r.st.type,
      status: r.st.status,
      gitCommit: r.gitCommit.status === 'committed'
        ? { status: r.gitCommit.status, shortHash: r.gitCommit.shortHash, subject: r.gitCommit.commit.subject }
        : { status: r.gitCommit.status, reason: r.gitCommit.reason },
    });
  }

  // REQ-20261210-008 反馈截图能力探测：只读标记端点——本功能上线的服务返回成功载荷；服务进程
  // 早于本功能上线时该路由未注册，请求落进统一「未知接口」404 兜底。前端带截图提交前据此预检
  //（命中「未知接口」= 提交会静默丢图 → 拦截并给 atb serve 重启指引）；不带截图的提交不探测。
  if (req.method === 'GET' && pathname === '/api/feedback/capability') {
    return f_sendJson(res, 200, { ok: true, shots: true });
  }

  // REQ-20261126-002 SC-09 复制反馈信息的只读取文接口：接收与 /api/feedback 相同的表单（GET
  // 查询参数），返回服务端整理好的纯文本——Bug 的两来源日志只有服务端读得到，文本在服务端拼
  // 保证与日志附件同口径。只读：不创建条目、不写任何文件、不改日志；GET 口径让前端复制动作
  // 不产生创建请求（POST）。?project= 绑定的仍是当前项目（Bug 日志「当前项目」口径按它解析）。
  if (req.method === 'GET' && pathname === '/api/feedback/text') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const text = f_buildFeedbackText({ root, body: {
      type: u.searchParams.get('type') || undefined,
      title: u.searchParams.get('title') || '',
      description: u.searchParams.get('description') || '',
    } });
    return f_sendJson(res, 200, { text });
  }

  // REQ-20260909-009：条目截图附件原始字节（README 内联展示用）。端点口径对齐讨论单附件
  // 与 /api/fs/raw：白名单图片 MIME + nosniff + 收敛 CSP（svg 直接导航也无法执行脚本）+ no-store + 8MB。
  const itemAttMatch = pathname.match(/^\/api\/item\/([^/]+)\/attachment\/([^/]+)$/);
  if (itemAttMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(itemAttMatch[1]);
    const name = decodeURIComponent(itemAttMatch[2]);
    const mime = i_attachmentMime(name);
    if (!mime) throw new i_AtbError(`仅支持图片附件预览：${name}`);
    const { dir } = i_resolveItemDir(dataDir, id); // 非法编号 / 不存在在此抛错（400）
    const buf = i_readItemAttachment(dir, name);   // 防穿越 + 8MB 在线展示上限
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': buf.length,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      'Cache-Control': 'no-store',
    });
    res.end(buf);
    return { streamed: true };
  }

  // REQ-20260908-011：待接受条目编辑标题 + 描述（status.title、文档首行与 README 描述节整体替换；
  // core 校验仅 submitted 可改，任一字段非法整单拒绝不落盘；旧 /title 端点保留兼容）
  const contentMatch = pathname.match(/^\/api\/item\/([^/]+)\/content$/);
  if (contentMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(contentMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const st = i_editItem(dataDir, id, {
      title: body.title == null ? undefined : String(body.title),
      description: body.description == null ? undefined : String(body.description),
      by: 'board',
    });
    return f_sendJson(res, 200, st);
  }

  // REQ-20260907-011：待接受条目改标题（status.title 与文档首行同步，core 校验仅 submitted 可改）
  const titleMatch = pathname.match(/^\/api\/item\/([^/]+)\/title$/);
  if (titleMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(titleMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const st = i_renameItem(dataDir, id, { title: body.title, by: 'board' });
    return f_sendJson(res, 200, st);
  }

    const statusMatch = pathname.match(/^\/api\/item\/([^/]+)\/status$/);
    if (statusMatch && req.method === 'POST') {
      if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
      const id = decodeURIComponent(statusMatch[1]);
      const body = JSON.parse((await f_readBody(req)) || '{}');
      const current = i_getItemDetail(dataDir, id);
      // REQ-20261215-003 SPEC-02：已合入是系统专属状态——网页状态接口一律拒绝（与 CLI / 守卫
      // 同口径），说明只有系统能置；拦截在流转校验之前，条目状态零变化。
      if (body.to === 'merged') {
        return f_sendJson(res, 403, {
          error:
            `${id} 已合入是系统专属状态，不能置为已合入：只有系统在合回落账成功或存量迁移时自动置入` +
            '（条目代码合回 dev 那一刻由收口流程写入，人工与 Agent 均无入口）',
        });
      }
      if (!f_boardTransitionAllowed(current.status, body.to)) {
        return f_sendJson(res, 403, {
          error:
            current.status === 'accepted'
              ? '网页端不承担认领：accepted 条目请由 Agent 执行 atb claim <ID>（自动进入 in-progress）'
              // REQ-20261210-012：驳回完成边已移除，网页端给出与状态机同口径的专属指引
              : current.status === 'done' && body.to === 'in-progress'
                ? `${id} 已完成，不允许驳回完成：已完成条目的代码已合入并随版本发布，如需回退请在详情使用「取消发布」`
                // REQ-20261215-003 SPEC-03：已合入没有退回边，网页端指引「取消合入」
                : current.status === 'merged'
                  ? `${id} 已合入 dev，不能退回：已合入条目没有退回边，置为已完成也只能由发布流程自动处理；如需放弃本次合入请在详情使用「取消合入」`
                  : `网页端不允许 ${current.status} → ${body.to}`,
        });
      }
      // BUG-20260918-002：确认完成只做状态流转——不再采集管理文件基线、不执行任何 git 提交
      // （REQ-20260914-007 自动提交闭环已随应用数据分离整体下线）；BUG-20260918-003 起确认 /
      // 决策留痕（confirmations.md / decisions.md）属应用数据，落 runtime/ 域，git 全程无感知。
      const { status: st } = i_setStatus(dataDir, id, body.to, {
        by: 'board',
        // REQ-20260911-007：确认完成遇待人工决策未答项拦截；force=true 仅为前端「二次确认」放行口径
        force: body.force === true,
      });
      // REQ-20261204-005：待测试直退已接受（开发中 → 已接受，人工退回、交回分析）——流转成功后
      // 对有工作区记录的条目随退回停放（与 CLI status / atb return-analysis 共用通道），无工作区
      // 跳过；停放失败不阻断已完成的退回（工作区目录与改动原样保留，失败原因落服务端日志）。
      if (current.status === 'in-progress' && body.to === 'accepted') {
        try {
          i_parkWorktreeForReturnToAccepted({ dataDir, projectRoot: i_projectRootOfBoard(dataDir), itemId: id });
        } catch (error) {
          console.error(`退回已接受停放工作区失败（不阻断流转）：${error.message}`);
        }
      }
      // REQ-20261215-004（SPEC-10 / SPEC-11 / SPEC-12）：条目状态变化驱动版本稳定性重判定——
      // 对全部未发布版本重新判定并落盘 version.json；从不稳定变为稳定时自动创建下一条发布
      // 检查需求（待接受）。判定失败不阻断状态流转（留日志，下一次状态变化或读取兜底）。
      // BUG-20261219-009 起判定挪到响应返回之后执行，状态流转接口不再等判定跑完才回包。
      f_sweepStabilityAfterResponse(dataDir, root, '状态流转后');
      return f_sendJson(res, 200, st);
    }

  // REQ-20261210-002：取消合入（人工专属，看板弹窗发起）——已合入待测试条目放弃本次合入的唯一
  // 通道：服务端创建两个待接受需求单（回退单回退原条目全部提交 + 复制单复制原条目内容），三项
  // 原因固定。core 校验（待测试 + 已合入 + 原因合法）失败抛 i_AtbError → 统一 400，弹窗原样展示
  // 可重试；原条目本身的后续处置按 README 决定③待确认，本接口不改动它。
  const cancelMergeMatch = pathname.match(/^\/api\/item\/([^/]+)\/cancel-merge$/);
  if (cancelMergeMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(cancelMergeMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    return f_sendJson(res, 200, i_cancelMerge(dataDir, id, { reason: body.reason, by: 'board' }));
  }

  // REQ-20261210-012：取消发布（人工专属，看板弹窗发起）——已完成条目回退的唯一通道（驳回完成
  // 边已随本单移除）：服务端创建两个待接受需求单（回退单 + 复制单，与取消合入同构、共用同一
  // 创建逻辑），三项原因固定。core 校验（已完成 + 原因合法）失败抛 i_AtbError → 统一 400，
  // 弹窗原样展示可重试；原条目保持已完成不变。
  const cancelPublishMatch = pathname.match(/^\/api\/item\/([^/]+)\/cancel-publish$/);
  if (cancelPublishMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(cancelPublishMatch[1]);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    return f_sendJson(res, 200, i_cancelPublish(dataDir, id, { reason: body.reason, by: 'board' }));
  }

  const cleanupMatch = pathname.match(/^\/api\/item\/([^/]+)\/worktree-cleanup$/);
  if (cleanupMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(cleanupMatch[1]);
    i_resolveItemDir(dataDir, id);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // BUG-20261129-008：请求体 atCurrent=true 表示人工已选定当前 dev 版本重新复验。
    // BUG-20261202-007：两条路径（重试收口 atCurrent=false / 在当前 dev 上重新复验 atCurrent=true）
    // 都改走同一条异步通道——接口立即返回任务句柄，lint 与测试在后台执行，进度与结论落任务账本
    //（GET 同路径 /task 端点轮询）；进行中互斥：重复请求返回 conflict 与原任务，不启动第二次复验。
    const started = f_startCleanupTask({ dataDir, root, itemId: id, atCurrent: body.atCurrent === true });
    if (started.conflict) return f_sendJson(res, 200, started);
    return f_sendJson(res, 200, { accepted: true, taskId: started.task.taskId, task: f_cleanupTaskView(started.task) });
  }

  // BUG-20261202-007：收口复验任务运行态（前端轮询回填阶段与结论）
  const cleanupTaskMatch = pathname.match(/^\/api\/item\/([^/]+)\/worktree-cleanup\/task$/);
  if (cleanupTaskMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(cleanupTaskMatch[1]);
    return f_sendJson(res, 200, { itemId: id, task: f_cleanupTaskView(i_cleanupTaskOf(dataDir, id)) });
  }

  // BUG-20261204-004：解除清理记录（人工专属；Agent 经 HTTP 直连由 state-guard 拦截）——看板
  // 确认框确认后同步解除：请求体 { reason }（必填，≤200 字），成功返回 { ok:true, result }
  //（与 CLI --release --json 同一结果对象）；被拒绝时非 2xx、error 为原因（原因为空 / 没有
  // 待解除的清理记录 / 收口处理进行中）。
  const releaseMatch = pathname.match(/^\/api\/item\/([^/]+)\/worktree-cleanup\/release$/);
  if (releaseMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(releaseMatch[1]);
    i_resolveItemDir(dataDir, id);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const result = i_releaseWorktreeCleanup({ dataDir, projectRoot: root, itemId: id, reason: body.reason, by: 'board' });
    return f_sendJson(res, 200, { ok: true, result });
  }

  const itemMatch = pathname.match(/^\/api\/item\/([^/]+)$/);
  // BUG-20261130-003：工作区复验视图（含目标检出核对，属同步 Git）独立成只读端点——
  // 详情首屏不再内联核对（reverify:false），前端打开抽屉后经本端点异步补齐 targetTip。
  const worktreeMatch = pathname.match(/^\/api\/item\/([^/]+)\/worktree$/);
  if (worktreeMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(worktreeMatch[1]);
    const view = i_worktreeView(dataDir, id);
    // BUG-20261202-007：工作区视图同样附带收口复验任务运行态（详情打开后的异步补齐口径一致）。
    if (view) view.cleanupTask = f_cleanupTaskView(i_cleanupTaskOf(dataDir, id));
    return f_sendJson(res, 200, view);
  }
  // REQ-20260908-003：删除待接受条目（仅 submitted；目录整体移除。跨站防护已在 /api/* 入口统一生效）
  // REQ-20260923-004：删除即留痕——CLI 与网页端同口径同步提交被删目录的删除差异
  //（只 commit 不 push），gitCommit 反馈随响应下发（toast 体现提交结果）。
  // BUG-20261124-002：与终端同口径同步清理归属本条目的测试产物（拟清理文件有未提交改动时
  // 抛 AtbError → 400 拒绝）；响应带 removed / manual / unrecognized 清单与停放工作区提示，
  // 前端 toast 据此逐行列出处理情况。
  if (itemMatch && req.method === 'DELETE') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(itemMatch[1]);
    // REQ-20261216-013：请求体 JSON {"force": true} 走强制删除（与终端 --force 同一实现、
    // 同口径）；不带该参数（或非 true）维持现状。无请求体时按 {} 解析，既有无体请求不受影响。
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const force = body.force === true;
    // REQ-20261126-005：工作区核对或清理不通过时以 409 回应带回 blocked（原因代码 + 工作区
    // 路径），页面据此弹「无法删除」对话框；其余错误维持既有 400/500 口径。
    let r;
    try {
      r = i_deleteItem(dataDir, id, { by: 'board', force, projectRoot: root });
    } catch (e) {
      if (e && e.blocked) return f_sendJson(res, 409, { ok: false, blocked: e.blocked });
      throw e;
    }
    const gc = i_commitItemDeletion({ projectRoot: root, itemId: r.id, itemDir: r.dir, extraPaths: r.cleanup.removed });
    return f_sendJson(res, 200, {
      ok: true, id: r.id, title: r.title, type: r.type,
      removed: r.cleanup.removed,
      manual: r.cleanup.manual,
      ...(r.worktree ? { worktree: r.worktree } : {}),
      gitCommit: gc.status === 'committed'
        ? { status: gc.status, shortHash: gc.shortHash, subject: gc.commit.subject }
        : { status: gc.status, reason: gc.reason },
    });
  }
  if (itemMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(itemMatch[1]);
    const detail = i_getItemDetail(dataDir, id);
    // BUG-20261202-007：收口复验任务运行态随详情载荷下发（提示条进行中 / 中断形态的数据源，
    // 随抽屉刷新与任务轮询更新）；无任务为 null，历史行为不变。
    if (detail.worktree) detail.worktree.cleanupTask = f_cleanupTaskView(i_cleanupTaskOf(dataDir, id));
    // 最近一次 Codex 自动派发执行（执行账本信息，不改变业务状态列）
    const lastRun = i_lastRunForItem(dataDir, id);
    if (lastRun) {
      detail.lastCodexRun = lastRun.runId
        ? {
          runId: lastRun.runId, phase: lastRun.phase, endedAt: lastRun.endedAt, result: lastRun.result, threadId: lastRun.threadId,
          // REQ-20260906-024：条目详情展示模型/强度/来源；历史缺快照如实反馈「历史记录未记录」
          model: lastRun.modelSnapshot
            ? { modelId: lastRun.modelSnapshot.modelId, reasoningEffort: lastRun.modelSnapshot.reasoningEffort, source: lastRun.modelSnapshot.source, mode: lastRun.modelSnapshot.mode }
            : null,
          modelConfirmed: lastRun.modelConfirmed || null,
        }
        : null;
    }
    // REQ-20260906-024：条目存在未处理的模型待处理记录时打标（卡片/详情显示「模型配置待处理」）
    const openPending = i_listModelPending(dataDir, { onlyOpen: true }).find((x) => x.itemId === id);
    if (openPending) detail.modelPending = { kind: openPending.kind, summary: openPending.summary, requestId: openPending.requestId };
    // REQ-20260913-003：去批次概念——「已入批次」（batchEntry）不再下发（与 /api/board 同口径）
    // REQ-20260908-020：已接受条目附加完善三态（详情页徽标 + 驳回按钮禁用判断）
    if (detail.status === 'accepted') {
      const rs = i_refineStateOf(dataDir, id);
      detail.refineState = rs || 'unrefined';
    }
    // REQ-20261124-007：基本信息「AI 开发前的用例执行情况」——最近一次成功分析上报的用例核验
    // 结果（只读运行账本；查看不重跑测试、不改写账本；失败 / 取消轮次保持上一次成功记录，
    // 无证据返回 null 由前端按空态显示）
    detail.analysisTestResult = i_latestAnalysisTestResult(dataDir, id);
    // REQ-20260911-007：条目详情附加待人工决策概要（抽屉「待人工决策」区块与确认完成防呆提示共用）
    {
      const holdRec = i_activeHoldOf(dataDir, id);
      if (holdRec) {
        detail.hold = {
          state: 'holding',
          unanswered: i_unansweredCount(holdRec),
          total: holdRec.questions.length,
          declaredAt: holdRec.declaredAt,
          declaredBy: holdRec.declaredBy,
          runId: holdRec.runId || null,
          reason: holdRec.reason || null,
        };
      }
    }
    // REQ-20261215-003：已合入 / 未合入徽标取消——详情不再下发 mergeState 推算字段。
    return f_sendJson(res, 200, detail);
  }

  const docMatch = pathname.match(/^\/api\/item\/([^/]+)\/doc\/([^/]+)$/);
  if (docMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(docMatch[1]);
    const name = decodeURIComponent(docMatch[2]);
    // REQ-20261125-005：?source=worktree 读工作区里的条目文档（详情抽屉「切换到工作区」）。
    // 只读工作区里该条目目录下的白名单 .md；工作区不存在 / 失效 / 文档缺失分别报错，
    // 前端据此显示「工作区中未找到」或「读取失败」，不拿看板目录的内容顶替（SPEC-09）。
    const source = u.searchParams.get('source');
    if (source === 'worktree') {
      const wt = i_worktreeView(dataDir, id);
      if (!wt || !wt.valid) {
        f_sendJson(res, 409, { error: `工作区目录无效：${wt ? wt.path : '无工作区记录'}` });
        return;
      }
      if (!/^\w[\w.-]*\.md$/.test(name)) throw new i_AtbError('只能读取条目目录下的 .md 文档');
      const { dir } = i_resolveItemDir(dataDir, id);
      const wtItemDir = i_worktreeItemDirOf(i_projectRootOfBoard(dataDir), wt.path, dir);
      const file = path.join(wtItemDir, name);
      if (!(file + path.sep).startsWith(wtItemDir + path.sep) || !fs.existsSync(file)) {
        f_sendJson(res, 404, { error: `工作区中未找到：${name}` });
        return;
      }
      f_sendJson(res, 200, { id, name, content: fs.readFileSync(file, 'utf8'), mtime: i_readDocMtime(dataDir, id, name), source: 'worktree' });
      return;
    }
    return f_sendJson(res, 200, { id, name, content: i_readDoc(dataDir, id, name), mtime: i_readDocMtime(dataDir, id, name) });
  }

  // BUG-20260908-021：条目演示 HTML（只读 GET，?project= 绑定多项目）。路径形态
  // /api/item/<编号>/demo/<文件名.html>：文件名白名单（无斜杠、无前导点、html/htm 后缀）
  // + realpath 必须落在条目目录内，无路径穿越面；2MB 上限防大文件拖垮本地服务。
  const demoMatch = pathname.match(/^\/api\/item\/([^/]+)\/demo\/([^/]+)$/);
  if (demoMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(demoMatch[1]);
    const name = decodeURIComponent(demoMatch[2]);
    let dir;
    try {
      dir = i_resolveItemDir(dataDir, id).dir;
    } catch {
      return f_sendDemoHtmlPage(res, 404, `条目 ${id} 在当前项目中不存在（或已删除）。`);
    }
    if (!DEMO_HTML_NAME_RE.test(name)) {
      return f_sendDemoHtmlPage(res, 400, `演示路径非法：仅支持条目目录内的单文件名 .html（收到：${name}）。`);
    }
    const abs = path.join(dir, name);
    let real;
    try {
      real = fs.realpathSync(abs);
    } catch {
      return f_sendDemoHtmlPage(res, 404, `演示文件不存在：${name}（条目 ${id} 目录内未找到）。`);
    }
    const realDir = fs.realpathSync(dir);
    if (real !== realDir && !(real + path.sep).startsWith(realDir + path.sep)) {
      return f_sendDemoHtmlPage(res, 400, `演示路径越出条目目录：${name}`);
    }
    let st = null;
    try { st = fs.statSync(real); } catch { st = null; } // stat 失败：走下方统一「不是可打开的演示文件」报错
    if (!st || !st.isFile()) {
      return f_sendDemoHtmlPage(res, 400, `不是可打开的演示文件：${name}`);
    }
    if (st.size > DEMO_HTML_MAX_BYTES) {
      return f_sendDemoHtmlPage(res, 400, `演示文件 ${name} ${(st.size / 1024 / 1024).toFixed(1)}MB，超过 2MB 上限，不在线打开。`);
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': st.size,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': DEMO_HTML_CSP,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(real).pipe(res);
    return { streamed: true };
  }

  // 严格形态未命中但命中条目 /demo/ 前缀（子目录、编码穿越、缺文件名等）：
  // 给人读提示页而不是「未知接口」JSON——该端点面向浏览器直接导航。
  if (req.method === 'GET' && pathname.startsWith('/api/item/') && /\/demo(\/|$)/.test(pathname)) {
    return f_sendDemoHtmlPage(res, 400, '演示路径非法：仅支持 /api/item/<编号>/demo/<文件名.html>。');
  }

  // BUG-20260909-005：浏览器直接导航形态（GET + Accept 含 text/html）未命中 API 时，
  // 返回人读过旧指引页而非裸 JSON——直接导航不经前端 api() 封装，旧进程缺新路由时
  // 用户只会看到一段 JSON 报错；fetch 形态（Accept: */* 等）保持既有 JSON 契约。
  if (req.method === 'GET' && /text\/html/i.test(String(req.headers.accept || ''))) {
    return f_sendApiMissHtmlPage(res, pathname);
  }
  return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
}

// BUG-20261203-005：诊断日志接线——/api/ 请求生成请求 ID（x-request-id 回给页面，供浏览器
// 记录与服务端日志关联）；耗时口径为「收到请求到 handler 写完回包」（res.end 包装点，不含
// 网络投递阶段），超阈值写 perf.log。同步命令观测与阻塞心跳在启动时装好（见文件末尾）。
const server = liteServer.createServer(i_withBrowserVendorResource((req, res) => {
  const u = new URL(req.url, `http://${HOST}`);
  const pathname = decodeURIComponent(u.pathname);
  const isApi = pathname.startsWith('/api/');
  const perfRequestId = isApi ? i_beginPerfRequest(req.method, pathname) : null;
  if (perfRequestId) {
    res.setHeader('x-request-id', perfRequestId);
    // handler 写完回包即计时终点：包装 end（只记一次）；状态码以写回包时的值为准。
    const f_originalEnd = res.end.bind(res);
    let f_perfEnded = false;
    res.end = (...args) => {
      if (!f_perfEnded) {
        f_perfEnded = true;
        i_endPerfRequest(perfRequestId, res.statusCode);
      }
      return f_originalEnd(...args);
    };
  }
  const f_dispatch = async () => {
    if (isApi) {
      // BUG-20260907-005：跨站防护先于业务处理（含人工专属状态流转接口）
      const guardReason = f_apiGuardReason(req);
      if (guardReason) {
        return f_sendJson(res, 403, { error: `已拒绝：${guardReason}。本地看板 API 仅接受同源页面或本机命令行调用。` });
      }
      // REQ-20261007-001：开发测试规范路由优先分派（未匹配返回 false 放行既有 handleApi）
      if (await i_handleTestingApiRoutes(req, res, u, pathname)) return;
      // REQ-20261107-001：测试用例引用块路由（case-source / case-run，未匹配返回 false 放行）
      if (await i_handleCaseApiRoutes(req, res, u, pathname)) return;
      // REQ-20261107-003：条目界面演示内嵌路由（demo-embed，未匹配返回 false 放行既有 handleApi）
      if (i_handleDemoEmbedApiRoutes(req, res, u, pathname)) return;
      return await f_handleApi(req, res, u, pathname);
    }
    if (req.method !== 'GET') {
      return f_sendJson(res, 405, { error: 'method not allowed' });
    }
    return f_serveFile(res, pathname === '/' ? 'index.html' : pathname.slice(1));
  };
  // 请求上下文：处理链路上同步命令的 kind:"cmd" 记录携带本请求 ID（无请求上下文时为 null）。
  Promise.resolve(perfRequestId ? i_runInRequest(perfRequestId, f_dispatch) : f_dispatch())
    .catch((e) => {
      // BUG-20261211-003：已移出项目拒绝回包附加 projectRemoved 标记（前端提示卡识别依据）
      const payload = { error: e.message };
      if (e && e.projectRemoved === true) payload.projectRemoved = true;
      f_sendJson(res, e instanceof i_AtbError ? 400 : 500, payload);
    });
}));

// BUG-20261203-005：服务启动即装好同步命令观测（覆盖全部 spawnSync 调用点）与阻塞心跳。
i_installSyncCommandLogging();
i_startPerfBlockWatch();

async function f_onListening() {
  console.log(`agent-team-board Status Board → http://${HOST}:${PORT}`);
  console.log(`  默认项目：${f_defaultProjectRoot()}`);
  console.log(`  数据：${i_dataDirFrom(f_defaultProjectRoot()) || '（未初始化，可在网页上点「初始化」）'}`);
  console.log(`  已知项目：${f_loadRegistry().projects.join(' ; ') || '（无）'}`);
  // REQ-20261222-006：启动成功即登记本实例（进程号 / 端口 / 构建根 / 模式 / 启动时间 / 健康地址），
  // 其他启动凭这份登记执行单实例闸门；并发认领在登记闸内原子完成——被并发占先且对方是存活异端口
  // 实例时让位退出（最终只有一个实例完成登记）。让位退出经定时器边界触发（listen 回调是异步函数，
  // 退出意图不能以 rejecting promise 形式逸出回调）；登记写入失败（磁盘不可写等）只留日志、不拒绝
  // 启动：服务本身可用，缺登记的代价是其他启动感知不到本实例（与改动前行为一致）。
  let registered;
  try {
    registered = await i_registerServerInstance({
      pid: SERVER_PID,
      port: PORT,
      buildRoot: i_executingBuildIdentity().root,
      mode: SERVER_MODE,
      startedAt: SERVER_STARTED_AT,
      healthUrl: `http://127.0.0.1:${PORT}/api/health`, // 探测地址恒写回环：监听地址可能是 0.0.0.0
    });
  } catch (e) {
    console.error(`  实例登记写入失败（服务继续运行，其他启动感知不到本实例）：${e && e.message ? e.message : e}`);
    registered = { ok: true };
  }
  if (!registered.ok) {
    console.error(i_instanceGateMessage(registered));
    setTimeout(() => process.exit(1), 0).unref?.(); // 假世界经定时器错误边界按退出码收场；下一行先停掉本实例的恢复步骤
    return;
  }
  console.log(`  实例登记：${i_serverRegistryPath()}`);
  // BUG-20261219-001：登记「合回落账置为已合入后刷新版本稳定性」钩子（幂等）——服务进程内的
  // 确认补交与 cron 空闲补做合回走异步落账通路，不登记则旧判定无人刷新；CLI 侧由 atb.mjs
  // 入口各自登记，两条入口覆盖全部合回通路。
  i_registerMergeStabilityRefreshOnMerged();
  // 服务重启恢复：对注册表各项目核对 Codex 自动派发账本/锁/进程/上报（不自动重派，默认等待人工）。
  // BUG-20261218-001：只对已启用 Codex 自动派发的项目做启动恢复核对（读 runtime/dispatch/settings.json
  // 的 codex.enabled，与调度器自身同一份数据、同一缺省口径）；未启用的项目不再在启动时创建并启动
  // 调度器（入口已隐藏，避免每 4 秒空转的常驻定时器），改为 /api/dispatch/* 调用时按需懒建。
  for (const p of f_loadRegistry().projects) {
    try {
      const dd = i_dataDirFrom(p);
      if (dd && i_loadSettings(dd).codex.enabled === true) f_schedulerFor(p);
    } catch (e) { console.error(`  派发恢复核对失败（${p}）：${e.message}`); }
    // REQ-20261215-003 SPEC-06：存量已合入迁移——服务启动时把「开发中 + 已上报 + 合回账本
    // 有已提交记录」的条目置为已合入（幂等，重复启动不重复留痕；合回账本读不到的条目不动）。
    try {
      const dd = i_dataDirFrom(p);
      if (dd) {
        const mig = i_migrateLegacyMergedItems(dd);
        if (mig.migrated.length) console.log(`  存量迁移：已合入 ${mig.migrated.join('、')}（${p}）`);
      }
    } catch (e) { console.error(`  存量已合入迁移失败（${p}）：${e.message}`); }
    // REQ-20261030-001 定时任务恢复：已有定时任务的项目重启后即恢复到期检查（错过触发点按
    // 账本留痕跳过不补跑，语义在 cron-tasks 模块内）；未配置任务或未初始化的项目静默跳过
    try {
      const dd = i_dataDirFrom(p);
      if (dd && i_readTaskConfig(dd).tasks.some((t) => t && t.enabled !== false)) {
        i_ensureCronLoop({ projectRoot: p, dataDir: dd });
      }
    } catch (e) { console.error(`  定时任务恢复失败（${p}）：${e.message}`); }
    // REQ-20261211-009 SPEC-03b：延后合回的空闲补做不依赖页面请求——服务启动即为每个已
    // 初始化项目常驻服务端补做定时器（无定时任务的项目到期循环不拉起；主刷新离开需求模块
    // 完全停止后，看板轮询顺带触发也不再可靠）。幂等 ensure；失败不影响其余启动步骤。
    try {
      const dd = i_dataDirFrom(p);
      if (dd) i_ensureIdleCatchUpLoop({ projectRoot: p, dataDir: dd });
    } catch (e) { console.error(`  延后合回补做定时器启动失败（${p}）：${e.message}`); }
    // BUG-20260915-008：核验/确认异步任务的恢复核对——遗留 running 标记 interrupted 并留痕；
    // BUG-20261023-001：恢复前核对任务归属实例是否仍存活（pid + 启动时间），共享注册表的
    // 其他实例（含测试服务）启动时不得把存活实例的任务误判为「服务重启中断」。
    try {
      const dd = i_dataDirFrom(p);
      if (dd) {
        const n = i_recoverConfirmTasks(dd);
        if (n) console.log(`  已标记 ${n} 个运行中断的核验/确认任务（${p}）：请重新核验或确认`);
      }
    } catch (e) { console.error(`  核验任务恢复核对失败（${p}）：${e.message}`); }
    // BUG-20261202-007：收口复验异步任务的恢复核对——遗留 running 标记 interrupted（不记通过、
    // 收口待处理不关闭、条目可直接再次复验）；归属核对与核验/确认任务同口径。
    try {
      const dd = i_dataDirFrom(p);
      if (dd) {
        const n = i_recoverCleanupTasks(dd);
        if (n) console.log(`  已标记 ${n} 个运行中断的收口复验任务（${p}）：可重新发起复验`);
      }
    } catch (e) { console.error(`  收口复验任务恢复核对失败（${p}）：${e.message}`); }
    // REQ-20261215-004（SPEC-10）：服务启动即对未发布版本计划重新判定稳定性并落盘——
    // 停机期间发生的状态变化在下一次启动时补判定（从不稳定变稳定照常触发发布检查需求），
    // 不依赖有人打开看板页面。判定失败留日志，不影响其余启动步骤与本次启动的可用性。
    try {
      const dd = i_dataDirFrom(p);
      if (dd) i_sweepVersionStability(dd, p);
    } catch (e) { console.error(`  版本稳定性启动判定失败（${p}）：${e.message}`); }
  }
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用：Status Board 可能已在运行，直接打开 http://${HOST}:${PORT} 即可。`);
    console.error(`如需绑定其他端口：ATB_PORT=${PORT + 1} node ${process.argv[1]}`);
    process.exit(1);
  }
  console.error(e);
  process.exit(1);
});

// REQ-20261222-006：listen 前先过单实例闸门——登记指向的已有实例与本次端口不同（或僵死进程）
// 时报错退出，不绑定端口、不另起新实例；端口相同与残留登记放行（同端口已有实例由 EADDRINUSE
// 报错兜底，行为与现在完全一致）。并发窗口的最终裁决在 listen 回调的登记认领闸内重做。
// 闸门等待经模块顶层 await（求值链上的拒绝由运行时按退出码收场）；探测自身失败与闸门拒绝同一
// 出口：报错退出，不启动服务。
let f_instanceGate;
try {
  f_instanceGate = await i_assertSingleInstance({ port: PORT });
} catch (e) {
  console.error(`单实例检测失败，未启动看板服务：${e && e.message ? e.message : e}`);
  process.exit(1); // 真实世界立即退出；lite 假世界以 ProcessExitError 随模块求值失败上抛，按退出码收场
}
if (!f_instanceGate.ok) {
  console.error(i_instanceGateMessage(f_instanceGate));
  process.exit(1); // 同上：假世界经 ProcessExitError 沿模块求值链上抛，不经由脱离求值链的回调
}
server.listen(PORT, HOST, f_onListening);

// 优雅关停：停止取单 → 取消受管执行并等收尾（有界）→ 落盘退出。
// 浏览器标签关闭不影响本服务；Electron 壳拥有本进程时由 stopService 发 SIGTERM 走此路径。
// BUG-20260908-003：兜底强退必须先于任何 await 注册——任一 scheduler.shutdown() 或
// server.close() 回调挂起（如滞留 keep-alive 连接）时，进程也能在时限内退出、释放端口。
// ATB_SHUTDOWN_FORCE_MS 可收紧强退时限（测试用），缺省 20s 行为不变。
const shutdownForceMs = Number(process.env.ATB_SHUTDOWN_FORCE_MS) > 0 ? Number(process.env.ATB_SHUTDOWN_FORCE_MS) : 20_000;
async function f_shutdownServer() {
  setTimeout(() => process.exit(0), shutdownForceMs).unref();
  // REQ-20261222-006：正常退出先清本实例登记（只清 pid 与自己一致的，防误删后起实例的登记）
  // ——放在关停等待之前：紧随其后的重启（serve 过旧自动重启）不致把本进程误判成僵死实例。
  // 清除入口内部不抛（读取失败按无登记、删除失败留待下次启动自愈），关停路径不为它加错误分支。
  i_clearServerRegistration(SERVER_PID);
  // BUG-20260915-008：终止运行中的核验/确认测试子进程（整组终止防孤儿测试执行器；
  // 账本遗留 running 由下次启动的恢复核对标记 interrupted，不出现「测试跑完但确认没落账」的中间态）
  for (const child of confirmTaskChildren) {
    try {
      if (process.platform === 'win32') child.kill('SIGKILL');
      else process.kill(-child.pid, 'SIGKILL');
    } catch {
      // 进程组 kill 失败多半是子进程已自行退出（ESRCH）：退回单独 kill 再试一次；仍失败时
      // 记录 stderr 供排障，不上抛——关停强退路径不因清理失败中断，退出时限照旧兜底。
      try {
        child.kill('SIGKILL');
      } catch (e) {
        console.error(`关停兜底强退：终止核验/确认测试子进程（pid=${child.pid}）失败：${e && e.message ? e.message : e}`);
      }
    }
  }
  i_killActiveCronChildren(); // BUG-20261204-006：运行中的定时测试子进程随服务关停一并整组结束（句柄在 cron-tasks 模块内，经此入口清理，不留孤儿）
  const waitMs = Math.max(0, shutdownForceMs - 2_000); // 给 server.close 留余量，不被 scheduler 等待挤占
  await Promise.race([
    Promise.all([...schedulers.values()].map((s) => s.shutdown({ cancelCurrent: true }).catch(() => {}))),
    new Promise((resolve) => setTimeout(resolve, waitMs).unref()),
  ]);
  server.close(() => process.exit(0));
  server.closeIdleConnections?.(); // 不让空闲 keep-alive 连接拖住 close 回调
}
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    f_shutdownServer().catch(() => process.exit(0));
  });
}
