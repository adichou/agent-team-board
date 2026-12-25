// REQ-20260914-001 自动提交不完整挂起并暂停队列 / AI 分析问题挂起 —— 业务编排层（confirm-store）。
// 闭环：挂起声明（develop：finishRun 自动触发；analyze：worker 经 atb refine hold 声明）
//   → 持久呈现（listConfirms / confirmDetail，CLI + Status Board 任务页「待人工确认」）
//   → 人工操作（重新核验 verifyCommitConfirm / 保持挂起 keepConfirm / 作答 answerAnalysisConfirm，
//     均人工专属——state-guard 拦 Agent）→ 确认并继续（confirmCommitContinue / confirmAnalysisContinue）。
// 开发侧确认成功 = 绑定指纹核验 + 授权补交（git-flow.supplementCommitForRun）+ 完整性与测试复验全过
// → 记录 resolved，调用方（server/CLI）再解除队列暂停（batch.pauseBatch false）恢复派发；
// 人工确认只解除提交阻塞，不代替需求验收（条目保持 in-progress，done 仍走既有「确认完成」）。
// REQ-20261110-002：测试复验（重新核验 / 确认并继续）不再跑项目全量 npm test，只运行本单涉及的
// 测试用例——直连 `node --test <涉及用例文件…>`；没有涉及用例时按 skipped 跳过（见下方
// f_involvedTestFiles / i_runProjectTestsAsync）。
// 分析侧确认成功 = 必答齐备 + 版本/文档指纹未过期 → 记录 confirmed，调用方经 refine-store
// 把答案回传当前条目续跑（重排队首 + retryItems），收尾 done 时随闭环 closed-done。
// 事实源：<dataDir>/confirms/confirms.json（confirm-states）+ runtime/confirms/confirmations/<ID>.md
// （人读留痕，BUG-20260918-003 起属应用数据不进 git）。
// 本模块可 import core / git-flow / commit-store / confirm-states；不得被 core 反向引用（core 只用 confirm-states）。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawn, spawnSync } = liteChildProcess;
// 定时器显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生，测试冻结时钟后由测试推进。
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
import {
  i_AtbError, i_resolveItemDir, i_readStatus, i_actor, i_writeJsonAtomic, i_statusFileOfItemDir,
} from './core-base.mjs';
import { i_confirmScopeForRun, i_itemTouchedPaths, i_pathStates, i_saveManualRunResult, i_supplementCommitForRun } from './git-flow.mjs';
import { i_clearStaleIndexLock, i_isIndexLockConflict, i_probeIndexLock } from './git-index-lock.mjs';
import { i_mergeBackAsync, i_readWorktree } from './worktree.mjs';
import { i_resolveTestDirs, i_isTestPath } from './commit-store.mjs';
// REQ-20261218-001 起 python 组移除，本模块不再读任务设置的 pythonCommand，故不引入 task-settings。
import { i_tsTestRunnerOf } from './stack-support/ts/lintest-info.mjs';
// BUG-20261218-011：JS 用例组运行器经 JS 栈目录唯一事实源推导（项目口径声明 TS 加载器时前置
// 同一加载器，否则裸 node --test），确认复验与 npm test 口径一致。
import { i_jsTestRunnerOf } from './stack-support/js/lintest-info.mjs';
import { i_legacyPaths, i_legacyRecoveryStatus } from './legacy-recovery.mjs';
// REQ-20261216-012 SPEC-04：待人工确认的重新核验按受检目录的 Swift 执行模式路由运行器——
// V1 `swift test --filter 目标`，V2 `swift package --disable-sandbox atb-lintest --filter 目标`。
// BUG-20261223-005：目标名经 i_swiftTestTargetOf 统一推导（Package.swift 声明优先、缺省约定退化），
// 与合回验证 i_closeoutCases 同一来源——文件子目录与目标不同名时不再按目录名错配目标。
// BUG-20261225-011：Xcode 混合工程缺省档不产出目录名，推导不出按「跳过并说明」处理。
import { i_swiftModeOf, i_swiftRangeArgsOf, i_swiftHasCaseRecords, i_swiftTestTargetOf } from './stack-support/swift/lintest-info.mjs';
import {
  i_readConfirms, i_confirmOf, i_activeConfirmOf, i_saveConfirmRecord, i_archiveConfirmRecord,
  i_renderConfirmDoc, i_unansweredRequired, i_answeredCount, i_questionsVersionOf,
  i_REASON_MAX_CHARS, i_CONFIRM_TEXT_MAX_CHARS, i_CONFIRM_MAX_QUESTIONS,
  i_BLOCK_TYPE_LABEL, i_KIND_LABEL, i_CONFIRM_STATE_LABEL, i_clipReasonKeepEnds,
  i_cancelCommitConfirm,
} from './confirm-states.mjs';

// 原语再导出（server / CLI 直接引用；保持调用方单一 import 源）
export { i_confirmOf };

const f_cleanText = (s) => String(s ?? '').trim();
const f_clipped = (s) => [...f_cleanText(s)].length;

function f_event(kind, by, note = '') {
  return { at: new Date().toISOString(), kind, by: by || 'human', ...(note ? { note } : {}) };
}

// 私有（REQ-20261220-004）：条目历史追加留痕（谁、做了什么、时间），不改条目状态——
// 确认合回（SPEC-03）与退回修改（SPEC-04）的 history 留痕与既有 history 形态一致
//（from = to = 当前状态）。失败由调用方决定是否阻断（退回留痕失败不阻断退回）。
function f_appendItemHistory(dataDir, itemId, { by, note }) {
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const st = i_readStatus(dir);
  st.history = st.history || [];
  st.history.push({ at: new Date().toISOString(), from: st.status, to: st.status, by: by || 'human', note: String(note || '') });
  i_writeJsonAtomic(i_statusFileOfItemDir(dir), st);
}

// ---------- 开发侧：挂起声明（batch.finishRun 自动触发；legacy 由服务端物化） ----------

// 自动提交结果是否构成「提交不完整」挂起（design 口径 1：提交完整性是收尾与后续派发的前置）。
// 完整跳过（不挂起）：git 历史已含单号（幂等）、本单无待提交改动（可验证原因已落账）、非 git 项目、
// 仅根目录文档差异被忽略（REQ-20260923-002 ignoredDocs——根第一层文档不随收口提交，
// 由人工/发布文档流程处理；条目文档已恢复随收口提交）。
// 挂起：failed（含部分组失败）/ pendingManual（归属不明）/ heldGroups（暂扣）/ 其余 skipped
// （无快照无法归因、变更不归属本单、状态不可读等——无法证明完整即挂起，不得放行队列）。
// BUG-20260915-004：失败原因不再 slice(0, 80) 拦腰截断（原缺陷把 index.lock': File exists
// 关键段整段截掉，只剩现象开头）；改为保头保尾，长度仍受 REASON_MAX_CHARS 约束，
// 完整原文由 errorFull 落运行明细与确认记录 error 字段（BUG-20260915-003），展示层折叠查看。
export function i_commitIncompleteReason(autoCommit) {
  if (!autoCommit || typeof autoCommit !== 'object') return null;
  // REQ-20261220-004：触及受保护路径的收口挂起（SPEC-02）——不是「自动提交失败」的故障形态，
  // 是有意的转人工确认差异；清单无法解析的兜底挂起（SPEC-08）沿用同一通道，原因里注明。
  if (autoCommit.protectedBlock) {
    return i_clipReasonKeepEnds(
      String(autoCommit.reason || '本次改动触及受保护路径，待人工确认差异后才能合回'),
      i_REASON_MAX_CHARS,
    );
  }
  if ((Array.isArray(autoCommit.pendingManual) && autoCommit.pendingManual.length)
    || autoCommit.heldGroups) {
    return '自动提交不完整：存在归属不明或暂扣待人工路径';
  }
  if (autoCommit.status === 'failed') {
    const prefix = '自动提交失败：';
    return `${prefix}${i_clipReasonKeepEnds(autoCommit.reason, i_REASON_MAX_CHARS - [...prefix].length)}`;
  }
  if (autoCommit.status === 'skipped') {
    const reason = String(autoCommit.reason || '');
    if (/幂等跳过|无待提交改动|不是 git 仓库/.test(reason)) return null;
    // REQ-20260923-002：仅根目录文档差异被忽略的跳过是预期完整收口（根第一层文档不随
    // 收口提交，由人工/发布文档流程处理），不声明挂起——否则认领前根文档已有人工未提交
    // 改动的正常开发轮都会被挂起、批次被无限暂停。
    if (Array.isArray(autoCommit.ignoredDocs) && autoCommit.ignoredDocs.length) return null;
    const prefix = '提交完整性无法确认：';
    return `${prefix}${i_clipReasonKeepEnds(reason, i_REASON_MAX_CHARS - [...prefix].length)}`;
  }
  return null;
}

// 指纹：待人工路径 + 暂扣路径的当前内容状态（clean = 已入库/不在工作区）。
// 确认请求必须携带声明时的指纹；服务端重算比对——脏→脏内容变 = 内容已变（过期），
// 脏→clean = 人工已在终端补交（允许，核验时识别）。
function f_commitFingerprint(projectRoot, paths) {
  const want = [...new Set((paths || []).filter(Boolean))].sort();
  return { version: 1, files: i_pathStates(projectRoot, want) };
}

export function i_declareCommitConfirm(dataDir, { run, batch, autoCommit, projectRoot, legacy = false, by = null }) {
  const itemId = run.itemId;
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const st = i_readStatus(dir);
  const reason = i_commitIncompleteReason(autoCommit);
  if (!reason) throw new i_AtbError('自动提交完整，不应声明挂起（内部错误）');
  const active = i_activeConfirmOf(dataDir, itemId);
  if (active) {
    throw new i_AtbError(`${itemId} 已有活动挂起确认（${active.state}，第 ${active.round} 轮）：请先完成或作废后再声明新一轮`);
  }
  const cur = i_confirmOf(dataDir, itemId);
  if (cur) i_archiveConfirmRecord(dataDir, itemId);
  const rounds = i_readConfirms(dataDir).archived[itemId] || [];
  const pendingManual = [...(autoCommit.pendingManual || [])];
  const heldPaths = autoCommit.heldGroups
    ? [...(autoCommit.heldGroups.test || []), ...(autoCommit.heldGroups.biz || [])]
    : [];
  // BUG-20260915-003：指纹覆盖全部候选（声明扫描）——不只声明账面字段；git add 阶段失败
  // 未生成 pendingManual 时，实际候选（实现/测试/全局文件）同样绑定内容指纹，
  // 确认时内容变化一律拦截（不再漏检账面之外的候选）。BUG-20260918-003 起留痕写 runtime/
  // （git 不可见），基线与候选集不再受声明自身写入影响，无需「留痕后再取基线」的补正。
  const now = new Date().toISOString();
  // BUG-20260915-003：失败现场保留完整原始错误（summary 短句 + full 全文，full 缺失 =
  // 历史截断无原日志，如实标记信息不足，不编造原因）。
  let error = null;
  if (autoCommit && autoCommit.status === 'failed') {
    error = {
      summary: String(autoCommit.reason || '').slice(0, 160),
      full: autoCommit.errorFull ? String(autoCommit.errorFull).slice(0, 4000) : null,
    };
  }
  const rec = {
    state: 'waiting',
    round: rounds.length + 1,
    kind: 'develop',
    blockType: 'commit',
    itemId,
    title: st.title || itemId,
    runId: run.runId,
    batchId: (batch && batch.batchId) || run.batchId || null,
    owner: run.owner || null,
    declaredAt: now,
    declaredBy: by || 'auto-commit',
    reason: reason.slice(0, i_REASON_MAX_CHARS),
    legacy: Boolean(legacy),
    projectRoot: projectRoot || null, // 确认/核验时重算指纹与补交的工作目录
    fingerprint: { version: 1, files: {} }, // 落账后按留痕后的现场补全（见下）
    committedGroups: (autoCommit.commits || []).map((c) => ({
      kind: 'auto', hash: c.hash, subject: c.subject, paths: [],
    })),
    pendingManual,
    heldGroups: autoCommit.heldGroups
      ? { test: [...(autoCommit.heldGroups.test || [])], biz: [...(autoCommit.heldGroups.biz || [])] }
      : null,
    // REQ-20261220-004：受保护路径拦截挂起（SPEC-02）——受保护文件与差异摘要、普通改动清单
    // 随记录保存，供看板「等待确认受保护改动」呈现与人工逐文件核对；没有该字段即为普通挂起。
    // REQ-20261224-004：builtins 随记录保存命中的内置来源（'eslint' / 'manifest'，可并存），
    // 看板与 CLI 据此如实标注来源（package.json 内置确认不虚构清单路径）。
    ...(autoCommit.protectedBlock
      ? {
        protectedBlock: {
          listPath: autoCommit.protectedBlock.listPath || null,
          unparsable: Boolean(autoCommit.protectedBlock.unparsable),
          builtins: [...(autoCommit.protectedBlock.builtins || [])],
          ...(autoCommit.protectedBlock.parseError ? { parseError: String(autoCommit.protectedBlock.parseError) } : {}),
          files: (autoCommit.protectedBlock.files || []).map((f) => ({ path: f.path, adds: f.adds ?? null, dels: f.dels ?? null, kind: f.kind || '修改' })),
          others: [...(autoCommit.protectedBlock.others || [])],
        },
      }
      : {}),
    ...(error ? { error } : {}),
    supplement: null,
    verify: null,
    keepNote: null,
    resolvedAt: null,
    events: [f_event('declared', by || 'auto-commit', reason.slice(0, 120))],
  };
  i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, st.title);
  let scope = null;
  try {
    scope = i_confirmScopeForRun({ dataDir, projectRoot, run });
  } catch { scope = null; }
  const scopePathsNow = scope ? [...scope.attributed, ...scope.uncertain].map((x) => x.path) : [];
  const fpPaths = [...new Set([...pendingManual, ...heldPaths, ...scopePathsNow])];
  rec.fingerprint = f_commitFingerprint(projectRoot, fpPaths);
  return i_saveConfirmRecord(dataDir, itemId, rec);
}

