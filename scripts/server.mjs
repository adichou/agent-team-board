#!/usr/bin/env node
import { i_buildPublishApi } from './lib/build-publish-api.mjs';
import { i_withBrowserTimerResource } from './lib/browser-timer-resource.mjs';
// Status Board 本地服务 —— 零依赖 Node http，默认端口 8888。
// 单服务多项目：所有数据 API 支持 ?project=<项目根绝对路径>，
// 未传时用默认项目（注册表第一项，首启以启动目录播种）。
// 人工专属状态（accepted / planned / done / 驳回）通过本服务的 API 由人在网页上操作；
// Agent 侧的 Bash 调用会被 hooks/state-guard.mjs 拦截。

// http 经 lite-http 门面（默认原样转发 node:http，生产行为不变）；测试 mock() 时服务落
// 内存路由——spawn 内存执行本入口后，loopback 探活/请求直接拿到真实路由代码的回包。
import liteServer from 'litenvi-node/lite-server.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import crypto from 'node:crypto';

import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawn, spawnSync } = liteChildProcess;
// 进程环境面门面：cwd 默认透传真实 process.cwd()（生产行为不变）；lite 世界 liteProcess.mock 后
// 返回虚拟根——本服务经 lite-cmd-node 进程内执行时，默认项目的启动目录播种落在假根世界。
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { fileURLToPath } from 'node:url';
import { i_retryWorktreeCleanup, i_worktreeItemDirOf, i_worktreeView } from './lib/worktree.mjs';
import { i_AtbError, i_BOARD_SORTS, i_DATA_REL_DIR, i_attachmentMime, i_boardData, i_createItem, i_dataDirFrom, i_deleteItem, i_editItem, i_getItemDetail, i_gitRootFrom, i_initData, i_listItems, i_orderedDocs, i_projectRootOfBoard, i_readDoc, i_readDocMtime, i_readItemAttachment, i_readStatus, i_renameItem, i_resolveItemDir, i_setStatus, i_sortBoardItems } from './lib/core.mjs';
import { i_abortBatch, i_batchBrief, i_batchSummary, i_batchTerminalReason, i_blockedCountAtCreate, i_candidateItems, i_continueRun, i_createBatch, i_deleteBatch, i_depBlocked, i_dependenciesOf, i_effectiveCandidates, i_getBatch, i_latestBatch, i_listRuns, i_pauseBatch, i_queueHeadBatch, i_readPolicies, i_resumeAfterConfirm, i_resumeAfterConfirmCancel, i_retryRun, i_setDependencies, i_unfinishedBatches } from './lib/batch.mjs';
import { i_autoAssociationIndex, i_commitItemCreation, i_commitItemDeletion, i_ensureDevWorkflow, i_fileDiffText, i_gitBranchState, i_itemCommitStatusIndex, i_resolveMainBranch } from './lib/git-flow.mjs';
import { i_getRun, i_lastRunForItem, i_listModelPending, i_listRuns as dispatchStore__listRuns, i_loadItemModelSelection, i_loadSettings, i_readLog, i_runDir, i_saveItemModelSelection, i_saveSettings } from './lib/dispatch-store.mjs';
import { i_answerTicket, i_appendOncallEvent, i_appendOncallStderr, i_archiveDiscussion, i_askTicket, i_attachmentMime as oncall__attachmentMime, i_buildOncallWorkerPrompt, i_createDiscussion, i_createItems, i_createTicket, i_discussionFull, i_dispatchTickets, i_failRound, i_getOncallRun, i_getTicket, i_listDiscussions, i_listDispatches, i_listOncallRuns, i_listTickets, i_newOncallRun, i_oncallRunDir, i_oncallSessionName, i_readAttachment, i_readOutcome, i_readTicketFull, i_redispatchTicket, i_requestFinish, i_resumeDiscussion, i_updateOncallRun } from './lib/oncall-store.mjs';
import { i_MarketingConflictError, i_addMetricDefinition, i_commitImportCsv, i_copyExperiment, i_correctActivityStatus, i_createActivity, i_createChannel, i_createExperiment, i_createReview, i_importTemplateCsv, i_initProfile, i_linkActivityReq, i_previewImportCsv, i_readBoard, i_readEffect, i_readState, i_recordObservation, i_saveActivity, i_saveChannel, i_saveExperiment, i_savePricing, i_saveProfile, i_setActivityStatus, i_setCurrentPricing } from './lib/marketing-store.mjs';
import { i_RUN_STATUS_LABEL, i_ReleaseConflictError, i_assertTargetFree, i_cancelRemaining, i_createRun, i_listRuns as releaseStore__listRuns, i_mutateRun, i_readModuleConfig, i_readRun, i_readRunLogs, i_recoverInterrupted, i_resetForRetry, i_saveHomepageRepoRoot, i_saveSkuMapping, i_validateRunConfig } from './lib/release-store.mjs';
import { i_BuildConflictError, i_TARGET_BRANCH, i_VERSION_STATUS_LABEL, i_addCustomDoc, i_addItems, i_assertUnpublished, i_beginMerge, i_commitsOf, i_createVersion, i_deleteVersion, i_finishMerge, i_isReleased, i_listVersions, i_occupiedItemMap, i_publishedByBld, i_readVersion, i_recordDocsCommit, i_recordDocsMerge, i_recordDocsReview, i_recordDocsSkillsCommit, i_recordPushSuccess, i_recordSiteScan, i_recoverMerging, i_removeCustomDoc, i_removeItems, i_saveDocLangs, i_saveInfo, i_saveMergeReplays, i_setItemCommit } from './lib/build-store.mjs';
import { i_analyzePublishIsolation, i_assertOnDev, i_branchLog, i_branchSearchLog, i_commitPublishDocs, i_commitSkillDocs, i_isGitRepo, i_listBranches, i_mergeDocsCommitIntoMain, i_mergeIsolatedIntoMain, i_precheckMerge, i_pushBranch, i_pushMainBranch, i_siteEvidenceReachable, i_siteMainLog, i_syncRemote } from './lib/build-git.mjs';
import { i_readConfig, i_releaseTargetOf } from './lib/build-publish-store.mjs';
import { i_DOCS_FLOW_LABEL, i_buildDocProofreadPrompt, i_buildDocSummaryPrompt, i_buildDocTranslatePrompt, i_buildSiteWritingPrompt, i_customDocFilesOf, i_customDocsOf, i_docLangsOf, i_evaluateDocsFlow, i_evaluateDocsState, i_isPublishDocFile, i_publishDocFiles, i_publishScopeFingerprint, i_publishStepsState, i_readmeDocLinks, i_scanSiteCommitsForPlan, i_versionNumberOf } from './lib/publish-flow.mjs';
// REQ-20260929-004：版本计划内测（TestFlight）与上架（ASC）流程（六步页签 / 发布检测项）。
import { i_assertBetaRebuildable, i_assertPlanVersion, i_betaView, i_completeBeta, i_createBetaAdapter, i_fixBetaCapabilities, i_planVersionOf, i_recoverBeta, i_runBetaPush, i_runStorefront, i_storefrontView, i_syncWhatsNewFromChangelog } from './lib/beta-flow.mjs';
import { i_PREL_STATUS_LABEL, i_ProductReleaseConflictError, i_assertPrecheckFresh, i_assertProductFree, i_cancelRemaining as prelStore__cancelRemaining, i_createProductRun, i_listProductRuns, i_mutateProductRun, i_readProductRun, i_readProductRunLogs, i_recoverInterruptedProductRuns, i_resetForRetry as prelStore__resetForRetry, i_summarizeProductRun } from './lib/product-release-store.mjs';
import { i_branchHead, i_collectExtraCommits, i_resolveSourceRemote, i_verifyItemsOnMain } from './lib/product-release-git.mjs';
import { i_safeContentDir } from './lib/site-materials.mjs';
import { i_runProductPrecheck, i_runProductPipeline, i_refreezeProductRun, i_collectCurrentInputs, i_resolveMainBranchName } from './lib/product-release-pipeline.mjs';
import { i_runGitPipeline, i_realExec as realGitExec } from './lib/release-git.mjs';
import { i_runApplePipeline, i_createRealAdapter as createRealAppleAdapter } from './lib/release-apple.mjs';
import { i_adoptAgentRunCandidate, i_collectGrowthInputs, i_createAgentRun, i_editAgentRunCandidate, i_keepAgentRunCandidate, i_readAgentRun, i_readGrowth } from './lib/growth-store.mjs';
import { i_layoutState, i_migrateLayout as migrateLayout__migrateLayout } from './lib/migrate-layout.mjs';
import { i_applyDraft, i_archiveRound, i_continueDiscussion, i_createDiscussion as reqdisc__createDiscussion, i_discussionFull as reqdisc__discussionFull, i_getDiscussion, i_requestFinish as reqdisc__requestFinish, i_saveQuote } from './lib/req-disc-store.mjs';
import { i_abortRefineBatch, i_createRefineBatch, i_effectiveRefineCandidates, i_getRefineBatch, i_latestAnalysisTestResult, i_listRefineRuns, i_pauseRefineBatch, i_queueHeadRefineBatch, i_refineAutoPlanOn, i_refineBatchBrief, i_refineBatchPublicView, i_refineBatchTerminalReason, i_refineCandidates, i_refineSummary, i_resumeAfterAnalysisConfirm, i_retryRefineRun, i_unfinishedRefineBatches } from './lib/refine-store.mjs';
import { i_createSummaryRun, i_finishSummaryRun, i_getSummaryRun, i_latestSummaryRun, i_summaryBrief, i_summaryMarksForVer, i_summaryRunView, i_unfinishedSummaryRuns } from './lib/docs-summary-store.mjs';
// REQ-20260921-012：发布文档 AI 翻译执行账本（独立锁 translate.lock，与总结/分析/开发互斥隔离）。
import { i_createTranslateRun, i_finishTranslateRun, i_getTranslateRun, i_latestTranslateRun, i_translateBrief, i_translateMarksForVer, i_translateRunView, i_unfinishedTranslateRuns } from './lib/docs-translate-store.mjs';
// REQ-20260924-001：发布文档 AI 校对执行账本（独立锁 docscheck.lock）。
import { i_checkBrief, i_checkRunView, i_createCheckRun, i_latestCheckRun, i_recordCheckDecision, i_supersededCheckDecisionCount, i_unfinishedCheckRuns } from './lib/docs-check-store.mjs';
// REQ-20261201-007：技能文档检测 + AI 技能核对执行账本（独立锁 skillscheck.lock）。
import { i_detectSkillDocs, i_latestSkillsCheckRun, i_markSkillsStale, i_recordSkillsDecision, i_skillsCheckView, i_skillsMergeGate, i_startSkillsCheck } from './lib/skills-check-store.mjs';
// REQ-20260922-005：主流开源协议目录（弹框「选择开源协议」静态数据源，含 SPDX 标准文本）。
import { i_licenseCatalogView } from './lib/license-catalog.mjs';
// REQ-20260911-010：commit-store（提交规范内核/已提交索引）不再被服务端直接引用——
// /api/commit/item-status 已换源至 gitFlow.itemCommitStatusIndex（REQ-20260911-009 索引）。
import { i_readRefineStates, i_refineStateOf } from './lib/refine-states.mjs';
import { i_activeHoldOf, i_readHolds, i_unansweredCount } from './lib/hold-states.mjs';
import { i_answerHold, i_cancelHold, i_holdDetail, i_listHolds, i_resumeHold } from './lib/hold-store.mjs';
import { i_answerAnalysisConfirm, i_confirmAnalysisContinue, i_confirmCommitContinue, i_confirmDetail, i_confirmOf, i_confirmTestTimeoutMs, i_declareCommitConfirm, i_keepConfirm, i_legacyConfirmViews, i_listConfirms, i_releaseCommitConfirm, i_runProjectTestsAsync, i_verifyCommitConfirm, i_resolveConfirmAfterMerge } from './lib/confirm-store.mjs';
import { i_confirmTaskOf, i_saveConfirmTask } from './lib/confirm-states.mjs';
import { i_recoverAbandonedConfirmTask, i_recoverConfirmTasks } from './lib/confirm-recovery.mjs';
import { i_loadTaskSettings, i_normalizePromptForDisplay, i_saveTaskSettings } from './lib/task-settings.mjs';
// REQ-20260920-004 命令模块：命令注册表（白名单唯一事实源，测试校验与 atb.mjs 命令面同步）
import { i_EXCLUDED_PREFIXES, i_validateRunRequest, i_visibleGroups } from './lib/cli-registry.mjs';
// REQ-20261007-001 开发测试规范 API：独立模块路由（createServer 回调在跨站防护后优先分派；
// 静态导入保证 VM 内装配与宿主一致，handleApi 单体函数不改动——覆盖率口径见条目 design.md）
import { i_handleTestingApiRoutes } from './lib/testing-routes.mjs';
import { i_handleCaseApiRoutes } from './lib/case-routes.mjs';
import { i_handleDemoEmbedApiRoutes } from './lib/demo-embed-routes.mjs';
import { i_detectWorkspaceApps } from './lib/dispatch.mjs';
import { i_createScheduler, i_createHub, i_detectCli, i_probeCliVersion,  } from './lib/scheduler.mjs';
// REQ-20261030-001 定时任务能力：任务 CRUD / 到期触发 / 执行账本 / 延后与终止（服务端受控执行）
import { i_abortCronRun, i_createCronTask, i_cronGlobalView, i_cronTasksView, i_deleteCronTask, i_ensureCronLoop, i_readTaskConfig, i_triggerCronRun, i_updateCronTask } from './lib/cron-tasks.mjs';
import { i_startCodexExec, i_classifyFailure } from './lib/codex-adapter.mjs';
import { i_checkCodexEnvironment } from './lib/codex-preflight.mjs';
import {
  i_effectiveSelection, i_readModelConfigLayers, i_resolveInheritedModel,
  i_buildModelSnapshot, i_loadModelCatalog, i_normalizeModelSelection,
} from './lib/codex-model-config.mjs';

const HOST = process.env.ATB_HOST || '127.0.0.1';
const cwd = liteProcess.cwd();
const SERVER_STARTED_AT = new Date().toISOString(); // BUG-20260907-017：health 暴露，供 atb serve 判定服务新旧
const SERVER_PID = process.pid; // 实例身份在启动时固定，与 startedAt 配对，不随请求执行上下文改变。
const webRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web');
const ATB_CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'atb.mjs'); // project-growth 提示词中的统一回执 CLI（绝对路径）
const REGISTRY_PATH = process.env.ATB_REGISTRY || path.join(os.homedir(), '.agent-team-board', 'projects.json');

// REQ-20260908-004：回退 CI Board 的端口持久化，端口恢复 ATB_PORT 环境变量 > 8888。
const DEFAULT_PORT = 8888;
const PORT = Number(process.env.ATB_PORT) || DEFAULT_PORT;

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

function f_loadRegistry() {
  let j = null;
  try {
    j = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  } catch {
    j = null; // 注册表缺失或损坏：按空注册表处理（首次运行自愈）
  }
  if (j && Array.isArray(j.projects)) return j;
  return { version: 1, projects: [] };
}

function f_saveRegistry(reg) {
  fs.mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true });
  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(reg, null, 2) + '\n');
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
// ① resolveProject 隐式登记跳过（轮询/过期深链不得把已移出项目悄悄注册回来）；
// ② defaultProjectRoot 空表播种跳过（启动目录自身被移出时不再自动播种）。
// 显式入口（导入 register / 初始化 init）是用户意图，成功时从 removed 清除（重新导入语义）。
function f_removedProjects(reg) {
  return Array.isArray(reg.removed) ? reg.removed : [];
}