// ---------- 开发侧：核验 / 保持挂起 / 确认并继续 ----------

// ---------- REQ-20261101-001 测试用例进度：用例行识别与累计（执行器的只读旁路） ----------
// 测试输出里的用例行识别（TAP 13：`ok N - 名称` / `not ok N - 名称`，含缩进的
// 嵌套子测试行）。只读旁路：不命中的行（TAP 版本 / 计划 / 汇总 / 日志 / lint 文本等）一律忽略，
// 不产生任何用例；spec 等非 TAP 报告器的输出自然落空（页面不显示假用例）。
const TEST_POINT_RE = /^\s*(not )?ok (\d+) - (.*)$/;
// REQ-20261203-001 非 TAP 运行器的用例行识别（只读旁路，均不伪造汇总之外的结论）：
// - Python unittest 详细输出：`<用例名> ... ok` / `... FAIL|ERROR`（ok 计通过，其余计失败）；
// - xcodebuild：`Test Case '-[Target.Suite case]' passed|failed`；
// - swift test：`✔ 用例名` / `✘ 用例名`。
const PY_POINT_RE = /^\s*(\S+) \.\.\. (ok|FAIL|FAILED|ERROR|skipped|SKIPPED)\s*$/;
const XCODE_POINT_RE = /^Test Case '(.+)' (passed|failed)(.*)$/;
const SWIFT_POINT_RE = /^\s*([✔✘])\s+(.+)$/;
// 失败用例诊断块（YAML）的起止标记行：块内是错误详情与堆栈，文本形似用例行也不是用例
const TAP_BLOCK_RE = /^(\s*)(---|\.\.\.)\s*$/;
// node 测试运行器会把用例名里的 # 转义成 \#；显示时还原成测试本来的名称
const TAP_ESCAPED_HASH_RE = /\\#/g;
// 终端颜色转义（个别报告器在管道下仍可能输出）：识别前剥掉，避免污染用例名
const ANSI_COLOR_RE = /\x1b\[[0-9;]*m/g;
// 进度数据上限（防整包失败时核验账本与轮询响应膨胀）：保留的失败用例名条数、单条用例名长度
const TEST_CASE_FAILURES_MAX = 100;
const TEST_CASE_NAME_MAX_CHARS = 300;

// REQ-20261101-001 用例进度累计器（测试执行器内部）：stdout / stderr 各自缓冲半行（跨 chunk
// 的半行、被截断的多字节字符由 StringDecoder 拼回），逐行识别用例并累计通过 / 失败 / 失败
// 用例名；每识别一条经 onTestCase({ name, ok, seq }) 回调一次（seq = 第几条用例）。
// 计数口径与输出流的用例行一致：`ok` 行（含 # SKIP / # TODO 指令，指令原文留在名称里）计入
// 通过，`not ok` 行计入失败——分组（suite）自身的结论行也照输出原样计数。进度只做展示：
// 解析异常或回调抛错即放弃进度，绝不影响测试子进程执行与退出码判定。
function f_createTestCaseTracker(onTestCase) {
  const counts = { pass: 0, fail: 0, failures: [] };
  const streams = new Map(); // 流标识 → { decoder, pending, blockIndent, afterFail }
  let reporting = true;
  let broken = false;
  const f_report = (ok, name) => {
    if (ok) counts.pass += 1;
    else {
      counts.fail += 1;
      if (counts.failures.length < TEST_CASE_FAILURES_MAX) counts.failures.push(name);
    }
    if (!reporting || typeof onTestCase !== 'function') return;
    try {
      onTestCase({ name, ok, seq: counts.pass + counts.fail });
    } catch (error) {
      reporting = false; // 回调失败只停止上报；计数与返回值照常
      console.warn('用例进度回调执行失败（不影响测试执行与退出码判定），已停止进度上报', error);
    }
  };
  const f_line = (stream, line) => {
    const text = line.replace(ANSI_COLOR_RE, '');
    const block = TAP_BLOCK_RE.exec(text);
    if (block) {
      // 失败用例行之后紧跟的 `---` 打开诊断块（记下缩进），同缩进的 `...` 关闭；块内更深的
      // 标记与文本属于错误详情本身。只在失败行之后认开块：测试自己打印的 `---` 不会误开
      if (block[2] === '---' && stream.blockIndent == null && stream.afterFail) stream.blockIndent = block[1].length;
      else if (block[2] === '...' && stream.blockIndent === block[1].length) stream.blockIndent = null;
      return;
    }
    if (stream.blockIndent != null) return;
    stream.afterFail = false;
    const m = TEST_POINT_RE.exec(text);
    if (!m) {
      // REQ-20261203-001：非 TAP 运行器（Python / Swift）的用例行兜底识别——不命中保持沉默，
      // 识别不了的格式不伪造用例条数
      const py = PY_POINT_RE.exec(text);
      if (py) { f_report(py[2] === 'ok', py[1]); return; }
      const xc = XCODE_POINT_RE.exec(text);
      if (xc) { f_report(xc[2] === 'passed', xc[1].trim()); return; }
      const sw = SWIFT_POINT_RE.exec(text);
      if (sw) { f_report(sw[1] === '✔', sw[2].trim().slice(0, TEST_CASE_NAME_MAX_CHARS)); return; }
      return;
    }
    stream.afterFail = Boolean(m[1]);
    const name = m[3].trim().replace(TAP_ESCAPED_HASH_RE, '#');
    f_report(!m[1], name ? [...name].slice(0, TEST_CASE_NAME_MAX_CHARS).join('') : `#${m[2]}`);
  };
  const f_giveUp = (error) => {
    broken = true;
    console.warn('测试用例进度解析失败（不影响测试执行与退出码判定），已放弃进度', error);
  };
  return {
    // 喂一块输出：按换行切出完整行逐行识别，半行留到下一块
    feed(key, chunk) {
      if (broken) return;
      try {
        let stream = streams.get(key);
        if (!stream) {
          stream = { decoder: new StringDecoder('utf8'), pending: '', blockIndent: null, afterFail: false };
          streams.set(key, stream);
        }
        const lines = `${stream.pending}${stream.decoder.write(chunk)}`.split('\n');
        stream.pending = lines.pop();
        for (const line of lines) f_line(stream, line.replace(/\r$/, ''));
      } catch (error) { f_giveUp(error); }
    },
    // 进程结束时各流可能还留着没有换行结尾的最后一行：一并识别
    flush() {
      if (broken) return;
      try {
        for (const stream of streams.values()) {
          const rest = `${stream.pending}${stream.decoder.end()}`.replace(/\r$/, '');
          stream.pending = '';
          if (rest.trim()) f_line(stream, rest);
        }
      } catch (error) { f_giveUp(error); }
    },
    // 用例汇总（随核验结论落账）；解析中途失败时不给半截数据
    summary() {
      if (broken) return undefined;
      return { total: counts.pass + counts.fail, pass: counts.pass, fail: counts.fail, failures: [...counts.failures] };
    },
  };
}

// BUG-20260915-008 异步版：spawn 不阻塞事件循环（同步版会把整个服务冻结到测试结束，
// 本项目全量约 4 分钟，面板轮询/操作全部停摆）。结果口径与同步版完全一致；
// onSpawn(child) 供调用方持有子进程（优雅关停时终止，防孤儿测试进程）。
// BUG-20260918-004：默认超时统一为 60 分钟口径（原 600 秒；服务端总是注入 testRunner，
// 本默认值保护未注入的调用方——CLI / 直连 / 未来新增）。
// REQ-20261101-001：新增可选 onTestCase({ name, ok, seq })——每识别一条 TAP 用例行回调一次
// （只读旁路，不传则不回调）；测试实际跑过时结果带 cases（用例汇总），未运行 / 解析失败时缺省。
// REQ-20261110-002：新增 testFiles——调用方算出的本单涉及文件（仓库根相对路径）。
// REQ-20261203-001：按文件类型分组选运行器——测试范围（i_resolveTestDirs 解析目录：项目配置
// 声明与任务设置 testing.testDirs 取并集，都解析不到回落 scripts/tests，BUG-20261217-019）内
// 的 `.mjs`/`.js`/`.cjs` 直连 `node --test <文件…>`（现状不变）；
// `.swift` 在 SwiftPM 工程
//（根目录有 Package.swift 且可从路径推断 Tests/<目标名>）用 `swift test --filter <目标>`，
// 推断不出时按「跳过并说明」处理。REQ-20261216-009：`.ts` 文件按 TS 栈目录 lintest-info 唯一装配推导
// TypeScript 运行器（tsTestCommand 显式声明优先、清单声明 tsx 按默认形态），整组一条
// `<命令> <加载器实参> --test <文件…>` 在项目根执行，用例进度沿用 TAP 识别；缺加载器时
// 按无法运行据实记录（原因点名 tsx 与受影响文件），不静默跳过、不伪装通过。
// REQ-20261218-001：Python 运行器随「删除 Python 命令配置」下线——`.py` 文件不再执行，与
// 测试范围外的本单涉及文件（如 .sh 脚本、文档）一样按「没有对应运行器」跳过并以 skippedFiles
// 列出文件与原因（不判失败、也不隐瞒）；没有任何可运行组时整单按 skipped
// 跳过（原因口径不变）。各组依序执行，每组记录实际命令；任一组失败即停，结果对象的
// cmd / exitCode / ok / tail / skipped 结构对调用方保持兼容，组级明细在 groups / skippedFiles。
export function i_runProjectTestsAsync(projectRoot, { timeoutMs = 60 * 60_000, onSpawn, onTestCase, testFiles, tsTestCommand = '' } = {}) {
  const files = [...new Set((Array.isArray(testFiles) ? testFiles : []).filter((file) => typeof file === 'string' && file))];
  const { js, tsFiles, tsRunner, jsRunner, swiftFiles, skipped } = f_groupRunnerFiles(projectRoot, files, tsTestCommand);
  const runs = [];
  // BUG-20261218-011：JS 组运行器取 JS 栈推导结果（项目口径声明加载器时前置同一加载器），
  // 不再固定裸 node --test；多文件单命令形态与执行目录不变。
  if (js.length) runs.push({ runner: jsRunner.command, command: jsRunner.command, argv: [...jsRunner.args, ...js], cmd: `${jsRunner.command} ${[...jsRunner.args, ...js].join(' ')}` });
  for (const item of f_tsRuns(tsFiles, tsRunner)) runs.push(item);
  for (const item of f_swiftRuns(projectRoot, swiftFiles, skipped)) runs.push(item);
  if (!runs.length) {
    return Promise.resolve({
      skipped: true,
      reason: '本单无涉及测试用例，按声明的文件范围核验',
      ...(skipped.length ? { skippedFiles: skipped } : {}),
    });
  }
  return (async () => {
    // REQ-20261101-001：用例进度只读旁路——各组输出照旧全量攒内存（tail 证据链不变），顺带
    // 识别 TAP / Python / Swift 用例行：运行中经 onTestCase 逐条上报，结束时以 cases 汇总返回。
    const cases = f_createTestCaseTracker(onTestCase);
    const results = [];
    for (const run of runs) {
      const r = await f_spawnTestRun(projectRoot, run, { timeoutMs, onSpawn, cases });
      results.push(r);
      if (!r.ok) break; // 失败即停：失败文案写明是哪一组、哪条命令，后续组不再执行
    }
    const ok = results.every((r) => r.ok);
    const failed = results.find((r) => !r.ok) || null;
    const cmd = results.map((r) => r.cmd).join(' && ');
    const tailText = results.map((r) => [r.cmd, r.tail].filter(Boolean).join('\n')).join('\n');
    const tail = tailText.trim().split('\n').slice(-15).join('\n').slice(0, 2000);
    cases.flush();
    return {
      cmd,
      exitCode: failed ? failed.exitCode : 0,
      ok,
      timedOut: results.some((r) => r.timedOut) ? true : undefined,
      tail: tail || null,
      cases: cases.summary(),
      groups: results.map((r) => ({ runner: r.runner, cmd: r.cmd, exitCode: r.exitCode, ok: r.ok, ...(r.error ? { error: r.error } : {}) })),
      ...(skipped.length ? { skippedFiles: skipped } : {}),
    };
  })();
}

// 内部：包内协作——本单涉及文件按运行器分组（REQ-20261203-001；REQ-20261216-009 起 .ts 单列，
// REQ-20261218-001 起 python 组移除——.py 与范围外文件一样按「没有对应运行器」跳过）。
// 测试范围（i_isTestPath：i_resolveTestDirs 解析出的测试目录——BUG-20261217-019 起
// 项目配置声明并入同一解析）内按扩展名分 node /
// typescript / swift 三组；.ts 组的运行器按 TS 栈目录 lintest-info 唯一装配推导（显式声明优先，
// 清单 tsx 推断次之），推导不可用时该组文件逐个以「无法运行」原因记入 skipped（点名 tsx 与
// 文件），不产生命令组；JS 组运行器按 JS 栈目录唯一事实源一次推导（BUG-20261218-011，项目口径
// 声明加载器时前置同一加载器）；范围外的文件（文档、.sh 脚本等）与 .py 文件不执行，逐个带原因记入 skipped。
function f_groupRunnerFiles(projectRoot, files, tsTestCommand = '') {
  const testDirs = i_resolveTestDirs(projectRoot);
  // BUG-20261218-011：JS 组运行器按 JS 栈目录唯一事实源一次推导（与 TS 组运行器同形态）。
  const jsRunner = i_jsTestRunnerOf(projectRoot, { tsTestCommand });
  const js = [];
  const tsFiles = [];
  const swiftFiles = [];
  const skipped = [];
  for (const p of files) {
    if (!i_isTestPath(p, testDirs)) {
      skipped.push({ path: p, reason: '跳过：本单涉及文件，但没有对应的测试运行器' });
      continue;
    }
    const ext = path.extname(p).toLowerCase();
    if (['.js', '.mjs', '.cjs'].includes(ext)) js.push(p);
    else if (ext === '.ts') tsFiles.push(p);
    else if (ext === '.swift') swiftFiles.push(p);
    else skipped.push({ path: p, reason: `跳过：测试范围内的 ${ext || '无扩展名'} 文件没有对应运行器` });
  }
  let tsRunner = null;
  if (tsFiles.length) {
    tsRunner = i_tsTestRunnerOf(projectRoot, { tsTestCommand });
    if (!tsRunner.available) {
      for (const p of tsFiles) skipped.push({ path: p, reason: `无法运行：${tsRunner.error}。受影响文件：${p}` });
      tsRunner = null;
      tsFiles.length = 0;
    }
  }
  return { js, tsFiles, tsRunner, jsRunner, swiftFiles, skipped };
}

// 私有：TypeScript 用例组的运行命令（REQ-20261216-009）：整组一条
// `<命令> <加载器实参> --test <文件…>`，与 JS 组的多文件单命令形态同构，执行目录为项目根。
function f_tsRuns(tsFiles, tsRunner) {
  if (!tsFiles.length || !tsRunner) return [];
  const argv = [...tsRunner.args, ...tsFiles];
  return [{ runner: tsRunner.command, command: tsRunner.command, argv, cmd: `${tsRunner.command} ${argv.join(' ')}` }];
}

// 内部：包内协作——Swift 用例的运行命令（REQ-20261203-001）。SwiftPM 工程（根目录有
// Package.swift）推导测试目标后逐目标经受检目录模式路由的范围入口执行
//（REQ-20261216-012 SPEC-04：V1 `swift test --filter <目标>`、V2 `swift package
// --disable-sandbox atb-lintest --filter <目标>`）；目标名经 i_swiftTestTargetOf 统一推导——
// Package.swift 声明的测试 target（声明 path 目录含全部子目录）优先，推导不出沿缺省约定
// Tests/<目标名>/ 退化（仅纯 SwiftPM 工程生效——Xcode 混合工程缺省档不产出目录名，
// BUG-20261225-011；BUG-20261223-005：修复前只按路径首段推断，清单把 Tests 整体声明为目标
// 源码路径时，子目录文件会错拿目录名当目标）。推断不出目标、或非 SwiftPM 工程（Xcode 工程
// 需 scheme / destination，真实工程验证见条目 README「开发阶段补充验证与人工核对维度」）时按
// 「跳过并说明」处理，不冒充执行。
function f_swiftRuns(projectRoot, swiftFiles, skipped) {
  const runs = [];
  if (!swiftFiles.length) return runs;
  const swift = i_swiftModeOf(projectRoot);
  if (!swift.swiftpm) {
    for (const p of swiftFiles) skipped.push({ path: p, reason: '跳过：Swift 用例需要 Xcode 工程 scheme / destination 或 SwiftPM 包才能运行' });
    return runs;
  }
  const byTarget = new Map();
  for (const p of swiftFiles) {
    const target = i_swiftTestTargetOf(p, { root: projectRoot });
    if (!target) { skipped.push({ path: p, reason: '跳过：无法从路径推断 SwiftPM 测试目标（Package.swift 声明或任务设置声明未覆盖；Xcode 混合工程不按缺省目录名产出）' }); continue; }
    if (!byTarget.has(target)) byTarget.set(target, []);
    byTarget.get(target).push(p);
  }
  for (const [target] of byTarget) {
    const argv = i_swiftRangeArgsOf(swift.mode, target);
    runs.push({ runner: 'swift', command: 'swift', argv, cmd: ['swift', ...argv].join(' ') });
  }
  return runs;
}

// 私有：单组测试命令的异步执行（detached 进程组 + 超时整组终止 + 只读进度旁路）。
// BUG-20260918-004 / BUG-20260915-008 口径不变；REQ-20261203-001 起各组复用同一实现。
function f_spawnTestRun(projectRoot, run, { timeoutMs, onSpawn, cases }) {
  return new Promise((resolve) => {
    // detached + 进程组：测试运行器会派生执行子进程（孙进程），超时须整组终止——只杀运行器
    // 会留下孤儿测试进程占着 stdio 管道，close 事件等到测试自身结束才触发（假超时）。
    let child;
    try {
      child = spawn(run.command, run.argv, {
        cwd: projectRoot,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: process.platform !== 'win32',
      });
    } catch (e) {
      resolve({ runner: run.runner, cmd: run.cmd, exitCode: null, ok: false, error: String(e.message || e), tail: null });
      return;
    }
    if (typeof onSpawn === 'function') {
      try { onSpawn(child); } catch (error) { console.warn('onSpawn 回调执行失败（不影响测试执行）', error); }
    }
    const killGroup = () => {
      try {
        if (process.platform === 'win32') child.kill('SIGKILL');
        else process.kill(-child.pid, 'SIGKILL');
      } catch {
        try {
          child.kill('SIGKILL');
        } catch (error) {
          console.warn('补充终止测试进程失败（进程可能已自行退出，不阻断）', error); // 进程已退出时 kill 报 ESRCH，属预期竞态
        }
      }
    };
    let out = '';
    let errOut = '';
    let timedOut = false;
    let timer = null;
    const tail = () => `${out}\n${errOut}`.trim().split('\n').slice(-15).join('\n').slice(0, 2000);
    if (Number(timeoutMs) > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        killGroup();
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    }
    child.stdout.on('data', (c) => { out += c; cases.feed(`${run.cmd}:stdout`, c); });
    child.stderr.on('data', (c) => { errOut += c; cases.feed(`${run.cmd}:stderr`, c); });
    child.on('error', (e) => {
      if (timer) clearTimeout(timer);
      resolve({ runner: run.runner, cmd: run.cmd, exitCode: null, ok: false, error: String(e.message || e), tail: tail() || null });
    });
    // exit（非 close）：进程退出即结算，不被孤儿孙进程持有的 stdio 管道拖住
    child.on('exit', (code) => {
      if (timer) clearTimeout(timer);
      // REQ-20261222-003 SPEC-04：swift 组零匹配拦截——退出码 0 但输出没有任何用例执行记录
      //（✔/✘ 行级记录；「Test run with N tests」轮次汇总不是用例记录）时不得按通过写回
      // 复核记录，该组判失败并在 error 注明零匹配与所用命令（与合回验证 f_swiftZeroMatch
      // 的零匹配口径一致）。此前只看退出码，swift 零匹配的轮次被误判通过。
      const zeroMatch = code === 0 && !timedOut && run.runner === 'swift'
        && !i_swiftHasCaseRecords(`${out}\n${errOut}`);
      resolve({
        runner: run.runner,
        cmd: run.cmd,
        exitCode: code,
        ok: code === 0 && !timedOut && !zeroMatch,
        ...(zeroMatch ? { zeroMatch: true, error: `零匹配：本次执行结果中没有任何用例执行记录，不得按通过写回复核记录（所用命令：${run.cmd}）` } : {}),
        timedOut: timedOut ? true : undefined,
        tail: tail() || null,
      });
    });
  });
}

// BUG-20260918-004 确认/核验测试超时口径（与 server.mjs 批次执行同链路）：
// 挂起关联执行的 run.timeoutMin → 项目设置 settings.timeoutMin（调用方传入；本层不
// import dispatch-store——batch 层已引用本层，反向引入会成环）→ 默认 60 分钟。
// 取代历史硬编码（登记时 600_000 / 临时缓解 36_000_000）。run 读取容错：确认记录或
// 运行账本缺失（已闭环后遗留 / 账本被清理）按设置与默认口径回退，不阻断确认任务。
export function i_confirmTestTimeoutMs(dataDir, itemId, settingsTimeoutMin = null) {
  let run = null;
  const rec = i_confirmOf(dataDir, itemId);
  if (rec && rec.runId) {
    try {
      run = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'dispatch', 'runs', rec.runId, 'run.json'), 'utf8'));
    } catch { run = null; /* run 账本缺失：按设置/默认口径回退 */ }
  }
  const min = (run && run.timeoutMin) || settingsTimeoutMin || 60;
  return min * 60_000;
}