function f_registerProject(root, opts = {}) {
  const reg = f_loadRegistry();
  const removed = new Set(f_removedProjects(reg));
  let changed = false;
  if (!reg.projects.includes(root)) {
    reg.projects.push(root);
    changed = true;
  }
  if (opts.explicit && removed.has(root)) {
    removed.delete(root);
    changed = true;
  }
  if (!changed) return;
  if (removed.size) reg.removed = [...removed];
  else delete reg.removed;
  f_saveRegistry(reg);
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

function f_defaultProjectRoot() {
  const reg = f_loadRegistry();
  if (reg.projects.length) return reg.projects[0];
  const seeded = f_realPath(path.resolve(cwd));
  if (f_removedProjects(reg).includes(seeded)) return null; // 启动目录已被用户移出：保持空态，不回播
  f_registerProject(seeded);
  return seeded;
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
  const devBatches = i_unfinishedBatches(dataDir).filter((b) => !b.aborted);
  const rfBatches = i_unfinishedRefineBatches(dataDir).filter((b) => !b.aborted);
  const sumRuns = i_unfinishedSummaryRuns(dataDir);
  const trRuns = i_unfinishedTranslateRuns(dataDir);
  const chkRuns = i_unfinishedCheckRuns(dataDir);
  const rows = [];
  devBatches.forEach((b) => rows.push(i_batchBrief(dataDir, b)));
  rfBatches.forEach((b) => rows.push(i_refineBatchBrief(dataDir, b)));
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


// 解析 ?project= 参数：必须绝对路径且目录存在；首次命中即登记。
// REQ-20260910-005：已移出项目跳过隐式登记（数据仍可读——过期深链按现状展示，
// 但不得无提示恢复注册；重新加入走管理面板的导入/初始化显式入口）。
function f_resolveProject(u) {
  const raw = u.searchParams.get('project');
  if (!raw) return { root: f_defaultProjectRoot(), explicit: false };
  if (typeof raw !== 'string' || !path.isAbsolute(raw)) {
    throw new i_AtbError(`project 必须是项目根的绝对路径，得到：${raw}`);
  }
  const root = f_realPath(path.resolve(raw));
  let st = null;
  try {
    st = fs.statSync(root);
  } catch { st = null; } // 目录不存在或不可读：走下方统一报错
  if (!st || !st.isDirectory()) {
    throw new i_AtbError(`项目目录不存在：${raw}`);
  }
  if (!f_removedProjects(f_loadRegistry()).includes(root)) f_registerProject(root);
  return { root, explicit: true };
}

// ---------- 请求体 ----------

// BUG-20260907-004：上限对齐附件场景 —— 前端单张图片附件 ≤8MB（app.js readAttachFile，
// 与 oncall-store ATTACHMENT_MAX_BYTES 一致），base64 内嵌 JSON 后 ≈10.7MB，故放宽至 12MB。
const BODY_MAX_BYTES = 12 * 1024 * 1024;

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
        reject(new i_AtbError(`请求体过大（>${BODY_MAX_BYTES / 1024 / 1024}MB）`));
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
// REQ-20260927-003：in-progress → planned 人工退回已计划——活跃 hold 由 core.setStatus 拦截）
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
  if (from === 'done' && to === 'in-progress') return true; // 人工驳回完成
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
  const eff = i_effectiveSelection({ itemSelection: null, projectSelection: bodySelection || settings.codex.modelSelection });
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

// ---------- Oncall 咨询看板（REQ-20260907-001）：codex 后台执行器 + HTTP API ----------
// 咨询为只读问答：执行不占项目实施互斥（impl.lock），与 REQ/BUG 批次/Codex 派发互不影响；
// 项目内 oncall 执行并发 1，逐单串行（服务重启时旧执行按失败落账，详情页可重派）。

const oncallRunners = new Map(); // 项目根 → runner

function f_resolveOncallCli(dataDir) {
  const settings = i_loadSettings(dataDir).codex;
  const cliPath = settings.cliPathExplicit ? settings.cliPath : i_detectCli();
  return cliPath && fs.existsSync(cliPath) ? cliPath : null;
}

function f_createOncallRunner({ projectRoot, dataDir }) {
  const queue = []; // runId 串行队列
  let current = null;

  function enqueue(runId) {
    queue.push(runId);
    pump();
  }

  function pump() {
    if (current || !queue.length) return;
    runOne(queue.shift());
  }

  function runOne(runId) {
    const run = i_getOncallRun(dataDir, runId);
    // 执行前复核：单据已被抢先回答/重派 → 跳过（不覆盖有效回答）
    const ticket = i_getTicket(dataDir, run.ticketId);
    if (ticket.status === 'answered') {
      i_updateOncallRun(dataDir, runId, { phase: 'skipped', endedAt: new Date().toISOString(), result: { reason: 'already-answered' } });
      pump();
      return;
    }
    current = runId;
    const settings = i_loadSettings(dataDir).codex;
    const cliPath = settings.cliPathExplicit ? settings.cliPath : i_detectCli();
    const finalFile = path.join(i_oncallRunDir(dataDir, runId), 'final-message.md');
    i_updateOncallRun(dataDir, runId, { phase: 'running', startedAt: new Date().toISOString() });
    const handle = i_startCodexExec({
      cliPath,
      projectRoot,
      prompt: run.prompt,
      finalMessageFile: finalFile,
      allowNonGit: settings.allowNonGit,
      timeoutMs: (run.timeoutMin || settings.timeoutMin || 60) * 60_000,
      onEvent: ({ kind: k, event, line }) => {
        i_appendOncallEvent(dataDir, runId, k === 'diagnostic' ? { diag: line, at: new Date().toISOString() } : event);
        const tid = event && typeof event === 'object'
          ? (event.thread_id ?? event.threadId ?? (event.thread && event.thread.id) ?? (event.type === 'thread.started' ? event.id : null))
          : null;
        if (tid) i_updateOncallRun(dataDir, runId, { threadId: String(tid) });
      },
      onStderr: (chunk) => i_appendOncallStderr(dataDir, runId, chunk),
    });
    handle.promise.then((res) => settle(runId, handle.pid, res, finalFile)).catch(() => {});
  }

  function settle(runId, pid, res, finalFile) {
    current = null;
    const run = i_getOncallRun(dataDir, runId);
    const now = new Date().toISOString();
    i_updateOncallRun(dataDir, runId, {
      attempts: [...run.attempts, {
        startedAt: run.startedAt || now, pid: pid ?? null, exitCode: res.code ?? null,
        signal: res.signal || null, endedAt: now,
      }],
    });
    const finish = (phase, result, ticketError = null) => {
      i_updateOncallRun(dataDir, runId, { phase, endedAt: now, result });
      if (ticketError) {
        try {
          i_failRound(dataDir, run.ticketId, { error: ticketError, by: run.by || 'codex' });
        } catch (error) { console.warn(`失败落账跳过（单据已被人工处置，保留现状，不阻断）：${error && error.message ? error.message : error}`); }
      }
      pump();
    };
    if (res.spawnError) return finish('failed', { reason: 'cli-spawn-failed', detail: res.spawnError.message }, `codex CLI 启动失败：${res.spawnError.message}`);
    if (res.cancelled) return finish('failed', { reason: 'user-stop' }, '执行被停止');
    if (res.timedOut) return finish('failed', { reason: 'timeout' }, `超过时限（${run.timeoutMin || 60} 分钟）未完成`);
    const finalMsg = fs.existsSync(finalFile) ? fs.readFileSync(finalFile, 'utf8').trim() : '';
    if (res.code === 0 && finalMsg) {
      try {
        i_answerTicket(dataDir, run.ticketId, { answer: finalMsg, by: run.by || i_oncallSessionName({ staff: run.staff }), mode: 'codex', staff: run.staff || '' });
        finish('answered', { reason: 'answered' });
      } catch (e) {
        finish('failed', { reason: 'answer-rejected', detail: e.message }, `回传被拒：${e.message}`);
      }
      return;
    }
    const cls = res.code !== 0 ? i_classifyFailure(res.stderr, res.code) : null;
    const detail = String(res.stderr || '').trim().slice(-600) || `退出码 ${res.code}`;
    finish('failed', { reason: cls ? cls.kind : 'no-final-message', detail }, `${cls ? cls.kind : '执行失败'}：${detail}`);
  }

  // 服务重启恢复：未终态旧执行一律按失败落账（进程归属已不可考），详情页提供重派
  function i_recover() {
    const notes = [];
    for (const r of i_listOncallRuns(dataDir)) {
      if (r.phase !== 'queued' && r.phase !== 'running') continue;
      i_updateOncallRun(dataDir, r.runId, {
        phase: 'failed', endedAt: new Date().toISOString(),
        result: { reason: 'recovered-interrupted', detail: '服务重启，执行中断' },
      });
      try {
        i_failRound(dataDir, r.ticketId, { error: '服务重启，执行中断：可在详情页重派', by: 'server' });
      } catch (error) { console.warn(`重启恢复落账跳过（单据已被人工处置，保留现状，不阻断）：${error && error.message ? error.message : error}`); }
      notes.push(r.runId);
    }
    return notes;
  }

  return {
    enqueue,
    recover: i_recover,
    snapshot: () => ({ current, queued: [...queue] }),
  };
}

function f_oncallRunnerFor(root) {
  if (!oncallRunners.has(root)) {
    const dataDir = i_dataDirFrom(root);
    if (!dataDir) throw new i_AtbError(`项目未初始化看板，无法使用 Oncall：${root}`);
    const runner = f_createOncallRunner({ projectRoot: root, dataDir });
    runner.recover();
    oncallRunners.set(root, runner);
  }
  return oncallRunners.get(root);
}

// ---------- 需求完善（REQ-20260907-003）：codex 逐项后台执行器 + HTTP API ----------
// 完善只编辑条目 markdown（涉及 UI 的需求另可建约定的 ui-demo.html 演示，REQ-20260908-021）：
// 不占项目实施互斥（impl.lock），与实施批次/Codex 实施互不影响；
// refine 互斥（refine.lock）与 zcode 子 Agent 共用（被占时稍后重试）；项目内 codex 完善并发 1。

const refineRunners = new Map(); // 项目根 → runner





async function f_handleOncallApi(req, res, u, pathname, root, dataDir) {
  // board：未初始化项目返回空态（前端引导初始化）
  if (req.method === 'GET' && pathname === '/api/oncall/board') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false, codexReady: false, tickets: [] });
    return f_sendJson(res, 200, {
      initialized: true,
      codexReady: !!f_resolveOncallCli(dataDir),
      tickets: i_listTickets(dataDir),
    });
  }
  if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);

  // REQ-20260908-022：按归属需求过滤讨论卡列表（需求详情抽屉「需求讨论」区块数据源）
  if (req.method === 'GET' && pathname === '/api/oncall/tickets') {
    const reqId = String(u.searchParams.get('req') || '').trim() || null;
    return f_sendJson(res, 200, { tickets: i_listTickets(dataDir, { reqId }) });
  }

  if (req.method === 'POST' && pathname === '/api/oncall/ticket') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const t = i_createTicket(dataDir, {
      title: body.title,
      question: body.question,
      req: body.req == null ? null : body.req, // REQ-20260908-022：需求绑定讨论（store 层校验）
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
      by: 'board',
    });
    return f_sendJson(res, 200, t);
  }

  const ticketMatch = pathname.match(/^\/api\/oncall\/ticket\/(ASK-\d{8}-\d{3})$/);
  if (ticketMatch && req.method === 'GET') {
    return f_sendJson(res, 200, i_readTicketFull(dataDir, ticketMatch[1]));
  }

  const roundMatch = pathname.match(/^\/api\/oncall\/ticket\/(ASK-\d{8}-\d{3})\/round\/(\d+)$/);
  if (roundMatch && req.method === 'GET') {
    const full = i_readTicketFull(dataDir, roundMatch[1]);
    const round = full.rounds.find((r) => r.no === Number(roundMatch[2]));
    if (!round) throw new i_AtbError(`不存在第 ${roundMatch[2]} 轮`);
    return f_sendJson(res, 200, { id: full.id, ...round });
  }

  const askMatch = pathname.match(/^\/api\/oncall\/ticket\/(ASK-\d{8}-\d{3})\/ask$/);
  if (askMatch && req.method === 'POST') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const t = i_askTicket(dataDir, askMatch[1], {
      question: body.question,
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
      by: 'board',
    });
    return f_sendJson(res, 200, t);
  }

  // 附件原始字节：白名单图片 MIME + nosniff + 收紧 CSP（同 /api/fs/raw 口径）
  const attMatch = pathname.match(/^\/api\/oncall\/ticket\/(ASK-\d{8}-\d{3})\/attachment\/([^/]+)$/);
  if (attMatch && req.method === 'GET') {
    const name = decodeURIComponent(attMatch[2]);
    const mime = oncall__attachmentMime(name);
    if (!mime) throw new i_AtbError(`仅支持图片附件预览：${name}`);
    let buf;
    try {
      buf = i_readAttachment(dataDir, attMatch[1], name);
    } catch (e) {
      throw new i_AtbError(e.message);
    }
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

  if (req.method === 'POST' && pathname === '/api/oncall/dispatch') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const ids = body.ids;
    const mode = body.mode;
    if (!Array.isArray(ids) || !ids.length) throw new i_AtbError('ids 必须是非空咨询单号数组');
    if (mode !== 'zcode' && mode !== 'codex') throw new i_AtbError(`mode 必须是 zcode 或 codex（得到：${mode}）`);
    if (mode === 'codex') {
      const cli = f_resolveOncallCli(dataDir);
      if (!cli) {
        throw new i_AtbError('codex CLI 未就绪：请先在「设置 → 模型与推理强度 / 运行环境」完成检查（Codex 后台入口已按 REQ-20260908-020 隐藏），或改用 zcode 派单');
      }
    }
    const staff = typeof body.staff === 'string' ? body.staff : '';
    const r = i_dispatchTickets(dataDir, { ids, mode, staff, by: 'board', kind: ids.length > 1 ? 'batch' : 'single' });
    const sessionName = i_oncallSessionName({ staff: r.staff });
    if (mode === 'codex') {
      const runner = f_oncallRunnerFor(root);
      const runs = ids.map((id) => {
        const t = i_getTicket(dataDir, id);
        const prompt = i_buildOncallWorkerPrompt(dataDir, id);
        const run = i_newOncallRun(dataDir, {
          ticketId: id, roundNo: t.rounds.length, projectRoot: root,
          prompt, staff: r.staff, by: sessionName,
          config: i_loadSettings(dataDir).codex,
        });
        runner.enqueue(run.runId);
        return run.runId;
      });
      return f_sendJson(res, 200, { ok: true, mode, dispatched: r.dispatched, staff: r.staff, sessionName, runs });
    }
    return f_sendJson(res, 200, { ok: true, mode, dispatched: r.dispatched, staff: r.staff, sessionName, prompt: r.prompt });
  }

  if (req.method === 'POST' && pathname === '/api/oncall/redispatch') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    if (typeof body.id !== 'string' || !body.id.trim()) throw new i_AtbError('缺少 id：重派必须绑定咨询单');
    const mode = body.mode;
    if (mode !== 'zcode' && mode !== 'codex') throw new i_AtbError(`mode 必须是 zcode 或 codex（得到：${mode}）`);
    if (mode === 'codex') {
      const cli = f_resolveOncallCli(dataDir);
      if (!cli) throw new i_AtbError('codex CLI 未就绪：请先完成运行环境检查后重试');
    }
    const staff = typeof body.staff === 'string' ? body.staff : '';
    const r = i_redispatchTicket(dataDir, body.id, { mode, staff, by: 'board' });
    const sessionName = i_oncallSessionName({ staff: r.staff });
    if (mode === 'codex') {
      const runner = f_oncallRunnerFor(root);
      const t = i_getTicket(dataDir, body.id);
      const prompt = i_buildOncallWorkerPrompt(dataDir, body.id);
      const run = i_newOncallRun(dataDir, {
        ticketId: body.id, roundNo: t.rounds.length, projectRoot: root,
        prompt, staff: r.staff, by: sessionName,
        config: i_loadSettings(dataDir).codex,
      });
      runner.enqueue(run.runId);
      return f_sendJson(res, 200, { ok: true, mode, dispatched: r.dispatched, staff: r.staff, sessionName, runId: run.runId });
    }
    return f_sendJson(res, 200, { ok: true, mode, dispatched: r.dispatched, staff: r.staff, sessionName, prompt: r.prompt });
  }

  if (req.method === 'GET' && pathname === '/api/oncall/dispatch/records') {
    const records = i_listDispatches(dataDir).map((rec) => {
      // codex 派单附带最新执行状态（失败原因/回传情况展示；zcode 回传在单据轮次上）
      const latest = rec.mode === 'codex'
        ? i_listOncallRuns(dataDir).find((r) => rec.ids.includes(r.ticketId)) || null
        : null;
      return { ...rec, run: latest ? { runId: latest.runId, phase: latest.phase, endedAt: latest.endedAt, result: latest.result } : null };
    });
    return f_sendJson(res, 200, { records });
  }

  return null;
}