// BUG-20260915-003 统一候选范围（清单计数 / 文件表 / 核验 / 确认补交同源）：
// confirmScopeForRun 是唯一口径；本层按记录读取 run 并容错（run 缺失 / 非 git / 无快照
// 返回 null——呈现「待核对」，不显示误导性 0）。
function f_scopeOfRec(dataDir, projectRoot, rec) {
  const root = projectRoot || rec.projectRoot;
  if (!root || !rec.runId) return null;
  let run = null;
  try {
    run = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'dispatch', 'runs', rec.runId, 'run.json'), 'utf8'));
  } catch { return null; }
  try {
    return i_confirmScopeForRun({ dataDir, projectRoot: root, run });
  } catch { return null; }
}

const f_scopePaths = (scope) => (scope ? [...scope.attributed, ...scope.uncertain] : []);

// 已加载 run 的直接扫描（verify / continue 用；异常吞掉按无法扫描处理）
function f_scopeOfRun(dataDir, run, root) {
  try {
    return i_confirmScopeForRun({ dataDir, projectRoot: root, run });
  } catch { return null; }
}

// 核验原因（与面板分组计数同源）：先说总数与分组，再说归属待确认的处理要求。
function f_scopeReasons(scope) {
  const a = scope.attributed.length;
  const u = scope.uncertain.length;
  if (!a && !u) return [];
  const all = f_scopePaths(scope);
  const shown = all.slice(0, 5).map((x) => x.path).join('、');
  const reasons = [
    `仍有 ${a + u} 个候选路径未入库（本单可归属 ${a} · 归属待确认 ${u}）：${shown}${all.length > 5 ? ` 等 ${all.length} 个` : ''}——与面板计数同源`,
  ];
  if (u) reasons.push(`归属待确认 ${u} 个路径需人工选择「计入本次补交 / 排除」后才能确认补交范围（看板面板逐项选择）`);
  return reasons;
}

// REQ-20261110-002 本单涉及文件（人工确认测试复验的范围输入，只读）：两路取并集、去重、排序。
//   1) git 历史路：提交消息含本单编号的提交所触及的文件——自动收口提交、终端人工补交、
//      确认闭环授权补交的提交消息都含单号，天然命中；
//   2) 工作区路：仍留在工作区的本单候选路径（候选范围里的本单可归属 + 人工计入的归属待确认
//      路径；included 为 null 表示未经人工筛选、全部计入）与挂起记录账面（pendingManual、
//      heldGroups.test）。
// REQ-20261203-001：不再在此按 scripts/tests/ 前缀截断——本单涉及文件全量交给运行器分组
//（i_runProjectTestsAsync 内部按 i_isTestPath 与扩展名选运行器，范围外文件跳过并说明）。
// 只保留当前仍在工作区的文件——本单后来改名或删除的文件已无法运行（运行器找不到文件会以
// 退出码 1 结束，照带会让确认永远无法通过）。只做查询，不产生任何写入。
function f_involvedTestFiles(root, rec, scope, included) {
  const workspace = scope ? [...scope.attributed, ...scope.uncertain] : [];
  const candidates = new Set([
    ...i_itemTouchedPaths(root, rec.itemId),
    ...workspace.filter((x) => !included || included.has(x.path)).map((x) => x.path),
    ...(rec.pendingManual || []),
    ...((rec.heldGroups && rec.heldGroups.test) || []),
  ]);
  return [...candidates]
    .filter((p) => typeof p === 'string' && fs.existsSync(path.join(root, p)))
    .sort();
}

// 私有：复验测试失败文案（REQ-20261203-001：写明是哪一组、哪条命令；REQ-20261222-003
// SPEC-04：组级 error 注记随文案带出——swift 零匹配拦截的结论注明零匹配与所用命令）。
function f_testFailReason(test) {
  const groups = Array.isArray(test.groups) ? test.groups.filter((g) => g && g.ok === false) : [];
  const detail = groups.length
    ? `；失败组：${groups.map((g) => `${g.runner}（${g.cmd} 退出码 ${g.exitCode ?? '—'}）${g.error ? `：${g.error}` : ''}`).join('、')}`
    : '';
  return `测试未通过（${test.cmd} 退出码 ${test.exitCode}）${detail}：提交后内容验证失败`;
}

// 重新核验（人工入口，幂等可重试）：重算候选范围 + 可选跑测试；结果落账本与卡片。
// 「人工已在终端补交」在此被识别：剩余路径为空且 git 历史含本单号提交即核验通过方向。
// BUG-20260915-003：重新核验 = 人工重新核对——指纹基线刷新为当前候选内容，其后的确认
// 绑定最新所见（内容变化 → 确认拦截 → 重新核验 → 确认 的闭环入口）。
// BUG-20260915-008：改为 async（测试复验用异步执行器，服务进程事件循环保持响应）；
// onStage 回调上报阶段（'verify' → 'test'），testRunner 可注入替身（测试/直连调用），
// 缺省用 runProjectTestsAsync；结果与账本口径与同步版完全一致。
// REQ-20261110-002：测试复验只跑本单涉及用例（f_involvedTestFiles 现算；候选已清零，所以这里
// 实际贡献的是 git 历史 + 挂起账面两处），testRunner 签名 (projectRoot, testFiles)。
export async function i_verifyCommitConfirm(dataDir, itemId, { projectRoot, runTests = false, by = 'human', onStage = null, testRunner = null } = {}) {
  const emit = (stage) => { if (typeof onStage === 'function') { try { onStage(stage); } catch (error) { console.warn(`进度回调 ${stage} 执行失败（不影响核验）`, error); } } };
  emit('verify');
  const rec = f_requireDevelopWaiting(dataDir, itemId);
  // BUG-20260922-004：resolved 后的重复核验幂等跳过——已闭环记录不再被核验结果覆写。
  if (rec.state === 'resolved') {
    return { ok: true, idempotent: true, itemId, batchId: rec.batchId };
  }
  const run = f_requireRun(dataDir, rec);
  const root = projectRoot || rec.projectRoot;
  const scope = root ? f_scopeOfRun(dataDir, run, root) : null;
  const paths = f_scopePaths(scope);
  const reasons = scope ? f_scopeReasons(scope)
    : ['无法归因核验（非 git 仓库 / 缺少预留时工作区快照）：请人工在终端核对提交后重试'];
  let test = null;
  if (scope && !paths.length && runTests) {
    emit('test');
    const testFiles = f_involvedTestFiles(root, rec, scope, null);
    test = await (testRunner ? testRunner(root, testFiles) : i_runProjectTestsAsync(root, { testFiles }));
    if (!test.skipped && !test.ok) {
      reasons.push(f_testFailReason(test));
    }
  }
  const ok = reasons.length === 0;
  const verifiedEvent = f_event('verified', by, ok
    ? '核验通过（指纹基线刷新为当前内容）'
    : `核验未通过（${reasons.length} 项；指纹基线刷新为当前内容）`);
  // BUG-20260922-004 过期写回守卫：await 测试期间记录被并发更新（人工确认 resolved /
  // 重启留痕 / 归档重开新一轮）→ 不整写回——resolved 幂等跳过，其余过期形态明确拒绝；
  // 仍 waiting 同轮 → 以盘上最新记录为基座合并（并发留痕事件保留）。
  const cur = i_confirmOf(dataDir, itemId);
  if (cur && cur.state === 'resolved') {
    return { ok: true, idempotent: true, itemId, batchId: cur.batchId };
  }
  const staleReason = f_staleWriteBackReason(cur, rec);
  if (staleReason) return { ok: false, itemId, reasons: [staleReason] };
  const merged = { ...cur };
  if (scope) {
    merged.fingerprint = { version: 1, files: i_pathStates(root, paths.map((x) => x.path)) };
  }
  merged.verify = {
    lastCheckAt: new Date().toISOString(),
    ok,
    reasons,
    remaining: paths.map((x) => x.path),
    test: test || undefined,
  };
  merged.events = [...(cur.events || []), verifiedEvent];
  i_saveConfirmRecord(dataDir, itemId, merged);
  i_renderConfirmDoc(dataDir, itemId, merged.title);
  // 核验事件写入不再污染指纹基线（BUG-20260918-003：留痕在 runtime/，git 不可见），
  // 单次落账即绑定人工所见内容。
  return { ok, reasons, remaining: paths.map((x) => x.path), test };
}

// 保持挂起（人工专属）：保留现场与队列暂停，记录处理说明；取消队列须另走显式终止/恢复。
export function i_keepConfirm(dataDir, itemId, { note = '', by = 'human' } = {}) {
  const rec = f_requireWaiting(dataDir, itemId);
  note = f_cleanText(note);
  if (f_clipped(note) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`处理说明过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）`);
  rec.keepNote = note || null;
  rec.events.push(f_event('kept', by, note || '保持挂起：现场与队列暂停保留'));
  i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, rec.title);
  return { ok: true, itemId, state: rec.state };
}

// BUG-20261128-006 解除挂起（人工专属）：不核验、不补交、不跑测试，直接作废一条「待人工确认提交」。
// 适用场景：这一轮不再补交（例如条目将被退回已计划重新排队）。此前面板只有 关闭 / 保持挂起 /
// 重新核验 / 确认并继续——后两者都会重跑合回前验证，实现没完成时必然失败，没有任何入口能关掉
// 这条挂起，整个项目的派发与认领都被它卡住。
// 结果：记录转 cancelled 并追加一条 cancelled 事件（操作者 + 处理说明），原因与 Git 失败原文保留；
// 条目状态不变（仍为开发中），后续由人工决定「退回已计划」或「确认完成」。返回 batchId 供调用方
// 恢复队列暂停。幂等：已作废的记录再次解除按成功返回，不重复追加事件。
// 拒绝：没有记录；非提交挂起（分析问题请作答确认或随进入已计划闭环）；已闭环（已确认恢复）无需解除。
export function i_releaseCommitConfirm(dataDir, itemId, { note = '', by = 'human' } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有挂起确认记录（atb confirm list 查看全部）`);
  if (rec.kind !== 'develop') {
    throw new i_AtbError(
      `${itemId} 的挂起是「${i_BLOCK_TYPE_LABEL[rec.blockType] || rec.blockType}」：只有「${i_BLOCK_TYPE_LABEL.commit}」可以解除挂起` +
      '（分析问题请作答后确认继续，或作废该记录）'
    );
  }
  if (rec.state !== 'waiting' && rec.state !== 'cancelled') {
    throw new i_AtbError(
      `${itemId} 的待人工确认提交已闭环（${i_CONFIRM_STATE_LABEL[rec.state] || rec.state}），无需解除挂起`
    );
  }
  note = f_cleanText(note);
  if (f_clipped(note) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`处理说明过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）`);
  const r = i_cancelCommitConfirm(dataDir, itemId, { by, note });
  return { ok: true, itemId, state: 'cancelled', idempotent: r.outcome === 'already-cancelled', batchId: r.batchId };
}

// REQ-20261220-004 SPEC-04 退回修改（人工专属）：人工查看受保护差异后选择退回并填写原因——
// 挂起记录作废（确认闭环关闭、队列不再被本条目阻塞），条目保持开发中、工作区现场原样保留，
// 开发方可修改后重新上报；退回留痕条目历史（谁退回、原因、时间）。仅受保护路径挂起提供本
// 处置：普通合回失败挂起没有「退回修改」语义，仍走既有「解除挂起」（i_releaseCommitConfirm）。
export function i_returnProtectedConfirm(dataDir, itemId, { reason = '', by = 'human' } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有挂起确认记录（atb confirm list 查看全部）`);
  if (rec.kind !== 'develop') {
    throw new i_AtbError(`${itemId} 的挂起是「${i_BLOCK_TYPE_LABEL[rec.blockType] || rec.blockType}」：只有受保护路径提交挂起可以退回修改`);
  }
  if (rec.state !== 'waiting') {
    throw new i_AtbError(`${itemId} 的待人工确认提交已闭环（${i_CONFIRM_STATE_LABEL[rec.state] || rec.state}），无需退回`);
  }
  if (!rec.protectedBlock) {
    throw new i_AtbError(`${itemId} 的挂起不是受保护路径拦截（无受保护改动清单）：请走「解除挂起」或「确认并继续」`);
  }
  reason = f_cleanText(reason);
  if (!reason) throw new i_AtbError('退回修改必须填写原因：人工看过差异后说明为什么退回（≤200 字）');
  if (f_clipped(reason) > i_REASON_MAX_CHARS) throw new i_AtbError(`退回原因过长（≤${i_REASON_MAX_CHARS} 字）`);
  // 留痕先行（谁退回、原因、时间）；留痕失败不阻断退回——挂起必须能关掉，避免记录无法闭环。
  try {
    f_appendItemHistory(dataDir, itemId, { by, note: `退回修改受保护改动：${reason}` });
  } catch (e) {
    console.warn(`退回修改历史留痕失败（不影响退回）：${e.message}`);
  }
  const r = i_cancelCommitConfirm(dataDir, itemId, { by, note: `退回修改：${reason}` });
  return { ok: true, itemId, state: 'cancelled', idempotent: r.outcome === 'already-cancelled', batchId: r.batchId };
}