// REQ-20260909-003 需求文档引用讨论：启动/收尾提示词、引用快照、纪要归档与说明同步。
// 独立 DISC 序列，不进 REQ/BUG 状态机、不改需求状态；看板不感知 Agent 在线状态，
// 成果一律经 PUBLISH.json 发布协议由 readOutcome 检测。
async function f_handleReqDiscApi(req, res, u, pathname, root, dataDir) {
  if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);

  // 需求当前讨论全量状态（需求抽屉区块数据源；随主轮询拉取即自动检测发布）
  if (req.method === 'GET' && pathname === '/api/req-disc') {
    const reqId = String(u.searchParams.get('req') || '').trim();
    if (!reqId) throw new i_AtbError('缺少 req：需传入需求编号（REQ-…）');
    return f_sendJson(res, 200, { discussion: reqdisc__discussionFull(dataDir, reqId) });
  }

  // 开始讨论：创建唯一讨论编号并绑定需求，返回启动提示词
  if (req.method === 'POST' && pathname === '/api/req-disc/start') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const meta = reqdisc__createDiscussion(dataDir, { reqId: body.reqId, by: 'board' });
    return f_sendJson(res, 200, { discussion: reqdisc__discussionFull(dataDir, meta.reqId) });
  }

  const actionMatch = pathname.match(/^\/api\/req-disc\/(DISC-\d{8}-\d{3})\/(finish|continue|quote|archive|apply)$/);
  if (actionMatch && req.method === 'POST') {
    const [, id, action] = actionMatch;
    const body = JSON.parse((await f_readBody(req)) || '{}');
    if (action === 'finish') {
      reqdisc__requestFinish(dataDir, id, { by: 'board' });
    } else if (action === 'continue') {
      i_continueDiscussion(dataDir, id, { by: 'board' });
    } else if (action === 'quote') {
      i_saveQuote(dataDir, id, {
        doc: body.doc, startLine: body.startLine, endLine: body.endLine,
        version: body.version, text: body.text, by: 'board',
      });
    } else if (action === 'archive') {
      i_archiveRound(dataDir, id, { by: 'board' });
    } else {
      const applied = i_applyDraft(dataDir, id, { selected: body.selected, by: 'board' });
      return f_sendJson(res, 200, { applied, discussion: reqdisc__discussionFull(dataDir, i_getDiscussion(dataDir, id).reqId) });
    }
    return f_sendJson(res, 200, { discussion: reqdisc__discussionFull(dataDir, i_getDiscussion(dataDir, id).reqId) });
  }

  return null;
}

// REQ-20260909-004 开放式讨论模块：两态列表、创建、启动/收尾提示词、纪要读取、
// 候选需求/Bug 创建与归档。沿用 ASK 序列（oncall/tickets），不进 REQ/BUG 状态机。
async function f_handleDiscussionApi(req, res, u, pathname, root, dataDir) {
  // board：未初始化项目返回空态（前端引导初始化）
  if (req.method === 'GET' && pathname === '/api/discussion/board') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false, discussions: [] });
    return f_sendJson(res, 200, { initialized: true, discussions: i_listDiscussions(dataDir) });
  }
  if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);

  if (req.method === 'POST' && pathname === '/api/discussion') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const meta = i_createDiscussion(dataDir, {
      title: body.title,
      background: body.background == null ? '' : body.background,
      by: 'board',
      // REQ-20260910-028：截图随创建一次提交（形态与 /api/new 一致）；store 层先全量校验
      // （张数/白名单/8MB/防穿越）再占号落盘，任一非法整单拒绝（400）不留半成品
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
    });
    return f_sendJson(res, 200, { discussion: i_discussionFull(dataDir, meta.id) });
  }

  // REQ-20260910-028：讨论截图附件原始字节（详情背景内联展示用）。口径与
  // /api/oncall/ticket/:id/attachment/:name（同一 readAttachment 真源）及 /api/fs/raw 一致：
  // 白名单图片 MIME + nosniff + 收敛 CSP + no-store + 8MB 在线展示上限。
  const discAttMatch = pathname.match(/^\/api\/discussion\/(ASK-\d{8}-\d{3})\/attachment\/([^/]+)$/);
  if (discAttMatch && req.method === 'GET') {
    const name = decodeURIComponent(discAttMatch[2]);
    const mime = oncall__attachmentMime(name);
    if (!mime) throw new i_AtbError(`仅支持图片附件预览：${name}`);
    let buf;
    try {
      buf = i_readAttachment(dataDir, discAttMatch[1], name); // 归属/防穿越/8MB 在此校验（400 业务错误）
    } catch (e) {
      throw new i_AtbError(e.message);
    }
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

  const idMatch = pathname.match(/^\/api\/discussion\/(ASK-\d{8}-\d{3})$/);
  if (idMatch && req.method === 'GET') {
    return f_sendJson(res, 200, { discussion: i_discussionFull(dataDir, idMatch[1]) });
  }

  const actionMatch = pathname.match(/^\/api\/discussion\/(ASK-\d{8}-\d{3})\/(finish|reread|archive|resume|create-items)$/);
  if (actionMatch && req.method === 'POST') {
    const [, id, action] = actionMatch;
    const body = JSON.parse((await f_readBody(req)) || '{}');
    if (action === 'create-items') {
      const r = i_createItems(dataDir, id, { items: Array.isArray(body.items) ? body.items : [], by: 'board' });
      return f_sendJson(res, 200, { results: r.results, discussion: i_discussionFull(dataDir, id) });
    }
    if (action === 'finish') i_requestFinish(dataDir, id, { by: 'board' });
    else if (action === 'archive') i_archiveDiscussion(dataDir, id, { by: 'board' });
    else if (action === 'resume') i_resumeDiscussion(dataDir, id, { by: 'board' });
    else i_readOutcome(dataDir, id); // reread：显式重读（发布协议校验 + 幂等盖章）
    return f_sendJson(res, 200, { discussion: i_discussionFull(dataDir, id) });
  }

  return null;
}