// 确认并继续（人工专属，C05–C08；BUG-20260915-003 范围收口）：
// 1) 指纹绑定核验：确认携带声明/上次核验时指纹；脏→脏内容变 → 过期保持挂起；脏→clean
//    （终端已补交）放行；
// 2) 候选范围与归属选择（与核验/面板同源）：include 显式携带归属待确认中「计入」的路径；
//    未携带（CLI / 旧入口）默认只计入已声明 pendingManual/暂扣路径——全局文件不静默并入；
//    声明/上次核对后新增的归属待确认路径未经核对 → 拦截要求先重新核验（不遗漏文件）；
// 3) 授权补交：本单可归属 + 已计入的归属待确认路径整文件提交（幂等，不重复提交）；
// 4) 完整性 + 测试复验：确认范围内路径清零且（有涉及用例时）涉及用例运行通过才放行
//    （REQ-20261110-002：只跑本单涉及用例，不再全量 npm test；无涉及用例按 skipped 跳过）；
// 5) 全过 → 记录 resolved（补交 hash 落账），返回 batchId 供调用方恢复队列。
// 任一失败：保持挂起并逐项说明原因（可重新核验 / 修正后重试）。幂等：已 resolved 直接成功返回。
// BUG-20260922-004 过期写回守卫：await 测试复验期间记录被并发更新（人工经其他入口确认 /
// 重启留痕 / 归档重开新一轮）时，过期内存副本不整写回——resolved 幂等返回、其余过期拒绝、
// 仍 waiting 同轮以最新记录为基座合并（并发事件保留），杜绝 resolved 回退 waiting 与事件丢失。
// BUG-20260915-008：改为 async（测试复验用异步执行器）+ onStage 阶段回调
// （'verify' → 'supplement' → 'test' → 'restore'，未走到的阶段不上报）；
// testRunner 可注入替身，缺省用 runProjectTestsAsync；结果与账本口径与同步版完全一致。
// REQ-20261110-002：testRunner 签名 (projectRoot, testFiles)，testFiles 为授权补交之后现算的
// 本单涉及用例文件。
export async function i_confirmCommitContinue(dataDir, itemId, { projectRoot = null, fingerprint: i_fingerprint = null, note = '', by = 'human', runTests = true, include = null, onStage = null, testRunner = null } = {}) {
  const emit = (stage) => { if (typeof onStage === 'function') { try { onStage(stage); } catch (error) { console.warn(`进度回调 ${stage} 执行失败（不影响确认）`, error); } } };
  const rec = f_requireDevelopWaiting(dataDir, itemId);
  if (rec.state === 'resolved') {
    return { ok: true, idempotent: true, itemId, batchId: rec.batchId };
  }
  // BUG-20260922-004：本任务新增事件 = 装载时事件长度之后的增量；写回时与盘上最新事件
  // 合并（并发追加的留痕不丢），不再整写回装载副本。
  const baseEventsLen = rec.events.length;
  emit('verify');
  const root = projectRoot || rec.projectRoot;
  if (!root) throw new i_AtbError('确认补交需要项目根目录（projectRoot）参数');
  const run = f_requireRun(dataDir, rec);
  const wtRun = run.worktree?.path ? run.worktree : i_readWorktree(dataDir, itemId);
  const reasons = [];
  // 指纹比对（未携带指纹 = 无效确认：必须绑定人工所见内容版本）
  const carried = i_fingerprint && i_fingerprint.files && typeof i_fingerprint.files === 'object'
    ? i_fingerprint.files : null;
  if (!carried) {
    reasons.push('确认未携带内容指纹（无效确认）：请刷新卡片核对当前差异后重试');
  } else {
    const now = i_pathStates(root, Object.keys(rec.fingerprint.files));
    const terminalSupplement = [];
    for (const [p, was] of Object.entries(rec.fingerprint.files)) {
      const cur = now[p];
      if (cur === was) continue;
      if (cur === 'clean' && was !== 'clean') { terminalSupplement.push(p); continue; } // 人工已在终端补交
      if (was === 'clean' && cur !== 'clean') reasons.push(`路径 ${p} 在确认后出现新的未提交改动（内容已变）`);
      else reasons.push(`路径 ${p} 内容已变（确认时所见与当前不一致），请重新核对差异`);
    }
    if (terminalSupplement.length) {
      rec.events.push(f_event('terminal-supplement', by, `人工已在终端补交：${terminalSupplement.slice(0, 5).join('、')}`));
    }
  }
  // BUG-20260915-003：候选范围与归属选择（本单可归属 + 归属待确认中计入的路径）
  const scope = f_scopeOfRun(dataDir, run, root);
  const declared = new Set([
    ...(rec.pendingManual || []),
    ...(rec.heldGroups ? [...(rec.heldGroups.test || []), ...(rec.heldGroups.biz || [])] : []),
  ]);
  const explicit = Array.isArray(include);
  const includeSet = new Set((explicit ? include : [...declared]).filter(Boolean));
  if (!wtRun && scope == null) {
    reasons.push('无法归因确认补交（非 git 仓库 / 缺少预留时工作区快照 / 状态不可读）：请人工在终端核对提交后重试');
  } else if (!wtRun) {
    // 声明/上次核对后新增的归属待确认路径：未经人工核对不得确认（防静默遗漏）
    const fpFiles = (rec.fingerprint && rec.fingerprint.files) || {};
    for (const x of scope.uncertain) {
      if (!(x.path in fpFiles)) {
        reasons.push(`路径 ${x.path} 为新的归属待确认改动（确认前未核对）：请先「重新核验」核对最新差异后再确认`);
      }
    }
  }
  // REQ-20261125-005：工作区运行的确认并继续 = 重试合回（SPEC-05）——替代快照归因补交
  //（看板目录里没有本单改动，快照补交无从谈起）。失败保持挂起并说明原因；成功后走下方
  // resolved 收尾（supplement 字段记录合回提交）。
  let supplement = null;
  let supplementError = null;
  if (wtRun && !reasons.length) {
    emit('supplement');
    // BUG-20261210-001：合回走异步孪生——合回前验证（lint 与登记用例）spawn 后台执行，不在服务
    // 事件循环上同步跑；本函数本就 async 且由看板后台任务 await，接口照常立即返回任务句柄。
    // REQ-20261220-004 SPEC-03：受保护路径挂起的「确认合回」= 人工看过差异后重试合回——以
    // allowProtected 越过受保护路径拦截（其余核验照常）；失败保持挂起（确认记录不丢）。
    const merged = await i_mergeBackAsync({ dataDir, projectRoot: root, itemId, run, ...(rec.protectedBlock ? { allowProtected: true } : {}) });
    if (merged.status !== 'committed') {
      // BUG-20261224-006：重试合回被受保护路径 / ESLint 配置拦截时，拦截结果同步回写确认记录
      //（此前只落工作区运行记录，确认记录始终不带块）——记录带块后，看板既有渲染（按
      // d.protectedBlock 出牌）自动出现受保护差异表与「确认合回」按钮，人工才有确认入口，
      // 下一次确认合回即以 allowProtected 重入。普通失败（lint、用例红灯、冲突等）返回值不带块，
      // 不写记录（块只在「这次失败确实是受保护拦截」时出现）；已有块的记录（首次即拦截挂起）
      // 不被非受保护失败触碰，块原样保留。块结构与 i_declareCommitConfirm 声明口径一致，
      // at 取拦截结果的记录时间（与工作区记录同一来源，仅落账供排查）。
      if (merged.protectedBlock) {
        rec.protectedBlock = {
          listPath: merged.protectedBlock.listPath || null,
          unparsable: Boolean(merged.protectedBlock.unparsable),
          builtins: [...(merged.protectedBlock.builtins || [])],
          ...(merged.protectedBlock.parseError ? { parseError: String(merged.protectedBlock.parseError) } : {}),
          files: (merged.protectedBlock.files || []).map((f) => ({ path: f.path, adds: f.adds ?? null, dels: f.dels ?? null, kind: f.kind || '修改' })),
          others: [...(merged.protectedBlock.others || [])],
          at: merged.protectedBlock.at || new Date().toISOString(),
        };
        rec.events.push(f_event('confirm-rejected', by, '本轮重试合回被受保护路径拦截，已把受保护改动清单写入确认记录'));
      }
      reasons.push(`合回重试失败：${merged.reason || '未知原因'}`);
    } else {
      supplement = { status: 'committed', commits: (merged.commits || []).map((c) => ({ hash: c.hash, subject: c.subject })) };
      // SPEC-03：确认合回留痕条目历史（谁确认、确认了哪些受保护文件、时间）；失败不影响合回结果。
      if (rec.protectedBlock) {
        try {
          const protectedFiles = (rec.protectedBlock.files || []).map((f) => f.path).join('、');
          f_appendItemHistory(dataDir, itemId, {
            by,
            note: `确认合回受保护改动（受保护文件 ${protectedFiles || '—'}；连同普通改动整体按分组流程入库）`,
          });
        } catch (e) {
          console.warn(`确认合回历史留痕失败（不影响确认）：${e.message}`);
        }
      }
    }
    // 运行账本的工作区状态随合回结果落账（成功 merged / 失败 merge-failed），运行记录据此展示
    try {
      run.worktree = { ...wtRun, state: merged.worktreeState };
      if (run.executor === 'manual' || rec.runId === `manual-${itemId}`) {
        i_saveManualRunResult(dataDir, itemId, merged, run.worktree);
      } else {
        i_writeJsonAtomic(path.join(dataDir, 'runtime', 'dispatch', 'runs', rec.runId, 'run.json'), run);
      }
    } catch (e) {
      // 账本更新失败不影响确认结论（状态以工作区记录为准），记录不吞
      console.warn(`合回后更新运行账本的工作区状态失败（不影响确认）：${e.message}`);
    }
  }
  if (!wtRun && !reasons.length && scope != null) {
    emit('supplement');
    const options = { dataDir, projectRoot: root, run, include: [...includeSet] };
    supplement = i_supplementCommitForRun(options);
    if (supplement.status === 'failed') {
      const cleanup = i_clearStaleIndexLock(root, supplement.errorFull);
      if (cleanup) {
        rec.events.push(f_event('stale-lock-cleared', by, cleanup));
        supplement = i_supplementCommitForRun({ ...options, summaryNote: cleanup });
      }
    }
    if (supplement.status === 'failed') {
      supplementError = { summary: supplement.reason, full: supplement.errorFull };
      reasons.push(`补交失败：${supplement.reason}`);
    }
  }
  // 完整性 + 测试复验（只按确认范围：本单可归属 + 已计入；排除项保留工作区不算未入库）。
  // REQ-20261125-005：工作区合回分支已完成快进合回，不再做快照口径的完整性复验。
  let test = null;
  if (!reasons.length && !wtRun && scope != null) {
    const after = f_scopeOfRun(dataDir, run, root);
    const left = after ? [
      ...after.attributed,
      ...after.uncertain.filter((x) => includeSet.has(x.path)),
    ] : [];
    if (left.length) {
      const shown = left.slice(0, 5).map((x) => x.path).join('、');
      reasons.push(`仍有 ${left.length} 个确认范围内路径未入库：${shown}${left.length > 5 ? ` 等 ${left.length} 个` : ''}`);
    } else if (runTests) {
      emit('test');
      // REQ-20261110-002：授权补交之后才算涉及用例——补交提交的消息含单号，其测试文件经 git 历史路并入
      const testFiles = f_involvedTestFiles(root, rec, after, includeSet);
      test = await (testRunner ? testRunner(root, testFiles) : i_runProjectTestsAsync(root, { testFiles }));
      if (!test.skipped && !test.ok) {
        reasons.push(f_testFailReason(test));
      }
    }
  }
  note = f_cleanText(note);
  if (f_clipped(note) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`处理说明过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）`);
  if (reasons.length) {
    const rejectedEvent = f_event('confirm-rejected', by, reasons[0].slice(0, 120));
    // BUG-20260922-004 过期写回守卫：await 期间记录已被并发更新——人工已确认恢复（resolved）
    // 时本次拒绝幂等成功返回（不复活 waiting、不抹 confirmed 事件）；其余过期形态明确拒绝
    // 不写回；仍 waiting 同轮 → 以最新记录为基座合并（并发留痕保留）。
    const cur = i_confirmOf(dataDir, itemId);
    if (cur && cur.state === 'resolved') {
      return { ok: true, idempotent: true, itemId, batchId: cur.batchId };
    }
    const staleReason = f_staleWriteBackReason(cur, rec);
    if (staleReason) return { ok: false, itemId, reasons: [staleReason] };
    const merged = {
      ...cur,
      // BUG-20261224-006：显式携带内存里新回写的受保护块——cur 是盘上旧副本（本次重试拦截
      // 之前保存、没有这个块），不显式带会被 ...cur 展开抹掉（BUG-20260922-004 的合并语义
      // 不变，仅新增这个显式键）；内存没有块时不带键，盘上已有块（首次即拦截挂起）原样保留。
      ...(rec.protectedBlock ? { protectedBlock: rec.protectedBlock } : {}),
      ...(supplementError ? { error: supplementError } : {}),
      verify: {
        lastCheckAt: new Date().toISOString(), ok: false, reasons,
        remaining: [], test: test || undefined,
      },
      events: [...(cur.events || []), ...rec.events.slice(baseEventsLen), rejectedEvent],
    };
    i_saveConfirmRecord(dataDir, itemId, merged);
    i_renderConfirmDoc(dataDir, itemId, merged.title);
    return { ok: false, itemId, reasons };
  }
  const nowIso = new Date().toISOString();
  emit('restore');
  // 补交结果（内存口径）：有补交 hash 落账；无待补交路径如实说明（人工可能已在终端补交）
  let supplementValue = rec.supplement || null;
  if (supplement && Array.isArray(supplement.commits) && supplement.commits.length) {
    supplementValue = { commits: supplement.commits, at: nowIso, by };
  } else if (!supplementValue) {
    supplementValue = { commits: [], at: nowIso, by, note: '无可归因待补交路径（可能已由人工在终端补交）' };
  }
  const confirmedEvent = f_event('confirmed', by, `确认并继续：${(supplementValue.commits || []).length} 组补交，核验通过，恢复队列`);
  // BUG-20260922-004 过期写回守卫：同失败路径——resolved 幂等返回 / 过期拒绝 / 同轮合并，
  // 绝不把已确认（resolved）记录回退成 waiting 或抹掉并发事件。
  const cur = i_confirmOf(dataDir, itemId);
  if (cur && cur.state === 'resolved') {
    return {
      ok: true, idempotent: true, itemId, batchId: cur.batchId,
      supplementCommits: ((cur.supplement && cur.supplement.commits) || []).map((c) => c.hash),
    };
  }
  const staleReason = f_staleWriteBackReason(cur, rec);
  if (staleReason) return { ok: false, itemId, reasons: [staleReason] };
  const merged = {
    ...cur,
    supplement: supplementValue,
    verify: {
      lastCheckAt: nowIso, ok: true, reasons: [], remaining: [], test: test || undefined,
    },
    state: 'resolved',
    resolvedAt: nowIso,
    events: [...(cur.events || []), ...rec.events.slice(baseEventsLen), confirmedEvent],
  };
  i_saveConfirmRecord(dataDir, itemId, merged);
  i_renderConfirmDoc(dataDir, itemId, merged.title);
  return {
    ok: true, itemId, batchId: merged.batchId,
    supplementCommits: (merged.supplement.commits || []).map((c) => c.hash),
  };
}