// REQ-20260910-019 营销模块接口（绑定 ?project=）：
//   GET  /api/marketing/state            两态读取（未初始化营销 / 未初始化看板 → initialized:false）
//   POST /api/marketing/init             显式初始化（读 README 仅形成草稿）
//   POST /api/marketing/profile          保存定位+证据（revision 乐观锁：过期 409）
//   POST /api/marketing/pricing          保存为定价新版本（永不覆盖、不自动成为当前）
//   POST /api/marketing/pricing/current  显式「设为当前方案」
// REQ-20260910-020 渠道与行动看板：
//   GET  /api/marketing/board            渠道 / 实验 / 行动集合（未初始化营销 → initialized:false）
//   POST /api/marketing/channel          新建渠道（可编辑空模板由前端提供）
//   POST /api/marketing/channel/save     更新渠道（revision 乐观锁：过期 409）
//   POST /api/marketing/experiment       新建实验（币种 / 零预算 / 定价版本绑定）
//   POST /api/marketing/experiment/save  更新实验（revision 乐观锁）
//   POST /api/marketing/experiment/copy  复制为新实验（新 ID + 来源；行动置草稿）
//   POST /api/marketing/activity         新建行动（渠道 / 实验 / 计划时间与时区）
//   POST /api/marketing/activity/save    更新行动字段（revision 乐观锁；状态不变量保护）
//   POST /api/marketing/activity/status  状态推进（链式下一步 / 停止；缺失凭据 → 400 fields）
//   POST /api/marketing/activity/correct 误操作更正（仅回退，记录原因与历史）
//   POST /api/marketing/activity/req     创建开发需求（submitted + 双向关联 + key 幂等重试）
// REQ-20260910-021 效果与复盘：
//   GET  /api/marketing/effect           指标卡片 / 派生 / 观察 / 复盘（?from&to&channel&experiment 筛选）
//   GET  /api/marketing/import/template  CSV 模板（UTF-8 text/csv 文本）
//   POST /api/marketing/metric           自定义指标定义（追加不覆盖；key / 名称唯一）
//   POST /api/marketing/observation      手工录入观察（同键同值幂等；修订需理由 → 400 fields）
//   POST /api/marketing/import/preview   CSV 预览校验（行级错误 / 冲突，不写盘）
//   POST /api/marketing/import/commit    CSV 原子提交（错误行 400；冲突行需 choices 修订或跳过）
//   POST /api/marketing/review           新建复盘（保存时固定观察快照；无数据须标数据不足）
// REQ-20260910-022 project-growth 工作流（AI 任务面板 / 运行记录 / 草稿采纳）：
//   GET  /api/marketing/growth            运行记录列表 + 技能可用性（未安装 → 列能力缺口）
//   POST /api/marketing/growth/run        创建任务并返回可复制提示词（type；review 需 from/to；continueOf 接续）
//   GET  /api/marketing/growth/run/:id    运行详情（含提示词留档与草稿；未知 404）
//   POST /api/marketing/growth/run/edit   编辑候选（title/verify/reason，保存回草稿）
//   POST /api/marketing/growth/run/adopt  显式采纳候选（经既有营销数据层落地；幂等）
//   POST /api/marketing/growth/run/keep   保留草稿（不写入正式档案）
//   回执不经 HTTP 由外部会话写入，走统一 CLI：atb growth receipt <ID> --file <draft.json> --dir <项目根>
async function f_handleMarketingApi(req, res, u, pathname, root, dataDir) {
  if (req.method === 'GET' && pathname === '/api/marketing/state') {
    // 无营销目录 / 未初始化看板：空态引导（项目可正常打开，历史项目不需迁移）
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    return f_sendJson(res, 200, i_readState(dataDir));
  }
  if (req.method === 'GET' && pathname === '/api/marketing/board') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    return f_sendJson(res, 200, i_readBoard(dataDir));
  }
  if (req.method === 'GET' && pathname === '/api/marketing/growth') {
    if (!dataDir) return f_sendJson(res, 200, i_readGrowth(null));
    return f_sendJson(res, 200, i_readGrowth(dataDir));
  }
  if (req.method === 'GET' && pathname === '/api/marketing/growth/inputs') {
    // 任务面板「将使用的项目资料」预览（按入口类型 + 复盘观察期实时采集，空项目 → 仅 README）
    if (!dataDir) return f_sendJson(res, 200, { initialized: false, inputs: [{ ref: 'README.md', revision: null }] });
    const q = u.searchParams;
    const type = q.get('type') || 'positioning';
    try {
      const obs = q.get('from') && q.get('to') ? { from: q.get('from'), to: q.get('to') } : null;
      return f_sendJson(res, 200, { initialized: true, inputs: i_collectGrowthInputs(dataDir, { type, observation: obs }) });
    } catch (e) {
      if (e.fields) return f_sendJson(res, 400, { error: e.message, fields: e.fields });
      throw e;
    }
  }
  if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);

  // REQ-20260910-020：看板写操作统一分流（409 冲突 / 400 字段定位 / 其余 400 AtbError）
  const boardPost = async (fn) => {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      return await fn(body);
    } catch (e) {
      if (e instanceof i_MarketingConflictError) {
        return f_sendJson(res, 409, { error: e.message, conflict: true, currentRevision: e.currentRevision });
      }
      if (e.fields) return f_sendJson(res, 400, { error: e.message, fields: e.fields });
      throw e;
    }
  };
  if (req.method === 'POST' && pathname === '/api/marketing/channel') {
    return boardPost((body) => f_sendJson(res, 201, i_createChannel(dataDir, { data: body.data, by: 'board' })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/channel/save') {
    return boardPost((body) => f_sendJson(res, 200, i_saveChannel(dataDir, {
      id: body.id, revision: body.revision, data: body.data, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/experiment') {
    return boardPost((body) => f_sendJson(res, 201, i_createExperiment(dataDir, { data: body.data, by: 'board' })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/experiment/save') {
    return boardPost((body) => f_sendJson(res, 200, i_saveExperiment(dataDir, {
      id: body.id, revision: body.revision, data: body.data, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/experiment/copy') {
    return boardPost((body) => f_sendJson(res, 201, i_copyExperiment(dataDir, {
      id: body.id, fromActivityId: body.fromActivityId, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/activity') {
    return boardPost((body) => f_sendJson(res, 201, i_createActivity(dataDir, { data: body.data, by: 'board' })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/activity/save') {
    return boardPost((body) => f_sendJson(res, 200, i_saveActivity(dataDir, {
      id: body.id, revision: body.revision, data: body.data, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/activity/status') {
    return boardPost((body) => f_sendJson(res, 200, i_setActivityStatus(dataDir, {
      id: body.id, revision: body.revision, to: body.to, payload: body.payload || {}, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/activity/correct') {
    return boardPost((body) => f_sendJson(res, 200, i_correctActivityStatus(dataDir, {
      id: body.id, revision: body.revision, to: body.to, reason: body.reason, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/activity/req') {
    // 创建成功 201；同 key 幂等重试命中 200（不重复创建 REQ）
    return boardPost(async (body) => {
      const r = await i_linkActivityReq(dataDir, {
        id: body.id, key: body.key, title: body.title, description: body.description, by: 'board',
      });
      return f_sendJson(res, r.created ? 201 : 200, r);
    });
  }

  // REQ-20260910-022 project-growth：任务创建 / 详情 / 候选处理（409 / 400 映射沿用 boardPost）
  if (req.method === 'POST' && pathname === '/api/marketing/growth/run') {
    return boardPost((body) => {
      const r = i_createAgentRun(dataDir, {
        projectRoot: root,
        atbPath: ATB_CLI,
        type: body.type,
        observation: body.from && body.to ? { from: body.from, to: body.to } : null,
        continueOf: body.continueOf || null,
        by: 'board',
      });
      return f_sendJson(res, 201, r);
    });
  }
  const growthRunMatch = pathname.match(/^\/api\/marketing\/growth\/run\/([^/]+)$/);
  if (growthRunMatch && req.method === 'GET') {
    try {
      return f_sendJson(res, 200, i_readAgentRun(dataDir, decodeURIComponent(growthRunMatch[1])));
    } catch (e) {
      if (e instanceof i_AtbError && /不存在/.test(e.message)) return f_sendJson(res, 404, { error: e.message });
      throw e;
    }
  }
  if (req.method === 'POST' && pathname === '/api/marketing/growth/run/edit') {
    return boardPost((body) => f_sendJson(res, 200, i_editAgentRunCandidate(dataDir, {
      id: body.id, candidateId: body.candidateId, data: body.data || {}, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/growth/run/adopt') {
    return boardPost((body) => f_sendJson(res, 200, i_adoptAgentRunCandidate(dataDir, {
      id: body.id, candidateId: body.candidateId, data: body.data || null, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/growth/run/keep') {
    return boardPost((body) => f_sendJson(res, 200, i_keepAgentRunCandidate(dataDir, {
      id: body.id, candidateId: body.candidateId, by: 'board',
    })));
  }

  if (req.method === 'GET' && pathname === '/api/marketing/effect') {
    // 两态读取：未初始化营销 / 未初始化看板 → initialized:false（项目可正常打开）
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    const q = u.searchParams;
    return f_sendJson(res, 200, i_readEffect(dataDir, {
      from: q.get('from') || null,
      to: q.get('to') || null,
      channelId: q.get('channel') || null,
      experimentId: q.get('experiment') || null,
    }));
  }
  if (req.method === 'GET' && pathname === '/api/marketing/import/template') {
    // 模板为纯文本 CSV（前端下载后按 UTF-8 填写）；返回 truthy 表示已应答
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(i_importTemplateCsv());
    return true;
  }

  // REQ-20260910-021：效果页写操作（400 字段定位 / 409 冲突沿用 boardPost）
  if (req.method === 'POST' && pathname === '/api/marketing/metric') {
    return boardPost((body) => f_sendJson(res, 201, i_addMetricDefinition(dataDir, { data: body.data, by: 'board' })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/observation') {
    return boardPost(async (body) => {
      const r = i_recordObservation(dataDir, { data: body.data, by: 'board' });
      return f_sendJson(res, r.created ? 201 : 200, r);
    });
  }
  if (req.method === 'POST' && pathname === '/api/marketing/import/preview') {
    return boardPost((body) => f_sendJson(res, 200, i_previewImportCsv(dataDir, {
      csv: body.csv, mapping: body.mapping || null,
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/import/commit') {
    return boardPost((body) => f_sendJson(res, 200, i_commitImportCsv(dataDir, {
      csv: body.csv, mapping: body.mapping || null, choices: body.choices || {}, by: 'board',
    })));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/review') {
    return boardPost((body) => f_sendJson(res, 201, i_createReview(dataDir, { data: body.data, by: 'board' })));
  }

  if (req.method === 'POST' && pathname === '/api/marketing/init') {
    const profile = i_initProfile(dataDir, { projectRoot: root, by: 'board' });
    return f_sendJson(res, 201, i_readState(dataDir));
  }
  if (req.method === 'POST' && pathname === '/api/marketing/profile') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      return f_sendJson(res, 200, i_saveProfile(dataDir, {
        revision: body.revision,
        positioning: body.positioning,
        evidence: Array.isArray(body.evidence) ? body.evidence : [],
        by: 'board',
      }));
    } catch (e) {
      if (e instanceof i_MarketingConflictError) {
        return f_sendJson(res, 409, { error: e.message, conflict: true, currentRevision: e.currentRevision });
      }
      if (e.fields) return f_sendJson(res, 400, { error: e.message, fields: e.fields });
      throw e;
    }
  }
  if (req.method === 'POST' && pathname === '/api/marketing/pricing') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      const r = i_savePricing(dataDir, { data: body, by: 'board' });
      return f_sendJson(res, 201, r);
    } catch (e) {
      if (e.fields) return f_sendJson(res, 400, { error: e.message, fields: e.fields });
      throw e;
    }
  }
  if (req.method === 'POST' && pathname === '/api/marketing/pricing/current') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    return f_sendJson(res, 200, i_setCurrentPricing(dataDir, { version: body.version, by: 'board' }));
  }
  return null;
}

// REQ-20260910-029 发布模块接口（绑定 ?project=）：
//   GET  /api/release/state            列表 + 环境摘要（未初始化看板 → initialized:false）
//   GET  /api/release/targets          新建面板数据源（git remotes/分支、Apple 工程与 ASC 配置情况，脱敏）
//   POST /api/release/run              创建草稿（target + config；非可执行类型 400）
//   POST /api/release/run/save         更新草稿配置（仅 draft 可改）
//   POST /api/release/run/precheck     只跑只读阶段（Git 1–5 含 dry-run / Apple 1–3），不 push 不上传
//   POST /api/release/run/start        校验互斥与计划新鲜度后启动执行（异步推进，逐阶段持久化）
//   POST /api/release/run/retry        重试失败 / 中断阶段（只重跑未完成操作；Apple 先查询已有上传/版本）
//   POST /api/release/run/cancel       取消后续阶段（已发送到远端的操作不宣称撤回，取消后仍核对结果）
//   POST /api/release/run/refresh      重新查询外部真实状态（Git verify / Apple track），只读不重复执行
//   GET  /api/release/run/:id          运行详情（含阶段、日志、产物、操作历史；未知 404）
//   POST /api/release/sku              持久化 Bundle ID → SKU 映射

// 本进程内正在执行的发布运行（服务重启后无执行器 → running 阶段标记 interrupted 可重试）
const releaseActive = new Map();
const appleAdapter = createRealAppleAdapter();

function f_releaseRecover(dataDir) {
  try {
    i_recoverInterrupted(dataDir, { skipIds: [...releaseActive.keys()] });
  } catch (error) { console.error(`发布中断恢复跳过（数据目录异常，不阻塞读取）：${error && error.message ? error.message : error}`); }
}

function f_kickReleaseRun(dataDir, root, run, opts = {}) {
  releaseActive.set(run.id, { target: run.target, at: Date.now() });
  const exec = realGitExec();
  const cfg = i_readModuleConfig(dataDir);
  const p = run.target === 'git'
    ? i_runGitPipeline({ dataDir, projectRoot: root, runId: run.id, exec, cfg, ...opts })
    : i_runApplePipeline({ dataDir, projectRoot: root, runId: run.id, adapter: appleAdapter, exec, ...opts });
  p.catch(() => { /* 驱动内部已按阶段落盘；此处兜底防止未处理拒绝 */ })
    .finally(() => releaseActive.delete(run.id));
  return p;
}

function f_gitEnvSummary(root) {
  const r = (args) => {
    const x = liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 15000 });
    return x.status === 0 ? x.stdout.trim() : null;
  };
  const repo = r(['rev-parse', '--is-inside-work-tree']) === 'true';
  return {
    repo,
    remotes: repo ? (r(['remote']) || '').split('\n').filter(Boolean) : [],
    currentBranch: repo ? (r(['symbolic-ref', '--short', 'HEAD']) || null) : null,
  };
}

async function f_handleReleaseApi(req, res, u, pathname, root, dataDir) {
  const notFound = () => f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  if (req.method === 'GET' && pathname === '/api/release/state') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    f_releaseRecover(dataDir);
    const cfg = i_readModuleConfig(dataDir);
    const appleRepo = cfg.appleRepoPaths?.appInfoRepo || '/Users/adichou/Documents/src/app-info-repo';
    const i_ascConfigured = fs.existsSync(path.join(os.homedir(), '.appstoreconnect', 'config.json'));
    return f_sendJson(res, 200, {
      initialized: true,
      runs: releaseStore__listRuns(dataDir),
      env: {
        git: f_gitEnvSummary(root),
        apple: {
          ascConfigured: i_ascConfigured,
          appRepoExists: fs.existsSync(appleRepo),
          xcode: fs.existsSync('/usr/bin/xcodebuild'),
        },
      },
    });
  }
  if (req.method === 'GET' && pathname === '/api/release/targets') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false, git: { repo: false, remotes: [], branches: [] } });
    const gitEnv = f_gitEnvSummary(root);
    let branches = [];
    if (gitEnv.repo) {
      const x = liteChildProcess.spawnSync('git', ['branch', '--format=%(refname:short)'], { cwd: root, encoding: 'utf8', timeout: 15000 });
      if (x.status === 0) branches = x.stdout.trim().split('\n').filter(Boolean);
    }
    let appleProjects = [];
    try {
      appleProjects = fs.readdirSync(root, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
        .flatMap((d) => fs.readdirSync(path.join(root, d.name), { withFileTypes: true })
          .filter((f) => f.name.endsWith('.xcodeproj') || f.name.endsWith('.xcworkspace'))
          .map((f) => path.join(d.name, f.name)))
        .concat(fs.readdirSync(root, { withFileTypes: true })
          .filter((f) => f.name.endsWith('.xcodeproj') || f.name.endsWith('.xcworkspace'))
          .map((f) => f.name));
    } catch { appleProjects = []; } // 项目根不可读：按空清单降级，Apple 工程列表为空但接口照常返回
    return f_sendJson(res, 200, {
      initialized: true,
      git: { ...gitEnv, branches },
      apple: { projects: [...new Set(appleProjects)].slice(0, 50) },
    });
  }
  if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);

  const runPost = async (fn) => {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      return await fn(body);
    } catch (e) {
      if (e instanceof i_ReleaseConflictError) {
        return f_sendJson(res, 409, { error: e.message, conflict: true, activeRunId: e.activeRunId });
      }
      if (e instanceof i_AtbError && /找不到发布运行/.test(e.message)) {
        return f_sendJson(res, 404, { error: e.message });
      }
      if (e.fields) return f_sendJson(res, 400, { error: e.message, fields: e.fields });
      throw e;
    }
  };

  if (req.method === 'POST' && pathname === '/api/release/run') {
    return runPost((body) => {
      const run = i_createRun(dataDir, { target: body.target, config: body.config || {}, by: 'board' });
      return f_sendJson(res, 201, { run });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/run/save') {
    return runPost((body) => {
      const run = i_readRun(dataDir, body.id);
      if (run.status !== 'draft') throw new i_AtbError('仅草稿状态可修改配置（执行中配置不可变；失败后请新建运行）');
      i_validateRunConfig(run.target, body.config || {});
      return f_sendJson(res, 200, { run: i_mutateRun(dataDir, body.id, (r) => {
        r.config = body.config;
      }, { by: 'board', action: 'save-config' }) });
    });
  }
  const releaseRunMatch = pathname.match(/^\/api\/release\/run\/(REL-\d{8}-\d{3})$/);
  if (releaseRunMatch && req.method === 'GET') {
    return runPost(async () => {
      f_releaseRecover(dataDir);
      const run = i_readRun(dataDir, releaseRunMatch[1]);
      return f_sendJson(res, 200, { run, logs: i_readRunLogs(dataDir, run.id) });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/run/precheck') {
    return runPost((body) => {
      const run = i_readRun(dataDir, body.id);
      if (!['draft', 'failed'].includes(run.status)) {
        throw new i_AtbError(`当前状态（${i_RUN_STATUS_LABEL[run.status] || run.status}）不可预检`);
      }
      i_assertTargetFree(dataDir, run.target, { exceptId: run.id });
      if (run.status === 'failed') {
        i_mutateRun(dataDir, run.id, (r) => i_resetForRetry(r), { by: 'board', action: 'retry' });
      }
      // 预检只跑只读阶段：Git 1–5 含 dry-run / Apple 1–3 / Electron freeze + 本地预检（不安装不构建）
      f_kickReleaseRun(dataDir, root, run, run.target === 'git' ? { through: 'plan' } : { through: 'materials' });
      return f_sendJson(res, 200, { run: i_readRun(dataDir, run.id) });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/run/start') {
    return runPost((body) => {
      const run = i_readRun(dataDir, body.id);
      if (!['draft', 'failed'].includes(run.status)) {
        throw new i_AtbError(`当前状态（${i_RUN_STATUS_LABEL[run.status] || run.status}）不可启动`);
      }
      i_assertTargetFree(dataDir, run.target, { exceptId: run.id });
      if (run.status === 'failed') {
        i_mutateRun(dataDir, run.id, (r) => i_resetForRetry(r), { by: 'board', action: 'retry' });
      }
      f_kickReleaseRun(dataDir, root, run);
      return f_sendJson(res, 200, { run: i_readRun(dataDir, run.id) });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/run/retry') {
    return runPost((body) => {
      const run = i_readRun(dataDir, body.id);
      if (run.status !== 'failed') {
        throw new i_AtbError(`仅失败运行可重试（当前 ${i_RUN_STATUS_LABEL[run.status] || run.status}）`);
      }
      const failedStage = run.stages.find((s) => s.status === 'failed');
      if (failedStage && failedStage.error && failedStage.error.kind === 'rejected') {
        throw new i_AtbError('审核被拒不可原地重试：请启动修订版本（新运行将关联原运行）');
      }
      i_assertTargetFree(dataDir, run.target, { exceptId: run.id });
      i_mutateRun(dataDir, run.id, (r) => i_resetForRetry(r), { by: 'board', action: 'retry' });
      f_kickReleaseRun(dataDir, root, run);
      return f_sendJson(res, 200, { run: i_readRun(dataDir, run.id) });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/run/cancel') {
    return runPost((body) => {
      const run = i_readRun(dataDir, body.id);
      if (['succeeded', 'canceled'].includes(run.status)) {
        return f_sendJson(res, 200, { run }); // 幂等：已取消/已成功不再变化
      }
      // 已发送到远端的操作不宣称撤回：取消只停止后续阶段，取消后仍可「刷新状态」核对外部结果
      const canceled = i_mutateRun(dataDir, run.id, (r) => i_cancelRemaining(r, body.reason || ''), { by: 'board', action: 'cancel' });
      return f_sendJson(res, 200, { run: canceled });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/run/refresh') {
    return runPost(async (body) => {
      const run = i_readRun(dataDir, body.id);
      if (run.target === 'apple') {
        return f_sendJson(res, 200, { run: await i_runApplePipeline({ dataDir, projectRoot: root, runId: run.id, adapter: appleAdapter, refreshTrack: true }) });
      }
      // Git 刷新：前置阶段已完成时只重跑 verify（Git 读远端实际 ref），只读不重复执行
      const verifyIdx = run.stages.findIndex((s) => s.key === 'verify');
      const beforeOk = verifyIdx > 0 && run.stages.slice(0, verifyIdx).every((s) => s.status === 'done' || s.status === 'skipped');
      if (!beforeOk) return f_sendJson(res, 200, { run });
      return f_sendJson(res, 200, { run: await i_runGitPipeline({ dataDir, projectRoot: root, runId: run.id, exec: realGitExec(), through: 'verify', from: 'verify' }) });
    });
  }
  if (req.method === 'POST' && pathname === '/api/release/sku') {
    return runPost((body) => f_sendJson(res, 200, i_saveSkuMapping(dataDir, {
      bundleId: body.bundleId, sku: body.sku, isDefault: body.isDefault === true,
    })));
  }
  return notFound();
}


// REQ-20260915-002 产品发布模块接口（从已合并版本计划发起跨仓库产品发布；绑定 ?project=）：
//   GET  /api/product-release/state          配置 + 运行列表 + 环境（isRepo/remotes/双分支/官网配置）
//   POST /api/product-release/config         保存官网仓库根目录（一次配置；变更使旧预检失效）
//   POST /api/product-release/from-build     { bldId, version } 从 merged BLD 创建并冻结（未合并 400）
//   POST /api/product-release/run/:id/precheck    只读预检并落指纹（不推送/不部署/不构建）
//   POST /api/product-release/run/:id/refreeze    main 前进后按当前 main 重新冻结（旧预检失效）
//   GET  /api/product-release/run/:id/plan        发布计划预览（冻结输入 + 步骤 + 目标 + 材料）
//   POST /api/product-release/run/:id/start       预检新鲜才启动（异步推进，逐阶段持久化）
//   POST /api/product-release/run/:id/retry       重试失败阶段（只补未完成操作）
//   POST /api/product-release/run/:id/cancel      取消后续阶段（已上线目标保留）
//   GET  /api/product-release/run/:id             运行详情（含阶段、目标卡、日志、证据、历史）
const productActive = new Map(); // 本进程内正在执行的产品发布运行（重启恢复时跳过）

function f_kickProductRun(dataDir, root, runId) {
  productActive.set(runId, { at: Date.now() });
  const exec = realGitExec();
  i_runProductPipeline({ dataDir, projectRoot: root, runId, exec })
    .catch(() => { /* 驱动内部已按阶段落盘；此处兜底防未处理拒绝 */ })
    .finally(() => productActive.delete(runId));
}

async function f_handleProductReleaseApi(req, res, u, pathname, root, dataDir) {
  const notFound = () => f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  const runPost = async (fn) => {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      return await fn(body);
    } catch (e) {
      if (e instanceof i_ProductReleaseConflictError) {
        return f_sendJson(res, 409, { error: e.message, conflict: true, activeRunId: e.activeRunId });
      }
      if (e instanceof i_AtbError && /找不到产品发布运行/.test(e.message)) {
        return f_sendJson(res, 404, { error: e.message });
      }
      throw e; // AtbError → 外层统一 400；其余 → 500
    }
  };
  const requireBoard = () => {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    return dataDir;
  };
  const i_realExec = realGitExec();

  if (req.method === 'GET' && pathname === '/api/product-release/state') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    try { i_recoverInterruptedProductRuns(dataDir, { skipIds: [...productActive.keys()] }); } catch (error) { console.error(`产品发布中断恢复跳过（数据目录异常，不阻塞读取）：${error && error.message ? error.message : error}`); }
    const cfg = i_readModuleConfig(dataDir);
    const env = f_gitEnvSummary(root);
    let branches = [];
    if (env.repo) {
      const x = liteChildProcess.spawnSync('git', ['branch', '--format=%(refname:short)'], { cwd: root, encoding: 'utf8', timeout: 15000 });
      if (x.status === 0) branches = x.stdout.trim().split('\n').filter(Boolean);
    }
    let homepageConfigured = false;
    if (cfg.homepageRepoRoot && fs.existsSync(path.join(cfg.homepageRepoRoot, '.git'))) homepageConfigured = true;
    return f_sendJson(res, 200, {
      initialized: true,
      runs: i_listProductRuns(dataDir).map(i_summarizeProductRun),
      config: { homepageRepoRoot: cfg.homepageRepoRoot || '' },
      env: {
        repo: env.repo, remotes: env.remotes || [], currentBranch: env.currentBranch,
        branches, homepageConfigured,
      },
    });
  }
  if (req.method === 'POST' && pathname === '/api/product-release/config') {
    return runPost((body) => {
      const board = requireBoard();
      // 官网仓库根目录校验：目录存在 / 是 git 仓库 / 目标分支（默认 main）有效
      const repoRoot = String(body.homepageRepoRoot || '').trim();
      const br = liteChildProcess.spawnSync('git', ['rev-parse', '--verify', '--quiet', 'refs/heads/main'], { cwd: repoRoot, encoding: 'utf8', timeout: 15000 });
      if (repoRoot && br.status !== 0) {
        throw new i_AtbError(`官网仓库缺少 main 分支（目标分支默认 main）：${repoRoot}`);
      }
      return f_sendJson(res, 200, i_saveHomepageRepoRoot(board, repoRoot));
    });
  }
  if (req.method === 'POST' && pathname === '/api/product-release/from-build') {
    return runPost(async (body) => {
      const board = requireBoard();
      const bld = i_readVersion(board, String(body.bldId || ''));
      // 冻结事实收集（真实 git 只读；不冒充、不用时间戳代替冻结证据）
      // REQ-20260916-005：主分支按解析结果取 main 或 master（本地仅 master 的历史仓库
      // 冻结 master 分支头；两者皆无仍按 main 明确阻塞）。
      const remoteInfo = await i_resolveSourceRemote(root, i_realExec);
      const mainBranch = (await i_resolveMainBranchName(root, i_realExec)) || 'main';
      const mainSha = await i_branchHead(root, i_realExec, mainBranch);
      const devSha = await i_branchHead(root, i_realExec, 'dev');
      if (!mainSha) throw new i_AtbError(`${mainBranch} 分支缺失：无法冻结（发布必须冻结 ${mainBranch} 分支头）`);
      if (!devSha) throw new i_AtbError('dev 分支缺失：主分支/dev 双分支推送前置，无法冻结');
      const items = bld.items.map((x) => ({ itemId: x.itemId, commits: i_commitsOf(x) }));
      const replays = bld.merge?.replays || []; // REQ-20260920-003：隔离合并重放证据
      const contain = await i_verifyItemsOnMain(root, i_realExec, items, mainSha, replays);
      if (!contain.ok) throw new i_AtbError(`计划条目不在 ${mainBranch} 历史内（含重放证据核对）：${contain.missing.join('、')}（请确认版本已完整合并）`);
      const extraCommits = await i_collectExtraCommits(root, i_realExec, { mainSha, itemCommits: items.flatMap((x) => x.commits), replayCommits: replays.map((r) => r.replayed), bldId: bld.id });
      const cfg = i_readModuleConfig(board);
      let homepage = { repoRoot: cfg.homepageRepoRoot || '', branch: 'main', contentDir: '' };
      if (cfg.homepageRepoRoot) {
        try {
          homepage.contentDir = i_safeContentDir(cfg.homepageRepoRoot, path.basename(root));
        } catch { homepage.contentDir = ''; } // 项目名不安全：contentDir 置空，由发布预检阶段给诊断，创建本身不阻塞
      }
      const run = i_createProductRun(board, {
        productId: path.basename(root),
        bld,
        freeze: { mainBranch, mainSha, devSha, remote: remoteInfo.remote, remoteUrl: remoteInfo.sanitizedUrl, extraCommits, homepage, replays },
        version: body.version,
        versionName: body.versionName || bld.name,
        by: 'board',
      });
      return f_sendJson(res, 201, { run });
    });
  }

  const runMatch = pathname.match(/^\/api\/product-release\/run\/(PREL-\d{8}-\d{3})(?:\/([a-z]+))?$/);
  if (runMatch) {
    const runId = runMatch[1];
    const action = runMatch[2] || null;
    if (req.method === 'GET' && !action) {
      return runPost(async () => {
        const board = requireBoard();
        try { i_recoverInterruptedProductRuns(board, { skipIds: [...productActive.keys()] }); } catch (error) { console.error(`产品发布中断恢复跳过（数据目录异常，不阻塞详情读取）：${error && error.message ? error.message : error}`); }
        const run = i_readProductRun(board, runId);
        return f_sendJson(res, 200, { run, logs: i_readProductRunLogs(board, run.id) });
      });
    }
    if (req.method === 'GET' && action === 'plan') {
      return runPost(async () => {
        const board = requireBoard();
        const run = i_readProductRun(board, runId);
        // 计划预览：冻结输入 + 将执行步骤 + 将更新的仓库/分支 + 目标与材料状态（只读装配）
        // REQ-20260916-005：步骤文案中的主分支名按冻结记录取用（回退 master 场景如实显示）。
        const mb = run.frozen.mainBranch || 'main';
        const steps = [
          `源码工作目录切换到 ${mb}（核对 HEAD = ${String(run.frozen.mainSha).slice(0, 8)}）`,
          `一次原子推送 ${mb}（${String(run.frozen.mainSha).slice(0, 8)}）与 dev（${String(run.frozen.devSha).slice(0, 8)}）到源码远端 ${run.frozen.remote}，推送后核验两分支远端 SHA`,
          `Web App：从冻结 ${mb} 源码自动构建并本机部署回验（版本 ${run.frozen.version}）`,
          `官网与文档：中英文材料核验 + 本机部署回验（内容目录 ${run.frozen.homepage?.contentDir || '（未配置）'}）`,
        ];
        return f_sendJson(res, 200, {
          plan: {
            frozen: run.frozen,
            steps,
            targets: run.targets,
            extraCommits: run.frozen.extraCommits || [],
            precheck: run.precheck,
            warning: (run.frozen.extraCommits || []).length
              ? `${mb} 相比计划条目另有 ${(run.frozen.extraCommits).length} 个额外提交（含基线与计划外提交），发布范围以冻结 ${mb} 为准，不隐去额外变更`
              : null,
          },
        });
      });
    }
    if (req.method === 'POST' && action === 'precheck') {
      return runPost(async () => {
        const board = requireBoard();
        const run = i_readProductRun(board, runId);
        if (!['draft', 'failed'].includes(run.status)) {
          throw new i_AtbError(`当前状态（${i_PREL_STATUS_LABEL[run.status] || run.status}）不可预检`);
        }
        i_assertProductFree(board, { exceptId: run.id });
        return f_sendJson(res, 200, { run: await i_runProductPrecheck({ dataDir: board, projectRoot: root, runId, exec: i_realExec }) });
      });
    }
    if (req.method === 'POST' && action === 'refreeze') {
      return runPost(async () => {
        const board = requireBoard();
        return f_sendJson(res, 200, { run: await i_refreezeProductRun({ dataDir: board, projectRoot: root, runId, exec: i_realExec }) });
      });
    }
    if (req.method === 'POST' && action === 'start') {
      return runPost(async () => {
        const board = requireBoard();
        const run = i_readProductRun(board, runId);
        if (!['draft', 'failed'].includes(run.status)) {
          throw new i_AtbError(`当前状态（${i_PREL_STATUS_LABEL[run.status] || run.status}）不可启动`);
        }
        i_assertProductFree(board, { exceptId: run.id });
        // 预检新鲜度：无预检 / 未通过 / 冻结输入变化（版本号 / main·dev 前进 / 远端 / 官网配置 / 材料）→ 400
        const current = await i_collectCurrentInputs({ dataDir: board, projectRoot: root, run, exec: i_realExec });
        i_assertPrecheckFresh(run, current);
        if (run.status === 'failed') {
          i_mutateProductRun(board, run.id, (r) => prelStore__resetForRetry(r), { by: 'board', action: 'retry' });
        }
        f_kickProductRun(board, root, run.id);
        return f_sendJson(res, 200, { run: i_readProductRun(board, run.id) });
      });
    }
    if (req.method === 'POST' && action === 'retry') {
      return runPost(() => {
        const board = requireBoard();
        const run = i_readProductRun(board, runId);
        if (run.status !== 'failed') {
          throw new i_AtbError(`仅失败运行可重试（当前 ${i_PREL_STATUS_LABEL[run.status] || run.status}）`);
        }
        i_assertProductFree(board, { exceptId: run.id });
        i_mutateProductRun(board, run.id, (r) => prelStore__resetForRetry(r), { by: 'board', action: 'retry' });
        f_kickProductRun(board, root, run.id);
        return f_sendJson(res, 200, { run: i_readProductRun(board, run.id) });
      });
    }
    if (req.method === 'POST' && action === 'cancel') {
      return runPost(() => {
        const board = requireBoard();
        const run = i_readProductRun(board, runId);
        if (['succeeded', 'canceled'].includes(run.status)) {
          return f_sendJson(res, 200, { run }); // 幂等：已取消/已成功不再变化
        }
        const canceled = i_mutateProductRun(board, run.id, (r) => prelStore__cancelRemaining(r), { by: 'board', action: 'cancel' });
        return f_sendJson(res, 200, { run: canceled });
      });
    }
  }
  return notFound();
}


// REQ-20260913-001 构建模块接口（版本管理 + 分支浏览与同步；绑定 ?project=）：
//   GET  /api/build/state             汇总：initialized / isRepo / currentBranch / versions（merging 恢复后读取；
//                                    BUG-20260917-001：每版本附 release 发布汇总，任一 succeeded 发布运行 → published）
//   GET  /api/build/candidates        条目 ↔ commit 候选（core.listItems ∪ itemCommitStatusIndex；
//                                    BUG-20260913-001：仅已完成 done 条目进入候选；
//                                    BUG-20260914-004：已纳入任一版本的条目一并收窄，
//                                    totalDone=占用过滤前 done 总数供前端区分空态；
//                                    REQ-20260927-002：每条附 commitMeta（账本核验 ∪ 主题
//                                    末尾单号严格归属，自动关联集）与 broadCommits（宽口径
//                                    命中），均按 git 历史旧→新排序，供前端整组自动关联）
//   GET  /api/build/branches          分支列表：current / local[] / remote[]（origin/xxx 短名）
//   GET  /api/build/branch-log        指定分支提交记录（BUG-20260914-009 分页：?limit= 默认 50 上限 500、
//                                    ?offset= 偏移默认 0；返回 hash/short/subject/author/date + total 总数；
//                                    REQ-20260914-002：可选 ?q= 关键词 → 搜索模式，subject/author/hash
//                                    大小写不敏感子串匹配，服务端全量过滤后分页，total 为命中总数；
//                                    REQ-20260920-001：每条 commit 附 parents 父提交 hash 数组，供前端
//                                    按真实父子关系绘制历史拓扑图；
//                                    BUG-20260921-008：所有分支（含主分支 main / master 回退）一律
//                                    单支口径——只显示所选分支可达提交（等价 git log <branch>），
//                                    回退 BUG-20260920-002 为主分支引入的 main∪dev 双支并集
//                                    （heads / mergeBase / side 载荷字段随之不再下发；
//                                    BUG-20260921-006 起 dev 侧已是单支口径））
//   POST /api/build/version           创建版本计划（至少一个条目，每条带 40 位 commit；
//                                    BUG-20260913-001：非 done 条目拒绝纳入；
//                                    BUG-20260914-004：已纳入任一版本的条目拒绝纳入，数据层兜底）
//   POST /api/build/version/save      编辑版本名称与描述（merging 锁定）
//   POST /api/build/version/items     条目增删与换选 commit（add / remove / commit；merging/merged 锁增删；
//                                    add 同受 BUG-20260913-001 / BUG-20260914-004 口径约束）
//   （POST /api/build/version/add-dependencies 已随 REQ-20260926-002 下线：不再引导一键纳入
//    全部未选祖先，未知接口统一 404）
//   POST /api/build/version/merge     挑选合并到 main（REQ-20260926-002：无文档门禁、共享提交
//                                    按 hash 去重只执行一次；临时工作树 cherry-pick 重放，不触碰当前工作区）
//   POST /api/build/version/delete    删除版本（REQ-20260913-004 显式确认后调用；draft/failed/merged 可删，
//                                    merging 409 拒绝；整目录移除，前端删除后统一刷新）
//   POST /api/build/sync             与远端同步（BUG-20260914-011：fetch --all --prune 后推送
//                                    除 main 外的本地分支，main 归发布模块不在此推送）
//   POST /api/build/push              推送本地分支（未建立上游时首推 -u 建立跟踪）
async function f_handleBuildApi(req, res, u, pathname, root, dataDir) {
  const notFound = () => f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  // 冲突类（409）：合并重入 / 锁定态操作 / release git 运行互斥
  const runPost = async (fn) => {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    try {
      // 所有版本写接口共用成功发布校验，陈旧页面与已打开表单也不能绕过。
      // REQ-20260929-002：已发布守卫迁至 build-store（确认动作直接写版本计划发布态）。
      if (dataDir && body.id) i_assertUnpublished(dataDir, body.id);
      return await fn(body);
    } catch (e) {
      if (e instanceof i_BuildConflictError || e instanceof i_ReleaseConflictError) {
        return f_sendJson(res, 409, { error: e.message, conflict: true });
      }
      throw e; // AtbError → 外层统一 400；其余 → 500
    }
  };
  const requireBoard = () => {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    return dataDir;
  };

  if (req.method === 'GET' && pathname === '/api/build/state') {
    if (!dataDir) return f_sendJson(res, 200, { initialized: false });
    try { i_recoverMerging(dataDir); } catch (error) { console.error(`合并中断恢复跳过（数据目录异常，不阻塞读取）：${error && error.message ? error.message : error}`); }
    const branches = i_listBranches(root);
    // REQ-20260916-007：version.json 自动入库取消（版本账本属应用数据本地留存），版本管理提交
    // 状态随之下线；BUG-20260918-002：item 类闭环同口径下线，版本列表不再装配管理提交状态。
    // BUG-20260917-001：按 bldId 附各版本发布汇总（→ release.published），供左侧版本卡片显示
    // 「已发布」标识；随列表一次装配返回（无逐版本请求）；发布记录读取异常降级为无标识
    //（release:null），不阻塞构建模块 state。REQ-20260929-002：汇总口径迁至 build-store
    //（版本计划确认态 ∪ 存量 succeeded 运行并集）。
    let releaseMap = new Map();
    try { releaseMap = i_publishedByBld(dataDir); } catch { releaseMap = new Map(); } // 发布记录读取异常：按空映射降级（卡片不显示发布标识），不阻塞构建 state
    return f_sendJson(res, 200, {
      initialized: true,
      isRepo: branches.isRepo,
      currentBranch: branches.current,
      // BUG-20260928-005：随列表附带 released（正式发布 = 发布按钮二次确认后一键发布链路
      // start 落账 version.json release.confirmedAt）——卡片行内键（AI 完善 / 合并入 main）与
      // 详情条目锁的锁定基准以该时点为准；仅推送（pushedAt）不锁定；release 字段仍为产品
      // 发布汇总（不改既有语义）。
      versions: i_listVersions(dataDir).map((v) => ({
        ...v,
        released: i_isReleased(v, dataDir),
        // REQ-20260922-006 发布时间：顶层 releasedAt（推送成功时写入）；存量已推送计划
        // 无该字段时按 release.pushedAt 回退（列表装配处统一计算，前端不再兜底）。注意
        // release 键随后被产品发布汇总覆盖，推送事实只经 releasedAt 透出（pushed 键随
        // BUG-20260928-005 改为 released——正式发布确认口径）。
        releasedAt: v.releasedAt || (v.release && v.release.pushedAt) || null,
        release: releaseMap.get(v.id) || null,
      })),
      statusLabels: i_VERSION_STATUS_LABEL,
    });
  }
  if (req.method === 'GET' && pathname === '/api/build/candidates') {
    const board = requireBoard();
    const idx = i_itemCommitStatusIndex(board, root);
    // REQ-20260927-002：提交三口径索引——账本核验 ∪ 主题末尾单号严格归属为自动关联集
    //（commitMeta），其余宽口径命中单独下发（broadCommits），供前端勾选条目即整组自动
    // 关联与「另有 N 个宽口径命中未关联」折叠展示；均按 git 历史旧→新排序。
    const assoc = i_autoAssociationIndex(board, root);
    // BUG-20260913-001：仅已完成（done）条目可纳入版本；BUG-20260914-004：已纳入任一版本
    // （draft/merging/merged/failed 任一状态）的条目一并收窄，不再进入候选——「新建版本」与
    // 「添加条目」两面板共用本接口，口径保持一致。totalDone 为占用过滤前的 done 条目总数，
    // 供前端区分「无 done 条目」与「done 条目均已被版本占用」两种空态。
    const occupied = i_occupiedItemMap(board);
    const doneItems = i_listItems(board).filter((it) => it.status === 'done');
    const items = doneItems
      .filter((it) => !occupied.has(it.id))
      .map((it) => {
        const rec = idx.get(it.id);
        const a = assoc.get(it.id);
        return {
          itemId: it.id,
          title: it.title || '',
          status: it.status,
          type: it.type,
          commits: rec ? [...rec.commits] : [],
          lastCommittedAt: rec ? rec.lastCommittedAt : null,
          // REQ-20260927-002：自动关联集（hash/subject/source）与宽口径命中（hash/subject）
          commitMeta: a ? a.auto.map((x) => ({ ...x })) : [],
          broadCommits: a ? a.broad.map((x) => ({ ...x })) : [],
        };
      });
    return f_sendJson(res, 200, { items, totalDone: doneItems.length });
  }
  if (req.method === 'GET' && pathname === '/api/build/branches') {
    return f_sendJson(res, 200, i_listBranches(root));
  }
  if (req.method === 'GET' && pathname === '/api/build/branch-log') {
    const branch = u.searchParams.get('branch') || '';
    // BUG-20260914-009：limit/offset 分页参数（缺省/非法由数据层归一：默认 50/0，负数 clamp）
    // REQ-20260914-002：可选 q 关键词 → 搜索模式（subject/author/hash/tags/分支名大小写不敏感
    // 子串匹配，服务端全量匹配后分页；q 空白走默认分页，只读口径不变）
    // REQ-20260921-002：可选 mode 双模式——filter（默认：保留集 = 匹配 ∪ 祖先闭包）/
    // highlight（数据集不变 + 全量命中清单 matchedHashes）；非法值由数据层归一为 filter
    const q = (u.searchParams.get('q') || '').trim();
    if (q) {
      const modeRaw = u.searchParams.get('mode') || '';
      const mode = modeRaw === 'highlight' ? 'highlight' : 'filter';
      return f_sendJson(res, 200, i_branchSearchLog(root, branch, {
        q,
        mode,
        limit: u.searchParams.get('limit'),
        offset: u.searchParams.get('offset'),
      }));
    }
    return f_sendJson(res, 200, i_branchLog(root, branch, {
      limit: u.searchParams.get('limit'),
      offset: u.searchParams.get('offset'),
    }));
  }
  if (req.method === 'POST' && pathname === '/api/build/version') {
    return runPost(async (body) => {
      const board = requireBoard();
      if (!i_isGitRepo(root)) throw new i_AtbError('项目不是 git 仓库：请先初始化 git（可经 atb init），再创建版本计划');
      const boardItems = new Map(i_listItems(board).map((it) => [it.id, it]));
      const titles = new Map(i_listItems(board).map((it) => [it.id, it.title]));
      const items = Array.isArray(body.items) ? body.items : [];
      for (const it of items) {
        const id = String(it?.itemId || '');
        const boardItem = boardItems.get(id);
        if (!boardItem) {
          throw new i_AtbError(`条目 ${id || '（空）'} 不在本看板中，无法纳入版本`);
        }
        // BUG-20260913-001：与候选口径一致，未完成（非 done）条目拒绝纳入版本（数据口径兜底）
        if (boardItem.status !== 'done') {
          throw new i_AtbError(`条目 ${id} 尚未完成（当前状态：${boardItem.status}）：仅已完成（done）的需求单 / Bug 单可纳入版本计划`);
        }
      }
      const version = i_createVersion(board, {
        name: body.name,
        items: items.map((it) => ({ ...it, title: titles.get(String(it?.itemId || '')) || '' })),
        // REQ-20260916-005：版本计划合并目标按主分支解析结果记录（仅 master 历史仓库
        // 为 'master'；两者皆无时缺省 main，实际合并前置校验会按补建口径处理）。
        targetBranch: i_resolveMainBranch(root) || i_TARGET_BRANCH,
        // REQ-20260922-006：版本号（x.y.z）可选传入；空 / 缺省由数据层自动分配，
        // 非法格式与重复由数据层校验报错（AtbError → 400）。
        version: body.version,
        by: 'board',
      });
      return f_sendJson(res, 201, { version });
    });
  }
  if (req.method === 'POST' && pathname === '/api/build/version/save') {
    return runPost((body) => {
      const board = requireBoard();
      return f_sendJson(res, 200, { version: i_saveInfo(board, body.id, { name: body.name, description: body.description }) });
    });
  }
  if (req.method === 'POST' && pathname === '/api/build/version/items') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (body.action === 'add') {
        const itemsAll = i_listItems(board);
        const byId = new Map(itemsAll.map((it) => [it.id, it]));
        const titles = new Map(itemsAll.map((it) => [it.id, it.title]));
        const items = (Array.isArray(body.items) ? body.items : []).map((it) => ({ ...it, title: titles.get(String(it?.itemId || '')) || v.items.find((x) => x.itemId === it?.itemId)?.title || '' }));
        // BUG-20260913-001：「添加条目」与新建版本同口径——未完成（非 done）条目拒绝加入
        for (const it of items) {
          const boardItem = byId.get(String(it?.itemId || ''));
          if (boardItem && boardItem.status !== 'done') {
            throw new i_AtbError(`条目 ${it?.itemId} 尚未完成（当前状态：${boardItem.status}）：仅已完成（done）的需求单 / Bug 单可纳入版本计划`);
          }
        }
        return f_sendJson(res, 200, { version: i_addItems(board, body.id, items) });
      }
      if (body.action === 'remove') {
        return f_sendJson(res, 200, { version: i_removeItems(board, body.id, body.itemIds) });
      }
      if (body.action === 'commit') {
        return f_sendJson(res, 200, { version: i_setItemCommit(board, body.id, body.itemId, body.commit) });
      }
      throw new i_AtbError('action 必须是 add / remove / commit');
    });
  }
  // REQ-20260926-002：「一键加入所有依赖提交」随流程简化下线——不将未选祖先自动认定为
  // 必须加入的功能依赖，移除该引导；端点不再注册（请求落入未知接口统一 404），前端
  // 一键加入入口一并移除（见 web/build.js）。
  if (req.method === 'POST' && pathname === '/api/build/version/merge') {
    return runPost((body) => {
      const board = requireBoard();
      const v = i_readVersion(board, body.id);
      if (v.status === 'merging') {
        throw new i_BuildConflictError('版本正在合并中，请勿重复触发');
      }
      // BUG-20260928-005：锁定基准 = 发布确认（正式发布）——merged（含已推送未确认）允许
      // 为补入条目重开合并（增量：已并入提交幂等记成功）；发布确认后拒绝。
      // BUG-20260928-015：isReleased 传数据目录兜底——确认对应发布运行 failed / canceled
      // 时不构成正式发布（不按「已正式发布」拦截）。
      if (i_isReleased(v, board)) {
        throw new i_BuildConflictError('版本已正式发布，不可再合并（如需调整请新建版本）');
      }
      // REQ-20260920-003 发布前置：工作目录必须在 dev（main / 其他分支 / detached 一律阻止，
      // 提示自行切回 dev；不自动切分支，也不经隔离执行绕过）
      i_assertOnDev(root);
      // REQ-20260926-002 流程重排：挑选合并不再要求先完成发布文档（先合入功能，再依据实际
      // 合入内容编写文档）；条目与提交是多对多关系，共享提交不再判混合阻断（按 hash 去重
      // 只执行一次），原 assertMergeDocsGate 与 analysis.blocked 前置随流程移除。
      // 与发布模块互斥（design.md 落定）：release 有活动 git 目标运行时拒绝合并（读侧校验，不改发布状态）
      i_assertTargetFree(board, 'git', {});
      // 影响分析：未选祖先提示与共享提交说明（不再阻断；notes 随响应透出供前端展示）
      // REQ-20260927-004：传入版本语言集与自定义文档清单，发布文档提交分类按版本口径判定
      const analysis = i_analyzePublishIsolation(root, v.items, { langs: v.langs, customDocs: v.customDocs });
      // 前置校验（只读，不改版本状态：主分支缺失 / 提交缺失在此明确报 400）
      i_precheckMerge(root, v.items);
      i_beginMerge(board, v.id, { baseBranch: i_listBranches(root).current });
      let version;
      try {
        // REQ-20260920-003 隔离合并：cherry-pick 重放只发布所选提交自身变更，不夹带未选祖先；
        // 冲突即中止并说明原因；重试只补未合并条目（幂等续传）。
        // BUG-20260921-015：一条目多提交逐提交展开并按 Git 依赖顺序重放；既有 replays 证据
        // 一并传入（已重放提交幂等记成功，不重复 cherry-pick）。
        const pending = v.items.filter((x) => !x.mergedAt);
        const r = i_mergeIsolatedIntoMain(root, {
          versionId: v.id,
          versionName: v.name,
          items: pending,
          replays: v.merge?.replays || [],
        });
        // REQ-20260915-002：全量合并成功时记录最终主分支头（作为发布冻结证据；
        // 旧计划无 merge.mainSha 时按「候选 + 额外提交」口径展示）。
        // REQ-20260916-005：主分支头按解析结果读取（仅 master 历史仓库为 master 头）。
        // BUG-20260921-015：逐提交结果按条目聚合判定（任一提交失败即条目未全并）。
        const itemOk = new Map();
        for (const x of r.results || []) {
          itemOk.set(x.itemId, itemOk.get(x.itemId) !== false && x.ok === true);
        }
        const allMerged = v.items.every((it) => it.mergedAt || itemOk.get(it.itemId) === true);
        let mainSha = null;
        if (allMerged) {
          const sha = liteChildProcess.spawnSync('git', ['rev-parse', `refs/heads/${i_resolveMainBranch(root) || 'main'}`], { cwd: root, encoding: 'utf8', timeout: 15000 });
          if (sha.status === 0) mainSha = sha.stdout.trim();
        }
        version = i_finishMerge(board, v.id, { results: r.results, mainSha });
        version.mergeWarnings = r.warnings || [];
        if ((r.replays || []).length) version = i_saveMergeReplays(board, v.id, r.replays);
      } catch (e) {
        // 合并执行中异常（如工作树创建失败）：未覆盖的条目按失败落盘，版本置 failed 可重试
        const done = new Set(v.items.filter((x) => x.mergedAt).map((x) => x.itemId));
        version = i_finishMerge(board, v.id, {
          results: v.items.filter((x) => !done.has(x.itemId)).map((x) => ({ itemId: x.itemId, ok: false, error: String(e.message || e).slice(0, 300) })),
        });
        version.mergeWarnings = [String(e.message || e).slice(0, 300)];
      }
      // REQ-20260916-007：版本计划账本（version.json）属应用数据，本地留存——合并成功后的
      // 自动入库整体取消（「同内容双分支提交」机制废弃），仅返回版本状态。
      return f_sendJson(res, 200, { version, analysis: { notes: analysis.notes, perItem: analysis.perItem } });
    });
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

  // BUG-20260914-011：同步 = 先 fetch 再 push（旧 /api/build/fetch 仅拉取、语义名不副实，随本单移除）
  if (req.method === 'POST' && pathname === '/api/build/sync') {
    return runPost(() => f_sendJson(res, 200, i_syncRemote(root)));
  }
  if (req.method === 'POST' && pathname === '/api/build/push') {
    return runPost((body) => f_sendJson(res, 200, i_pushBranch(root, { remote: body.remote, branch: body.branch })));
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
    let mergeAnalysis = null;
    let analysisError = null;
    // REQ-20260927-004：传入版本语言集与自定义文档清单，发布文档提交分类按版本口径判定
    try { mergeAnalysis = i_analyzePublishIsolation(root, v.items, { langs: v.langs, customDocs: v.customDocs }); } catch (e) { analysisError = String(e.message || e); }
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
    if (!i_isPublishDocFile(file, i_docLangsOf(v), i_customDocsOf(v))) return f_sendJson(res, 400, { error: `非发布文档文件：${file}` });
    const docsEval = i_evaluateDocsState(v, docReadFile);
    return f_sendJson(res, 200, {
      file,
      content: docReadFile(file),
      links: i_readmeDocLinks(file),
      docs: docsEval,
      docsFlow: docsFlowOf(board, v),
    });
  }

  // GET /api/build/doc-licenses：REQ-20260922-005 主流开源协议目录（元数据 + SPDX 标准文本）。
  // 静态内置数据，不依赖看板 / 版本状态与网络（弹框「选择开源协议」打开时拉取一次）；
  // 写入不设新接口——前端确认后走既有 /api/build/docs/save 白名单通道（file=LICENSE.md）。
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
      // REQ-20260922-003：自定义文档并入总结账本与提示词清单（与标准 4 类并列逐文件回执）
      const run = i_createSummaryRun(board, { verId: v.id, owner: 'summary', langs: i_docLangsOf(v), customDocs: i_customDocsOf(v) });
      const prompt = i_buildDocSummaryPrompt({
        projectRoot: root,
        planId: v.id,
        items: v.items,
        runId: run.runId,
        langs: i_docLangsOf(v),
        customDocs: i_customDocsOf(v),
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
        version: v.version || null,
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
      // BUG-20260922-002：自定义文档其余语言份进入 AI 翻译（账本 + 提示词与标准 4 类同口径）
      const customDocs = i_customDocsOf(v);
      const run = i_createTranslateRun(board, { verId: v.id, owner: 'translate', langs, customDocs });
      const prompt = i_buildDocTranslatePrompt({
        projectRoot: root,
        planId: v.id,
        runId: run.runId,
        langs,
        customDocs,
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
        version: v.version || null,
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
      if (!i_isPublishDocFile(file, i_docLangsOf(v), i_customDocsOf(v))) throw new i_AtbError(`非发布文档文件：${file || '（空）'}（仅语言集内文档可审核）`);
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
      if (!i_isPublishDocFile(file, i_docLangsOf(v), i_customDocsOf(v))) throw new i_AtbError(`非发布文档文件：${file || '（空）'}（仅语言集内文档可编辑）`);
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
  // REQ-20260921-008 前置：① 语言集内全部文件「已审核」（BUG-20260926-002 起不再叠加
  // 整体审查完结条件；BUG-20260926-004 起「已审核」含审核基于当前范围的时点校验——本端点
  // 以提交时点复算结果为准，审核过程中范围再变则拦截并如实提示重新核对）；② 当前分支必须
  // 是 dev（assertOnDev，不在 dev 阻止并提示自行切换——沿用发布模块「不自动切分支」口径）。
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
      // REQ-20260921-010：提交范围按语言集展开（4 类 × N），pathspec 限定不夹带业务源码；
      // REQ-20260922-003：自定义文档随清单进入 pathspec 与范围指纹。
      const langs = i_docLangsOf(v);
      const customDocs = i_customDocsOf(v);
      const docFiles = i_publishDocFiles(langs, customDocs).map((f) => f.file);
      const r = i_commitPublishDocs(root, { message: `docs: 发布文档 ${v.id}`, files: docFiles });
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
          const scopeFp = i_publishScopeFingerprint(version.items, docReadFile, langs, customDocs);
          version = i_recordDocsCommit(board, body.id, { commitHash: version.docs.commitHash, files: hashes, scopeFp });
        }
        return f_sendJson(res, 200, { ok: true, noop: true, files: r.files, version });
      }
      const scopeFp = i_publishScopeFingerprint(v.items, docReadFile, langs, customDocs);
      const version = i_recordDocsCommit(board, body.id, { commitHash: r.commitHash, files: r.hashes, scopeFp });
      return f_sendJson(res, 200, { ok: true, commitHash: r.commitHash, files: r.files, version });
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
      // 与发布模块互斥（同合并入 main 口径）：release 有活动 git 目标运行时拒绝文档合并
      i_assertTargetFree(board, 'git', {});
      const skillsCommit = i_applyAcceptedSkills(root, board, v);
      const r = i_mergeDocsCommitIntoMain(root, {
        versionId: v.id,
        commitHash: v.docs.commitHash,
        replays: (v.docsMerge && v.docsMerge.replays) || [],
        // 文档白名单（语言集 + 自定义文档展开）：兜底重放按其从文档提交树中检出内容，
        // 防止把 dev 上的业务文件带进 main
        docFiles: i_publishDocFiles(i_docLangsOf(v), i_customDocsOf(v)).map((f) => f.file),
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

  // REQ-20261201-007 应用已接受的技能文档建议（文档合并时执行）：先逐条校验每条已接受建议的
  // 原文片段在当前磁盘文件里恰好出现一次——任何一条对不上就整批停下，把这些建议标为「过期」
  // 并提示重新核对，不写任何文件、不产生提交；全部通过才在 dev 上写盘并单独提交一笔
  //「docs: 技能文档 <计划号>」（被拒绝 / 未决断的建议不应用，不在建议范围内的文件不动）。
  // 同一轮核对已应用过（v.docsSkills.runId 相同）则不重复应用，只把既有提交交给合并重放。
  // 返回 { commitHash, files } 或 null（没有需要应用的改动）。前置：当前分支必须是 dev。
  function i_applyAcceptedSkills(root, board, v) {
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
      throw new i_AtbError(`原文已变化：${files} 的技能文档在核对后被改过（原文片段找不到或出现不止一次），已暂停合并、未改写任何文件；请重新核对 AI 技能核对后再合并`);
    }
    const committed = i_commitSkillDocs(root, { message: `docs: 技能文档 ${v.id}`, changes });
    if (committed.noop) return null;
    i_recordDocsSkillsCommit(board, v.id, { commitHash: committed.commitHash, runId: run.runId, files: committed.files });
    return { commitHash: committed.commitHash, files: committed.files };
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
      const run = i_createCheckRun(board, { verId: v.id, owner: 'docscheck', langs, customDocs });
      const prompt = i_buildDocProofreadPrompt({
        projectRoot: root,
        planId: v.id,
        runId: run.runId,
        langs,
        customDocs,
        atbPath: `node ${JSON.stringify(ATB_CLI)}`,
        version: v.version || null,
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
        // （直连 node --test <文件…>，不再执行 npm test 全量；无涉及用例时执行器自行 skipped）
        testFiles,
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
  if (req.method === 'POST' && pathname === '/api/cron-tasks') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // timezone 可选（IANA 名称）：变异测试的昨日窗口按任务时区取日界（REQ-20261127-001）
    const task = i_createCronTask(dataDir, { name: body.name, cron: body.cron, enabled: body.enabled, timezone: body.timezone });
    return f_sendJson(res, 201, { ok: true, task });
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
    return f_sendJson(res, 200, {
      ok: true,
      port: PORT,
      version: '0.1.1',
      // BUG-20260907-017：暴露进程 pid 与启动时间——服务为常驻进程、路由集启动时固化，
      // 静态前端却实时读盘；代码更新后旧进程缺新接口（如 /api/refine/*）而前端已更新，
      // 出现「未知接口」报错。atb serve 据此识别版本过旧并自动重启。
      pid: SERVER_PID,
      startedAt: SERVER_STARTED_AT,
      projects: f_loadRegistry().projects,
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
    // 本仓库特例：batch-execution.md 迁 skills/agent-team-board/（2026-09-17 人工确认，
    // 机制文档属用户数据）；其他项目该文件归 runtime 共享文档
    const skillsTarget = path.basename(abs) === 'agent-team-board'
      ? path.join(abs, 'skills', 'agent-team-board')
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
    return f_sendJson(res, 200, { ok: true, removed: abs, projects: f_loadRegistry().projects, defaultProject: def });
  }

  // REQ-20260910-010 目录存在性检测（只读）：逐项分类 + 汇总计数。
  // 不写注册表、不播种默认项目、不解析 ?project=（注册表级接口，空态下也可用）。
  if (req.method === 'POST' && pathname === '/api/project/scan') {
    const reg = f_loadRegistry();
    const rows = reg.projects.map((root) => ({ path: root, ...f_classifyProjectRoot(root) }));
    const summary = {
      total: rows.length,
      missing: rows.filter((r) => r.state === 'missing').length,
      error: rows.filter((r) => r.state === 'error').length,
    };
    return f_sendJson(res, 200, {
      ok: true,
      projects: rows,
      summary,
      defaultProject: reg.projects[0] ?? null, // 纯读取（不触发空表播种，保持检测只读）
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
      projects: f_loadRegistry().projects,
      defaultProject: def,
    });
  }

  if (req.method === 'POST' && pathname === '/api/register') {
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const abs = f_resolveProjectPath(body.path);
    // 导入语义（REQ-20260910-005）：要求目录已有看板数据；未初始化明确提示改用初始化
    if (body.requireInitialized && !i_dataDirFrom(abs)) {
      throw new i_AtbError(`该目录没有看板数据（${i_DATA_REL_DIR}）：如需新建请用「初始化项目」；若数据在上级目录，请导入对应项目根`);
    }
    f_registerProject(abs, { explicit: true }); // 显式导入：清除 removed 标记（重新导入语义）
    return f_sendJson(res, 200, { ok: true, root: abs, projects: f_loadRegistry().projects });
  }

  if (req.method === 'POST' && pathname === '/api/init') {
    // 兼容旧签名 ?project=（multi-project M3 与旧前端初始化按钮），新入口 body.path（管理面板）
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const raw = typeof body.path === 'string' && body.path ? body.path : u.searchParams.get('project');
    const abs = f_resolveProjectPath(raw);
    const dir = i_initData(abs); // 已有数据（含向上解析到仓库根/上级）→ AtbError，不覆盖
    // 部分完成兜底：数据已落盘但登记失败时，明确告知已完成的步骤并指引用导入恢复（禁止重复覆盖数据）
    try {
      f_registerProject(abs, { explicit: true });
    } catch (e) {
      throw new i_AtbError(`初始化已完成（${dir}），但加入项目列表失败：${e && e.message ? e.message : '未知原因'}；请在「管理项目」中改用「导入项目」恢复`);
    }
    return f_sendJson(res, 200, { ok: true, dataDir: dir, root: abs, projects: f_loadRegistry().projects });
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

  // ---------- 批量开发（REQ-20260906-002；REQ-20260908-010 改名）：批次/运行账本/依赖策略接口，绑定 ?project= ----------

  const policyMatch = pathname.match(/^\/api\/item\/([^/]+)\/policy$/);
  if (policyMatch && (req.method === 'GET' || req.method === 'POST')) {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(policyMatch[1]);
    if (req.method === 'GET') {
      // REQ-20260906-024：一并返回本项模型策略（缺省继承）
      return f_sendJson(res, 200, {
        id,
        dependsOn: i_dependenciesOf(dataDir, id),
        modelSelection: i_loadItemModelSelection(dataDir, id),
      });
    }
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // REQ-20260906-024：支持只改模型策略（缺省 dependsOn 时保留既有依赖，不互相清空）
    if (body.modelSelection !== undefined) {
      try {
        i_saveItemModelSelection(dataDir, id, body.modelSelection ?? { mode: 'inherit' });
      } catch (e) {
        return f_sendJson(res, 400, { error: e.message });
      }
    }
    if (body.dependsOn !== undefined) {
      const r = i_setDependencies(dataDir, id, Array.isArray(body.dependsOn) ? body.dependsOn : []);
      if (!r.ok) {
        // 字段级错误就地反馈（存在性/自依赖/环），不笼统 500
        return f_sendJson(res, 400, { error: r.errors.join('；'), errors: r.errors });
      }
    }
    return f_sendJson(res, 200, {
      ok: true, id,
      dependsOn: i_dependenciesOf(dataDir, id),
      modelSelection: i_loadItemModelSelection(dataDir, id),
    });
  }

  if (req.method === 'POST' && pathname === '/api/batch/create') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // REQ-20260908-019：上限设置已移除——body.limit 被忽略（存量字段不报错），候选全量冻结
    // REQ-20260909-011：提示词通用化（不再按执行 Agent 分叉）——body.agent 保留但忽略；
    // 子代理模型指令固定「跟随主调度会话」（手动覆盖入口已随设置精简移除，design.md 结论）
    // REQ-20260910-027：开发人员设置已移除——遗留同名入参忽略，响应不再含该字段
    // REQ-20260913-003：去批次概念——响应不再透出批次号与排队字段；重复启动由核心层抛
    // 「已有进行中的任务」→ 400 明确提示（不排队、不新建对象）。
    const { batch: b, created } = i_createBatch(dataDir, {
      ids: Array.isArray(body.ids) ? body.ids : null, // 显式指定候选（REQ-20260908-026 终态任务单条目重试；列表勾选范围已随 BUG-20260909-006 移除）
      projectRoot: root,
      modelSource: 'follow',
    });
    return f_sendJson(res, 200, {
      ok: true,
      created,
      agent: b.agent,
      // 实时候选计数（建轮不冻结：账本 candidates 为空，按实时口径盘点）
      counts: { candidates: i_effectiveCandidates(dataDir, b).length, blocked: i_blockedCountAtCreate(dataDir, b) },
      // BUG-20260910-001：存量批次幂等返回时按当前口径归一（与批量完善同口径；新建路径幂等无变化）
      prompt: i_normalizePromptForDisplay(b.prompt),
    });
  }

  // REQ-20260908-020 终止开发任务（人工，二次确认后调用）
  if (req.method === 'POST' && pathname === '/api/batch/abort') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const b = body.batchId
      ? i_getBatch(dataDir, String(body.batchId))
      : (i_queueHeadBatch(dataDir) || i_latestBatch(dataDir));
    if (!b) throw new i_AtbError('尚无批次：请先创建');
    const r = i_abortBatch(dataDir, b.batchId);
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
    return f_sendJson(res, 200, { settings: i_loadTaskSettings(dataDir) });
  }
  if (req.method === 'POST' && pathname === '/api/tasks/settings') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // REQ-20260909-011：agents / models 键保留但忽略（兼容旧客户端不报错，不落盘——按 Agent 的
    // 配置已随设置精简移除）；保存完善流转开关，省略的分区保留既有值。litenvi 开关已随
    // REQ-20261031-001 去配置化下线（改按项目清单 package.json / Package.swift 推导），
    // 旧客户端传入的 litenvi 键由保存层忽略，不再落盘。
    const settings = i_saveTaskSettings(dataDir, {
      refine: body.refine ?? undefined,
    });
    return f_sendJson(res, 200, { ok: true, settings });
  }

  if (req.method === 'GET' && pathname === '/api/batch/prompt') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    // 缺省解析队首（存量排队账本兼容）：全部结束回退最新（「已结束面板 / 启动新一轮」语义）
    const b = i_queueHeadBatch(dataDir) || i_latestBatch(dataDir);
    if (!b) throw new i_AtbError('尚无任务：请先启动');
    // BUG-20260910-001：存量批次提示词按当前口径归一（点名 codex exec 的旧跟随行等不再透出）
    // REQ-20260913-003：不再透出批次号（提示词本身已去批次，核对入口不依赖批次标识）
    return f_sendJson(res, 200, { prompt: i_normalizePromptForDisplay(b.prompt) });
  }

  if (req.method === 'GET' && pathname === '/api/batch/current') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    // 缺省解析队首（REQ-20260906-025）：面板始终显示正在执行的批次，排队批次进 queue
    const b = i_queueHeadBatch(dataDir) || i_latestBatch(dataDir);
    if (!b) {
      // 创建表单数据：当前可入批候选与受阻数（实时，不建批次）。
      // BUG-20260909-006：勾选范围统计过滤已随列表「进入批量开发」入口移除——
      // 统计恒为已计划队列全量口径，残留的 ?ids= 参数被忽略
      const policies = i_readPolicies(dataDir);
      const cands = i_candidateItems(dataDir);
      const blocked = cands.filter((x) => i_depBlocked(dataDir, x.id, policies)).length;
      // REQ-20260910-027：git user.name 预填字段已随开发人员输入框移除
      return f_sendJson(res, 200, { batch: null, stats: { candidates: cands.length, blocked } });
    }
    const s = i_batchSummary(dataDir, b.batchId);
    let current = null;
    if (s.currentRun) {
      let title = '';
      try { title = i_readStatus(i_resolveItemDir(dataDir, s.currentRun.itemId).dir).title; } catch { title = ''; } // 条目目录/状态读取失败：标题降级为空串，当前运行仍照常展示
      current = { ...s.currentRun, title };
    }
    // REQ-20260913-003：去批次概念——批次载荷不再透出批次号；排队批次列表（queue）整体移除
    //（存量排队账本仍按队首解析展示，不再透出队列概念）；待处理队列（pending）实时读取。
    return f_sendJson(res, 200, {
      batch: {
        mode: s.batch.mode,
        status: s.batch.status,
        pauseRequested: s.batch.pauseRequested,
        createdAt: s.batch.createdAt,
        lastActivityAt: s.batch.lastActivityAt,
        // BUG-20260909-001：透出人工终止口径（Boolean 归一化：存量缺字段 → false，自然结束不误判）
        abortRequested: Boolean(s.batch.abortRequested),
        aborted: Boolean(s.batch.aborted),
        // REQ-20260910-027：不再透出开发人员字段（存量账本保留不迁移）
        // BUG-20260910-001：面板「提示词」页签（#batchPrompt / 重新复制）数据源——存量批次按当前口径归一
        prompt: i_normalizePromptForDisplay(s.batch.prompt),
      },
      current,
      // blocked = 当前因依赖未满足而受阻的待处理项（面板口径）；blockedRuns = 已按 blocked 收尾的运行数
      counts: {
        total: s.counts.total,
        reported: s.counts.reported,
        failed: s.counts.failed,
        interrupted: s.counts.interrupted, // REQ-20260908-026：中断账计数（面板「异常」口径组成部分）
        remaining: s.counts.remaining,
        blocked: s.blockedIds.length,
        blockedRuns: s.counts.blocked,
      },
      blockedIds: s.blockedIds,
      records: s.records,
      recordsTotal: s.recordsTotal, // REQ-20260908-026：完整账面数（面板仅展示最近 2 次）
      pending: s.pending, // REQ-20260908-026：待处理队列（领取顺序，面板仅展示最近 2 条）
      nextAction: s.check.nextAction,
      notice: s.check.notice || null,
    });
  }

  // REQ-20260908-026：异常/已中断执行记录「重新执行」——核验占用后重排队本轮（终态任务由前端重建新任务承接）
  if (req.method === 'POST' && pathname === '/api/batch/retry') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const runId = String(body.runId || '').trim();
    if (!runId) throw new i_AtbError('缺少 runId：请指定要重新执行的运行');
    const r = i_retryRun(dataDir, runId);
    return f_sendJson(res, 200, r);
  }

  // BUG-20260916-002：blocked 终态记录 + 条目仍被原 owner 认领 → 生成续接提示词（同 owner 幂等续认，
  // 单项 /dev 流程承接）；不满足条件返回 fallback 指示（none=在途防线直接指引 / rebuild=维持原重建路径）。
  // 只读账本与条目状态：不新建 run、不改业务状态。
  if (req.method === 'POST' && pathname === '/api/batch/continue') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const runId = String(body.runId || '').trim();
    if (!runId) throw new i_AtbError('缺少 runId：请指定要续接的运行');
    const r = i_continueRun(dataDir, runId, { projectRoot: root });
    return f_sendJson(res, 200, r);
  }

  if (req.method === 'POST' && pathname === '/api/batch/pause') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const b = body.batchId
      ? i_getBatch(dataDir, String(body.batchId))
      : (i_queueHeadBatch(dataDir) || i_latestBatch(dataDir));
    if (!b) throw new i_AtbError('尚无批次：请先创建批次');
    // BUG-20260908-023：已终止/已结束批次不能暂停/恢复——返回明确错误而不是静默成功
    const terminalReason = i_batchTerminalReason(b);
    if (terminalReason) throw new i_AtbError(terminalReason);
    const paused = body.paused !== false;
    const updated = i_pauseBatch(dataDir, b.batchId, paused);
    return f_sendJson(res, 200, { ok: true, batchId: updated.batchId, pauseRequested: updated.pauseRequested, status: updated.status });
  }

  if (req.method === 'POST' && pathname === '/api/batch/delete') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    // REQ-20260907-013：删除未在执行的批次（在途运行 / needs_attention 由核心层拒绝 → 400）
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const batchId = String(body.batchId || '').trim();
    if (!batchId) throw new i_AtbError('缺少 batchId：请指定要删除的批次');
    const r = i_deleteBatch(dataDir, batchId);
    return f_sendJson(res, 200, r);
  }

  if (req.method === 'GET' && pathname === '/api/batch/records') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const b = u.searchParams.get('batchId')
      ? i_getBatch(dataDir, String(u.searchParams.get('batchId')))
      : (i_queueHeadBatch(dataDir) || i_latestBatch(dataDir));
    if (!b) throw new i_AtbError('尚无批次：请先创建批次');
    const offset = Math.max(0, Number(u.searchParams.get('offset') || 0) || 0);
    const limit = Math.min(100, Math.max(1, Number(u.searchParams.get('limit') || 20) || 20));
    const r = i_listRuns(dataDir, b.batchId, { offset, limit });
    return f_sendJson(res, 200, { ...r }); // REQ-20260913-003：不再透出批次号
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
    // REQ-20260909-011：提示词通用化（不再按执行 Agent 分叉）——body.mode 保留但忽略（任意值均按
    // 通用子代理模式创建，不再 400）；子代理模型指令固定「跟随主调度会话」（设置手动覆盖入口已移除）
    // REQ-20260910-027：开发人员设置已移除——遗留同名入参忽略，响应不再含该字段
    const ids = Array.isArray(body.ids) ? body.ids : null;
    // REQ-20260913-003：去批次概念——响应不再透出批次号与排队字段；重复启动由核心层抛
    // 「已有进行中的完善任务」→ 400 明确提示（不排队、不新建对象）。
    const { batch: b, created } = i_createRefineBatch(dataDir, {
      ids, projectRoot: root,
      modelSource: 'follow',
    });
    return f_sendJson(res, 200, {
      ok: true,
      created,
      mode: b.mode,
      agent: b.agent || b.mode,
      // 实时候选计数（建轮不冻结：账本 candidates 为空，按实时口径盘点）
      counts: { candidates: i_effectiveRefineCandidates(dataDir, b).length },
      // BUG-20260909-017：幂等返回存量批次时按当前口径归一（旧模型行不再透出；账本不回写）
      // BUG-20260910-001：归一升级为全量口径（执行端段/旧领取前缀一并归一）
      // BUG-20260910-008：按当前「完善完成后自动转入计划」开关分态（实时口径，账本不回写）
      prompt: i_normalizePromptForDisplay(b.prompt, { autoPlan: i_refineAutoPlanOn(dataDir) }),
    });
  }

  if (req.method === 'POST' && pathname === '/api/refine/abort') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const b = body.batchId
      ? i_getRefineBatch(dataDir, String(body.batchId))
      : i_queueHeadRefineBatch(dataDir);
    if (!b) throw new i_AtbError('尚无完善任务：请先创建');
    const r = i_abortRefineBatch(dataDir, b.batchId);
    return f_sendJson(res, 200, r);
  }

  if (req.method === 'GET' && pathname === '/api/refine/current') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const stats = { candidates: i_refineCandidates(dataDir).length };
    const b = u.searchParams.get('batchId')
      ? i_getRefineBatch(dataDir, String(u.searchParams.get('batchId')))
      : i_queueHeadRefineBatch(dataDir);
    if (!b) return f_sendJson(res, 200, { batch: null, stats });
    const s = i_refineSummary(dataDir, b.batchId);
    return f_sendJson(res, 200, {
      batch: i_refineBatchPublicView(s.batch),
      current: s.currentRun,
      // REQ-20260922-004：多在途列表透传（面板概况区在途卡片数据源）；current 保留单条兼容
      activeRuns: s.activeRuns,
      counts: s.counts,
      records: s.records,
      // BUG-20260908-018：透传 run 总数，面板据此渲染「加载更多（x/N）」/「共 N 条」
      recordsTotal: s.recordsTotal,
      nextAction: s.check.nextAction,
      notice: s.check.notice ?? null,
      stats,
    });
  }

  if (req.method === 'GET' && pathname === '/api/refine/records') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const b = u.searchParams.get('batchId')
      ? i_getRefineBatch(dataDir, String(u.searchParams.get('batchId')))
      : i_queueHeadRefineBatch(dataDir);
    if (!b) throw new i_AtbError('尚无完善批次：请先创建');
    const offset = Math.max(0, Number(u.searchParams.get('offset') || 0) || 0);
    const limit = Math.min(100, Math.max(1, Number(u.searchParams.get('limit') || 20) || 20));
    const r = i_listRefineRuns(dataDir, b.batchId, { offset, limit });
    return f_sendJson(res, 200, { ...r }); // REQ-20260913-003：不再透出批次号
  }

  if (req.method === 'POST' && pathname === '/api/refine/pause') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const b = body.batchId
      ? i_getRefineBatch(dataDir, String(body.batchId))
      : i_queueHeadRefineBatch(dataDir);
    if (!b) throw new i_AtbError('尚无完善批次：请先创建');
    // BUG-20260908-015：已终止/已结束批次不能暂停/恢复——返回明确错误而不是静默成功
    const terminalReason = i_refineBatchTerminalReason(b);
    if (terminalReason) throw new i_AtbError(terminalReason);
    const paused = body.paused !== false;
    const updated = i_pauseRefineBatch(dataDir, b.batchId, paused);
    return f_sendJson(res, 200, { ok: true, batchId: updated.batchId, pauseRequested: updated.pauseRequested, status: updated.status });
  }

  // REQ-20260908-026：异常/已中断完善记录「重新执行」——核验后重排队尾（终态任务由前端重建新任务承接）
  if (req.method === 'POST' && pathname === '/api/refine/retry') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    const runId = String(body.runId || '').trim();
    if (!runId) throw new i_AtbError('缺少 runId：请指定要重新执行的完善运行');
    const r = i_retryRefineRun(dataDir, runId);
    return f_sendJson(res, 200, r);
  }

  // ---------- 已完成条目提交状态（BUG-20260910-014 保留部分；REQ-20260911-010 换源） ----------
  // 批量 Commit（CMT）面板路由 /api/commit/current|create|pause|abort|records 已随
  // REQ-20260911-010 回退移除（未知接口统一 404）；本地提交唯一路径为 REQ-20260911-009
  // 的「开发完成到待测试自动提交」。本接口纯只读，浏览页面不执行任何 git 写操作。

  // 条目提交状态索引：REQ-20260911-009 索引（自动提交账本 ∪ git 历史消息含单号，一次
  // log 扫描）；一个 commit 可关联多个单号、一个单号可关联多个 commit（doc/test/业务分组）。
  // 索引整体为空时 statuses={}（全部「未提交」，不报错）。
  if (req.method === 'GET' && pathname === '/api/commit/item-status') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const statuses = {};
    for (const rec of i_itemCommitStatusIndex(dataDir, root).values()) {
      statuses[rec.itemId] = { commits: rec.commits, lastCommittedAt: rec.lastCommittedAt };
    }
    return f_sendJson(res, 200, { statuses });
  }
  if (req.method === 'GET' && pathname === '/api/board') {
    const data = i_boardData(root);
    // REQ-20260913-003：去批次概念——「已入批次」（batchEntry）数据源下线，board 不再附加该字段。
    if (dataDir) {
      // REQ-20260908-020：已接受条目附加完善三态（未完善/完善中/已完善），徽标随轮询刷新
      const rstates = i_readRefineStates(dataDir);
      // REQ-20260911-007：活动待人工决策条目附加徽标数据（列表「⚠ 等人工决策」角标与聚合区共用）
      const holds = i_readHolds(dataDir);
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
        const confirmRec = i_confirmOf(dataDir, it.id);
        if (confirmRec && (confirmRec.state === 'waiting' || confirmRec.state === 'confirmed')) {
          it.confirm = {
            state: confirmRec.state,
            kind: confirmRec.kind,
            blockType: confirmRec.blockType,
            reason: confirmRec.reason || null,
            declaredAt: confirmRec.declaredAt,
            runId: confirmRec.runId || null,
          };
        }
      }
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

  const confirmDiffMatch = pathname.match(/^\/api\/confirms\/([^/]+)\/diff$/);
  if (confirmDiffMatch && req.method === 'GET') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(confirmDiffMatch[1]);
    const p = String(u.searchParams.get('path') || '');
    if (!p) return f_sendJson(res, 400, { error: '缺少 path 查询参数' });
    const diff = i_fileDiffText(root, p);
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

  // REQ-20260909-003 需求文档引用讨论（独立 DISC 序列）：提示词/引用/归档/应用
  if (pathname.startsWith('/api/req-disc')) {
    const r = await f_handleReqDiscApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // REQ-20260909-004 开放式讨论模块（沿用 ASK 序列）：两态列表/提示词/纪要读取/草稿创建
  if (pathname.startsWith('/api/discussion')) {
    const r = await f_handleDiscussionApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // Oncall 咨询看板（REQ-20260907-001）：独立 ASK 序列，不进 REQ/BUG 状态机
  if (pathname.startsWith('/api/oncall/')) {
    const r = await f_handleOncallApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // REQ-20260910-019 营销模块：项目营销档案 / 定位证据 / 定价版本（不进 REQ/BUG 状态机）
  if (pathname.startsWith('/api/marketing')) {
    const r = await f_handleMarketingApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // REQ-20260915-002 产品发布模块：从已合并版本计划发起跨仓库产品发布（注册先于 /api/release，
  // 防前缀误吞；不进 REQ/BUG 状态机）
  if (pathname.startsWith('/api/product-release')) {
    const r = await f_handleProductReleaseApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
  }

  // REQ-20260910-029 发布模块：Git 远端 / Apple App Store 发布流水线（不进 REQ/BUG 状态机）
  if (pathname.startsWith('/api/release')) {
    const r = await f_handleReleaseApi(req, res, u, pathname, root, dataDir);
    if (r !== null) return r;
    return f_sendJson(res, 404, { error: `未知接口：${req.method} ${pathname}` });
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
    return f_sendJson(res, 201, {
      ...st,
      gitCommit: gc.status === 'committed'
        ? { status: gc.status, shortHash: gc.shortHash, subject: gc.commit.subject }
        : { status: gc.status, reason: gc.reason },
    });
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
      if (!f_boardTransitionAllowed(current.status, body.to)) {
        return f_sendJson(res, 403, {
          error:
            current.status === 'accepted'
              ? '网页端不承担认领：accepted 条目请由 Agent 执行 atb claim <ID>（自动进入 in-progress）'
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
      return f_sendJson(res, 200, st);
    }

  const cleanupMatch = pathname.match(/^\/api\/item\/([^/]+)\/worktree-cleanup$/);
  if (cleanupMatch && req.method === 'POST') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(cleanupMatch[1]);
    i_resolveItemDir(dataDir, id);
    const body = JSON.parse((await f_readBody(req)) || '{}');
    // BUG-20261129-008：请求体 atCurrent=true 表示人工已选定当前 dev 版本重新复验。
    const result = i_retryWorktreeCleanup({ dataDir, projectRoot: root, itemId: id, atCurrent: body.atCurrent === true });
    if (result.verifiedCloseout && !result.reason) i_resolveConfirmAfterMerge(dataDir, id, { commits: result.commits });
    return f_sendJson(res, 200, result);
  }

  const itemMatch = pathname.match(/^\/api\/item\/([^/]+)$/);
  // REQ-20260908-003：删除待接受条目（仅 submitted；目录整体移除。跨站防护已在 /api/* 入口统一生效）
  // REQ-20260923-004：删除即留痕——CLI 与网页端同口径同步提交被删目录的删除差异
  //（只 commit 不 push），gitCommit 反馈随响应下发（toast 体现提交结果）。
  // BUG-20261124-002：与终端同口径同步清理归属本条目的测试产物（拟清理文件有未提交改动时
  // 抛 AtbError → 400 拒绝）；响应带 removed / manual / unrecognized 清单与停放工作区提示，
  // 前端 toast 据此逐行列出处理情况。
  if (itemMatch && req.method === 'DELETE') {
    if (!dataDir) throw new i_AtbError(`未找到 ${i_DATA_REL_DIR}，请先初始化`);
    const id = decodeURIComponent(itemMatch[1]);
    // REQ-20261126-005：工作区核对或清理不通过时以 409 回应带回 blocked（原因代码 + 工作区
    // 路径），页面据此弹「无法删除」对话框；其余错误维持既有 400/500 口径。
    let r;
    try {
      r = i_deleteItem(dataDir, id, { by: 'board', projectRoot: root });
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

const server = liteServer.createServer(i_withBrowserTimerResource((req, res) => {
  const u = new URL(req.url, `http://${HOST}`);
  const pathname = decodeURIComponent(u.pathname);
  Promise.resolve()
    .then(async () => {
      if (pathname.startsWith('/api/')) {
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
    })
    .catch((e) => {
      f_sendJson(res, e instanceof i_AtbError ? 400 : 500, { error: e.message });
    });
}));

function f_onListening() {
  console.log(`agent-team-board Status Board → http://${HOST}:${PORT}`);
  console.log(`  默认项目：${f_defaultProjectRoot()}`);
  console.log(`  数据：${i_dataDirFrom(f_defaultProjectRoot()) || '（未初始化，可在网页上点「初始化」）'}`);
  console.log(`  已知项目：${f_loadRegistry().projects.join(' ; ') || '（无）'}`);
  // 服务重启恢复：对注册表各项目核对 Codex 自动派发账本/锁/进程/上报（不自动重派，默认等待人工）
  for (const p of f_loadRegistry().projects) {
    try { f_schedulerFor(p); } catch (e) { console.error(`  派发恢复核对失败（${p}）：${e.message}`); }
    // REQ-20261030-001 定时任务恢复：已有定时任务的项目重启后即恢复到期检查（错过触发点按
    // 账本留痕跳过不补跑，语义在 cron-tasks 模块内）；未配置任务或未初始化的项目静默跳过
    try {
      const dd = i_dataDirFrom(p);
      if (dd && i_readTaskConfig(dd).tasks.some((t) => t && t.enabled !== false)) {
        i_ensureCronLoop({ projectRoot: p, dataDir: dd });
      }
    } catch (e) { console.error(`  定时任务恢复失败（${p}）：${e.message}`); }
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

server.listen(PORT, HOST, f_onListening);

// 优雅关停：停止取单 → 取消受管执行并等收尾（有界）→ 落盘退出。
// 浏览器标签关闭不影响本服务；Electron 壳拥有本进程时由 stopService 发 SIGTERM 走此路径。
// BUG-20260908-003：兜底强退必须先于任何 await 注册——任一 scheduler.shutdown() 或
// server.close() 回调挂起（如滞留 keep-alive 连接）时，进程也能在时限内退出、释放端口。
// ATB_SHUTDOWN_FORCE_MS 可收紧强退时限（测试用），缺省 20s 行为不变。
const shutdownForceMs = Number(process.env.ATB_SHUTDOWN_FORCE_MS) > 0 ? Number(process.env.ATB_SHUTDOWN_FORCE_MS) : 20_000;
async function f_shutdownServer() {
  setTimeout(() => process.exit(0), shutdownForceMs).unref();
  // BUG-20260915-008：终止运行中的核验/确认测试子进程（整组终止防孤儿测试执行器；
  // 账本遗留 running 由下次启动的恢复核对标记 interrupted，不出现「测试跑完但确认没落账」的中间态）
  for (const child of confirmTaskChildren) {
    try {
      if (process.platform === 'win32') child.kill('SIGKILL');
      else process.kill(-child.pid, 'SIGKILL');
    } catch {
      // eslint-disable-next-line atb/no-silent-catch -- 关停兜底强退阶段的清理 catch：子进程多半已自行退出（ESRCH），静默即预期语义，退出路径既无法上抛也无渠道呈现
      try { child.kill('SIGKILL'); } catch { /* 已退出 */ }
    }
  }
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