function f_requireWaiting(dataDir, itemId) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有挂起确认记录（atb confirm list 查看）`);
  if (rec.state !== 'waiting') {
    throw new i_AtbError(`${itemId} 挂起确认当前为 ${rec.state}（${i_CONFIRM_STATE_LABEL[rec.state] || rec.state}），无需人工操作`);
  }
  return rec;
}

function f_requireDevelopWaiting(dataDir, itemId) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec || rec.kind !== 'develop') throw new i_AtbError(`${itemId} 没有待人工确认提交的挂起记录`);
  if (rec.state === 'resolved') return rec; // 幂等入口（verify / continue）
  if (rec.state !== 'waiting') {
    throw new i_AtbError(`${itemId} 提交挂起当前为 ${rec.state}，无需确认`);
  }
  return rec;
}

// BUG-20260922-004 过期写回守卫（丢失更新防护）：verify / continue 在 await 测试复验期间
// 持有任务开始时装载的内存副本；期间记录可能已被并发更新——人工经其他入口（服务重启后的
// 新进程 / 另一任务 / CLI 视图触发的操作）确认 resolved、重启恢复留痕 task-interrupted、
// 或闭环后归档重开新一轮。旧副本无差别整写回（saveConfirmRecord 整体替换）会把 resolved
// 回退成 waiting 并抹掉并发追加的事件（丢失更新，即本缺陷形态）。写回前以盘上最新记录
// 做三方判定，返回拒绝原因（null = 未过期，可合并写回）：
//   · 记录缺失 / 轮次或声明时间已变 → 过期拒绝（不覆盖新一轮现场）；
//   · 状态已离开 waiting（resolved / cancelled / closed-done）→ 过期拒绝（终态不回退；
// REQ-20261125-005：工作区合回成功后关闭该条目的「待人工确认提交」挂起（SPEC-05）。
// 只处理 develop 类挂起；没有记录 / 已 resolved 时幂等成功。补交字段如实记录合回提交。
export function i_resolveConfirmAfterMerge(dataDir, itemId, { by = 'system', commits = [] } = {}) {
  const cur = i_confirmOf(dataDir, itemId);
  if (!cur || cur.kind !== 'develop') return { ok: true, idempotent: true, itemId };
  if (cur.state === 'resolved') return { ok: true, idempotent: true, itemId, batchId: cur.batchId };
  const nowIso = new Date().toISOString();
  const merged = {
    ...cur,
    supplement: {
      commits,
      at: nowIso,
      by,
      note: '独立工作区合回成功（重试合回入口）',
    },
    verify: { lastCheckAt: nowIso, ok: true, reasons: [], remaining: [] },
    state: 'resolved',
    resolvedAt: nowIso,
    events: [...(cur.events || []), f_event('confirmed', by, `重试合回成功：工作区已合回并删除（${commits.length} 组提交），关闭待人工确认`)],
  };
  i_saveConfirmRecord(dataDir, itemId, merged);
  i_renderConfirmDoc(dataDir, itemId, merged.title);
  return { ok: true, itemId, batchId: merged.batchId };
}

//     调用方对 resolved 另行走幂等成功口径，绝不复活 waiting）。
function f_staleWriteBackReason(cur, base) {
  if (!cur) return '确认记录已不存在（可能已归档重开新一轮）：本次过期结果不写回，请按最新记录操作';
  if ((cur.round || 1) !== (base.round || 1)
    || String(cur.declaredAt || '') !== String(base.declaredAt || '')) {
    return '确认记录已归档重开新一轮：本次过期结果不写回，请按新一轮记录操作';
  }
  if (cur.state !== 'waiting') {
    return `确认记录已被并发更新为「${i_CONFIRM_STATE_LABEL[cur.state] || cur.state}」：本次过期结果不写回（不回退已确认状态）`;
  }
  return null;
}

// run 读取（含 projectRoot 便于核验；dispatch run 与账本解耦读取）
function f_requireRun(dataDir, rec) {
  const i_runFile = path.join(dataDir, 'runtime', 'dispatch', 'runs', rec.runId, 'run.json');
  let run = null;
  try {
    run = JSON.parse(fs.readFileSync(i_runFile, 'utf8'));
  } catch {
    throw new i_AtbError(`找不到挂起关联的运行记录：${rec.runId}（dispatch/runs/）`);
  }
  return run;
}

// BUG-20260915-008 运行中任务中断留痕（服务重启恢复时调用）：任务账本已标记 interrupted，
// 确认记录同步留痕事件——挂起保持 waiting、结果未落账的状态明确可辨（人工可重新核验/确认），
// 不出现「测试跑完但确认没落账」的中间态。无确认记录（已闭环后遗留）返回 false 不动作。
export function i_noteConfirmTaskInterrupted(dataDir, itemId, note) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) return false;
  rec.events.push(f_event('task-interrupted', 'system', f_cleanText(note).slice(0, 120) || '服务重启，运行中的核验/确认任务已中断'));
  i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, rec.title);
  return true;
}

// ---------- 分析侧：声明 / 作答 / 确认 ----------

export function i_declareAnalysisConfirm(dataDir, { itemId, runId, batchId, reason = '', background = '', questions = [], by = null }) {
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const st = i_readStatus(dir);
  const qsIn = Array.isArray(questions) ? questions : [];
  if (!qsIn.length) throw new i_AtbError('分析挂起必须携带至少一个待人工确认问题');
  if (qsIn.length > i_CONFIRM_MAX_QUESTIONS) throw new i_AtbError(`问题最多 ${i_CONFIRM_MAX_QUESTIONS} 项（收到 ${qsIn.length} 项）`);
  const seen = new Set();
  const qs = qsIn.map((q, i) => {
    const text = f_cleanText(q && q.text);
    if (!text) throw new i_AtbError(`第 ${i + 1} 项问题文本不能为空`);
    if (f_clipped(text) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`问题过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）：${text.slice(0, 20)}…`);
    let id = f_cleanText(q.id) || `q${i + 1}`;
    if (seen.has(id)) id = `q${i + 1}`;
    seen.add(id);
    const options = (Array.isArray(q.options) ? q.options : []).map((o) => {
      const label = f_cleanText(o && o.label);
      if (!label) throw new i_AtbError(`${id} 选项文本不能为空`);
      return {
        label,
        impact: f_cleanText(o && o.impact) || null,
        recommended: Boolean(o && o.recommended),
      };
    });
    return {
      id, text,
      required: q.required === false ? false : true,
      options,
      answer: null, answeredAt: null, answeredBy: null, note: null,
    };
  });
  reason = f_cleanText(reason);
  if (!reason) throw new i_AtbError('分析挂起必须携带 reason（≤200 字短句说明阻塞原因）');
  if (f_clipped(reason) > i_REASON_MAX_CHARS) throw new i_AtbError(`reason 过长（≤${i_REASON_MAX_CHARS} 字）`);
  background = f_cleanText(background);
  if (f_clipped(background) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`background 过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）`);
  // 活动轮（waiting 未答 / confirmed 已回传续跑未收尾）重新声明 = 问题清单更新：旧轮整体归档
  // （人工已答内容留痕可追溯），开新一轮并刷新版本绑定（旧确认自然过期，C19）。校验全部通过
  // 后才归档，非法入参不破坏在答现场。
  // BUG-20261129-005：上一轮已由人工确认续跑时，逐字相同的问题沿用已确认答案——重新领取的
  // 子代理若再挂起，不必让人工把答过的题重答一遍。只认「已确认」的轮次：仅有草稿（未确认）
  // 的答案不算定论，不沿用；改了措辞的问题算新问题，答案留空待人工作答。
  const cur = i_confirmOf(dataDir, itemId);
  let carriedCount = 0;
  if (cur) {
    if (cur.kind === 'analyze' && cur.state === 'confirmed') {
      const confirmedByText = new Map((cur.questions || []).map((q) => [q.text, q]));
      for (const q of qs) {
        const prev = confirmedByText.get(q.text);
        if (prev && (prev.answer || '').trim()) {
          q.answer = prev.answer;
          q.answeredAt = prev.answeredAt || null;
          q.answeredBy = prev.answeredBy || null;
          q.note = prev.note || null;
          q.carriedFromRound = cur.round || 1;
          carriedCount += 1;
        }
      }
    }
    i_archiveConfirmRecord(dataDir, itemId);
  }
  const rounds = i_readConfirms(dataDir).archived[itemId] || [];
  const now = new Date().toISOString();
  // 文档指纹绑定（C19）：确认时重算比对，声明后被编辑即过期须重新确认
  let docsFp = null;
  try {
    docsFp = f_fingerprintOfDocs(dir);
  } catch { docsFp = null; }
  const rec = {
    state: 'waiting',
    round: rounds.length + 1,
    kind: 'analyze',
    blockType: 'analysis',
    itemId,
    title: st.title || itemId,
    runId: runId || null,
    batchId: batchId || null,
    owner: null,
    declaredAt: now,
    declaredBy: by || i_actor(),
    reason: reason.slice(0, i_REASON_MAX_CHARS),
    legacy: false,
    background: background || null,
    questions: qs,
    docsFingerprint: docsFp,
    confirmedAt: null,
    events: [f_event('declared', by || i_actor(), reason.slice(0, 120))],
  };
  rec.questionsVersion = i_questionsVersionOf(rec);
  if (carriedCount) rec.events.push(f_event('answers-carried', 'system', `沿用第 ${cur.round || 1} 轮已确认答案 ${carriedCount} 项`));
  const saved = i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, st.title);
  return { ...saved, carriedCount };
}

// 文档指纹（分析侧绑定）：README + design + test-cases + ui-demo 内容 sha1（与 refine 指纹同文件集口径）
function f_fingerprintOfDocs(dir) {
  const files = ['README.md', 'design.md', 'test-cases.md', 'ui-demo.html'];
  const h = crypto.createHash('sha1');
  for (const name of files) {
    let content = null;
    try { content = fs.readFileSync(path.join(dir, name), 'utf8'); } catch { content = null; } // 文档缺失：指纹按 <missing> 口径计入
    h.update(name); h.update('\u0000');
    h.update(content == null ? '<missing>' : content); h.update('\u0001');
  }
  return h.digest('hex');
}

// 作答（人工专属；支持部分作答草稿——保存草稿不解除阻塞）
export function i_answerAnalysisConfirm(dataDir, itemId, { answers = [], by = 'human' } = {}) {
  const rec = f_requireWaiting(dataDir, itemId);
  if (rec.kind !== 'analyze') throw new i_AtbError(`${itemId} 的挂起为提交核验型（${i_BLOCK_TYPE_LABEL.commit}），不作答问题`);
  const list = Array.isArray(answers) ? answers : [];
  if (!list.length) throw new i_AtbError('作答必须携带 answers: [{ q, text, note? }]（逐项作答，支持草稿）');
  const byId = new Map(rec.questions.map((q) => [q.id, q]));
  for (const a of list) {
    const q = byId.get(String(a && a.q || ''));
    if (!q) {
      throw new i_AtbError(`未知问题：${a && a.q}（本单问题号：${rec.questions.map((x) => x.id).join(' / ')}）`);
    }
    const text = f_cleanText(a.text);
    if (text && f_clipped(text) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`${q.id} 答复过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）`);
    const note = f_cleanText(a.note || '');
    if (f_clipped(note) > i_CONFIRM_TEXT_MAX_CHARS) throw new i_AtbError(`${q.id} 补充说明过长（≤${i_CONFIRM_TEXT_MAX_CHARS} 字）`);
    q.answer = text || null;
    q.note = note || null;
    if (text) {
      q.answeredAt = new Date().toISOString();
      q.answeredBy = by;
    } else {
      q.answeredAt = null;
      q.answeredBy = null;
    }
  }
  rec.events.push(f_event('answered', by, `作答 ${list.length} 项（草稿即时保存）`));
  i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, rec.title);
  const missing = i_unansweredRequired(rec);
  return {
    ok: true, itemId,
    answered: i_answeredCount(rec),
    total: rec.questions.length,
    ...(missing.length ? { missing } : { ready: true }),
  };
}

// 确认并继续（分析侧，C18–C20）：必答齐备 + 版本未过期（问题清单与文档均未被改）
// → 记录 confirmed（答案与确认时间落账可追溯），调用方经 refine-store 回传续跑。
// 幂等：已 confirmed 直接成功返回；失败保留答案与挂起并说明原因（可重试）。
export function i_confirmAnalysisContinue(dataDir, itemId, { version = '', by = 'human' } = {}) {
  const rec0 = i_confirmOf(dataDir, itemId);
  if (!rec0 || rec0.kind !== 'analyze') throw new i_AtbError(`${itemId} 没有待人工确认分析的挂起记录`);
  // 幂等先行（C20）：已 confirmed 的重复确认直接成功返回，不重复启动续跑
  if (rec0.state === 'confirmed') {
    return { ok: true, idempotent: true, itemId, runId: rec0.runId, batchId: rec0.batchId };
  }
  const rec = f_requireWaiting(dataDir, itemId);
  if (rec.kind !== 'analyze') throw new i_AtbError(`${itemId} 的挂起为提交核验型，不走分析确认`);
  const reasons = [];
  const missing = i_unansweredRequired(rec);
  if (missing.length) {
    reasons.push(`必答问题未答齐（缺 ${missing.join(' / ')}）：完成作答后才能确认并继续`);
  }
  const wantVersion = f_cleanText(version);
  if (!wantVersion) {
    reasons.push('确认未携带问题版本（无效确认）：请刷新面板核对当前问题清单后重试');
  } else if (wantVersion !== rec.questionsVersion) {
    reasons.push('确认已过期：问题清单或文档在确认前已更新，请按最新问题清单重新核对作答');
  }
  if (rec.docsFingerprint) {
    const nowFp = f_fingerprintOfDocs(i_resolveItemDir(dataDir, itemId).dir);
    if (nowFp !== rec.docsFingerprint) {
      reasons.push('条目文档在声明后被修改：确认过期，请重新核对（如需保留修改请重新声明问题）');
    }
  }
  if (reasons.length) {
    rec.events.push(f_event('confirm-rejected', by, reasons[0].slice(0, 120)));
    i_saveConfirmRecord(dataDir, itemId, rec);
    i_renderConfirmDoc(dataDir, itemId, rec.title);
    return { ok: false, itemId, reasons };
  }
  rec.state = 'confirmed';
  rec.confirmedAt = new Date().toISOString();
  rec.events.push(f_event('confirmed', by, '答案齐备且版本有效：回传当前条目续跑'));
  i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, rec.title);
  return { ok: true, itemId, runId: rec.runId, batchId: rec.batchId };
}

// 分析收尾闭环（refine done 时调用）：confirmed → closed-done
export function i_closeAnalysisConfirm(dataDir, itemId, { by = 'system' } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec || rec.kind !== 'analyze' || rec.state !== 'confirmed') return false;
  rec.state = 'closed-done';
  rec.events.push(f_event('closed-done', by, '分析收尾完成，随完成闭环'));
  i_saveConfirmRecord(dataDir, itemId, rec);
  i_renderConfirmDoc(dataDir, itemId, rec.title);
  return true;
}

// ---------- 呈现（CLI 清单 / Status Board 聚合，只读） ----------

function f_viewRecord(dataDir, rec, { projectRoot = null } = {}) {
  let status = '';
  try {
    status = i_readStatus(i_resolveItemDir(dataDir, rec.itemId).dir).status;
  } catch {
    status = ''; // 条目已删除：状态按空呈现（账面口径）
  }
  const base = {
    itemId: rec.itemId,
    title: rec.title || '',
    itemStatus: status,
    kind: rec.kind,
    kindLabel: i_KIND_LABEL[rec.kind] || rec.kind,
    blockType: rec.blockType,
    blockTypeLabel: i_BLOCK_TYPE_LABEL[rec.blockType] || rec.blockType,
    state: rec.state,
    stateLabel: i_CONFIRM_STATE_LABEL[rec.state] || rec.state,
    round: rec.round || 1,
    declaredAt: rec.declaredAt,
    declaredBy: rec.declaredBy,
    runId: rec.runId || null,
    batchId: rec.batchId || null,
    reason: rec.reason || null,
    legacy: Boolean(rec.legacy),
    keepNote: rec.keepNote || null,
    updatedAt: rec.updatedAt || rec.declaredAt,
  };
  if (rec.kind === 'develop') {
    const heldPaths = rec.heldGroups
      ? [...(rec.heldGroups.test || []), ...(rec.heldGroups.biz || [])]
      : [];
    const supplementHashes = (rec.supplement && rec.supplement.commits || []).map((c) => c.hash);
    // BUG-20260915-003：待人工计数与文件表/核验同源（候选范围实时扫描，含 git add 失败
    // 未生成 pendingManual 的现场）；无法扫描 → pendingCount:null（呈现「待核对」，
    // 不显示误导性 0）。
    const scope = f_scopeOfRec(dataDir, projectRoot, rec);
    const reasonText = rec.error?.full || rec.error?.summary || rec.reason || '';
    const lockProbe = rec.state === 'waiting' && i_isIndexLockConflict(reasonText)
      && !i_readWorktree(dataDir, rec.itemId) ? i_probeIndexLock(projectRoot || rec.projectRoot) : null;
    const scopeKnown = scope != null;
    const pendingList = scopeKnown
      ? f_scopePaths(scope).map((x) => x.path)
      : [...(rec.pendingManual || []), ...heldPaths];
    return {
      ...base,
      committedCount: (rec.committedGroups || []).length + supplementHashes.length,
      pendingCount: scopeKnown ? pendingList.length : null,
      attributedCount: scopeKnown ? scope.attributed.length : null,
      uncertainCount: scopeKnown ? scope.uncertain.length : null,
      scopeUnknown: !scopeKnown,
      pendingManual: [...(rec.pendingManual || [])],
      heldGroups: rec.heldGroups
        ? { test: [...(rec.heldGroups.test || [])], biz: [...(rec.heldGroups.biz || [])] }
        : null,
      supplementCommits: supplementHashes,
      // REQ-20261220-004：受保护路径挂起呈现（SPEC-02 界面）——受保护文件与 +/− 差异摘要、
      // 普通改动清单随视图带出；null = 普通挂起（非受保护路径拦截）。
      // REQ-20261224-004：builtins 带出命中的内置来源（'eslint' / 'manifest'），呈现层据此
      // 标注来源；历史记录无该字段时呈现层按 listPath 回退（无清单 = ESLint 配置）。
      protectedBlock: rec.protectedBlock
        ? {
          listPath: rec.protectedBlock.listPath || null,
          unparsable: Boolean(rec.protectedBlock.unparsable),
          builtins: [...(rec.protectedBlock.builtins || [])],
          parseError: rec.protectedBlock.parseError || null,
          files: (rec.protectedBlock.files || []).map((f) => ({ path: f.path, adds: f.adds ?? null, dels: f.dels ?? null, kind: f.kind || '修改' })),
          others: [...(rec.protectedBlock.others || [])],
        }
        : null,
      lockProbe,
      staleLockCleared: rec.state === 'resolved' && (rec.events || []).some((event) => event.kind === 'stale-lock-cleared'),
      verify: rec.verify || null,
      fingerprint: rec.fingerprint || null,
      error: rec.error
        ? { summary: rec.error.summary || null, full: rec.error.full || null }
        : null,
      partialBadge: Boolean((rec.pendingManual || []).length || heldPaths.length
        || /不完整|失败/.test(String(rec.reason || ''))),
    };
  }
  return {
    ...base,
    background: rec.background || null,
    questions: (rec.questions || []).map((q) => ({
      id: q.id, text: q.text, required: q.required !== false,
      options: (q.options || []).map((o) => ({
        label: o.label, impact: o.impact || null, recommended: Boolean(o.recommended),
      })),
      answer: q.answer || null, answeredAt: q.answeredAt || null, answeredBy: q.answeredBy || null,
      note: q.note || null,
    })),
    answerFile: f_confirmAnswerFileOf(dataDir, rec.itemId),
    questionsVersion: rec.questionsVersion || null,
    answered: i_answeredCount(rec),
    unansweredRequired: i_unansweredRequired(rec),
    total: (rec.questions || []).length,
    confirmedAt: rec.confirmedAt || null,
  };
}

// REQ-20261203-004：条目问题文件的绝对路径（Agent 按复制提示词把答复写入该文件，面板再读取回填）。
// 条目目录不存在（已删除 / 非法编号）时返回 null——面板复制提示词退回原格式，不写路径。
// 私有：只在本文件视图层使用
function f_confirmAnswerFileOf(dataDir, itemId) {
  try {
    return path.join(i_resolveItemDir(dataDir, itemId).dir, 'confirm-answers.md');
  } catch {
    return null;
  }
}

// REQ-20261203-004 加载答案：读取条目问题文件 confirm-answers.md 并按问题 ID 解析。
// 书写格式（复制提示词中已约定）：每题一节「## 问题ID」，其下「答复：」一行，必要时「补充说明：」一行。
// 只读文件、不写确认记录；文件缺失或解析不出任何问题答复时抛错（前端如实反馈，表单不动）。
export function i_readConfirmAnswersFile(dataDir, itemId) {
  let file;
  try {
    file = f_confirmAnswerFileOf(dataDir, itemId);
  } catch {
    file = null;
  }
  if (!file) throw new i_AtbError(`${itemId} 条目目录不存在，无法读取问题文件`);
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    throw new i_AtbError('问题文件不存在：请先让 Agent 按复制提示词把答复写入问题文件 confirm-answers.md 后重试');
  }
  const parsed = {};
  let current = null;
  for (const line of String(text).split(/\r?\n/)) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      current = heading[1];
      if (!parsed[current]) parsed[current] = { answer: null, note: null };
      continue;
    }
    if (!current) continue;
    const answer = line.match(/^答复：\s*(.*)$/);
    if (answer) {
      parsed[current].answer = answer[1].trim();
      continue;
    }
    const note = line.match(/^补充说明：\s*(.*)$/);
    if (note) parsed[current].note = note[1].trim();
  }
  const answers = Object.fromEntries(
    Object.entries(parsed).filter(([, v]) => (v.answer != null && v.answer !== '') || (v.note != null && v.note !== '')));
  if (!Object.keys(answers).length) {
    throw new i_AtbError('问题文件格式不合法：未解析出任何问题答复（每题一节：## 问题ID，其下「答复：」一行，必要时「补充说明：」一行）');
  }
  // BUG-20261222-009：按回填后的最终值（现有「答复优先、补充说明兜底」口径）量长度——最终值超
  // 400 字的题随读取响应返回（题号 / 实际字数 / 上限），前端「加载答案」回填时即时提示；保存校验
  // 本身不变（仍作兜底护栏）。上限常量以 confirm-states.mjs 为唯一来源，前端不复制数值。
  const overruns = [];
  for (const [id, v] of Object.entries(answers)) {
    const finalLen = f_clipped(v.answer || v.note);
    if (finalLen > i_CONFIRM_TEXT_MAX_CHARS) overruns.push({ id, length: finalLen, limit: i_CONFIRM_TEXT_MAX_CHARS });
  }
  return { ok: true, itemId, file, answers, overruns };
}

// 活动清单（waiting + confirmed；all=true 含各终态最近一轮），最早声明在前
export function i_listConfirms(dataDir, { all = false, projectRoot = null } = {}) {
  const confirms = i_readConfirms(dataDir);
  let recs = Object.values(confirms.items);
  if (!all) recs = recs.filter((r) => r.state === 'waiting' || r.state === 'confirmed');
  recs.sort((a, b) =>
    String(a.declaredAt || '').localeCompare(String(b.declaredAt || '')) ||
    String(a.itemId || '').localeCompare(String(b.itemId || '')));
  return { count: recs.length, items: recs.map((r) => f_viewRecord(dataDir, r, { projectRoot })) };
}

export function i_confirmDetail(dataDir, itemId, { projectRoot = null } = {}) {
  const rec = i_confirmOf(dataDir, itemId);
  if (!rec) throw new i_AtbError(`${itemId} 没有挂起确认记录（atb confirm list 查看全部）`);
  const view = f_viewRecord(dataDir, rec, { projectRoot });
  view.events = (rec.events || []).slice();
  view.archivedRounds = (i_readConfirms(dataDir).archived[itemId] || []).length;
  if (rec.kind === 'develop') {
    // BUG-20260915-003：文件表与计数/核验同源（候选范围实时扫描 + 归属分组 + 变更类型 +
    // 逐文件当前状态）；无法扫描回退声明字段口径并标记 scopeUnknown（「待核对」）。
    const scope = f_scopeOfRec(dataDir, projectRoot, rec);
    const root = projectRoot || rec.projectRoot;
    if (scope && root) {
      const paths = f_scopePaths(scope).map((x) => x.path);
      const states = i_pathStates(root, paths);
      view.files = f_scopePaths(scope).map((x) => ({
        path: x.path,
        group: scope.attributed.includes(x) ? 'own' : 'undetermined',
        kind: x.kind,
        why: x.why || null,
        state: states[x.path] === 'clean' ? '已入库' : '未提交',
        atDeclare: (rec.fingerprint && rec.fingerprint.files[x.path]) || null,
      }));
    } else {
      const paths = [
        ...(rec.pendingManual || []),
        ...(rec.heldGroups ? [...(rec.heldGroups.test || []), ...(rec.heldGroups.biz || [])] : []),
      ];
      const states = root ? i_pathStates(root, paths) : {};
      view.files = paths.map((p) => ({
        path: p,
        group: (rec.pendingManual || []).includes(p) ? 'undetermined' : 'own',
        kind: '修改',
        why: null,
        state: states[p] === 'clean' ? '已入库' : '未提交',
        atDeclare: (rec.fingerprint && rec.fingerprint.files[p]) || null,
      }));
    }
  }
  return view;
}

// ---------- C14 历史部分提交账本恢复 ----------

// 盘点历史 reported 运行：有效的运行级处理证据优先，避免同路径新修改复活旧记录。
// 无证据时展示仍脏的遗留/暂扣路径；证据失效时保持可见供重新核验，读取过程不写账本。
export function i_legacyConfirmViews(dataDir, projectRoot) {
  const i_runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
  let names = [];
  try { names = fs.readdirSync(i_runsDir); } catch { return []; }
  const out = [];
  for (const runId of names) {
    let ac = null;
    try {
      ac = JSON.parse(fs.readFileSync(path.join(i_runsDir, runId, 'auto-commit.json'), 'utf8'));
    } catch { continue; }
    const pending = i_legacyPaths(ac);
    if (!pending.length || !ac.itemId) continue;
    if (i_confirmOf(dataDir, ac.itemId)?.runId === runId) continue; // 仅同一运行使用已有确认记录
    let run = null;
    try {
      run = JSON.parse(fs.readFileSync(path.join(i_runsDir, runId, 'run.json'), 'utf8'));
    } catch { continue; }
    if (run.phase !== 'reported') continue;
    const recovery = i_legacyRecoveryStatus(dataDir, projectRoot, runId);
    if (recovery.valid) continue;
    const states = i_pathStates(projectRoot, pending);
    // 证据失效时即使当前文件干净也不能声称旧运行已处理。
    const stillDirty = recovery.exists ? pending : pending.filter((p) => states[p] !== 'clean');
    if (!stillDirty.length) continue; // 历史待人工路径已全部入库：不误报
    let title = ac.itemTitle || '';
    try { title = i_readStatus(i_resolveItemDir(dataDir, ac.itemId).dir).title || title; } catch { title = ac.itemTitle || ''; } // 条目已删除：沿用账面标题
    out.push({
      itemId: ac.itemId,
      title,
      kind: 'develop',
      kindLabel: i_KIND_LABEL.develop,
      blockType: 'commit',
      blockTypeLabel: i_BLOCK_TYPE_LABEL.commit,
      state: 'waiting',
      stateLabel: i_CONFIRM_STATE_LABEL.waiting,
      round: 1,
      declaredAt: ac.createdAt || run.finishedAt || run.createdAt,
      declaredBy: 'ledger-recovery',
      runId,
      batchId: run.batchId || null,
      reason: recovery.exists ? `历史处理证据需重新核验（${runId}）：${recovery.reason}` : `历史部分提交（${runId}）：${pending.length} 个路径待人工，其中 ${stillDirty.length} 个仍未入库`,
      legacy: true,
      keepNote: null,
      committedCount: (ac.commits || []).length,
      pendingCount: stillDirty.length,
      pendingManual: stillDirty,
      heldGroups: ac.heldGroups || null,
      supplementCommits: [],
      verify: null,
      fingerprint: { version: 1, files: i_pathStates(projectRoot, stillDirty) },
      partialBadge: true,
      updatedAt: ac.createdAt || null,
    });
  }
  out.sort((a, b) => String(a.declaredAt || '').localeCompare(String(b.declaredAt || '')));
  return out;
}

// 已等待时长的可读文案（CLI / 面板共用口径，与 hold-store.waitingText 同形）
export function i_waitingText(declaredAt, now = new Date()) {
  const t = Date.parse(declaredAt || '');
  if (!Number.isFinite(t)) return '—';
  let s = Math.max(0, Math.floor((now.getTime() - t) / 1000));
  if (s < 60) return '刚刚';
  const m = Math.floor(s / 60); s %= 60;
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} 天 ${h % 24} 小时`;
  if (h >= 1) return `${h} 小时 ${m % 60} 分`;
  return `${m} 分`;
}
