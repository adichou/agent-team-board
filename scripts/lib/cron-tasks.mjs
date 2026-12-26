// REQ-20261030-001 定时任务能力（任务模块「定时任务」页签的服务端执行面）：
// 任务 CRUD 与持久化（runtime/cron/tasks.json）、cron 到期判定与触发、执行账本
//（runtime/cron/runs.json：运行记录 / 延后留痕 / 错过跳过留痕 / 裁剪留痕）、到期检查逐次
// 留痕（BUG-20261211-005：runtime/cron/ticks.log JSON 行，只追加、超约 1MB 保留最近约一半；
// 2026-12-12 人工确认载体与裁剪口径）、空闲判定与
// 按小时延后（SPEC-07）、受控执行与失败用例重跑（SPEC-10）、预期红灯归属排除
//（SPEC-06）、失败自动提 Bug 与去重追加（SPEC-09）、人工终止（SPEC-08）、运行期间领取
// 互斥（atb claim 经 i_cronRunBlock 查询账本，跨进程可用）。
// REQ-20261209-001 定时测试改为分步编排：先执行静态检查段（退出码 0 才继续），再执行覆盖率
// 测试段；两段不拼在一条命令里，阶段分界按进程边界（「静态检查」取自检查进程、「全量测试」
// 取自测试进程），不依赖输出文字特征判定。
// REQ-20261218-006 SPEC-03 / SPEC-07：两段命令改取语言路由栈对象（不再读 package.json 的
// lint / test:coverage 脚本名）——静态检查段执行栈对象 lint 方法返回的步骤（BUG-20261219-016
// 修订：`npm run lint` 形态，不经 npm 直启脚本裸命令会 spawn ENOENT；清单未声明 lint 时该段
// 不执行、不判失败）；覆盖率测试段逐栈执行覆盖率运行方法（全项目范围，node 系栈
// 为 node --test --experimental-test-coverage，TS 加 --import tsx）；SwiftPM 项目沿用 Swift
// 通路（静态检查 V1 swift build、V2 插件一次完成，覆盖率命令经栈对象取得）。能识别出栈的
// 项目不再因缺 npm 脚本失败提 Bug；无法识别栈的项目按 SPEC-06 记「不适用」失败收尾（不伪造
// 数字、不空转通过、不自动提 Bug）。栈能力一律经 i_stackOf 路由栈对象取用，不直接 import
// 栈目录契约文件（SPEC-04）。
// REQ-20261203-003 定时任务去掉变异测试阶段（历史 mutation 记录只读保留），全量测试采集
// 分支覆盖率（与最近一次成功且采集到覆盖率的运行比较，下降告警）与用例执行耗时（单例超
// 2 秒告警）。原 REQ-20261127-001 变异测试的启动入口已移除：不再建基线工作区、不再生成
// 新的 mutation 结果与逐用例记录、不再据跑绿提 Bug。
// 环境边界（litenvi）：文件走 lite-fs 门面、子进程走 lite-child_process 门面，未 mock 时
// 透传原生；定时器与时钟显式从 lite-timer 导入（REQ-20261212-004 起取代 REQ-20261208-006 的
// 「裸名 + 测试注入」做法，全部源码只有一种写法）——未 t_mock 时 setTimeout / clearTimeout / Date
// 原样转发原生，测试冻结时钟后到期检查（按下一到点时刻自排 setTimeout）与 Date 读取都由
// t_advanceMs 推进。因此本文件不得从 node:timers 导入定时器，不得引用 globalThis.Date /
// Date 构造以外的时钟源；模块加载零副作用（启动到期循环只经 i_ensureCronLoop 显式触发）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { CronExpressionParser } from 'cron-parser';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { setTimeout, clearTimeout, Date } from 'litenvi-node/lite-timer.mjs';
// TAP 失败解析下沉到叶子模块 tap-parse.mjs（发版侧 main 全量测试与开发合回后全量测试共用同一
// 实现；batch.mjs 侧要引用解析器而 cron-tasks 静态依赖 core、core 又静态依赖 batch，直接引用
// 会构成依赖循环，按 atb/no-import-cycles 的下沉指引拆出）。本模块再导出保持既有引用面不变，
// 解析行为与实现不变。
import { i_parseTapFailures, i_stripQuotes } from './tap-parse.mjs';
import { i_AtbError, i_createItem, i_setStatus } from './core.mjs';
// BUG-20261214-005：自动 Bug「已合入 dev」判定复用 commit-store 的 i_committedItemIndex
//（与 core.mjs f_isItemMerged 同一数据源），定时任务与发布前 main 全量测试两条提单通路
// 共用同一判定，不另造第二套
import { i_committedItemIndex } from './commit-store.mjs';
import { i_commitItemCreation, i_commitPaths } from './git-flow.mjs';
import { i_readHolds } from './hold-states.mjs';
import { i_readConfirms } from './confirm-states.mjs';
import { i_retryDeferredMergeBack } from './manual-closeout.mjs';
// BUG-20261215-004 依赖一致性防御预检：定时全量测试在项目根拉起 npm 前核对实装依赖与锁文件。
// 叶子模块（不回引本模块），接入不构成依赖循环。
import { i_depsConsistencyMessage, i_depsConsistencyOf } from './deps-consistency.mjs';
// REQ-20261207-001：追加失败记录自动退回已接受后，开发中的工作区按既有「退回已接受」通道停放
import { i_parkWorktreeForReturnToAccepted } from './worktree.mjs';
// REQ-20261215-001：重跑转通过的用例自动提 Bug（与失败类 f_ensureAutoBug 并行的共通通路；
// 叶子模块不回引本模块，与合回通路共用同一实现）
import { i_ensureRerunPassBug } from './rerun-pass-bug.mjs';
// REQ-20261216-012 SPEC-07：SwiftPM 项目（项目根有 Package.swift）的定时测试不再要求 npm 的
// lint / test:coverage 脚本——按受检项目根的清单判定 Swift 执行模式后发起 swift 命令（V1 先
// swift build 静态检查、通过后 swift test --enable-code-coverage；V2 直接 swift package
// --disable-sandbox atb-lintest --enable-code-coverage），失败解析支持 swift 的 ✘ 用例行。
// 叶子模块（只引 lite-fs / node:path / 语言路由），接入不构成依赖循环。
// REQ-20261218-006 SPEC-04：栈能力（模式判定、静态检查、覆盖率命令、失败解析与重跑协作）一律
// 经语言路由栈对象取用，不再直接 import 栈目录契约文件；围栏语言清单同样取自路由
//（REQ-20261218-004 SPEC-02），不再各写一份。
import { i_stackOf, i_getLanguages, i_readManifestLanguage, i_stackLanguagePattern, i_languageOfFilePath } from './stack-support/lang-router.mjs';

// 账本保留上限（SPEC-03，2026-11-25 人工确认）：runs 最近 50 条、deferrals 最近 100 条，
// 按项目计（每个项目各一个账本文件，文件内所有任务共用）；超限裁最旧、运行中的记录不裁。
const RUN_KEEP_LIMIT = 50;
const DEFERRAL_KEEP_LIMIT = 100;
const SKIPPED_KEEP_LIMIT = 100;
// 到期检查留痕文件的裁剪阈值（BUG-20261211-005 EXPECT-02，2026-12-12 人工确认）：独立 JSON 行
// 文件 runtime/cron/ticks.log（与 tasks.json/runs.json 同目录、按项目隔离、只追加、不进界面
// 数据面），超过约 1MB 裁剪一次、保留最近约一半完整记录——保证能回答「最后一次检查是什么
// 时候」与近期触发的判定结果，且不无限增长。
const TICK_LOG_MAX_BYTES = 1_000_000;
// 延后重试节奏（SPEC-07）：存在在途时按小时顺延，直到能启动为止。
const RETRY_DELAY_MS = 60 * 60 * 1000;
// 手工 /dev 认领在途的认领锁新鲜度阈值（REQ-20261201-011 MD-1）：与 core.mjs 的
// CLAIM_LOCK_STALE_MS、state-guard.mjs 同值（24 小时未续认即过期，过期锁可被接管）。
const MANUAL_CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;
// 输出摘要与 lint 错误摘要的落账上限（防长输出撑爆账本文件）。
const OUTPUT_MAX_CHARS = 120_000;
const ERROR_MAX_CHARS = 400;
// 失败用例重跑（SPEC-10）：只重跑上一轮失败的用例，最多两轮。
const RERUN_MAX_ROUNDS = 2;
// 重跑时限（BUG-20261204-006）：单个文件一次重跑的等待上限，取 10 分钟，与仓库「整个测试文件
// 一次运行」的既有超时上限同值（scripts/lib/case-coverage.mjs 的 600_000ms，语义对齐）。
// 超时按「未取得结果」收口（沿用 f_rerunFailures 既有口径），挂住的重跑不再把整轮永久停在 running。
const RERUN_TIMEOUT_MS = 10 * 60_000;

// 进程内运行句柄：dataDir → { runId, child, aborted }。仅用于人工终止时定位并杀死在跑的
// 测试子进程与抑制迟到回调改写终态；运行事实以账本为准（跨进程读取不依赖本表）。
const f_ACTIVE = new Map();
// 到期循环句柄：projectRoot → interval 句柄。ensure 时先清旧再建新（测试进程内多次
// 装配世界时，旧句柄随旧时钟丢弃，重建保证当前世界的节奏生效）。
const f_LOOPS = new Map();
// BUG-20261211-005 EXPECT-01：本进程内本模块的加载时刻（≈看板服务进程的启动时刻，与到期判定
// 同用一条 Date 时钟线）。错过跳过写原因时拿它和触发分钟比较：加载时刻晚于触发分钟结束，说明
// 服务进程在触发分钟内还没启动（重启后补判的形态）；否则进程从加载起持续存活到现在（正在执行
// 本次检查的就是它），触发分钟内服务在运行、只是没在那一分钟内检查到。
const f_PROCESS_START_MS = Date.now();

// ---------- 文件读写（原子写入：先写临时文件再改名，避免写一半损坏） ----------

function f_cronDir(dataDir) {
  return path.join(dataDir, 'runtime', 'cron'); // dataDir 口径为板根（agent-team-board），与 hold/confirm/dispatch 账本同域
}

function f_tasksFile(dataDir) {
  return path.join(f_cronDir(dataDir), 'tasks.json');
}

function f_runsFile(dataDir) {
  return path.join(f_cronDir(dataDir), 'runs.json');
}

// BUG-20261211-005 EXPECT-02：到期检查留痕文件（JSON 行，只追加；载体与裁剪口径见
// TICK_LOG_MAX_BYTES 处注释，2026-12-12 人工确认）。
function f_ticksFile(dataDir) {
  return path.join(f_cronDir(dataDir), 'ticks.log');
}

// REQ-20261211-004 用例耗时例外：清单是用户数据（随项目进 Git，runtime/ 被 .gitignore 忽略所以
// 不放 runtime）；sidecar reporter 与事件文件是运行产物（运行数据目录，不进 Git，每次运行前重写 /
// 结束即删）。
function f_slowExceptionsFile(dataDir) {
  return path.join(dataDir, 'data', 'cron', 'slow-case-exceptions.json');
}

function f_sidecarReporterFile(dataDir) {
  return path.join(f_cronDir(dataDir), 'slow-case-reporter.mjs');
}

function f_caseEventsFile(dataDir, runId) {
  return path.join(f_cronDir(dataDir), `tmp-case-events-${runId}.jsonl`);
}

function f_writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function f_readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null; // 缺失或损坏：由调用方按默认值处理，不覆盖既有文件（账本保真口径见 README SPEC-03 异常）
  }
}

// 内部：读取任务配置（缺失/损坏按空配置处理，不落盘覆盖）
function i_readTaskConfig(dataDir) {
  const j = f_readJson(f_tasksFile(dataDir));
  if (j && typeof j === 'object' && Array.isArray(j.tasks)) return { version: 1, tasks: j.tasks };
  return { version: 1, tasks: [] };
}

function f_saveTaskConfig(dataDir, cfg) {
  f_writeJsonAtomic(f_tasksFile(dataDir), cfg);
}

// ---------- 用例耗时例外清单（REQ-20261211-004 SPEC-02/05：登记 / 修改 / 撤销，每次变动留痕） ----------

// 私有：读例外清单（缺失 / 损坏按空清单处理，不覆盖既有文件，与任务配置的保真口径一致）
function f_readSlowExceptions(dataDir) {
  const j = f_readJson(f_slowExceptionsFile(dataDir));
  if (j && typeof j === 'object' && Array.isArray(j.exceptions)) return j.exceptions;
  return [];
}

// 私有：例外清单保存 + Git 留痕（登记 / 修改 / 撤销共用）。保存本身成功即返回；留痕提交走
// git-flow 既有 i_commitPaths 通道（pathspec 只圈清单文件、commit --only、只 commit 不 push、
// 不切分支），主题含动作与用例标识。仿 i_commitItemDeletion 的「永不抛错」包装：非 git 仓库 /
// 清单被 .gitignore 忽略 / 提交失败都不回滚清单保存，返回可读的「Git 留痕未完成」原因（SPEC-08）。
function f_saveSlowExceptions({ projectRoot, dataDir, exceptions, action, entryLabel }) {
  f_writeJsonAtomic(f_slowExceptionsFile(dataDir), { version: 1, exceptions });
  try {
    const gitProbe = liteChildProcess.spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: projectRoot, encoding: 'utf8', timeout: 10_000 });
    if (gitProbe.status !== 0 || String(gitProbe.stdout || '').trim() !== 'true') {
      return { traced: null, traceError: '非 git 仓库，无法留痕提交' };
    }
    const repoTop = liteChildProcess.spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: projectRoot, encoding: 'utf8', timeout: 10_000 });
    if (repoTop.status !== 0) return { traced: null, traceError: '定位 git 仓库根失败，无法留痕提交' };
    const rel = path.relative(fs.realpathSync(String(repoTop.stdout || '').trim()), f_slowExceptionsFile(dataDir)).split(path.sep).join('/');
    if (!rel || rel === '..' || rel.startsWith('../')) {
      return { traced: null, traceError: '清单文件不在当前 git 仓库内，无法留痕提交' };
    }
    const dirty = liteChildProcess.spawnSync('git', ['status', '--porcelain', '--', rel], { cwd: projectRoot, encoding: 'utf8', timeout: 10_000 });
    if (!String(dirty.stdout || '').trim()) {
      return { traced: null, traceError: '清单内容无变化，未产生留痕提交' };
    }
    const subject = `chore: 用例耗时例外${action} ${entryLabel}（${rel}）`;
    const commit = i_commitPaths(projectRoot, [rel], subject);
    return { traced: { hash: commit.hash, subject: commit.subject }, traceError: null };
  } catch (e) {
    return { traced: null, traceError: `Git 留痕未完成：${String(e && e.message ? e.message : e).slice(0, 160)}` };
  }
}

// 内部：登记 / 修改的输入校验（REQ-20261211-004 SPEC-07）：上限换算成毫秒后必须是整数且严格
// 大于 2000，理由必须非空；违规抛 AtbError（服务端统一错误处理映射为 400 与可读原因），清单
// 保持不变。
function f_validateSlowExceptionInput({ limitMs, reason }) {
  const n = Number(limitMs);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 2000) return '上限必须大于 2 秒';
  if (typeof reason !== 'string' || !reason.trim()) return '理由不能为空';
  return null;
}

// 内部：例外清单视图（GET /api/cron-tasks/slow-case-exceptions 用；顺序即登记顺序）
function i_slowCaseExceptionView(dataDir) {
  return f_readSlowExceptions(dataDir);
}

// 内部：登记一条例外（SPEC-02）：登记人自动记入口标识 web，登记 / 更新时间系统记 ISO；
// 同一用例（file + name 相同）已在清单时返回 duplicate 引导走修改，不创建重复条目（SPEC-08）；
// 保存成功后产生一次 Git 留痕提交（留痕失败不回滚保存，SPEC-08）。
function i_registerSlowCaseException({ projectRoot, dataDir, file, name, limitMs, reason }) {
  const err = f_validateSlowExceptionInput({ limitMs, reason });
  if (err) throw new i_AtbError(err);
  if (typeof file !== 'string' || !file.trim() || typeof name !== 'string' || !name.trim()) {
    throw new i_AtbError('用例名与文件路径不能为空');
  }
  const exceptions = f_readSlowExceptions(dataDir);
  const fileNorm = file.trim();
  const nameNorm = name.trim();
  if (exceptions.some((x) => x && x.file === fileNorm && x.name === nameNorm)) {
    return { ok: false, duplicate: true, error: '该用例已登记例外，可在例外清单中修改' };
  }
  const now = new Date().toISOString();
  const entry = {
    id: `sle-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    file: fileNorm,
    name: nameNorm,
    limitMs: Number(limitMs),
    reason: reason.trim(),
    createdBy: 'web',
    createdAt: now,
    updatedAt: now,
  };
  exceptions.push(entry);
  const trace = f_saveSlowExceptions({ projectRoot, dataDir, exceptions, action: '登记', entryLabel: nameNorm });
  return { ok: true, exception: entry, ...trace };
}

// 内部：修改上限 / 理由（SPEC-05）：条目必须存在；只更新这两项与 updatedAt，文件与用例名不变。
function i_updateSlowCaseException({ projectRoot, dataDir, id, limitMs, reason }) {
  const err = f_validateSlowExceptionInput({ limitMs, reason });
  if (err) throw new i_AtbError(err);
  const exceptions = f_readSlowExceptions(dataDir);
  const entry = exceptions.find((x) => x && x.id === id);
  if (!entry) throw new i_AtbError(`例外条目不存在或已被撤销：${id}`);
  entry.limitMs = Number(limitMs);
  entry.reason = String(reason).trim();
  entry.updatedAt = new Date().toISOString();
  const trace = f_saveSlowExceptions({ projectRoot, dataDir, exceptions, action: '修改', entryLabel: entry.name });
  return { ok: true, exception: entry, ...trace };
}

// 内部：撤销登记（SPEC-05）：条目必须存在；撤销后该用例下一轮起回到按 2000 毫秒判定。
function i_revokeSlowCaseException({ projectRoot, dataDir, id }) {
  const exceptions = f_readSlowExceptions(dataDir);
  const entry = exceptions.find((x) => x && x.id === id);
  if (!entry) throw new i_AtbError(`例外条目不存在或已被撤销：${id}`);
  const rest = exceptions.filter((x) => x !== entry);
  const trace = f_saveSlowExceptions({ projectRoot, dataDir, exceptions: rest, action: '撤销', entryLabel: entry.name });
  return { ok: true, exception: entry, ...trace };
}

// 私有：读取执行账本（runs / deferrals / skipped / trimmed；缺失字段按空态补齐）
function f_readLedger(dataDir) {
  const j = f_readJson(f_runsFile(dataDir));
  return {
    version: 1,
    runs: j && Array.isArray(j.runs) ? j.runs : [],
    deferrals: j && Array.isArray(j.deferrals) ? j.deferrals : [],
    skipped: j && Array.isArray(j.skipped) ? j.skipped : [],
    trimmed: j && j.trimmed && typeof j.trimmed === 'object'
      ? { runs: Number(j.trimmed.runs) || 0, deferrals: Number(j.trimmed.deferrals) || 0, lastTrimmedAt: j.trimmed.lastTrimmedAt ?? null }
      : { runs: 0, deferrals: 0, lastTrimmedAt: null },
  };
}

function f_saveLedger(dataDir, ledger) {
  f_writeJsonAtomic(f_runsFile(dataDir), ledger);
}

// 私有：历史保留裁剪（追加后调用）；每次裁剪更新 trimmed 留痕与最近裁剪时间
function f_trimLedger(ledger) {
  if (!ledger.trimmed || typeof ledger.trimmed !== 'object') {
    ledger.trimmed = { runs: 0, deferrals: 0, lastTrimmedAt: null };
  }
  let trimmedAny = false;
  while (ledger.runs.length > RUN_KEEP_LIMIT) {
    const idx = ledger.runs.findIndex((r) => r && r.status !== 'running'); // 运行中的记录不被裁
    if (idx === -1) break;
    ledger.runs.splice(idx, 1);
    ledger.trimmed.runs += 1;
    trimmedAny = true;
  }
  while (ledger.deferrals.length > DEFERRAL_KEEP_LIMIT) {
    ledger.deferrals.shift();
    ledger.trimmed.deferrals += 1;
    trimmedAny = true;
  }
  while (ledger.skipped.length > SKIPPED_KEEP_LIMIT) ledger.skipped.shift();
  if (trimmedAny) ledger.trimmed.lastTrimmedAt = new Date().toISOString();
  return ledger;
}

// ---------- 到期检查逐次留痕（BUG-20261211-005 EXPECT-02） ----------
// 每次到期检查（判定「有没有任务到点」的那一步）无论结果如何都追加一行 JSON 记录：检查发生的
// 时刻（at）与判定结果（verdict：no-task 没有任务到点 / running-yield 运行中让路 / started
// 启动运行 / deferred 延后 / skipped 跳过 / error 检查自身抛错），涉及具体任务时带 taskId /
// taskName / triggerAt（被判定的触发时刻），延后与跳过带原因，延后带下次尝试时刻，检查抛错
// 带错误信息。记录只追加，不改写既有运行账本与任务配置；本文件不进界面数据面，供出事后排查
// 「服务最后一次做到期检查是什么时候」「某次触发在哪次检查里被判成什么」。

// 私有：追加一行到期检查留痕并按需裁剪（尽力而为：留痕自身失败不得拖慢或打断到期检查——
// EXPECT-03；失败记录到服务终端后放弃本行，下一次检查再试）。
function f_appendTickLog(dataDir, fields) {
  try {
    const file = f_ticksFile(dataDir);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...fields }) + '\n');
    f_trimTickLog(file);
  } catch (e) {
    console.warn(`定时任务留痕写入失败（不影响到期检查，下次检查再试）：`, e && e.message ? e.message : e);
  }
}

// 私有：留痕文件裁剪（人工确认口径：超过约 1MB 时保留最近约一半完整记录，不无限增长）。
// 只在超限时重写；重写先落临时文件再改名，避免写一半损坏。
function f_trimTickLog(file) {
  let size = 0;
  try {
    size = fs.statSync(file).size;
  } catch {
    return; // 文件不在场：无从裁剪
  }
  if (size <= TICK_LOG_MAX_BYTES) return;
  let lines = [];
  try {
    lines = fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim());
  } catch {
    return; // 读取失败：本轮放弃裁剪，下次追加超限再试
  }
  const keep = lines.slice(Math.floor(lines.length / 2)); // 最近约一半（完整行）
  if (!keep.length) return;
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, keep.join('\n') + '\n');
  fs.renameSync(tmp, file);
}

// ---------- cron 解析（cron-parser，本地时区；SPEC-01） ----------

// 私有：校验 cron 表达式；非法抛 AtbError（提示以「cron 表达式无效」开头，UI 即时展示）
function f_validateCron(expr) {
  const s = String(expr ?? '').trim();
  if (!s) throw new i_AtbError('cron 表达式无效：表达式不能为空');
  try {
    CronExpressionParser.parse(s);
  } catch (e) {
    throw new i_AtbError(`cron 表达式无效：${String(e && e.message ? e.message : e).slice(0, 160)}`);
  }
  return s;
}

// 私有：最近一次（≤ nowMs、按分钟对齐）cron 触发时刻；解析失败返回 null
function f_latestCronMinute(expr, nowMs) {
  try {
    const interval = CronExpressionParser.parse(String(expr), { currentDate: new Date(nowMs + 1) });
    return interval.prev().getTime();
  } catch {
    return null;
  }
}


// 私有：校验时区（Intl 支持的 IANA 名称）；空值返回 null（按服务器本地时区处理）
function f_validateTimezone(tz) {
  const s = String(tz ?? '').trim();
  if (!s) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: s });
  } catch {
    throw new i_AtbError(`时区无效：${s.slice(0, 60)}`);
  }
  return s;
}

// ---------- 任务 CRUD ----------

function f_taskView(task) {
  return {
    id: task.id,
    name: task.name,
    cron: task.cron,
    enabled: task.enabled !== false,
    timezone: task.timezone || '',
    createdAt: task.createdAt ?? null,
    updatedAt: task.updatedAt ?? null,
    lastHandledAt: task.lastHandledAt ?? null,
    pendingRetry: task.pendingRetry ?? null,
  };
}

// 内部（REQ-20261214-003）：创建 / 设置脚本两条入口共用的校验链（名称非空、cron 合法、
// 时区可选合法）——保证 setup-scripts 与直接创建完全同一口径，不复制校验逻辑
function i_validateCronTaskInput({ name, cron, timezone }) {
  const title = String(name ?? '').trim();
  if (!title) throw new i_AtbError('任务名称不能为空');
  return { title, cron: f_validateCron(cron), timezone: f_validateTimezone(timezone) };
}

// 内部：创建定时任务（名称与 cron 必填；非法整单拒绝、不落盘——SPEC-01 异常。
// timezone 可选：IANA 时区名，变异测试的昨日窗口按它取日界（REQ-20261127-001）；
// 缺省按看板服务所在机器的本地时区）
function i_createCronTask(dataDir, { name, cron, enabled = true, timezone = null }) {
  const { title, cron: expr, timezone: tz } = i_validateCronTaskInput({ name, cron, timezone });
  const cfg = i_readTaskConfig(dataDir);
  const now = new Date().toISOString();
  const task = {
    id: `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: title,
    cron: expr,
    enabled: enabled !== false,
    timezone: tz,
    createdAt: now,
    updatedAt: now,
    // 触发基线：创建/启用时刻所在分钟不回溯触发（SPEC-03）；重新启用时刷新（SPEC-07 不补跑）
    activatedAt: now,
    lastHandledAt: null,
  };
  cfg.tasks.push(task);
  f_saveTaskConfig(dataDir, cfg);
  return task;
}

// 内部：编辑 / 启停切换；以最后一次操作为准（重复保存不产生重复任务项）
function i_updateCronTask(dataDir, id, patch = {}) {
  const cfg = i_readTaskConfig(dataDir);
  const task = cfg.tasks.find((t) => t.id === id);
  if (!task) throw new i_AtbError(`定时任务不存在：${id}`);
  const now = new Date().toISOString();
  if (patch.name !== undefined) {
    const title = String(patch.name ?? '').trim();
    if (!title) throw new i_AtbError('任务名称不能为空');
    task.name = title;
  }
  if (patch.cron !== undefined) task.cron = f_validateCron(patch.cron);
  if (patch.timezone !== undefined) task.timezone = f_validateTimezone(patch.timezone);
  if (patch.enabled !== undefined) {
    const next = patch.enabled === true;
    if (next !== (task.enabled !== false)) {
      task.enabled = next;
      task.activatedAt = now; // 启用/停用即刷新触发基线：重新启用后从下一个 cron 触发点开始
      task.pendingRetry = null; // 延后期间关掉开关：待重试的触发取消（SPEC-07）
    }
  }
  task.updatedAt = now;
  f_saveTaskConfig(dataDir, cfg);
  return task;
}

// 内部：删除定时任务（删除需二次确认由界面承担，这里直接执行）
function i_deleteCronTask(dataDir, id) {
  const cfg = i_readTaskConfig(dataDir);
  const idx = cfg.tasks.findIndex((t) => t.id === id);
  if (idx === -1) throw new i_AtbError(`定时任务不存在：${id}`);
  cfg.tasks.splice(idx, 1);
  f_saveTaskConfig(dataDir, cfg);
  return { ok: true };
}

// 私有：运行记录的展示面（界面用例计数按重跑与排除折算：通过 = pass + 转通过；
// 失败 = fail − 转通过 − 排除；字段口径见 README SPEC-03 / SPEC-05）
// 私有：运行按触发时间倒序（账本内新旧记录并存：种子文件新在前、运行追加在尾，按时间统一排序）
function f_runsNewestFirst(runs) {
  return [...runs].sort((a, b) =>
    String(b?.triggerAt || b?.startedAt || '').localeCompare(String(a?.triggerAt || a?.startedAt || '')));
}

function f_runView(run) {
  if (!run) return null;
  const passedOnRerun = (run.rerun && Array.isArray(run.rerun.passedOnRerun)) ? run.rerun.passedOnRerun.length : 0;
  const rawPass = Number(run.test && run.test.pass) || 0;
  const rawFail = Number(run.test && run.test.fail) || 0;
  const excludedCount = Number(run.excludedCount) || 0;
  const view = {
    id: run.id,
    taskId: run.taskId,
    taskName: run.taskName || '',
    triggerAt: run.triggerAt ?? null,
    trigger: run.trigger ?? '',
    startedAt: run.startedAt ?? null,
    finishedAt: run.finishedAt ?? null,
    status: run.status,
    exitCode: run.exitCode ?? null,
    durationMs: run.durationMs ?? null,
    lintOk: run.lint ? run.lint.ok !== false : true,
    lintError: (run.lint && run.lint.error) || '',
    testRan: !!(run.test && run.test.ran),
    // 汇总行被截断时通过 / 失败总数未知（pass / fail 为 null）：界面不拿 0 冒充计数（BUG-20261201-003）
    countsUnknown: !!(run.test && run.test.ran && run.test.pass == null && run.test.fail == null),
    output: (run.test && run.test.output) || '',
    summary: run.summary || '',
    displayPass: rawPass + passedOnRerun,
    displayFail: Math.max(0, rawFail - passedOnRerun - excludedCount),
    excludedCount,
    keptFailures: (Array.isArray(run.failures) ? run.failures : []).filter((f) => f && !f.excluded).map((f) => f.name),
    bugIds: Array.isArray(run.bugIds) ? run.bugIds : [],
    // REQ-20261207-001（SPEC-05）：追加后自动退回受阻 / 失败的原因（含单号），明细与复制文本
    // 据此展示「自动退回未完成」行；退回成功或未尝试为 null，界面不显示该行
    bugReturnError: run.bugReturnError || null,
    rerunRounds: (run.rerun && Number.isFinite(Number(run.rerun.rounds))) ? Number(run.rerun.rounds) : 0,
    // REQ-20261203-003：分支覆盖率与超 2 秒用例清单；REQ-20261213-006：任一覆盖率指标采集到即透传，
    // 界面按各自字段渲染（缺值指标不显示行）
    coverage: (run.coverage
      && (Number.isFinite(Number(run.coverage.branch)) || Number.isFinite(Number(run.coverage.line))))
      ? run.coverage : null,
    slowCases: Array.isArray(run.slowCases) ? run.slowCases : [],
    // REQ-20261211-004 SPEC-04：本轮已登记例外且在合理耗时内的条目（界面「另有 M 条」展示；
    // 随该轮账本落快照，历史轮读自身字段不重算）
    slowExceptionsOk: Array.isArray(run.slowExceptionsOk) ? run.slowExceptionsOk : [],
    mutation: f_mutationView(run.mutation),
  };
  // REQ-20261204-001：阶段进度展示面与运行中的累计已用毫秒（已用毫秒随每次轮询变化，客户端
  // 把它排除在载荷签名外，只更新时间文字不重建结果区——SPEC-02）
  view.stages = f_stagesView(run);
  if (run.status === 'running') {
    const startMs = Date.parse(run.startedAt || '');
    if (Number.isFinite(startMs)) view.elapsedMs = Math.max(0, Date.now() - startMs);
  }
  return view;
}

// 私有：运行摘要首句（REQ-20261204-002）——第一个中文分号「；」之前；超过 60 个字符截到
// 60 个并加「…」（README SPEC-01 / SPEC-02 口径）。任务页最近一次卡的同名规则在前端
// app.js 各有一份（渲染数据源不同：最近一次吃完整 lastRun，历史行由这里算好下发）。
function f_cronSummaryHead(summary) {
  const head = String(summary || '').split('；')[0];
  return head.length > 60 ? `${head.slice(0, 60)}…` : head;
}

// 私有：历史行的轻量展示面（REQ-20261204-002）——只带行内要显示的字段（触发时间 / 触发方式 /
// 结果 / 耗时 / 摘要首句），不带输出全文、完整摘要和逐条明细。账本最坏每轮约 30 万字节，
// 不能跟着任务页 2 秒一次的轮询整包下发；明细等用户点开某一轮时经 i_cronRunDetailView 读取。
function f_runHistoryView(run) {
  if (!run) return null;
  return {
    id: run.id,
    triggerAt: run.triggerAt ?? null,
    trigger: run.trigger ?? '',
    status: run.status,
    durationMs: run.durationMs ?? null,
    summaryHead: f_cronSummaryHead(run.summary),
  };
}

// 内部：某一轮运行的完整明细视图（任务页历史行「查看输出」按需读取，REQ-20261204-002）。
// 运行必须归属该任务（路径带任务 id，按 id 归属、不看名字——任务改名前的运行照样能读）；
// 不存在（已被裁剪等）抛可读原因，由服务端统一错误处理映射为 400 与 error 文案。
function i_cronRunDetailView(dataDir, taskId, runId) {
  const ledger = f_readLedger(dataDir);
  const run = (ledger.runs || []).find((r) => r && r.id === runId);
  if (!run || run.taskId !== taskId) throw new i_AtbError(`运行记录不存在或已被裁剪：${runId}`);
  return f_runView(run);
}

// 私有：从运行账本组装「运行中」视图（与 /api/cron-tasks 的 running 同形；无运行返回 null）。
// 阶段进度与已用毫秒口径与 f_runView 一致（REQ-20261204-001）。
function f_runningRunView(ledger) {
  const running = (ledger.runs || []).find((r) => r && r.status === 'running') || null;
  if (!running) return null;
  return {
    runId: running.id,
    taskId: running.taskId,
    taskName: running.taskName || '',
    trigger: running.trigger ?? '',
    startedAt: running.startedAt ?? null,
    status: 'running',
    stages: f_stagesView(running),
    ...(Number.isFinite(Date.parse(running.startedAt || '')) ? { elapsedMs: Math.max(0, Date.now() - Date.parse(running.startedAt)) } : {}),
  };
}

// 内部：运行中定时测试的只读视图（无运行返回 null）。BUG-20261212-007 方案 C：/api/batch/current
// 与 /api/refine/current 用同一组装向 AI 分析 / AI 开发页签横幅提供运行状态——页签不再经
// /api/cron-tasks 取横幅数据（BUG-20261212-006 的「定时任务接口零新增」口径不变）。
function i_cronRunningView(dataDir) {
  return f_runningRunView(f_readLedger(dataDir));
}

// 内部：任务列表视图（含项目级运行中指示与最近一次运行展示面）
function i_cronTasksView(dataDir) {
  const cfg = i_readTaskConfig(dataDir);
  const ledger = f_readLedger(dataDir);
  const running = f_runningRunView(ledger);
  const newestFirst = f_runsNewestFirst(ledger.runs);
  return {
    ok: true,
    // REQ-20261211-004 SPEC-05：例外清单条数（任务页「查看全部例外」入口计数）
    slowExceptionCount: f_readSlowExceptions(dataDir).length,
    running,
    tasks: cfg.tasks.map((t) => {
      const taskRuns = newestFirst.filter((r) => r && r.taskId === t.id);
      return {
        ...f_taskView(t),
        isRunning: !!(running && running.taskId === t.id),
        lastRun: f_runView(taskRuns[0] || null),
        // REQ-20261204-002：最近一次之前的各轮（新到旧）只带历史行要显示的字段，
        // 最近一次仍随列表带完整展示面（现有行为不变）
        history: taskRuns.slice(1, RUN_KEEP_LIMIT).map((r) => f_runHistoryView(r)),
      };
    }),
  };
}

// 内部：全局聚合视图（跨项目只读；只列出配置了定时任务的项目，运行倒序、最近一次单列）
function i_cronGlobalView(projects) {
  return projects.map(({ root, dataDir, name }) => {
    try {
      const cfg = i_readTaskConfig(dataDir);
      if (!cfg.tasks.length) return { root, name, taskCount: 0 };
      const ledger = f_readLedger(dataDir);
      const runsNewestFirst = f_runsNewestFirst(ledger.runs);
      const latest = f_runView(runsNewestFirst[0] || null);
      // 最近一次到点被延后：延后记录晚于最近一次运行（或尚无运行）时先给一行说明
      const lastDefer = ledger.deferrals[ledger.deferrals.length - 1] || null;
      const deferNewer = lastDefer && (!latest || String(lastDefer.at || '') > String(latest.triggerAt || ''));
      return {
        root,
        name,
        taskCount: cfg.tasks.length,
        // REQ-20261211-004 SPEC-05：例外清单条数（全局面板「查看全部例外」入口计数）
        slowExceptionCount: f_readSlowExceptions(dataDir).length,
        latest,
        history: runsNewestFirst.slice(1, RUN_KEEP_LIMIT).map((r) => f_runView(r)),
        defer: deferNewer
          ? { at: lastDefer.at, reason: lastDefer.reason || '', nextAttemptAt: lastDefer.nextAttemptAt ?? null }
          : null,
      };
    } catch (e) {
      return { root, name, error: String(e && e.message ? e.message : e).slice(0, 200) };
    }
  });
}

// ---------- 空闲判定（SPEC-07：三类在途任意一种存在即延后） ----------

// 私有：读 JSON 文件列表（目录缺失按空处理）
function f_readRunDirEntries(dir) {
  try {
    return fs.readdirSync(dir).map((name) => f_readJson(path.join(dir, name, 'run.json'))).filter(Boolean);
  } catch {
    return [];
  }
}

// 私有：认领锁是否新鲜（REQ-20261201-011 MD-1）：锁文件存在且 mtime 年龄未过 24 小时阈值。
// 与 core.mjs i_acquireLock 的过期接管、i_pruneLocks 的保留判定同口径（age < 阈值视为新鲜；
// 读失败按无锁处理——在途信号宁缺勿滥，不因单文件异常挡住定时任务）。
function f_claimLockFresh(dataDir, itemId) {
  if (!itemId) return false;
  let stat = null;
  try {
    stat = fs.statSync(path.join(dataDir, 'runtime', '.locks', `${itemId}.lock`));
  } catch {
    return false;
  }
  const ageMs = Date.now() - stat.mtimeMs;
  return Number.isFinite(ageMs) && ageMs < MANUAL_CLAIM_LOCK_STALE_MS;
}

// 私有：查找在途来源；返回 null（空闲）或 { itemId, reason }（原因写明在途来源，可读留痕）
function f_findCronBlocker(dataDir) {
  // 1) 在途的 AI 分析（完善）运行：已领取、未回执
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'refine', 'runs'))) {
    if (!['done', 'failed', 'skipped', 'interrupted'].includes(r.phase)) {
      return { itemId: r.itemId || null, reason: `${r.itemId || 'AI 分析'} AI 分析运行在途（run ${r.runId || ''}）` };
    }
  }
  // 2) 在途的 AI 开发运行：已领取、未回执。批量 / Codex 运行（executor 非 manual）按现状判定；
  //    批次终止时剩余条目的 skipped（出局）与完成本轮开发交回分析的 returned 也是终态
  //    记录，不再占用执行（BUG-20261130-004）
  //    REQ-20261201-011 MD-1：manual-<ID> 归因记录不再一律跳过——executor 为 manual 且 phase
  //    为 reserved 的记录与新鲜认领锁同时在场即「手工 AI 开发在途（/dev 认领中）」，排在非
  //    manual 检查之后（批量 / Codex 运行在途优先按现状原因留痕）；只有记录没有锁（已收尾 /
  //    已交回 / 中断残留过期）不算在途，判定只读文件、不改状态。
  const manualReserved = [];
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'dispatch', 'runs'))) {
    if (r.executor === 'manual') {
      if (r.phase === 'reserved' && r.itemId) manualReserved.push(r);
      continue;
    }
    if (!['reported', 'blocked', 'failed', 'interrupted', 'skipped', 'returned'].includes(r.phase)) {
      return { itemId: r.itemId || null, reason: `${r.itemId || 'AI 开发'} AI 开发运行在途（run ${r.runId || ''}）` };
    }
  }
  for (const r of manualReserved) {
    if (f_claimLockFresh(dataDir, r.itemId)) {
      return { itemId: r.itemId, reason: `${r.itemId} 手工 AI 开发在途（/dev 认领中）` };
    }
  }
  // 3) 等待人工决策（holds holding）与等待人工确认（confirms waiting）的条目
  let holds = { items: {} };
  try { holds = i_readHolds(dataDir); } catch { holds = { items: {} }; }
  for (const rec of Object.values(holds.items || {})) {
    if (rec && rec.state === 'holding') {
      return { itemId: rec.itemId || null, reason: `${rec.itemId || '条目'} 等待人工决策` };
    }
  }
  let confirms = { items: {} };
  try { confirms = i_readConfirms(dataDir); } catch { confirms = { items: {} }; }
  for (const rec of Object.values(confirms.items || {})) {
    if (rec && rec.state === 'waiting') {
      return { itemId: rec.itemId || null, reason: `${rec.itemId || '条目'} 等待人工确认` };
    }
  }
  return null;
}

// 内部：运行中的定时测试（claim 互斥查询口；只读账本，不依赖本进程内存态）
function i_cronRunBlock(dataDir) {
  const ledger = f_readLedger(dataDir);
  const running = (ledger.runs || []).find((r) => r && r.status === 'running');
  return running ? { runId: running.id, taskName: running.taskName || '', startedAt: running.startedAt || '' } : null;
}

// ---------- 空闲补做延后的合回（REQ-20261201-011 MD-4） ----------
// 手工开发在定时测试运行中收口时，合回被延后并把待补做标记落在 manual 运行记录
//（mergeBackDeferred）。定时测试结束后的空闲检查在这里补做：f_tickProject 每次到期判定前、
// 看板轮询经 i_cronIdleCatchUp，都先确认无运行中的定时测试再补做，两边不与定时运行重叠。

// 延后合回扫描缓存：manual 运行目录可能积累较多记录，键为「runs 目录 mtime + 全部 run.json
// 最大 mtime」——延后标记的写入 / 清除都改写既有 run.json，键必然变化，未变化时复用上次
// 扫描结果（读目录与 stat 探测，不重复读账本内容）。
let f_deferredScanCache = null;
// 补做在途守卫：同一 dataDir + 条目的补做不并发重入（到期检查与看板轮询两个触发点共用）。
const f_CATCHUP_INFLIGHT = new Set();

// 私有：扫描待补做的延后合回（manual 运行记录 phase='reported' 且带 mergeBackDeferred 的条目）
function f_scanDeferredMergeBacks(dataDir) {
  const runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
  let dirMtimeMs = 0;
  let names = [];
  try {
    dirMtimeMs = fs.statSync(runsDir).mtimeMs;
    names = fs.readdirSync(runsDir);
  } catch {
    return []; // 无运行账本目录：没有延后合回
  }
  let recordsMtimeMs = 0;
  for (const name of names) {
    try {
      recordsMtimeMs = Math.max(recordsMtimeMs, fs.statSync(path.join(runsDir, name, 'run.json')).mtimeMs);
    } catch {
      recordsMtimeMs = Number.MAX_SAFE_INTEGER; // 目录项探测异常：本 tick 禁用缓存，直接重扫
    }
  }
  const key = `${dataDir}:${dirMtimeMs}:${recordsMtimeMs}`;
  if (f_deferredScanCache && f_deferredScanCache.key === key) return f_deferredScanCache.items;
  const items = [];
  for (const name of names) {
    const rec = f_readJson(path.join(runsDir, name, 'run.json'));
    if (rec && rec.executor === 'manual' && rec.phase === 'reported' && rec.mergeBackDeferred && rec.itemId) {
      items.push({ itemId: rec.itemId });
    }
  }
  f_deferredScanCache = { key, items };
  return items;
}

// 私有：对全部待补做条目执行补做（不抛错：单条失败留痕后继续其余条目，下个空闲检查点重试）。
// BUG-20261210-001：改 async——补做里的合回验证走异步通道（spawn 后台执行），本函数的调用点
//（看板轮询 / cron 到期检查）都在服务进程事件循环上，不得被 lint 阻塞。
async function f_catchUpMergeBacks({ projectRoot, dataDir }) {
  for (const entry of f_scanDeferredMergeBacks(dataDir)) {
    const guardKey = `${dataDir}|${entry.itemId}`;
    if (f_CATCHUP_INFLIGHT.has(guardKey)) continue;
    f_CATCHUP_INFLIGHT.add(guardKey);
    try {
      await i_retryDeferredMergeBack({ dataDir, projectRoot, itemId: entry.itemId });
    } catch (e) {
      console.warn(`延后合回补做失败（${entry.itemId}，下个空闲检查点重试）：`, e && e.message ? e.message : e);
    } finally {
      f_CATCHUP_INFLIGHT.delete(guardKey);
    }
  }
}

// 内部：空闲补做入口（到期检查与看板轮询共用；只读判定，不抛错）。定时测试运行中不做补做
//（MD-4 口径：合回避让运行），返回 { ok: false, running: true }；空闲时补做并返回 { ok: true }。
// BUG-20261210-001：改 async（补做的合回验证走异步通道），调用方接住 Promise 即可。
async function i_cronIdleCatchUp({ projectRoot, dataDir }) {
  const ledger = f_readLedger(dataDir);
  if ((ledger.runs || []).some((r) => r && r.status === 'running')) {
    return { ok: false, running: true };
  }
  await f_catchUpMergeBacks({ projectRoot, dataDir });
  return { ok: true, running: false };
}

// ---------- TAP 解析与归属（SPEC-06） ----------

// i_parseTapFailures（解析 TAP 输出中的失败用例）已下沉到叶子模块 tap-parse.mjs（见文件头
// import 处说明），本模块经导入继续按原名使用（重跑与预期红灯归属两处）。

// ---------- 分支覆盖率与用例耗时（REQ-20261203-003 SPEC-03～SPEC-06） ----------

// 私有：从全量测试输出末尾的 node 覆盖率报告解析整卷「all files」行的分支覆盖率百分比
//（保留两位小数；表列为 文件 | 行% | 分支% | 函数%，分支取第二列）。没有覆盖率报告或解析不出返回 null。
function f_parseBranchCoverage(text) {
  const m = String(text || '').match(/^#\s+all files\s*\|[^|\n]*\|\s*([0-9]+(?:\.[0-9]+)?)/m);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}

// 私有：同一「all files」行解析整卷行覆盖率百分比（REQ-20261213-006 SPEC-01；取第一列，
// 保留两位小数，与分支覆盖率各自独立解析）。没有覆盖率报告或该列解析不出返回 null，
// 不影响分支覆盖率的采集。
function f_parseLineCoverage(text) {
  const m = String(text || '').match(/^#\s+all files\s*\|\s*([0-9]+(?:\.[0-9]+)?)/m);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}

// 私有：解析首轮全量输出里每条用例的执行耗时（ok / not ok 行 + 随后 YAML 面的 duration_ms）。
// 失败用例同样是「用例」，带 duration_ms 时照常统计（REQ-20261203-003 SPEC-06，SC-DU-05）；
// 嵌套在套件里的用例行带缩进（node --test 对子测试逐级缩进输出），同样是「每条用例」，
// 照常统计（REQ-20261203-003 SPEC-06，SC-23）。
// 返回 [{ name, durationMs }]；没有 duration_ms 的用例不进列表。
function f_parseCaseDurations(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  const f_caseLine = /^([ ]*)(?:not )?ok\s+\d+\s+-\s+(.+)$/;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(f_caseLine);
    if (!m) continue;
    const pad = m[1];
    const name = i_stripQuotes(m[2].trim());
    // 用例的 YAML 面与用例行同缩进（块内各行再多两格空格）；据此精确对位，跨过更深缩进的
    // 子用例块后仍能对上自己的 duration_ms，遇到同层或更浅的下一用例行即停。
    const yamlBegin = new RegExp(`^${pad}  ---\\s*$`);
    const yamlDone = new RegExp(`^${pad}  \\.\\.\\.\\s*$`);
    const durAt = new RegExp(`^${pad}  duration_ms:\\s*([0-9]+(?:\\.[0-9]+)?)\\s*$`);
    let inYaml = false;
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (yamlBegin.test(line)) { inYaml = true; continue; }
      if (yamlDone.test(line)) break;
      if (inYaml) {
        const dm = line.match(durAt);
        if (dm) {
          out.push({ name, durationMs: Number(dm[1]) });
          break;
        }
        continue;
      }
      const next = line.match(f_caseLine);
      if (next && next[1].length <= pad.length) break;
    }
  }
  return out;
}

// ---------- 用例耗时的文件信息采集与例外判定（REQ-20261211-004 SPEC-01/03） ----------

// 私有：sidecar reporter 模块源码（REQ-20261211-004 SPEC-01，约 20 行的 node:test 自定义
// reporter）。默认导出 async generator，把 test:pass / test:fail 事件逐行输出 JSON
//（file + name + nesting + durationMs），供耗时统计读取「文件 + 用例名 + 耗时」。每次运行前
// 重写到 <dataDir>/runtime/cron/slow-case-reporter.mjs（运行数据目录，不进 Git）。
function f_sidecarReporterSource() {
  return [
    '// REQ-20261211-004 用例耗时统计 sidecar reporter（运行前由 cron-tasks.mjs 重写，不进 Git）：',
    '// node:test 自定义 reporter——test:pass / test:fail 事件逐行输出 JSON，供耗时统计读取文件信息。',
    'export default async function* (stream) {',
    '  for await (const event of stream) {',
    "    if (event && (event.type === 'test:pass' || event.type === 'test:fail')) {",
    '      const durationMs = Number(event.details && event.details.duration_ms);',
    "      yield `${JSON.stringify({ file: event.file || '', name: event.name || '', nesting: Number(event.nesting) || 0, durationMs: Number.isFinite(durationMs) ? durationMs : null })}\\n`;",
    '    }',
    '  }',
    '}',
    '',
  ].join('\n');
}

// 私有：读 sidecar 事件文件并解析成耗时清单（file 已归一为相对项目根的正斜杠相对路径）。
// 文件缺失 / 损坏 / 没有有效条目返回 null——调用方回退现有 TAP 解析（SPEC-08 降级口径：
// 告警照常但元素不带 file，运行成败不受影响）。没有有效 file 或 durationMs 的行跳过不计。
function f_readSidecarDurations(eventsFile, projectRoot) {
  let text = '';
  try {
    text = fs.readFileSync(eventsFile, 'utf8');
  } catch {
    return null;
  }
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    let e = null;
    try {
      e = JSON.parse(line);
    } catch {
      continue; // 残缺行跳过，不据此回退（事件文件整体缺失 / 为空才走回退口径）
    }
    const durationMs = Number(e && e.durationMs);
    if (!e || typeof e.name !== 'string' || !e.name || !Number.isFinite(durationMs)) continue;
    const file = typeof e.file === 'string' && e.file
      ? path.relative(projectRoot, e.file).split(path.sep).join('/')
      : '';
    if (!file) continue;
    out.push({ file, name: e.name, durationMs });
  }
  return out.length ? out : null;
}

// 私有：删除事件文件（运行结束即清，成功 / 失败 / 终止都清；文件不存在即预期终态，其余失败记录不阻断）
function f_unlinkEventsFile(eventsFile) {
  try {
    fs.unlinkSync(eventsFile);
  } catch (e) {
    if (!e || e.code !== 'ENOENT') console.warn('清理 sidecar 事件文件失败（不阻断）：', e && e.message ? e.message : e);
  }
}

// 私有：上限毫秒的秒值文案（整数秒不带小数：6000 → '6'；3500 → '3.5'；四舍五入到一位小数）
function f_limitSecText(limitMs) {
  const s = Number(limitMs) / 1000;
  return String(Number.isInteger(s) ? s : Math.round(s * 10) / 10);
}

// 私有：例外判定纯函数（REQ-20261211-004 SPEC-03，便于黑盒测试与回归）。输入：本轮超 2 秒的
// 用例清单（元素可带 file）+ 登记当时的例外清单；输出 { alerts, okList }——alerts 照常告警
//（未登记原样保留；已登记但超过上限的带 exceptionLimitMs），okList 是已登记且未超上限的合理
// 例外（{ file, name, durationMs, limitMs }）。匹配键 =「文件相对路径 + 用例名」精确相等；
// 同一文件内同名用例共用同一条例外（无法再区分，等价合并——README SPEC-03 写明依据）；不同
// 文件的同名用例互不影响；无 file 的元素（回退口径）无法匹配，照常告警；登记上限非法按未登记。
function f_verdictSlowCases(slowCases, exceptions) {
  const alerts = [];
  const okList = [];
  for (const c of slowCases || []) {
    const hit = c && typeof c.file === 'string' && c.file
      ? (exceptions || []).find((x) => x && x.file === c.file && x.name === c.name)
      : null;
    const limit = hit ? Number(hit.limitMs) : NaN;
    if (hit && Number.isFinite(limit) && Number(c.durationMs) <= limit) {
      okList.push({ file: c.file, name: c.name, durationMs: c.durationMs, limitMs: limit });
    } else if (hit && Number.isFinite(limit)) {
      alerts.push({ ...c, exceptionLimitMs: limit });
    } else {
      alerts.push({ ...c });
    }
  }
  return { alerts, okList };
}

// 私有：覆盖率基准（按指标独立选取，REQ-20261213-006 SPEC-03）——「最近一次成功（status 为 ok）
// 且采集到该指标」的运行；失败运行与未采集该指标的运行都跳过，按触发时间倒序向前找
//（REQ-20261203-003 人工作答 q2）。metric 取 'branch' / 'line'；没有可比基准返回 null。
function f_findCoverageBaseline(runs, runId, metric) {
  const candidates = (runs || [])
    .filter((r) => r && r.id !== runId && r.status === 'ok'
      && r.coverage && Number.isFinite(Number(r.coverage[metric])))
    .sort((a, b) =>
      String(b.triggerAt || b.startedAt || '').localeCompare(String(a.triggerAt || a.startedAt || '')));
  const base = candidates[0] || null;
  return base ? { runId: base.id, [metric]: Number(base.coverage[metric]) } : null;
}

// 私有：本次运行的覆盖率记录（保留两位比较；严格低于基准才判下降告警，相等不算下降）。
// 分支与行两个指标各自独立解析、独立比较、互不影响（REQ-20261213-006 SPEC-01/03）：
// 哪个指标采集到了就记哪个指标的值与比较结论，两列都解析不出返回 null
//（该运行此后也不会成为其他运行的比较基准）。
function f_buildCoverage(ledger, run, branch, line) {
  if (branch == null && line == null) return null;
  const coverage = {};
  if (branch != null) {
    const b = Math.round(Number(branch) * 100) / 100;
    const baseline = f_findCoverageBaseline(ledger.runs, run.id, 'branch');
    const alert = !!baseline && b < Math.round(Number(baseline.branch) * 100) / 100;
    coverage.branch = b;
    coverage.baseline = baseline;
    coverage.alert = alert;
  }
  if (line != null) {
    const l = Math.round(Number(line) * 100) / 100;
    const lineBaseline = f_findCoverageBaseline(ledger.runs, run.id, 'line');
    const lineAlert = !!lineBaseline && l < Math.round(Number(lineBaseline.line) * 100) / 100;
    coverage.line = l;
    coverage.lineBaseline = lineBaseline;
    coverage.lineAlert = lineAlert;
  }
  return coverage;
}

// 私有：百分比展示（固定两位小数，如 76.25 / 80.00）
function f_coveragePct(v) {
  return Number(v).toFixed(2);
}

// 私有：单指标覆盖率句子（分支 / 行共用同一句式，REQ-20261213-006 SPEC-02）：
// 有基准且下降 → 「较基准 ◇% 下降 ◇%，告警」；有基准未下降 → 「基准 ◇%，未下降」；
// 无基准 → 「暂无比较基准」。
function f_coverageMetricSentence(label, value, baselineValue, hasBaseline, alert) {
  if (!hasBaseline) return `${label} ${f_coveragePct(value)}%（暂无比较基准）`;
  if (alert) {
    const drop = Math.round((Number(baselineValue) - Number(value)) * 100) / 100;
    return `${label} ${f_coveragePct(value)}%（较基准 ${f_coveragePct(baselineValue)}% 下降 ${f_coveragePct(drop)}%，告警）`;
  }
  return `${label} ${f_coveragePct(value)}%（基准 ${f_coveragePct(baselineValue)}%，未下降）`;
}

// 私有：覆盖率摘要（拼进运行 summary 与界面口径一致；REQ-20261213-006 SPEC-02）：采集到
// 行覆盖率时在分支覆盖率句之后用「、」连接追加行覆盖率句，句式与分支覆盖率一致；
// 未采集到覆盖率报告时摘要保持「本次未采集到分支覆盖率」不变。
function f_coverageSummaryText(coverage) {
  if (!coverage) return '本次未采集到分支覆盖率';
  const parts = [];
  if (Number.isFinite(Number(coverage.branch))) {
    parts.push(f_coverageMetricSentence('分支覆盖率', coverage.branch, coverage.baseline && coverage.baseline.branch, !!coverage.baseline, !!coverage.alert));
  }
  if (Number.isFinite(Number(coverage.line))) {
    parts.push(f_coverageMetricSentence('行覆盖率', coverage.line, coverage.lineBaseline && coverage.lineBaseline.line, !!coverage.lineBaseline, !!coverage.lineAlert));
  }
  return parts.length ? parts.join('、') : '本次未采集到分支覆盖率';
}

// 私有：用例耗时摘要（REQ-20261203-003 SPEC-06；REQ-20261211-004 SPEC-03 改「超过上限」口径：
// N 只计真正告警条数——合理例外不进告警不计入；已登记例外超上限的行尾注明登记上限）；
// 全部不超上限返回空串
function f_slowCasesSummaryText(slowCases) {
  if (!slowCases || !slowCases.length) return '';
  const rows = slowCases.map((c) => `${c.name} · ${c.durationMs}ms${Number.isFinite(Number(c.exceptionLimitMs)) ? `（已登记例外，上限 ${f_limitSecText(c.exceptionLimitMs)} 秒）` : ''}`);
  return `用例耗时告警：${slowCases.length} 条用例超过上限：${rows.join('、')}`;
}

// 私有：读全部条目状态（id + status；归属判定与预期红灯排除用）
function f_listItemStates(dataDir) {
  try {
    return fs.readdirSync(path.join(dataDir, 'runtime', 'status'))
      .map((name) => f_readJson(path.join(dataDir, 'runtime', 'status', name)))
      .filter((s) => s && s.id)
      .map((s) => ({ id: s.id, status: s.status, type: s.type || 'requirement' }));
  } catch {
    return [];
  }
}

// 私有：test-cases.md 里 code-ref-js 引用块的「方法名 → 条目」索引（文件名无单号时的第二路归属）
// 与「登记路径 → 条目」索引（文件名无单号、用例名≠方法名时的第三路归属，BUG-20261202-015
// EXPECT-02：引入来源写用例登记所属条目，不得在可归因时写「未定位」）。
function f_buildTestMethodIndex(dataDir, items) {
  const index = new Map();
  const pathIndex = new Map();
  for (const it of items) {
    const dir = path.join(dataDir, 'data', it.type === 'bug' ? 'bugs' : 'requirements', it.id);
    let text = '';
    try { text = fs.readFileSync(path.join(dir, 'test-cases.md'), 'utf8'); } catch { continue; }
    const blocks = text.matchAll(new RegExp('```code-ref-(' + i_stackLanguagePattern() + ')\\s*([\\s\\S]*?)```', 'g'));
    for (const block of blocks) {
      try {
        const ref = JSON.parse(block[1]);
        const method = String(ref && ref.method || '').trim();
        if (method) {
          if (!index.has(method)) index.set(method, []);
          if (!index.get(method).some((x) => x.id === it.id)) index.get(method).push(it);
        }
        const refPath = String(ref && ref.path || '').trim().replace(/^\.\//, '');
        if (refPath) {
          if (!pathIndex.has(refPath)) pathIndex.set(refPath, []);
          if (!pathIndex.get(refPath).some((x) => x.id === it.id)) pathIndex.get(refPath).push(it);
        }
      } catch { continue; } // 引用块残缺：跳过该块，不据此归属（显式预期失败，不影响其余引用）
    }
  }
  return { index, pathIndex };
}

// 私有：失败用例归属判定（SPEC-06）：文件名单号 → test-cases 方法名 → 登记路径 → 无法归属。
// 待接受（submitted）/ 已接受（accepted）/ 已计划（planned）的失败是预期红灯 → 排除；
// 多条目登记时任一不属于三态 → 照常展示；无法归属 → 不排除。
function f_attributeFailure(failure, items, methodIndex) {
  const PENDING_STATES = ['submitted', 'accepted', 'planned'];
  const STATUS_LABEL = { submitted: '待接受', accepted: '已接受', planned: '已计划', 'in-progress': '开发中' };
  const base = String(failure.file || '').split('/').pop().toLowerCase();
  let matched = [];
  if (base) {
    const hit = items.find((it) => it.id && base.includes(String(it.id).toLowerCase()));
    if (hit) matched = [hit];
  }
  if (!matched.length) {
    const byMethod = methodIndex.index.get(failure.name);
    if (byMethod && byMethod.length) matched = byMethod;
  }
  if (!matched.length) {
    const relFile = String(failure.file || '').replace(/^\.\//, '');
    const byPath = methodIndex.pathIndex.get(relFile);
    if (byPath && byPath.length) matched = byPath;
  }
  if (!matched.length) {
    failure.itemId = null;
    failure.itemStatus = null;
    failure.excluded = false;
    failure.excludeReason = '';
    return failure;
  }
  const allPending = matched.every((it) => PENDING_STATES.includes(it.status));
  if (allPending) {
    const it = matched[0];
    failure.itemId = it.id;
    failure.itemStatus = it.status;
    failure.excluded = true;
    failure.excludeReason = `归属条目${STATUS_LABEL[it.status] || it.status}，预期红灯（尚未开发）`;
  } else {
    failure.itemId = matched[0].id;
    failure.itemStatus = matched[0].status;
    failure.excluded = false;
    failure.excludeReason = '';
  }
  return failure;
}

// ---------- 失败重跑（SPEC-10：只重跑上一轮失败的用例，最多两轮） ----------

function f_escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 私有（BUG-20261218-011）：重跑组按失败文件语言取运行器——JS 文件经 JS 栈目录唯一事实源推导
//（项目 test 脚本为 node --test 形态且声明 TS 加载器时前置同一加载器，否则裸形态），其余扩展名
// 维持既有裸 node --test（不在本单范围）。栈能力按文件头约定经 i_stackOf 路由栈对象取用。
function f_rerunRunnerOf(projectRoot, file) {
  const bare = { command: 'node', args: ['--test'] };
  if (i_languageOfFilePath(file) !== 'js') return bare;
  const stack = i_stackOf('js')?.['lintest-info'] ?? null;
  return typeof stack?.testRunner === 'function' ? stack.testRunner(projectRoot) : bare;
}

// 私有：整组终止定时测试子进程（BUG-20261204-006）。子进程以独立进程组启动后，按负号 pid 向
// 整组投递 SIGKILL——`node --test` 再拉起的下层测试执行进程一并结束，不留孤儿；与确认测试执行器
//（scripts/lib/confirm-store.mjs f_spawnTestRun 的 killGroup）同构。整组投递失败（ESRCH 等竞态，
// 进程可能已自行退出）回退直接终止；Windows 无独立进程组，直接终止。
// 整组投递经进程门面（liteProcess）发出，不直接用真机 process.kill（BUG-20261226-002）：子进程本身
// 经门面拉起，信号也必须落在同一个进程面。此前裸投递会旁路到运行本进程的真机——装配了内存世界的
// 用例里子进程 PID 是虚拟编号，真机上恰好有同号进程组时就会误结束真实进程，且因未抛错不再回退去
// 结束虚拟子进程。门面未装配时原样转发真机 process.kill，真机语义不变。
function f_killCronChild(child) {
  try {
    if (process.platform === 'win32') child.kill('SIGKILL');
    else liteProcess.kill(-child.pid, 'SIGKILL');
  } catch {
    try {
      child.kill('SIGKILL');
    } catch (e) {
      console.warn('补充终止定时测试子进程失败（进程可能已自行退出，不阻断）', e && e.message ? e.message : e);
    }
  }
}

// 私有：执行一轮重跑（<运行器> --test-name-pattern <转义正则> <失败文件绝对路径>；参数以数组
// 传递、不经 shell 拼接；runner 为 BUG-20261218-011 按文件语言推导的运行器——JS 文件取 JS 栈
// 推导结果，项目口径声明加载器时前置同一加载器，其余文件维持裸 node --test）。
// 返回 { code, output, error }：启动失败 / 进程级错误时
// error 非空且 code 为 null，其余 error 为空（BUG-20261204-005：定时现场重跑两轮全空但
// 手工同命令可取得结果，现场差异未知——错误信息留痕进注记，供下次定时运行定位）；
// 超过 RERUN_TIMEOUT_MS 未结束返回 null，f_rerunFailures 对 null 走既有 missingResults 落账口径。
// BUG-20261204-006：以独立进程组启动（detached，终止 / 超时才能按组整投递）；超过时限不再
// 永远等 close——挂住的重跑被整组终止。定时器用裸 setTimeout / clearTimeout 标识（文件头
// 环境边界约定），Promise 结算即撤销定时器，自然结束（含时限边界竞态）不触发超时终止。
async function f_runNodeTest({ projectRoot, pattern, file, handle, runner }) {
  let child;
  try {
    child = liteChildProcess.spawn(runner.command, [...runner.args, '--test-name-pattern', pattern, file], {
      cwd: projectRoot,
      detached: process.platform !== 'win32',
    });
  } catch (error) {
    return { code: null, output: '', error: f_spawnErrorText(error) };
  }
  handle.child = child;
  let out = '';
  child.stdout?.on('data', (c) => { out += c; });
  child.stderr?.on('data', (c) => { out += c; });
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const done = (v) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(v);
    };
    child.on('error', (err) => done({ code: null, output: String(out), error: f_spawnErrorText(err) }));
    child.on('close', (code) => done({ code, output: String(out).slice(0, OUTPUT_MAX_CHARS) }));
    timer = setTimeout(() => {
      f_killCronChild(child); // 超时：挂住的重跑整组终止，结果按 null（未取得结果）处理
      done(null);
    }, RERUN_TIMEOUT_MS);
    if (timer && typeof timer.unref === 'function') timer.unref();
  });
}

// 私有：重跑子进程的错误文本（Error 取 message，其余原样字符串化）
function f_spawnErrorText(error) {
  return String(error instanceof Error ? error.message : error || '');
}

// 私有：把一轮重跑各组 spawn 的现场收敛成一行诊断（组数 / 启动失败 / 退出码非 0 / 空输出 /
// 首组输出首段），拼进「未取得结果」注记——两轮注记共享 ERROR_MAX_CHARS 上限，须保持紧凑
//（BUG-20261204-005 附带发现：三次定时运行两轮重跑全部未取得结果，现场差异无从定位）。
function f_rerunDiagnose(spawns) {
  const spawnFailed = spawns.filter((s) => s.error).length;
  const nonZero = spawns.filter((s) => !s.error && s.code !== 0).length;
  const emptyOut = spawns.filter((s) => !s.error && !s.outputLength).length;
  let text = `重跑 ${spawns.length} 组，启动失败 ${spawnFailed}，退出码非 0 ${nonZero}，空输出 ${emptyOut}`;
  const first = spawns.find((s) => !s.error && s.outputLength > 0);
  if (first) {
    text += `；首组输出「${first.outputHead.replace(/\s+/g, ' ').trim().slice(0, 90) || '（空白）'}」`;
  }
  return text;
}

// 私有：对保留失败执行最多两轮重跑；就地修改 failures（转通过者移除）并返回重跑记录。
// REQ-20261204-001：重跑开始与每次轮次 / 文件变化即时落账到 stages.rerun（SPEC-04，进度由
// handle 携带的阶段视图写入——重跑结束时的结论由调用方收尾）
async function f_rerunFailures({ projectRoot, failures, handle }) {
  const passedOnRerun = [];
  const notes = [];
  let rounds = 0;
  const stages = handle.stages || null;
  const writeRerunProgress = (round, fileIndex, fileCount) => {
    if (!stages || !handle.dataDir) return;
    const nowIso = new Date().toISOString();
    const startedAt = (stages.rerun && stages.rerun.startedAt) || nowIso;
    stages.rerun = { status: 'running', startedAt, finishedAt: null, durationMs: null, round, fileIndex, fileCount };
    f_writeStages(handle.dataDir, handle.runId, stages);
  };
  for (const f of failures) f.firstMessage = f.message; // 首轮现场（SPEC-03 passedOnRerun.firstMessage）
  while (rounds < RERUN_MAX_ROUNDS && failures.length) {
    rounds += 1;
    const byFile = new Map();
    for (const f of failures) {
      if (!byFile.has(f.file)) byFile.set(f.file, []);
      byFile.get(f.file).push(f);
    }
    const stillFailed = [];
    const passed = [];
    let missingResults = false;
    let fileIndex = 0;
    const roundSpawns = []; // 本轮各组重跑现场（BUG-20261204-005：未取得结果时收敛进注记）
    for (const [file, group] of byFile) {
      fileIndex += 1;
      writeRerunProgress(rounds, fileIndex, byFile.size);
      const pattern = group.map((f) => `^${f_escapeRegex(f.name)}$`).join('|');
      const res = await f_runNodeTest({ projectRoot, pattern, file, handle, runner: f_rerunRunnerOf(projectRoot, file) });
      if (handle.aborted) return null;
      roundSpawns.push({
        file,
        code: res ? res.code : null,
        error: res ? (res.error || '') : '子进程执行失败',
        outputLength: res ? res.output.length : 0,
        outputHead: res ? res.output : '',
      });
      const reportedFailures = i_parseTapFailures(res?.output);
      const reportedPasses = new Set(Array.from(
        (res?.output || '').matchAll(/^ok\s+\d+\s+-\s+(.+)$/gm),
        (match) => match[1].trim(),
      ));
      for (const f of group) {
        const reportedFailure = reportedFailures.find((result) => result.name === f.name);
        if (!reportedFailure && reportedPasses.has(f.name)) {
          passed.push(f);
          continue;
        }
        if (!reportedFailure) missingResults = true;
        if (reportedFailure?.message) f.message = reportedFailure.message;
        f.rerunRounds = rounds;
        stillFailed.push(f);
      }
    }
    if (missingResults) notes.push(`第 ${rounds} 轮重跑未取得结果：相关用例按仍失败处理（诊断：${f_rerunDiagnose(roundSpawns)}）`);
    for (const f of passed) {
      passedOnRerun.push({ name: f.name, file: f.file, firstMessage: f.firstMessage || f.message, round: rounds });
    }
    failures.length = 0;
    failures.push(...stillFailed); // 已通过的本轮不再进入下一轮
  }
  return { rounds, passedOnRerun, output: notes.join('；').slice(0, ERROR_MAX_CHARS) };
}

// ---------- 自动提 Bug（SPEC-09：待接受 + 创建留痕提交 + 同用例去重追加） ----------

const f_AUTO_BUG_MARKER = '- 来源：定时任务自动登记（REQ-20261030-001）';
// 输出截断类自动 Bug 的去重识别键（BUG-20261201-003）：README 含此行即同一现场，再次截断时追加
const f_TRUNCATED_BUG_KEY = '- 输出截断：';

// 私有：读条目目录 README
function f_readItemReadme(dataDir, type, id) {
  try {
    return fs.readFileSync(path.join(dataDir, 'data', type === 'bug' ? 'bugs' : 'requirements', id, 'README.md'), 'utf8');
  } catch {
    return '';
  }
}

// 私有：找可承接追加的自动 Bug（未 done、未合入 dev，README 含自动登记标记与同一失败现场标识）。
// BUG-20261214-005 两处收窄：① 已合入 dev（合并账本有归属该单、phase=committed 留痕）的单不承接
// 追加——直接跳过，调用方找不到可承接单时新建待接受单，天然满足「不写入、不尝试退回、直接新建」；
// ② 同一失败只认 README「- 失败用例：」行登记的用例名——结果摘要与耗时告警清单等非失败记录里
// 出现的用例名不算命中（整份 README includes 会把上一轮超时清单里的名字误判为失败过）
function f_findOpenAutoBug(dataDir, { failures, lintError, truncated }) {
  let states = [];
  try {
    states = fs.readdirSync(path.join(dataDir, 'runtime', 'status'))
      .map((name) => f_readJson(path.join(dataDir, 'runtime', 'status', name)))
      .filter((s) => s && s.id && String(s.id).startsWith('BUG-'));
  } catch {
    return null;
  }
  const mergedIndex = i_committedItemIndex(dataDir);
  for (const st of states) {
    if (st.status === 'done') continue;
    if (mergedIndex.has(st.id)) continue; // 已合入 dev 的单不承接（见上，统一判定）
    const readme = f_readItemReadme(dataDir, 'bug', st.id);
    if (!readme.includes(f_AUTO_BUG_MARKER)) continue;
    if (truncated) {
      if (readme.includes(f_TRUNCATED_BUG_KEY)) return st;
      continue;
    }
    if (lintError) {
      if (readme.includes('测试未运行')) return st;
      continue;
    }
    const registeredFailures = new Set(
      Array.from(readme.matchAll(/^- 失败用例：(.+)$/gm), (m) => m[1].trim()),
    );
    if ((failures || []).some((f) => f.name && registeredFailures.has(f.name.trim()))) return st;
  }
  return null;
}

// 私有：向既有自动 Bug 追加一条失败记录（新失败记录追加到尚未完成的 Bug 上）
function f_appendBugRecord(dataDir, bugId, lines) {
  const file = path.join(dataDir, 'data', 'bugs', bugId, 'README.md');
  const cur = f_readItemReadme(dataDir, 'bug', bugId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${cur.replace(/\n*$/, '\n')}\n${lines.join('\n')}\n`);
}

// 私有：追加失败记录成功后，把既有自动 Bug 按既有「退回已接受」流转退回已接受
//（REQ-20261207-001，定时任务与发布前 main 全量测试两条通路共用，SPEC-01 / SPEC-02 / SPEC-06）。
// 只有已计划与开发中才尝试：开发中需已上报待测试（agentCompletedAt 在场），已接受与待接受
// 不尝试（不产生重复「→ 已接受」历史，也不替人把待接受点成已接受）。流转走 i_setStatus 的
// 既有防呆，不绕过、不 force：开发中未上报 / 活跃待人工决策（hold）/ 未作答的分析确认记录
// 三类拦截原样上抛，原因（既有拦截文案，含单号）如实返回给调用方落账本次运行记录（SPEC-03）；
// 退回动作本身的意外失败同样如实返回，不改变运行结论（SPEC-04）。开发中退回成功后工作区按
// 既有通道停放保留现场（REQ-20261204-005，i_parkWorktreeForReturnToAccepted 永不抛错；
// 此处兜底 try/catch 只留警告，停放失败不改变已完成的退回）。
// 返回 { attempted, error }：attempted=false 表示未尝试退回（目标本就是已接受 / 待接受，或
// 状态读不到）；error 为空表示退回成功，非空为受阻 / 失败原因。
function f_returnAppendedBugToAccepted({ dataDir, projectRoot, bugId, runId }) {
  let from = null;
  try {
    const st = f_readJson(path.join(dataDir, 'runtime', 'status', `${bugId}.json`));
    from = st && typeof st.status === 'string' ? st.status : null;
  } catch {
    from = null;
  }
  if (from !== 'planned' && from !== 'in-progress') return { attempted: false, error: null };
  try {
    i_setStatus(dataDir, bugId, 'accepted', { by: 'cron', note: `追加失败记录，自动退回已接受（运行 ${runId}）` });
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    return { attempted: true, error: (msg.includes(bugId) ? msg : `${bugId} ${msg}`).slice(0, ERROR_MAX_CHARS) };
  }
  if (from === 'in-progress') {
    try {
      i_parkWorktreeForReturnToAccepted({ dataDir, projectRoot, itemId: bugId });
    } catch (e) {
      console.warn(`追加退回后的工作区停放失败（不阻断）：`, e && e.message ? e.message : e);
    }
  }
  return { attempted: true, error: null };
}

// 私有：为保留失败 / lint 失败 / 输出截断 / 脚本配置缺失创建（或追加）自动 Bug；失败路径如实返回
// 原因，不抛错。REQ-20261209-001：脚本配置缺失（missingNotes）与 lint 失败走同一个 Bug 规则
//（README SPEC-04/05，不重复提单）；lintTruncated：lint 段输出被截断时的说明文字——Bug 正文只
// 陈述「lint 失败 + 被截断 + 已保存的错误摘要」，不写「测试未运行」，不拿报错片段当 lint 原因；
// truncated：测试段输出被截断且看不到任何用例结果时的说明文字（BUG-20261201-003）——这时既不是
// 测试失败也不是 lint 失败，正文只陈述「被截断、无法判断」
function f_ensureAutoBug({ dataDir, projectRoot, task, run, failures, lintError, truncated, lintTruncated, missingNotes, lintLabel = 'npm run lint' }) {
  const blockedLine = missingNotes
    ? (missingNotes.some((n) => n.includes('未配置 lint 脚本'))
      ? '- 测试未运行：脚本配置缺失，静态检查与测试阶段都没有执行，不能视为全部通过。'
      : '- 测试未运行：项目未配置 test:coverage 脚本，测试阶段没有执行，不能视为全部通过。')
    : `- 测试未运行：lint 进程（${lintLabel}）失败，测试阶段没有执行，不能视为全部通过。`;
  const truncKeyText = lintTruncated || truncated; // 两种截断共用同一去重识别键（输出截断：）
  try {
    const existing = f_findOpenAutoBug(dataDir, { failures, lintError, truncated: truncKeyText });
    if (existing) {
      const lines = [
        `## 追加失败记录 ${new Date().toISOString()}`,
        '',
        `- 运行：${run.id} · 触发 ${run.triggerAt} · 结果摘要：${run.summary || ''}`,
        ...(truncKeyText
          ? [`${f_TRUNCATED_BUG_KEY}${truncKeyText}`, ...(lintError ? [`- lint 错误原因：${lintError}`] : [])]
          : lintError
            ? [`- lint 错误原因：${lintError}`, blockedLine]
            : []),
        ...(failures || []).map((f) => `- 失败用例：${f.name}\n- 所在测试文件：${f.file}\n- 错误信息：${f.message}`),
      ];
      f_appendBugRecord(dataDir, existing.id, lines);
      // REQ-20261207-001：追加成功后按既有「退回已接受」流转自动退回（SPEC-01～03）；受阻或
      // 失败原因如实带出，由调用方写进本次运行记录（bugReturnError），不影响追加与运行结论
      const returned = f_returnAppendedBugToAccepted({ dataDir, projectRoot, bugId: existing.id, runId: run.id });
      return { bugIds: [existing.id], error: null, returnError: returned.error };
    }
    const title = truncKeyText && !lintTruncated
      ? `定时测试输出过长被截断，无法判断结果（${task.name}）`
      : missingNotes
        ? `定时测试脚本配置缺失（${task.name}）`
        : lintError
          ? `定时测试 lint 失败（${task.name}）`
          : `定时测试失败：${String(failures[0].name).slice(0, 80)}${failures.length > 1 ? ` 等 ${failures.length} 条用例` : ''}`;
    const shortTitle = [...title].length > 120 ? [...title].slice(0, 119).join('') + '…' : title;
    const runLine = `- 当次运行：${run.id} · 触发 ${run.triggerAt} · 退出码 ${run.exitCode ?? '无'} · 耗时 ${run.durationMs ?? 0}ms\n- 结果摘要：${run.summary || ''}`;
    const description = lintTruncated
      ? [
        f_AUTO_BUG_MARKER, // 去重识别标记：再次截断时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的定时检查静态检查（lint）未通过，由看板自动登记。`,
        '',
        `- lint 错误原因：${lintError}`,
        `${f_TRUNCATED_BUG_KEY}${lintTruncated}`,
        '- lint 进程退出码非 0，测试阶段没有启动，本次运行按失败处理。',
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n')
      : truncated
      ? [
        f_AUTO_BUG_MARKER, // 去重识别标记：再次截断时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量检查退出码 ${run.exitCode ?? '无'}，输出超过保存上限被截断，由看板自动登记。`,
        '',
        `${f_TRUNCATED_BUG_KEY}${truncated}`,
        '- 这不是「测试失败」，也不能断定是「lint 失败」：保存范围内没有任何用例结果，lint 与测试是否执行都无法判断。本次运行按失败处理。',
        '- 处理建议：在项目里手动跑一次 npm test 看完整输出；输出过长通常是因为报错太多，可以先修掉已知的失败用例再重试。',
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n')
      : missingNotes
      ? [
        f_AUTO_BUG_MARKER, // 去重识别标记：同用例再次失败时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的定时检查无法启动，由看板自动登记。`,
        '',
        `- 缺失脚本配置：${missingNotes.join('；')}`,
        blockedLine,
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n')
      : lintError
      ? [
        f_AUTO_BUG_MARKER, // 去重识别标记：同用例再次失败时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量检查未通过，由看板自动登记。`,
        '',
        `- lint 错误原因：${lintError}`,
        blockedLine,
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n')
      : [
        f_AUTO_BUG_MARKER, // 去重识别标记：同用例再次失败时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量测试有未被排除的失败用例，由看板自动登记。`,
        '',
        ...(failures || []).flatMap((f) => [`- 失败用例：${f.name}`, `- 所在测试文件：${f.file}`, `- 错误信息：${f.message}`]),
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n');
    const st = i_createItem(dataDir, { type: 'bug', title: shortTitle, description, by: 'cron' });
    i_commitItemCreation({
      projectRoot,
      itemId: st.id,
      itemDir: path.join(dataDir, 'data', 'bugs', st.id),
    });
    // 新建即为待接受：本单的自动退回只针对「向既有自动 Bug 追加」，这里无退回动作
    return { bugIds: [st.id], error: null, returnError: null };
  } catch (e) {
    // 提 Bug 失败：运行账本如实记录原因（SPEC-09 异常），运行结果本身不改判
    return { bugIds: [], error: String(e && e.message ? e.message : e).slice(0, 200), returnError: null };
  }
}

// ---------- 重跑转通过自动提 Bug（REQ-20261215-001，与失败类并行，识别标记互不混用） ----------

// 私有：读项目根 HEAD 作为被测提交（发起全量测试时的现场）。经 lite-child_process 门面
//（lite-board 世界分派给 lite-cmd-git，未 mock 时透传原生 git），取不到返回 null，
// Bug 正文如实写「未知」，不阻塞提单。
function f_projectHeadCommit(projectRoot) {
  try {
    const r = liteChildProcess.spawnSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8', timeout: 60_000, maxBuffer: 1024 * 1024 });
    return r.status === 0 ? String(r.stdout || '').trim() : null;
  } catch {
    return null;
  }
}

// 私有：为本轮重跑转通过的用例登记（或追加）转通过自动 Bug（REQ-20261215-001 SPEC-01 /
// SPEC-03 / SPEC-06）。整轮按通过处理（ok=true）且转通过名单非空时收尾调用；登记动作不改判
// 运行真实结论，建单 / 追加失败原因如实带出，由调用方写进运行记录（bugError / bugReturnError）。
// 被测提交取测试段发起前捕获的项目根 HEAD（testedCommit），不用收尾时刻的 HEAD——
// 提单留痕提交（i_commitItemCreation）会改变 HEAD，不能把本次提单提交当成被测现场。
function f_ensureRerunPassBug({ dataDir, projectRoot, task, run, testedCommit }) {
  const cases = (run.rerun && Array.isArray(run.rerun.passedOnRerun)) ? run.rerun.passedOnRerun : [];
  if (!cases.length) return { bugIds: [], error: null, returnError: null };
  return i_ensureRerunPassBug({
    dataDir,
    projectRoot,
    intro: `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。`,
    runRef: `${run.id} · 触发 ${run.triggerAt}`,
    outputLine: '- 输出位置：看板定时任务运行记录（当次运行保存的全量测试输出）',
    commit: testedCommit,
    cases,
  });
}

// ---------- 发布前 main 全量测试自动提 Bug（REQ-20261201-009 SPEC-04 / 04-1 / 07） ----------

// 去重识别标记：README 含此行即发布前 main 全量测试自动登记的 Bug（与定时任务的标记互不混用）
const f_MAIN_TEST_BUG_MARKER = '- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）';
// 去重键：同一版本的失败记录都追加到同一条尚未完成的 Bug 上（按版本号，不按失败用例）
const f_MAIN_TEST_VERSION_KEY = '- 版本：';

// 私有：一次失败的清单行（新建正文与追加记录共用同一写法，页面与正文口径一致）
function f_mainTestFailureLines({ failures, timeout }) {
  if (timeout) return ['- 测试超时未完成：全量测试超过时限被终止，没有拿到用例结果'];
  return (failures || []).flatMap((f) => [`- 失败用例：${f.name}`, `- 所在测试文件：${f.file || '（未提供）'}`, `- 错误信息：${f.message || '（未提供）'}`]);
}

// 内部：包内协作（build-publish 发布流程调用）——为发布前 main 全量测试失败创建或追加自动 Bug。
// 同版本已有未完成且未合入 dev（非 done、无 phase=committed 合回留痕，BUG-20261214-005）的此类
// Bug 时只追加一条失败记录，否则新建待接受的 Bug 并留痕提交；
// 失败路径如实返回原因，不抛错（发布运行仍按失败收尾，不因提 Bug 失败改判）。
export function i_ensureMainTestBug({ dataDir, projectRoot, version, runId, failures = [], timeout = false }) {
  try {
    const versionKey = `${f_MAIN_TEST_VERSION_KEY}v${version}`;
    // BUG-20261214-005：已合入 dev（合并账本有归属该单、phase=committed 留痕）的同版本 Bug 不再
    // 承接追加——跳过（与定时任务通路统一收口），找不到可承接单时走下方新建待接受单
    const mergedIndex = i_committedItemIndex(dataDir);
    const existing = f_listItemStates(dataDir)
      .filter((st) => st.type === 'bug' && st.status !== 'done' && !mergedIndex.has(st.id))
      .find((st) => {
        const readme = f_readItemReadme(dataDir, 'bug', st.id);
        return readme.includes(f_MAIN_TEST_BUG_MARKER) && readme.includes(versionKey);
      });
    const lines = f_mainTestFailureLines({ failures, timeout });
    if (existing) {
      f_appendBugRecord(dataDir, existing.id, [
        `## 追加失败记录 ${new Date().toISOString()}`,
        '',
        `- 发布运行：${runId}`,
        ...lines,
      ]);
      // REQ-20261207-001（SPEC-06）：发布前 main 全量测试与定时任务同口径——追加成功后按既有
      // 「退回已接受」流转自动退回；受阻或失败原因带出给调用方写进发布运行记录
      //（mainTest.bugReturnError），不影响发布结论
      const returned = f_returnAppendedBugToAccepted({ dataDir, projectRoot, bugId: existing.id, runId });
      return { bugIds: [existing.id], error: null, returnError: returned.error };
    }
    const title = timeout
      ? `发布前 main 全量测试失败（v${version}，测试超时）`
      : `发布前 main 全量测试失败（v${version}，${failures.length} 个用例）`;
    const description = [
      f_MAIN_TEST_BUG_MARKER, // 去重识别标记：同版本再次失败时追加到本 Bug
      versionKey,
      `发布版本 v${version} 前在本地 main 的隔离工作树里跑全量测试未通过，由看板自动登记；发布已停止，版本保持未发布。`,
      '',
      ...lines,
      '',
      `- 发布运行：${runId}`,
      '',
      '引入来源：未定位（发布前 main 全量测试发现，排查过程见发布运行记录）。',
    ].join('\n');
    const st = i_createItem(dataDir, { type: 'bug', title, description, by: 'cron' });
    i_commitItemCreation({
      projectRoot,
      itemId: st.id,
      itemDir: path.join(dataDir, 'data', 'bugs', st.id),
    });
    // 新建即为待接受：本单的自动退回只针对「向既有自动 Bug 追加」，这里无退回动作
    return { bugIds: [st.id], error: null, returnError: null };
  } catch (e) {
    return { bugIds: [], error: String(e && e.message ? e.message : e).slice(0, 200), returnError: null };
  }
}

// 私有：变异结果展示面（REQ-20261203-003 起新运行不再产生变异记录，仅历史运行只读保留；
// 跳过的运行不在界面展示变异行——README 口径）
function f_mutationView(mutation) {
  if (!mutation || mutation.status === 'skipped') return null;
  const results = Array.isArray(mutation.results) ? mutation.results : [];
  const count = (status) => results.filter((r) => r && r.status === status).length;
  return {
    status: mutation.status,
    reason: mutation.reason || '',
    baseline: mutation.baseline || '',
    timezone: mutation.timezone || '',
    verified: count('failed'),
    green: count('stable-green'),
    migrated: count('migrated-green'),
    unstable: count('unstable'),
    unverified: count('unverified'),
    nonCase: count('non-case'),
    total: results.length,
    results: results.map((r) => ({
      file: r.file || '',
      status: r.status || '',
      itemId: r.itemId ?? null,
      runs: Number(r.runs) || 0,
      cases: Array.isArray(r.cases) ? r.cases : [],
      // BUG-20261202-036：逐用例结论与识别键、文件内全部跑绿 Bug（旧记录没有该字段时为空数组）
      caseVerdicts: Array.isArray(r.caseVerdicts) ? r.caseVerdicts : [],
      bugIds: Array.isArray(r.bugIds) ? r.bugIds : (r.bugId ? [r.bugId] : []),
      message: r.message || '',
      bugId: r.bugId ?? null,
    })),
  };
}

// ---------- 运行执行（REQ-20261209-001 两段编排：先 npm run lint，通过后再 npm run test:coverage；不再执行 npm test） ----------

// 私有：lint 失败原因摘要（取 eslint 风格 error 行；无匹配时保头段输出）
function f_lintErrorSummary(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const errLines = lines.filter((l) => /\berror\b/i.test(l));
  const pick = (errLines.length ? errLines : lines).slice(0, 6);
  const joined = pick.join('；');
  return (joined || 'lint 失败（无输出摘要）').slice(0, ERROR_MAX_CHARS);
}

// 私有：把最终状态写回账本（重读-更新-原子写；账本可能已被追加）
function f_finishRun(dataDir, runId, patch) {
  const ledger = f_readLedger(dataDir);
  const cur = ledger.runs.find((r) => r && r.id === runId);
  if (!cur) return;
  if (f_ACTIVE.get(dataDir)?.runId === runId) f_ACTIVE.delete(dataDir);
  Object.assign(cur, patch);
  f_trimLedger(ledger);
  f_saveLedger(dataDir, ledger);
}

// ---------- 阶段进度（REQ-20261204-001：lint → 全量测试 → 失败重跑 → 汇总四阶段） ----------

// 私有：构造初始阶段视图（运行开始）：静态检查进行中，其余三段等待中。每段都有 startedAt、
// finishedAt（ISO 时间，尚未发生为 null）与 durationMs（毫秒，未记录为 null）——README 数据口径
function f_initialStages(startedAt) {
  return {
    lint: { status: 'running', startedAt, finishedAt: null, durationMs: null },
    test: { status: 'pending', startedAt: null, finishedAt: null, durationMs: null },
    rerun: { status: 'pending', startedAt: null, finishedAt: null, durationMs: null },
    summary: { status: 'pending', startedAt: null, finishedAt: null, durationMs: null },
  };
}

// 私有：阶段变化即时落账（SPEC-04）：重读后只改本次运行记录的 stages 再原子写，不等运行结束；
// 不经 f_finishRun——它会删在途句柄并裁剪账本，运行中途调用会让「终止」找不到子进程、迟到回调
// 失去「已终止就返回」的标记（设计口径），裁剪仍只在运行结束时做
function f_writeStages(dataDir, runId, stages) {
  const ledger = f_readLedger(dataDir);
  const cur = ledger.runs.find((r) => r && r.id === runId);
  if (!cur) return;
  cur.stages = stages;
  f_saveLedger(dataDir, ledger);
}

// 私有：阶段进度展示面（REQ-20261204-001）：运行中的阶段附带按服务端时钟算出的已用毫秒
// elapsedMs（随每次轮询变化）；旧记录没有 stages 字段时返回 null，界面不显示阶段列表、
// 也不回写旧记录（SPEC-08）
function f_stagesView(run) {
  const stages = run && run.stages;
  if (!stages || typeof stages !== 'object') return null;
  const nowMs = Date.now();
  const view = {};
  for (const key of ['lint', 'test', 'rerun', 'summary']) {
    const st = stages[key];
    if (!st || typeof st !== 'object') continue;
    const next = { ...st };
    if (next.startedAt && !next.finishedAt) {
      const startMs = Date.parse(next.startedAt);
      if (Number.isFinite(startMs)) next.elapsedMs = Math.max(0, nowMs - startMs);
    }
    view[key] = next;
  }
  return Object.keys(view).length ? view : null;
}

// 私有：单次运行的完整链路：running 落账 → npm test → lint/test 判定 → 归属排除 →
// 重跑 → 自动提 Bug → 终态落账。人工终止后迟到回调不再改写终态（SPEC-08）。
function f_startRun({ projectRoot, dataDir, task, triggerAt, trigger }) {
  const ledger0 = f_readLedger(dataDir);
  if (ledger0.runs.some((r) => r && r.status === 'running')) return; // 双保险：同项目一次只跑一个
  const startedAt = new Date().toISOString();
  const run = {
    id: `cr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    taskId: task.id,
    taskName: task.name,
    triggerAt,
    ...(trigger ? { trigger } : {}),
    startedAt,
    status: 'running',
    exitCode: null,
    durationMs: null,
    lint: null,
    test: null,
    summary: '',
    failures: [],
    excludedCount: 0,
    bugIds: [],
    rerun: { rounds: 0, passedOnRerun: [], output: '' },
    stages: f_initialStages(startedAt), // REQ-20261204-001：运行开始即记静态检查进行中（SPEC-04）
  };
  ledger0.runs.push(run);
  f_trimLedger(ledger0);
  f_saveLedger(dataDir, ledger0);
  return {
    runId: run.id,
    // BUG-20261212-008：运行收尾（正常结束 / 人工终止后的迟到回调 / 启动失败都经此 Promise
    // 落定）即确保延后合回补做定时器与待补做事项一致——定时测试运行中收口的延后标记由这次
    // 补做拾取，运行一结束就补做，不再依赖之后正好有看板请求（主刷新停止后页面可能不再发
    // 列表请求）。finally 不改写原 Promise 的落定结果与拒绝。
    completion: Promise.resolve(f_executeRun({ projectRoot, dataDir, task, run })).finally(() => {
      i_ensureIdleCatchUpLoop({ projectRoot, dataDir });
    }),
  };
}

// 私有：读项目 package.json 的 scripts 配置（REQ-20261209-001 SPEC-04/05）。文件缺失或损坏
//（JSON 解析失败）返回 null，按「没有配置脚本」处理，不猜默认值；判定发生在每轮启动前，
// 运行中的轮次不受影响，下一轮按新配置判定（设计口径）
function f_readPackageScripts(projectRoot) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    return pkg && pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : null;
  } catch {
    return null;
  }
}

// ---------- REQ-20261214-003 创建时脚本检测与自动设置 ----------
// 创建定时任务（POST /api/cron-tasks）时按运行时同口径检测项目 package.json 的 lint 与
// test:coverage 脚本：缺脚本不落任务，先返回缺失清单，用户确认后由 setup-scripts 入口补写
// 缺失键并完成创建（SPEC-02 / SPEC-03）。判定复用上面的 f_readPackageScripts（与运行阶段
// REQ-20261209-001 同一读取与「已配置 = 键存在且值为非空字符串」口径，不复制判定逻辑）。

// SPEC-03 默认命令（待人工确认；README SPEC-03 与确认框文案同源，调整时三处一起改）：
// 取 Node 生态通用形态——lint 用 eslint 裸命令，test:coverage 用 Node 内置 test runner 的
// 覆盖率参数；对齐 agent-team-board 自身脚本形态（带警告阈值 / 本仓测试目录 glob）对外部
// 项目不适用。确认框逐行展示将写入的命令，用户点确认即视为接受所见内容
const CRON_SCRIPT_DEFAULTS = [
  { key: 'lint', command: 'eslint .', purpose: '静态检查' },
  { key: 'test:coverage', command: 'node --test --experimental-test-coverage', purpose: '覆盖率测试' },
];

// 私有：按运行时判定口径找出缺失脚本。键不存在、值非字符串或空白即缺失；package.json 缺失
// 或损坏时两个脚本都按缺失计且 pkgAvailable=false
function f_missingCronScripts(projectRoot) {
  const scripts = f_readPackageScripts(projectRoot);
  const pkgAvailable = scripts !== null;
  const missing = CRON_SCRIPT_DEFAULTS
    .filter((d) => {
      const value = pkgAvailable ? scripts[d.key] : null;
      return !(typeof value === 'string' && value.trim());
    })
    .map((d) => ({ ...d }));
  return { pkgAvailable, missing };
}

// 内部（SPEC-02 / SPEC-08）：创建入口的脚本检测结果——server.mjs 的 POST /api/cron-tasks 在
// 名称 / cron / 时区校验通过后调用；缺失时返回 409 与该结构（missingScripts 每项带
// key / command / purpose），package.json 不可读时另带 pkgUnavailable 标记。
// REQ-20261216-012 SPEC-07：SwiftPM 项目直接可创建；REQ-20261218-006 SPEC-07 扩大到全部能识别
// 出栈的项目（package.json 或 Package.swift 任一）：运行时按栈目录命令执行，不再因缺 lint /
// test:coverage 脚本被拦、不再进入脚本补写确认；REQ-20261214-003 的检测与确认流程只保留在
// 无法识别栈的项目这一残面（残面行为不变）。swiftPackage 标记供调用方知悉走的是 Swift 通路。
function i_cronTaskScriptGaps(projectRoot) {
  const hasPackage = fs.existsSync(path.join(projectRoot, 'package.json'));
  const hasSwift = fs.existsSync(path.join(projectRoot, 'Package.swift'));
  if (hasPackage || hasSwift) {
    return {
      pkgAvailable: hasPackage ? f_readPackageScripts(projectRoot) !== null : false,
      missingScripts: [],
      ...(hasSwift ? { swiftPackage: true } : {}),
    };
  }
  const { pkgAvailable, missing } = f_missingCronScripts(projectRoot);
  return {
    pkgAvailable,
    missingScripts: missing,
    ...(pkgAvailable ? {} : { pkgUnavailable: true }),
  };
}

// 内部（SPEC-03 / SPEC-06 / SPEC-07）：确认设置后补写缺失脚本并创建任务。与直接创建走完全
// 相同的校验链；缺失集合按服务端实时检测结果取（不信任客户端上送），脚本已齐全时不写文件
// 直接创建；package.json 缺失或损坏时拒绝（新建整个文件或修复损坏文件超出自动设置范围，
// SPEC-07）。写入保真：读原文 → JSON.parse → 只对缺失键赋默认命令 → 2 空格缩进 + 末尾换行
// 写回，既有字段内容与键序原样保留（SPEC-03）；写入失败抛 AtbError（含系统错误码），任务
// 不创建、文件不落半截（SPEC-06），用户可重试
function i_setupCronTaskScriptsAndCreate({ projectRoot, dataDir, name, cron, enabled = true, timezone = null }) {
  const input = i_validateCronTaskInput({ name, cron, timezone });
  const { pkgAvailable, missing } = f_missingCronScripts(projectRoot);
  if (!pkgAvailable) throw new i_AtbError('无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本');
  const pkgFile = path.join(projectRoot, 'package.json');
  const addedScripts = [];
  if (missing.length) {
    let pkg;
    try {
      pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
    } catch {
      throw new i_AtbError('无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本');
    }
    // 检测与写入之间文件被改坏（或 scripts 段不再是对象）的竞态兜底：按不可读拒绝，绝不写
    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)
      || !pkg.scripts || typeof pkg.scripts !== 'object' || Array.isArray(pkg.scripts)) {
      throw new i_AtbError('无法读取项目 package.json（文件缺失或损坏），无法自动添加脚本');
    }
    for (const item of missing) {
      pkg.scripts[item.key] = item.command;
      addedScripts.push(item.key);
    }
    try {
      fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
    } catch (e) {
      // SPEC-06：可读失败原因带系统错误码（前端显示「脚本设置失败：<原因>」），任务不创建
      throw new i_AtbError(`写入 package.json 失败：${e && e.code ? `${e.code}: ` : ''}${e && e.message ? e.message : e}`);
    }
  }
  const task = i_createCronTask(dataDir, { name: input.title, cron: input.cron, enabled, timezone: input.timezone });
  return { task, addedScripts };
}

// 私有：spawn 一段外部命令进程并等它结束（REQ-20261209-001 两段编排：lint 段与测试段共用同一
// 受控形态，不再执行单条 npm test；REQ-20261216-012 SPEC-07 起 Swift 项目传 command 'swift'，
// Node 项目沿用 'npm'）。独立进程组启动（BUG-20261204-006）：人工终止 / 服务关停按负号
// pid 整组投递，npm / swift 再拉起的下层进程一并结束、不留孤儿；handle.child 随两段推进先后指向
// 当前子进程。输出由 stdout/stderr 汇聚返回，保存截断由调用方按 OUTPUT_MAX_CHARS 处理。
async function f_spawnSegment({ projectRoot, handle, command = 'npm', args }) {
  let output = '';
  const onOutputChunk = (c) => { output += c; };
  let closeInfo = null;
  try {
    const child = liteChildProcess.spawn(command, args, {
      cwd: projectRoot,
      detached: process.platform !== 'win32',
    });
    handle.child = child;
    child.stdout?.on('data', onOutputChunk);
    child.stderr?.on('data', onOutputChunk);
    closeInfo = await new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      child.on('error', (err) => done({ code: -1, spawnError: err }));
      child.on('close', (code, signal) => done({ code, signal }));
    });
  } catch (e) {
    closeInfo = { code: -1, spawnError: e };
  }
  handle.child = null;
  return { code: closeInfo ? closeInfo.code : -1, spawnError: closeInfo ? closeInfo.spawnError : null, output };
}

// 私有：单条 swift 命令的重跑执行（REQ-20261216-012 SPEC-07 失败重跑解析的执行侧）：等命令收口
// 或超时（超时整组终止、按未取得结果返回 null，与 f_runNodeTest 同口径）。返回 { code, output }。
async function f_runSwiftCommand({ projectRoot, handle, args }) {
  let child;
  try {
    child = liteChildProcess.spawn('swift', args, {
      cwd: projectRoot,
      detached: process.platform !== 'win32',
    });
  } catch (error) {
    return { code: null, output: '', error: f_spawnErrorText(error) };
  }
  handle.child = child;
  let out = '';
  child.stdout?.on('data', (c) => { out += c; });
  child.stderr?.on('data', (c) => { out += c; });
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const done = (v) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      handle.child = null;
      resolve(v);
    };
    child.on('error', (err) => done({ code: null, output: String(out), error: f_spawnErrorText(err) }));
    child.on('close', (code) => done({ code, output: String(out).slice(0, OUTPUT_MAX_CHARS) }));
    timer = setTimeout(() => {
      f_killCronChild(child);
      done(null);
    }, RERUN_TIMEOUT_MS);
    if (timer && typeof timer.unref === 'function') timer.unref();
  });
}

// 私有：Swift 失败方法的重跑（REQ-20261216-012 SPEC-07：重跑解析支持 swift 的 ✘ 用例行）——
// 对每个失败方法经所用模式的范围入口逐方法执行（V1 swift test --filter、V2 swift package
// --disable-sandbox atb-lintest --filter），最多两轮、只重跑仍失败的方法；判定不只看退出码，
// 输出无该方法 ✔/✘ 执行记录仍判失败（零匹配不假通过）。轮次与逐方法进度经 handle 即时落账到
// stages.rerun（SPEC-04 同口径）。就地修改 failures（转通过者移除），返回重跑记录。
async function f_rerunSwiftFailures({ projectRoot, mode, failures, handle, swiftStack }) {
  const prefix = swiftStack.swiftRangeArgsOf(mode, 'x').slice(0, -2); // 所用模式的全量形态（后接 --filter）
  const passedOnRerun = [];
  const notes = [];
  let rounds = 0;
  const stages = handle.stages || null;
  const writeRerunProgress = (round, methodIndex, methodCount) => {
    if (!stages || !handle.dataDir) return;
    const nowIso = new Date().toISOString();
    const startedAt = (stages.rerun && stages.rerun.startedAt) || nowIso;
    stages.rerun = { status: 'running', startedAt, finishedAt: null, durationMs: null, round, fileIndex: methodIndex, fileCount: methodCount };
    f_writeStages(handle.dataDir, handle.runId, stages);
  };
  for (const f of failures) if (!f.firstMessage) f.firstMessage = f.message;
  while (rounds < RERUN_MAX_ROUNDS && failures.length) {
    rounds += 1;
    const stillFailed = [];
    let index = 0;
    for (const f of [...failures]) {
      index += 1;
      writeRerunProgress(rounds, index, failures.length);
      const args = [...prefix, '--filter', f.name];
      const res = await f_runSwiftCommand({ projectRoot, handle, args });
      if (handle.aborted) return null;
      const executed = res ? swiftStack.swiftCaseExecuted(res.output || '', f.name) : false;
      if (res && res.code === 0 && executed && !res.error) {
        passedOnRerun.push({ name: f.name, file: f.file || '', firstMessage: f.firstMessage || f.message, round: rounds });
        continue;
      }
      if (!res) notes.push(`第 ${rounds} 轮重跑未取得结果：${f.name} 按仍失败处理`);
      else if (!executed) notes.push(`${swiftStack.swiftLabel(args)} 输出无该方法的执行记录（零匹配），按仍失败处理`);
      f.rerunRounds = rounds;
      stillFailed.push(f);
    }
    failures.length = 0;
    failures.push(...stillFailed);
  }
  return { rounds, passedOnRerun, output: notes.join('；').slice(0, ERROR_MAX_CHARS) };
}

// 私有（REQ-20261216-012 SPEC-07）：SwiftPM 项目的定时测试链路——项目根有 Package.swift，不再
// 要求 npm 的 lint / test:coverage 脚本，按受检项目根判定的 Swift 执行模式发起 swift 命令：
//   · V1：先 `swift build` 做静态检查（「静态检查」阶段），通过后 `swift test --enable-code-coverage`
//     采集覆盖率（「全量测试」阶段）；
//   · V2：直接 `swift package --disable-sandbox atb-lintest --enable-code-coverage` 一次完成检查
//     与覆盖率测试——单进程无法拆出独立的静态检查段，「静态检查」阶段如实记 not-run，说明随
//     摘要带出，不伪造该段结论。
// 阶段结论、退出码与输出按既有定时任务口径落账留痕：启动失败按失败落账不提 Bug；swift build /
// 插件命令失败按既有 lint 失败口径记失败并自动提 Bug；测试段失败解析 swift 的 ✘ 用例行、归属
// 判定与预期红灯排除后走失败方法重跑，收尾按真实结果与既有口径提 Bug。终止后迟到回调不改写终态。
// REQ-20261218-006 SPEC-04：swift build（V1 静态检查，经栈对象 lint 方法）与覆盖率命令（栈对象
// coverageRun）都取自语言路由栈对象。
async function f_executeSwiftRun({ projectRoot, dataDir, task, run, handle, stages, mode, modeNote, startedMs, swiftStack }) {
  const modeHead = modeNote ? `${modeNote}；` : '';
  // ── 静态检查段（V1 独立进程：栈对象 lint 方法（swift build）；V2 插件命令一次完成，
  // lint 方法按模板口径返回 unavailable——不伪造独立结论，该段记 not-run）
  const lintStep = swiftStack.lint({ root: projectRoot });
  if (!lintStep.unavailable) {
    const lintLabel = `${lintStep.command} ${lintStep.args.join(' ')}`;
    const build = await f_spawnSegment({ projectRoot, handle, command: lintStep.command, args: lintStep.args });
    if (handle.aborted) return;
    let durationMs = Date.now() - startedMs;
    if (build.spawnError) {
      const msg = String(build.spawnError && build.spawnError.message ? build.spawnError.message : build.spawnError).slice(0, ERROR_MAX_CHARS);
      const nowIso = new Date().toISOString();
      stages.lint = { status: 'failed', startedAt: stages.lint.startedAt, finishedAt: nowIso, durationMs };
      stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
      stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
      stages.summary = { status: 'failed', startedAt: nowIso, finishedAt: nowIso, durationMs: 0 };
      f_finishRun(dataDir, run.id, {
        status: 'failed', finishedAt: nowIso, exitCode: build.code, durationMs,
        lint: { ok: false, error: `${lintLabel} 启动失败：${msg}` },
        test: { ran: false, pass: null, fail: null, output: '' },
        summary: `${lintLabel} 启动失败，测试未运行：${msg}`,
        stages,
        bugError: null,
      });
      return;
    }
    if (build.code !== 0) {
      const raw = String(build.output);
      const lintError = f_lintErrorSummary(raw);
      const finishedAt = new Date().toISOString();
      run.exitCode = build.code;
      run.durationMs = durationMs;
      run.lint = { ok: false, error: lintError };
      run.test = { ran: false, pass: null, fail: null, output: raw.slice(0, OUTPUT_MAX_CHARS) };
      run.summary = `${modeHead}${lintLabel} 失败，测试未运行：${lintError}`;
      durationMs = Date.now() - startedMs;
      run.durationMs = durationMs;
      const bug = f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: [], lintError, lintLabel });
      stages.lint = { status: 'failed', startedAt: stages.lint.startedAt, finishedAt, durationMs };
      stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
      stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
      stages.summary = { status: 'failed', startedAt: finishedAt, finishedAt, durationMs: 0 };
      f_finishRun(dataDir, run.id, {
        status: 'failed', finishedAt, exitCode: build.code, durationMs,
        lint: run.lint, test: run.test, summary: run.summary,
        failures: [], excludedCount: 0,
        bugIds: bug.bugIds, bugError: bug.error, bugReturnError: bug.returnError || null,
        stages,
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const buildStartMs = Date.parse(stages.lint.startedAt || nowIso);
    stages.lint = { status: 'passed', startedAt: stages.lint.startedAt, finishedAt: nowIso, durationMs: Number.isFinite(buildStartMs) ? Math.max(0, Date.parse(nowIso) - buildStartMs) : null };
    run.lint = { ok: true, error: '' };
  } else {
    // V2：静态检查由插件命令一次完成，无独立进程段——不伪造该段结论（摘要已带判定注明）
    stages.lint = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
  }

  // ── 全量测试段（覆盖率命令经栈对象按模式路由；阶段分界按进程边界，与 REQ-20261209-001 同口径）
  const cov = swiftStack.coverageRun({ root: projectRoot });
  const testArgs = cov.args;
  const testLabel = swiftStack.swiftLabel(testArgs);
  {
    const nowIso = new Date().toISOString();
    stages.test = { status: 'running', startedAt: nowIso, finishedAt: null, durationMs: null };
    f_writeStages(dataDir, run.id, stages);
  }
  const testResult = await f_spawnSegment({ projectRoot, handle, command: 'swift', args: testArgs });
  if (handle.aborted) return;
  let durationMs = Date.now() - startedMs;
  const rawOutput = String(testResult.output);
  const truncated = rawOutput.length > OUTPUT_MAX_CHARS;
  const outputText = rawOutput.slice(0, OUTPUT_MAX_CHARS);
  const code = testResult.code;
  const spawnError = testResult.spawnError;
  const finishedAt = new Date().toISOString();
  const concludeTestStage = (status) => {
    const startMs = Date.parse(stages.test.startedAt || finishedAt);
    return { status, startedAt: stages.test.startedAt, finishedAt, durationMs: Number.isFinite(startMs) ? Math.max(0, Date.parse(finishedAt) - startMs) : null };
  };

  if (spawnError) {
    const msg = String(spawnError && spawnError.message ? spawnError.message : spawnError).slice(0, ERROR_MAX_CHARS);
    stages.lint = { ...stages.lint };
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: finishedAt, finishedAt, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt, exitCode: code, durationMs,
      lint: run.lint || null,
      test: { ran: false, pass: null, fail: null, output: outputText },
      summary: `${testLabel} 启动失败，测试未运行：${msg}`,
      stages,
      bugError: null,
    });
    return;
  }

  if (code === 0) {
    run.exitCode = code;
    run.durationMs = durationMs;
    run.test = { ran: true, pass: null, fail: null, output: outputText };
    run.summary = `${modeHead}${testLabel} 通过${truncated ? `；输出过长已截断（保存前 ${OUTPUT_MAX_CHARS} 字符）` : ''}`;
    f_finishRun(dataDir, run.id, {
      status: 'ok',
      finishedAt,
      exitCode: code,
      durationMs,
      lint: run.lint,
      test: run.test,
      summary: run.summary,
      failures: [],
      excludedCount: 0,
      bugIds: [],
      bugError: null,
      rerun: { rounds: 0, passedOnRerun: [], output: '' },
      coverage: null,
      slowCases: [],
      slowExceptionsOk: [],
      stages: {
        lint: { ...stages.lint },
        test: concludeTestStage('passed'),
        rerun: { status: 'not-needed', startedAt: null, finishedAt: null, durationMs: null },
        summary: { status: 'passed', startedAt: finishedAt, finishedAt, durationMs: 0 },
      },
    });
    return;
  }

  // 测试段失败：解析 swift 的 ✘ 用例行 → 归属判定与预期红灯排除 → 失败方法重跑（逐方法范围
  // 入口，最多两轮）→ 按既有口径自动提 Bug / 转通过提 Bug。
  stages.lint = { ...stages.lint };
  stages.test = concludeTestStage('had-failures');
  const items = f_listItemStates(dataDir);
  const methodIndex = f_buildTestMethodIndex(dataDir, items);
  const failures = swiftStack.parseSwiftFailures(rawOutput).map((name) => ({ name, file: '', message: '', itemId: null, itemStatus: null, excluded: false, excludeReason: '', rerunRounds: 0 }));
  for (const f of failures) f_attributeFailure(f, items, methodIndex);
  const kept = failures.filter((f) => !f.excluded);
  const rerunExecuted = kept.length > 0;
  const rerun = rerunExecuted ? await f_rerunSwiftFailures({ projectRoot, mode, failures: kept, handle, swiftStack }) : { rounds: 0, passedOnRerun: [], output: '' };
  if (handle.aborted) return;
  if (rerunExecuted) {
    const rerunEndIso = new Date().toISOString();
    const rerunStartMs = Date.parse(stages.rerun.startedAt || rerunEndIso);
    stages.rerun = {
      ...stages.rerun,
      status: kept.length === 0 ? 'passed-after-rerun' : 'failures-remain',
      startedAt: stages.rerun.startedAt || rerunEndIso,
      finishedAt: rerunEndIso,
      durationMs: Number.isFinite(rerunStartMs) ? Math.max(0, Date.parse(rerunEndIso) - rerunStartMs) : null,
    };
  } else {
    stages.rerun = { status: 'not-needed', startedAt: null, finishedAt: null, durationMs: null };
  }
  const summaryStartIso = new Date().toISOString();
  stages.summary = { status: 'running', startedAt: summaryStartIso, finishedAt: null, durationMs: null };
  f_writeStages(dataDir, run.id, stages);
  run.rerun = { rounds: rerun.rounds, passedOnRerun: rerun.passedOnRerun, output: rerun.output };
  const excludedCount = failures.filter((f) => f.excluded).length;
  run.failures = [...failures.filter((f) => f.excluded), ...kept];
  run.excludedCount = excludedCount;
  const ok = kept.length === 0;
  run.summary = ok
    ? `${modeHead}${testLabel} 退出码 ${code}，经重跑与预期红灯排除后无保留失败（排除 ${excludedCount}）`
    : `${modeHead}${testLabel} 失败（保留 ${kept.length} 条失败用例 · 排除 ${excludedCount} 条预期红灯）`;
  if (truncated) run.summary += `；输出过长已截断（保存前 ${OUTPUT_MAX_CHARS} 字符）`;
  if (rerun.output) run.summary += `；${rerun.output}`;
  durationMs = Date.now() - startedMs;
  run.exitCode = code;
  run.durationMs = durationMs;
  const bug = ok
    ? ((run.rerun.passedOnRerun || []).length
      ? f_ensureRerunPassBug({ dataDir, projectRoot, task, run, testedCommit: f_projectHeadCommit(projectRoot) })
      : { bugIds: [], error: null, returnError: null })
    : f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: kept, lintError: '', lintLabel: testLabel });
  const summaryEndIso = new Date().toISOString();
  durationMs = Date.now() - startedMs;
  run.durationMs = durationMs;
  stages.summary = {
    status: ok ? 'passed' : 'failed',
    startedAt: summaryStartIso,
    finishedAt: summaryEndIso,
    durationMs: Math.max(0, Date.parse(summaryEndIso) - Date.parse(summaryStartIso)),
  };
  f_finishRun(dataDir, run.id, {
    status: ok ? 'ok' : 'failed',
    finishedAt: summaryEndIso,
    exitCode: code,
    durationMs,
    lint: run.lint,
    test: { ran: true, pass: null, fail: kept.length ? kept.length : null, output: outputText },
    summary: run.summary,
    failures: run.failures,
    excludedCount,
    bugIds: bug.bugIds || [],
    bugError: bug.error || null,
    bugReturnError: bug.returnError || null,
    rerun: run.rerun,
    coverage: null,
    slowCases: [],
    slowExceptionsOk: [],
    stages,
  });
}

async function f_executeRun({ projectRoot, dataDir, task, run }) {
  const startedMs = Date.now();
  const handle = { runId: run.id, child: null, aborted: false };
  f_ACTIVE.set(dataDir, handle);
  // 阶段进度（REQ-20261204-001）：随执行推进即时落账。时间读本模块约定的裸 Date（UI 用例经
  // lite-timer 遮蔽绑定注入虚拟时钟），界面「已用」与这里的落账用同一只时钟
  const stages = run.stages || f_initialStages(run.startedAt);
  handle.stages = stages;
  handle.dataDir = dataDir;

  // REQ-20261216-012 SPEC-07：项目根有 Package.swift 的 SwiftPM 项目走 Swift 通路——不再要求
  // npm 的 lint / test:coverage 脚本，按受检项目根的清单判定 Swift 执行模式后发起 swift 命令，
  // 阶段结论、退出码与输出按既有定时任务口径落账留痕（见 f_executeSwiftRun）。
  // REQ-20261218-006 SPEC-04：Swift 模式判定与命令协作经语言路由栈对象取用。
  const swiftStack = i_stackOf('swift')?.['lintest-info'] ?? null;
  const swift = swiftStack ? swiftStack.swiftModeOf(projectRoot) : { swiftpm: false, mode: null, note: null };
  if (swift.swiftpm) {
    return await f_executeSwiftRun({ projectRoot, dataDir, task, run, handle, stages, mode: swift.mode, modeNote: swift.note, startedMs, swiftStack });
  }

  // REQ-20261218-006 SPEC-03 / SPEC-06 / SPEC-07：node 系栈（js / ts）按语言路由识别结果逐栈
  // 运行；无法识别栈的项目按 SPEC-06 / SPEC-07 记「不适用」失败收尾（不伪造数字、不空转通过、
  // 不自动提 Bug），不再读 package.json 的 lint / test:coverage 脚本名判定成败。
  const nodeStacks = i_getLanguages(projectRoot)
    .filter((language) => language === 'js' || language === 'ts')
    .map((language) => ({ language, stack: i_stackOf(language)?.['lintest-info'] ?? null }))
    .filter((entry) => entry.stack && typeof entry.stack.coverageRun === 'function');
  if (!nodeStacks.length) {
    const note = '本栈不支持覆盖率：无法识别项目的技术栈（项目根没有 package.json 或 Package.swift）';
    const nowIso = new Date().toISOString();
    const durationMs = Date.now() - startedMs; // 本分支无进程、无重跑：耗时即落账前实际墙钟
    run.exitCode = null; // 没有进程被执行，退出码无从记起
    run.durationMs = durationMs;
    run.lint = null;
    run.test = { ran: false, pass: null, fail: null, output: '' };
    run.summary = `不适用：${note}；未运行静态检查与覆盖率测试，未创建 Bug。`;
    // 阶段结论：静态检查 / 全量测试 / 失败重跑都未执行，汇总失败
    stages.lint = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: nowIso, finishedAt: nowIso, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt: nowIso, exitCode: null, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: [], bugError: null,
      stages,
    });
    return;
  }

  // ── BUG-20261215-004：lint 段执行前先核对项目根依赖一致性——实装版本与锁文件声明不一致
  // （含未安装）时不拉起任何 npm 进程，按环境级启动失败口径落账（不自动提 Bug），提示点名
  // 包、两个版本与修复命令；一致或项目无清单 / 无锁文件时静默放行（EXPECT-04 / EXPECT-05）。
  const deps = i_depsConsistencyOf(projectRoot);
  if (!deps.ok) {
    const msg = i_depsConsistencyMessage(deps.problems);
    const nowIso = new Date().toISOString();
    const durationMs = Date.now() - startedMs; // 本分支无进程：耗时即核对落账前实际墙钟
    run.exitCode = null;
    run.durationMs = durationMs;
    run.lint = { ok: false, error: msg };
    run.test = { ran: false, pass: null, fail: null, output: '' };
    run.summary = msg;
    stages.lint = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: nowIso, finishedAt: nowIso, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt: nowIso, exitCode: null, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0, stages, bugError: null,
    });
    return;
  }

  // ── 静态检查段（REQ-20261218-006 SPEC-03，BUG-20261219-016 修订）：执行栈对象 lint 方法返回
  // 的步骤——现为 `npm run lint` 形态（直启脚本拆出的裸命令如 eslint 只装在项目本地会 spawn
  // ENOENT，经 npm 执行由 npm 把 node_modules/.bin 加进子进程 PATH）；多栈命中同一 lint 脚本时
  //（同一 npm run 形态）去重只执行一次；全部栈都未声明 lint 脚本时该段不执行（记 not-run、
  // 不判失败，SPEC-07：缺 lint 脚本不再是失败），覆盖率测试照常进行。
  const lintSteps = [];
  {
    const seen = new Set();
    for (const { stack } of nodeStacks) {
      const step = stack.lint({ root: projectRoot });
      if (!step || step.unavailable) continue; // 清单未声明 lint 脚本：该段不执行（SPEC-03）
      const key = JSON.stringify([step.command, step.args]);
      if (seen.has(key)) continue;
      seen.add(key);
      lintSteps.push({ label: `${step.command} ${step.args.join(' ')}`, command: step.command, args: step.args });
    }
  }
  let durationMs = Date.now() - startedMs;
  let lintFailure = null; // { label, spawnError?, code?, output }：首个失败步骤的现场
  for (const step of lintSteps) {
    const lintResult = await f_spawnSegment({ projectRoot, handle, command: step.command, args: step.args });
    if (handle.aborted) return; // 已人工终止：账本终态由 abort 写入，迟到回调不改写
    if (lintResult.spawnError) {
      lintFailure = { label: step.label, spawnError: lintResult.spawnError, code: lintResult.code };
      break;
    }
    if (lintResult.code !== 0) {
      lintFailure = { label: step.label, code: lintResult.code, output: String(lintResult.output) };
      break;
    }
  }

  if (lintFailure && lintFailure.spawnError) {
    // 静态检查启动失败（环境级）：按失败落账，不伪造通过；沿用启动失败既有口径，不自动提 Bug
    const msg = String(lintFailure.spawnError && lintFailure.spawnError.message ? lintFailure.spawnError.message : lintFailure.spawnError).slice(0, ERROR_MAX_CHARS);
    const nowIso = new Date().toISOString();
    stages.lint = { status: 'failed', startedAt: stages.lint.startedAt, finishedAt: nowIso, durationMs };
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: nowIso, finishedAt: nowIso, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt: nowIso, exitCode: lintFailure.code, durationMs,
      lint: { ok: false, error: `${lintFailure.label} 启动失败：${msg}` },
      test: { ran: false, pass: null, fail: null, output: '' },
      summary: `${lintFailure.label} 启动失败，测试未运行：${msg}`,
      stages,
      bugError: null,
    });
    return;
  }

  if (lintFailure) {
    // 静态检查退出码非 0：测试进程不启动、不重跑，按失败落账并自动提 Bug。进程边界即结论；
    // 输出被截断只影响保存与展示，归因仍然确定
    const lintRaw = lintFailure.output;
    const lintTruncated = lintRaw.length > OUTPUT_MAX_CHARS;
    const lintText = lintRaw.slice(0, OUTPUT_MAX_CHARS);
    const lintError = f_lintErrorSummary(lintText);
    const finishedAt = new Date().toISOString();
    run.exitCode = lintFailure.code;
    run.durationMs = durationMs;
    run.lint = { ok: false, error: lintError };
    run.test = { ran: false, pass: null, fail: null, output: lintText };
    run.summary = `lint 失败，测试未运行：${lintError}`;
    if (lintTruncated) run.summary += `；输出过长已截断（保存前 ${OUTPUT_MAX_CHARS} 字符），错误摘要取自保存范围内的前段输出`;
    // BUG-20261204-007：本路径也会同步提 Bug——耗时改在提 Bug 前重算整轮，正文行与终态账本取同一值
    durationMs = Date.now() - startedMs;
    run.durationMs = durationMs;
    const bug = f_ensureAutoBug({
      dataDir,
      projectRoot,
      task,
      run,
      failures: [],
      lintError,
      lintLabel: lintFailure.label,
      ...(lintTruncated ? { lintTruncated: `lint 输出超过保存上限（保存前 ${OUTPUT_MAX_CHARS} 字符），错误摘要取自保存范围内的前段输出` } : {}),
    });
    // 阶段结论（REQ-20261204-001 SPEC-06）：静态检查失败（保留开始时间与耗时），全量测试与
    // 失败重跑未执行（没有开始时间与耗时），汇总失败
    stages.lint = { status: 'failed', startedAt: stages.lint.startedAt, finishedAt, durationMs };
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: finishedAt, finishedAt, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt, exitCode: lintFailure.code, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: bug.bugIds, bugError: bug.error, bugReturnError: bug.returnError || null,
      stages,
    });
    return;
  }

  // 静态检查结论点 = 检查进程 close，覆盖率测试开始点 = 测试进程启动（REQ-20261209-001
  // SPEC-01/06：阶段分界按进程边界，不依赖输出文字特征），即时落账。全部栈都未声明 lint 脚本时
  // 该段记 not-run、不判失败（SPEC-07），覆盖率测试照常进行。
  {
    const nowIso = new Date().toISOString();
    if (lintSteps.length) {
      const lintStartMs = Date.parse(stages.lint.startedAt || nowIso);
      stages.lint = {
        ...stages.lint,
        status: 'passed',
        finishedAt: nowIso,
        durationMs: Number.isFinite(lintStartMs) ? Math.max(0, Date.parse(nowIso) - lintStartMs) : null,
      };
      run.lint = { ok: true, error: '' };
    } else {
      stages.lint = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
      run.lint = null; // 该段未执行（未声明 lint 脚本），不伪造结论
    }
    stages.test = { status: 'running', startedAt: nowIso, finishedAt: null, durationMs: null };
    f_writeStages(dataDir, run.id, stages);
  }

  // ── 覆盖率测试段（REQ-20261218-006 SPEC-03）：逐栈执行栈对象覆盖率运行方法（全项目范围，
  // node 系栈输出带 Node 覆盖率表）。「全量测试」阶段的起止取自测试进程；TAP 解析、失败归属、
  // 失败重跑、覆盖率与耗时采集沿用既有逻辑，输入源变为各栈进程输出。
  // REQ-20261211-004 SPEC-01：单栈时附加一路 node:test sidecar reporter（显式保留 tap → stdout，
  // stdout 输出与现状完全一致），从事件流读取「文件 + 用例名 + 耗时」；reporter 模块写失败时
  // 跳过附加参数，事件文件拿不到时回退现有 TAP 解析（SPEC-08 降级口径）——任何 sidecar 异常都
  // 不影响运行成败与告警本身。多栈时事件文件只按单次运行写入、多进程会互相覆盖，直接不带
  // sidecar（耗时统计回退 TAP 解析）。
  let eventsFile = null;
  let sidecarArgs = null;
  if (nodeStacks.length === 1) {
    eventsFile = f_caseEventsFile(dataDir, run.id);
    try {
      fs.mkdirSync(f_cronDir(dataDir), { recursive: true });
      fs.writeFileSync(f_sidecarReporterFile(dataDir), f_sidecarReporterSource());
      sidecarArgs = [
        '--test-reporter=tap', '--test-reporter-destination=stdout',
        `--test-reporter=${f_sidecarReporterFile(dataDir)}`, `--test-reporter-destination=${eventsFile}`,
      ];
    } catch (e) {
      // reporter 写不出来（SPEC-08 降级口径）：不带附加参数执行，耗时统计回退 TAP 解析；记录原因不阻断
      console.warn('sidecar reporter 写入失败，本轮耗时统计回退 TAP 解析：', e && e.message ? e.message : e);
      sidecarArgs = null;
    }
  }
  // REQ-20261215-001：被测提交在测试段发起前捕获（发起全量测试时项目根的 HEAD）；提单留痕
  // 提交发生在收尾，会把 HEAD 推进，不能届时再读
  const testedCommit = f_projectHeadCommit(projectRoot);
  const segments = []; // 各栈覆盖率运行结果（f_spawnSegment 形态 + 栈标注与命令展示文本）
  let coverageUnavailable = null; // 栈无法构成覆盖率命令（项目级配置问题）的现场
  // BUG-20261220-007：覆盖率段编排按 ts 栈的声明来源区分（栈清单本身分不出声明与自动检测，
  // 要经语言路由已导出的 i_readManifestLanguage 读清单声明）——
  //   · 显式声明 "atb": { "language": "ts" }（含同时声明 typescript 依赖的交叉组合，声明优先，
  //     人工定稿 q2）：保持 REQ-20261218-014 SC-14 的「先全量规划、任一栈不可用就一个都不跑」，
  //     不拿 JS 栈顶替；
  //   · 无声明 / 非法声明回落自动检测（及声明 js 的单栈项目）：恢复改前「逐栈规划即执行」
  //     （BUG-20261219-016 SC-LN-02 与 014 SPEC-03 SC-00 护栏）——JS 栈命令先发起一次，TS 栈
  //     构成不出命令时中止后续并按既有「覆盖率测试未运行」失败收尾。
  const declaredTs = i_readManifestLanguage(projectRoot).declared === 'ts';
  const spawnPlanned = async ({ language, cov }) => {
    const seg = await f_spawnSegment({ projectRoot, handle, command: cov.command, args: sidecarArgs && cov.command === 'node' ? [...cov.args, ...sidecarArgs] : [...cov.args] });
    if (handle.aborted) return false; // 已人工终止：账本终态由 abort 写入，迟到回调不改写
    segments.push({ language, label: `${cov.command} ${cov.args.join(' ')}`, ...seg });
    return true;
  };
  const plannedRuns = [];
  for (const { language, stack } of nodeStacks) {
    const cov = stack.coverageRun({ root: projectRoot });
    if (cov.unavailable) {
      coverageUnavailable = { language, reason: cov.reason };
      break;
    }
    const entry = { language, cov };
    if (declaredTs) {
      plannedRuns.push(entry); // 声明 ts：先全量规划，规划完统一执行
    } else if (!await spawnPlanned(entry)) {
      return; // 无声明：逐栈规划即执行；已人工终止
    }
  }
  if (declaredTs && !coverageUnavailable) {
    for (const entry of plannedRuns) {
      if (!await spawnPlanned(entry)) return;
    }
  }
  // REQ-20261211-004 SPEC-01：事件文件读完即删（终止路径由 i_abortCronRun 兜底清理，成功 / 失败
  // 各分支都能走到这里）；缺失 / 为空时 sidecarDurations 为 null，耗时统计回退 TAP 解析
  const sidecarDurations = sidecarArgs ? f_readSidecarDurations(eventsFile, projectRoot) : null;
  if (eventsFile) f_unlinkEventsFile(eventsFile);
  if (coverageUnavailable) {
    // 栈无法构成覆盖率命令（如 TS 项目未声明 tsx）：按项目配置问题失败收尾，如实记原因，
    // 不自动提 Bug（SPEC-07 同口径——项目缺配置不再提 Bug）
    const nowIso = new Date().toISOString();
    durationMs = Date.now() - startedMs;
    run.exitCode = null; // 失败原因不是某个进程的退出码：测试进程未发起
    run.durationMs = durationMs;
    run.test = { ran: false, pass: null, fail: null, output: '' };
    run.summary = `覆盖率测试未运行：${coverageUnavailable.reason}`;
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: nowIso, finishedAt: nowIso, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt: nowIso, exitCode: null, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: [], bugError: null,
      stages,
    });
    return;
  }
  if (handle.aborted) return; // 已人工终止：账本终态由 abort 写入，迟到回调不改写
  // BUG-20261204-007：这里只是全量段结束时刻的耗时；后面还有失败重跑与自动提 Bug 的路径
  // 会在终态落账前按 startedAt 重算整轮（见各分支内的重算点），无重跑路径口径不变
  durationMs = Date.now() - startedMs;
  // 多栈输出按栈序拼接（REQ-20261218-006 SPEC-03）；保存与计数口径与单栈一致。
  const rawOutput = segments.map((s) => String(s.output)).join('\n');
  // BUG-20261201-003：完整输出超过保存上限才算截断——截断后结尾的 TAP 汇总行必然丢失，
  // 「没有汇总」不再等于「检查失败」，改按保存范围内有没有用例行来判断（见下方分支）。
  const truncated = rawOutput.length > OUTPUT_MAX_CHARS;
  const outputText = rawOutput.slice(0, OUTPUT_MAX_CHARS);
  // BUG-20261201-008（根因 5）：失败用例解析与 TAP 汇总计数基于完整输出（内存内先解析再截断落盘），
  // 截断点之后的失败块同样进明细、进归属、进提单；截断只用于存储与展示，不改变登记口径。
  const countSource = truncated ? rawOutput : outputText;
  // BUG-20261211-001：计数改从完整输出解析后，截断说明按计数是否可得分两态——计数已知时只说
  // 保存的是前段（界面上有真实计数，摘要再说「总数未知」会自相矛盾）；计数未知（完整输出也没
  // 有汇总行）时如实带上「总数未知」。
  const truncNoteOf = (countsKnown) => countsKnown
    ? `输出过长已截断（保存前 ${OUTPUT_MAX_CHARS} 字符）`
    : `输出过长已截断（保存前 ${OUTPUT_MAX_CHARS} 字符），通过/失败总数未知`;
  const spawnSeg = segments.find((s) => s.spawnError) || null;
  const code = segments.reduce((acc, s) => (acc !== 0 ? acc : (s.code ?? 0)), 0);

  // 启动失败（环境级）：按失败落账，不伪造通过；多栈时任一段启动失败即整轮失败
  if (spawnSeg) {
    const msg = String(spawnSeg.spawnError && spawnSeg.spawnError.message ? spawnSeg.spawnError.message : spawnSeg.spawnError).slice(0, ERROR_MAX_CHARS);
    const nowIso = new Date().toISOString();
    // 阶段结论：按未进入全量测试处理（SPEC-05）——静态检查失败，后两段未执行，汇总失败
    stages.lint = { status: 'failed', startedAt: stages.lint.startedAt, finishedAt: nowIso, durationMs };
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: nowIso, finishedAt: nowIso, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt: nowIso, exitCode: spawnSeg.code, durationMs,
      lint: { ok: false, error: `${spawnSeg.label} 启动失败：${msg}` },
      test: { ran: false, pass: null, fail: null, output: outputText },
      summary: `${spawnSeg.label} 启动失败，测试未运行：${msg}`,
      stages,
      bugError: null,
    });
    return;
  }

  // TAP 汇总计数按栈分别解析后求和（REQ-20261218-006 SPEC-03 多栈逐栈运行）：任一栈的输出
  // 缺汇总行即计数未知（记 null、界面不显示臆造计数，BUG-20261201-003 护栏不变）。
  // 失败明细与覆盖率 / 耗时统计同样基于完整输出（BUG-20261201-008）。
  let passTotal = 0;
  let failTotal = 0;
  let countsKnown = true;
  for (const s of segments) {
    const passMatch = String(s.output).match(/^\s*#\s*pass\s+(\d+)/m);
    const failMatch = String(s.output).match(/^\s*#\s*fail\s+(\d+)/m);
    if (!passMatch || !failMatch) countsKnown = false;
    passTotal += passMatch ? Number(passMatch[1]) : 0;
    failTotal += failMatch ? Number(failMatch[1]) : 0;
  }
  const rawPass = countsKnown ? passTotal : null;
  const rawFail = countsKnown ? failTotal : null;
  // 保存范围内是否出现过 TAP 用例行：出现过说明测试已经执行（能到测试段说明检查段已通过），
  // 汇总行丢了只是数字未知
  const hasCaseLines = /^\s*(?:not )?ok\s+\d+\s+-/m.test(outputText);
  const finishedAt = new Date().toISOString();
  // 阶段结论（REQ-20261204-001 SPEC-05/10）：跟随本次运行既有的 lint / 测试判定，不另行推断。
  // 两段编排后静态检查在检查进程 close 时已结论（即时落账），这里只收尾全量测试阶段
  const concludeTestStage = (status) => {
    const endMs = Date.parse(finishedAt);
    const startMs = Date.parse(stages.test.startedAt || finishedAt);
    return {
      ...stages.test,
      status,
      finishedAt,
      durationMs: Number.isFinite(endMs) && Number.isFinite(startMs) ? Math.max(0, endMs - startMs) : null,
    };
  };

  // 输出被截断、保存范围内连用例行都没有（报错极多把用例结果挤出保存范围）：
  // 静态检查段已按进程边界结论（通过 / 未执行），测试是否执行无法判断——不得猜成
  // 「检查失败、测试未运行」，如实说明并提 Bug（BUG-20261201-003 口径延续）
  if (code !== 0 && !countsKnown && truncated && !hasCaseLines) {
    const detail = `${truncNoteOf(false)}，保存范围内没有任何用例结果`;
    run.exitCode = code;
    run.durationMs = durationMs;
    run.test = { ran: false, pass: null, fail: null, output: outputText };
    run.summary = `覆盖率测试退出码 ${code}；${detail}，无法判断测试是否执行`;
    // BUG-20261204-007：本路径也会同步提 Bug——耗时改在提 Bug 前重算整轮，正文行与终态账本取同一值
    durationMs = Date.now() - startedMs;
    run.durationMs = durationMs;
    const bug = f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: [], truncated: detail });
    // 阶段结论（REQ-20261204-001 SPEC-05）：测试侧如实记「无法判断」，不冒充失败；静态检查
    // 保持已结论的状态（通过 / 未执行）；测试段耗时记未记录（界面不显示时间）
    stages.lint = { ...stages.lint };
    stages.test = { status: 'unknown', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: finishedAt, finishedAt, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt, exitCode: code, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: bug.bugIds, bugError: bug.error, bugReturnError: bug.returnError || null,
      stages,
    });
    return;
  }

  // 覆盖率命令退出码非 0 且无 TAP 汇总（未截断）：测试进程执行了但未产出任何用例结果
  //（如命令参数不被该栈支持、测试进程早期崩溃）——静态检查段已结论（通过 / 未执行），本轮
  // 按失败收尾；不再归因为「lint 失败」（静态检查已独立成段），不自动提 Bug（项目配置类问题，
  // SPEC-07 口径）
  if (code !== 0 && !countsKnown && !truncated) {
    const testError = f_lintErrorSummary(outputText);
    run.exitCode = code;
    run.durationMs = durationMs;
    run.test = { ran: false, pass: null, fail: null, output: outputText };
    run.summary = `覆盖率测试退出码 ${code}，未取得用例结果：${testError}`;
    // 阶段结论：静态检查保持已结论状态，全量测试与失败重跑未执行，汇总失败
    stages.test = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.rerun = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
    stages.summary = { status: 'failed', startedAt: finishedAt, finishedAt, durationMs: 0 };
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt, exitCode: code, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: [], bugError: null,
      stages,
    });
    return;
  }

  run.exitCode = code;
  run.durationMs = durationMs;
  run.test = { ran: true, pass: rawPass, fail: rawFail, output: outputText };

  // REQ-20261203-003 SPEC-03～06：首轮全量输出统一采集分支覆盖率与用例耗时
  //（重跑轮次是单独的 node --test 进程，不并入统计；测试没跑的分支不采集）。
  // REQ-20261211-004 SPEC-01/03：耗时统计优先取 sidecar 事件文件（带用例所在文件的相对路径），
  // 拿不到回退现有 TAP 解析（SPEC-08）；例外判定按登记当时的清单一次算完（SPEC-03/06：随本轮
  // 账本落快照，登记 / 撤销只影响之后的新轮），告警集与合理例外集分开落账。
  // REQ-20261218-006：多栈逐栈运行时覆盖率指标取首个采集到的栈（主栈优先——js 在 ts 之前），
  // 单栈行为与现状一致。
  let branchCoverage = null;
  let lineCoverage = null; // REQ-20261213-006 SPEC-01：行覆盖列独立解析，与分支互不影响
  for (const s of segments) {
    branchCoverage = branchCoverage ?? f_parseBranchCoverage(String(s.output));
    lineCoverage = lineCoverage ?? f_parseLineCoverage(String(s.output));
  }
  const durations = sidecarDurations || f_parseCaseDurations(countSource);
  const slowAll = durations.filter((c) => Number.isFinite(c.durationMs) && c.durationMs > 2000);
  const { alerts: slowCases, okList: slowExceptionsOk } = f_verdictSlowCases(slowAll, f_readSlowExceptions(dataDir));
  const coverage = f_buildCoverage(f_readLedger(dataDir), run, branchCoverage, lineCoverage);
  const extras = [f_coverageSummaryText(coverage), f_slowCasesSummaryText(slowCases)].filter(Boolean).join('；');

  if (code === 0) {
    // 汇总行被截掉时不拿「通过 未知 · 失败 未知」当结果，改为说明输出已截断（BUG-20261201-003）；
    // 计数已知（完整输出带汇总行）时只说截断，计数由界面计数行展示（BUG-20261211-001）
    run.summary = truncated
      ? `覆盖率测试通过；${truncNoteOf(countsKnown)}`
      : `覆盖率测试通过（通过 ${rawPass ?? '未知'} · 失败 ${rawFail ?? '未知'}）`;
    // REQ-20261203-003 SPEC-01：运行成败只由全量阶段决定，不再执行变异测试阶段
    if (extras) run.summary = `${run.summary}；${extras}`;
    f_finishRun(dataDir, run.id, {
      status: 'ok',
      finishedAt: new Date().toISOString(),
      exitCode: code,
      durationMs,
      lint: run.lint,
      test: run.test,
      summary: run.summary,
      failures: [],
      excludedCount: 0,
      bugIds: [],
      bugError: null,
      rerun: { rounds: 0, passedOnRerun: [], output: '' },
      coverage,
      slowCases,
      slowExceptionsOk,
      // 阶段结论（REQ-20261204-001 SPEC-05/10）：运行成功——静态检查（已执行时）与全量测试都记
      // 通过（两段耗时取自各自进程窗口；未执行的静态检查保持 not-run）；失败重跑无需重跑；汇总通过
      stages: {
        lint: { ...stages.lint },
        test: concludeTestStage('passed'),
        rerun: { status: 'not-needed', startedAt: null, finishedAt: null, durationMs: null },
        summary: { status: 'passed', startedAt: finishedAt, finishedAt, durationMs: 0 },
      },
    });
    return;
  }

  // 测试有失败：归属判定 → 预期红灯排除（SPEC-06）→ 保留失败重跑（SPEC-10）→ 自动提 Bug（SPEC-09）。
  // REQ-20261203-003 SPEC-01：失败重跑后不再接变异测试，运行成败只由全量阶段决定。
  // 阶段结论（REQ-20261204-001）：全量测试有失败；重跑的轮次与文件进度由 f_rerunFailures
  // 经 handle 即时落账
  stages.lint = { ...stages.lint }; // 静态检查已在 lint 进程 close 时结论（通过）
  stages.test = concludeTestStage('had-failures');
  const items = f_listItemStates(dataDir);
  const methodIndex = f_buildTestMethodIndex(dataDir, items);
  const failures = i_parseTapFailures(countSource);
  for (const f of failures) f_attributeFailure(f, items, methodIndex);
  const kept = failures.filter((f) => !f.excluded);
  const rerunExecuted = kept.length > 0; // f_rerunFailures 会就地清空 kept（转通过的移除），先记是否执行过
  const rerun = rerunExecuted ? await f_rerunFailures({ projectRoot, failures: kept, handle }) : { rounds: 0, passedOnRerun: [], output: '' };
  if (handle.aborted) return;
  if (rerunExecuted) {
    // 失败重跑阶段收尾（kept 已被重跑就地更新）：重跑后全部转通过记重跑后通过，仍有保留失败记仍有失败
    const rerunEndIso = new Date().toISOString();
    const rerunStartMs = Date.parse(stages.rerun.startedAt || rerunEndIso);
    stages.rerun = {
      ...stages.rerun,
      status: kept.length === 0 ? 'passed-after-rerun' : 'failures-remain',
      finishedAt: rerunEndIso,
      durationMs: Number.isFinite(rerunStartMs) ? Math.max(0, Date.parse(rerunEndIso) - rerunStartMs) : null,
    };
  } else {
    stages.rerun = { status: 'not-needed', startedAt: null, finishedAt: null, durationMs: null };
  }
  // 汇总阶段（REQ-20261204-001 SPEC-04）：从重跑结束（或全量结束）到写终态之间进入汇总并落账
  const summaryStartIso = new Date().toISOString();
  stages.summary = { status: 'running', startedAt: summaryStartIso, finishedAt: null, durationMs: null };
  f_writeStages(dataDir, run.id, stages);
  run.rerun = { rounds: rerun.rounds, passedOnRerun: rerun.passedOnRerun, output: rerun.output };
  const excludedCount = failures.filter((f) => f.excluded).length;
  run.failures = [...failures.filter((f) => f.excluded), ...kept]; // 被排除的与最终仍失败的都在明细可查
  run.excludedCount = excludedCount;
  const ok = kept.length === 0; // 失败用例重跑后全部通过 / 全是预期红灯 → 全量阶段算通过（退出码如实保留）
  run.summary = ok
    ? `覆盖率测试退出码 ${code}，经重跑与预期红灯排除后无保留失败（通过 ${rawPass ?? '未知'} · 排除 ${excludedCount}）`
    : `覆盖率测试失败（保留 ${kept.length} 条失败用例 · 排除 ${excludedCount} 条预期红灯）`;
  // 计数已知（完整输出带汇总行）时只说截断，计数与保留数分开呈现；计数未知时如实说总数未知（BUG-20261211-001）
  if (truncated) run.summary += `；${truncNoteOf(countsKnown)}`;
  if (rerun.output) run.summary += `；${rerun.output}`;
  if (extras) run.summary = `${run.summary}；${extras}`; // 耗时统计照常判定（SPEC-06），不因有失败用例而跳过
  // BUG-20261204-007：终态「耗时」＝整轮（全量 + 失败用例重跑 + 自动提 Bug）——重跑结束后重算并
  // 更新 run.durationMs（自动 Bug 正文「当次运行」行读取），账本、界面、复制文本因此与整轮一致；
  // 无重跑轮次此值与全量段相等（EXPECT-02 口径不变），运行中记录不提前写值（EXPECT-03 不受影响）
  durationMs = Date.now() - startedMs;
  run.durationMs = durationMs;
  // REQ-20261215-001：整轮按通过处理（ok）且有用例重跑转通过时，收尾为每个转通过用例登记
  //（或追加）转通过自动 Bug；首轮全过（无重跑）与仍有保留失败维持既有口径
  const bug = ok
    ? ((run.rerun.passedOnRerun || []).length
      ? f_ensureRerunPassBug({ dataDir, projectRoot, task, run, testedCommit })
      : { bugIds: [], error: null, returnError: null })
    : f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: kept, lintError: '' });
  // 汇总阶段收尾：结论与本次运行结果一致（SPEC-05）
  const summaryEndIso = new Date().toISOString();
  // BUG-20261204-007：终态取值与 finishedAt 同一刻，账本内 durationMs ≡ finishedAt − startedAt
  durationMs = Date.now() - startedMs;
  run.durationMs = durationMs;
  stages.summary = {
    status: ok ? 'passed' : 'failed',
    startedAt: summaryStartIso,
    finishedAt: summaryEndIso,
    durationMs: Math.max(0, Date.parse(summaryEndIso) - Date.parse(summaryStartIso)),
  };
  f_finishRun(dataDir, run.id, {
    status: ok ? 'ok' : 'failed',
    finishedAt: summaryEndIso,
    exitCode: code,
    durationMs,
    lint: run.lint,
    test: run.test,
    summary: run.summary,
    failures: run.failures,
    excludedCount,
    bugIds: bug.bugIds || [],
    bugError: bug.error || null,
    bugReturnError: bug.returnError || null,
    rerun: run.rerun,
    coverage,
    slowCases,
    slowExceptionsOk,
    stages,
  });
}

// ---------- 到期判定与延后（SPEC-03/04/07） ----------

// 私有：追加延后留痕并更新任务待重试态
function f_deferTask({ ledger, cfg, task, atIso, reason, nextAttemptAt }) {
  ledger.deferrals.push({ at: atIso, taskId: task.id, reason, nextAttemptAt });
  f_trimLedger(ledger);
  task.pendingRetry = { at: atIso, reason, nextAttemptAt, count: (task.pendingRetry && Number(task.pendingRetry.count) || 0) + 1 };
  task.lastHandledAt = atIso; // 该触发分钟已处理（延后）
  cfg.__dirty = true;
  ledger.__dirty = true;
}

// 私有：错过跳过的原因文案（BUG-20261211-005 EXPECT-01）：按本进程加载时刻与触发分钟结束时刻
// 的先后如实区分「服务启动前已错过」与「服务在运行但没在那一分钟内检查到」；加载时刻取不到时
// 写中性表述。不再一概写「服务未运行期间错过」——服务在运行、检查没赶上的情形下那句话与事实
// 相悖，误导排查方向。跳过不补跑的判定本身不变。
function f_skipMissedReason(startedMs, minuteEndMs) {
  if (!Number.isFinite(startedMs)) return '超过触发分钟才检查到，跳过不补跑';
  return startedMs > minuteEndMs ? '服务启动前已错过，跳过不补跑' : '服务运行中未在触发分钟内检查到，跳过不补跑';
}

// 私有：单项目到期检查外壳（BUG-20261211-005 EXPECT-02）：判定本体见 f_tickProjectJudge；
// 本壳只负责「检查自身抛错也要留一行（带错误信息）再按原样上抛」——循环既有的 console.warn
// 通道不变，不能因为出错就没有记录。
async function f_tickProject({ projectRoot, dataDir }) {
  try {
    await f_tickProjectJudge({ projectRoot, dataDir });
  } catch (e) {
    f_appendTickLog(dataDir, { verdict: 'error', error: String(e && e.message ? e.message : e).slice(0, ERROR_MAX_CHARS) });
    throw e;
  }
}

// 私有：单项目到期判定（每 tick 一次；同一分钟不重复触发；创建/启用分钟不回溯）。每个判定
// 结果经 f_appendTickLog 留一行（BUG-20261211-005 EXPECT-02）。
// REQ-20261201-011 MD-4：无运行中的定时测试时，先补做延后的合回再判定任务启动——补做先于
// 下一次定时运行、两边不重叠。
async function f_tickProjectJudge({ projectRoot, dataDir }) {
  const ledger = f_readLedger(dataDir);
  const running = ledger.runs.find((r) => r && r.status === 'running');
  if (running) {
    // 已有运行：本 tick 不再判定（也不补做）——留一行「运行中让路」，带运行 id 供对照。
    f_appendTickLog(dataDir, { verdict: 'running-yield', ...(running.id ? { runId: running.id } : {}) });
    return;
  }
  // BUG-20261210-001：补做改走异步合回后须等待完成——保证「补做先于下一次定时运行、两边不重叠」。
  await f_catchUpMergeBacks({ projectRoot, dataDir });
  const cfg = i_readTaskConfig(dataDir);
  const tasks = cfg.tasks.filter((t) => t && t.enabled !== false);
  if (!tasks.length) {
    f_appendTickLog(dataDir, { verdict: 'no-task' }); // 没有启用任务（含配置不可读）：本次检查没有任务到点
    return;
  }
  const nowMs = Date.now();
  const currentMinute = Math.floor(nowMs / 60000) * 60000;
  delete cfg.__dirty;
  delete ledger.__dirty;
  let judged = false; // 本轮是否产生过逐任务判定（跳过 / 延后 / 启动）；否则整轮按「没有任务到点」留痕
  for (const task of tasks) {
    const pr = task.pendingRetry || null;
    if (pr && nowMs < Date.parse(pr.nextAttemptAt)) continue; // 到下次尝试时间前不产生新的触发判定
    const triggerIso = pr ? String(pr.nextAttemptAt) : null;
    let candidateMs = null;
    if (!pr) {
      candidateMs = f_latestCronMinute(task.cron, nowMs);
      if (candidateMs == null) continue;
      const handledMs = task.lastHandledAt ? Date.parse(task.lastHandledAt) : null;
      const actMs = Date.parse(task.activatedAt || task.createdAt || task.updatedAt);
      const actMinute = Number.isFinite(actMs) ? Math.floor(actMs / 60000) * 60000 : 0;
      if (handledMs != null ? candidateMs <= handledMs : candidateMs <= actMinute) continue;
      if (candidateMs !== currentMinute) {
        // 触发分钟已过而当前不在该分钟内：属错过——跳过并留痕、不补跑（SPEC-04）；该分钟之后
        // 等下一个 cron 触发点。原因按实际情形写准（BUG-20261211-005 EXPECT-01），不再一概
        // 写「服务未运行期间错过」。
        const skipReason = f_skipMissedReason(f_PROCESS_START_MS, candidateMs + 60_000);
        ledger.skipped.push({
          at: new Date(candidateMs).toISOString(),
          taskId: task.id,
          taskName: task.name,
          reason: skipReason,
        });
        while (ledger.skipped.length > SKIPPED_KEEP_LIMIT) ledger.skipped.shift();
        f_appendTickLog(dataDir, { verdict: 'skipped', taskId: task.id, taskName: task.name, triggerAt: new Date(candidateMs).toISOString(), reason: skipReason });
        task.lastHandledAt = new Date(candidateMs).toISOString();
        cfg.__dirty = true;
        ledger.__dirty = true;
        judged = true;
        continue;
      }
    }
    const blocker = f_findCronBlocker(dataDir);
    const atIso = pr ? triggerIso : new Date(candidateMs).toISOString();
    if (blocker) {
      const baseMs = pr ? Date.parse(pr.nextAttemptAt) : candidateMs;
      const nextAttemptAt = new Date(baseMs + RETRY_DELAY_MS).toISOString();
      f_deferTask({ ledger, cfg, task, atIso, reason: blocker.reason, nextAttemptAt });
      f_appendTickLog(dataDir, { verdict: 'deferred', taskId: task.id, taskName: task.name, triggerAt: atIso, reason: blocker.reason, nextAttemptAt });
      judged = true;
      continue;
    }
    // 空闲 → 启动（待重试场景以本次尝试时刻为触发时间；常规场景以 cron 触发分钟为准）
    delete task.pendingRetry;
    task.lastHandledAt = atIso;
    cfg.__dirty = true;
    if (ledger.__dirty) f_saveLedger(dataDir, ledger);
    if (cfg.__dirty) f_saveTaskConfig(dataDir, cfg);
    const started = f_startRun({ projectRoot, dataDir, task, triggerAt: atIso });
    f_appendTickLog(dataDir, { verdict: 'started', taskId: task.id, taskName: task.name, triggerAt: atIso, ...(started && started.runId ? { runId: started.runId } : {}) });
    return started?.completion;
  }
  if (!judged) f_appendTickLog(dataDir, { verdict: 'no-task' }); // 有任务但没有到点判定产生
  if (ledger.__dirty) f_saveLedger(dataDir, ledger);
  if (cfg.__dirty) f_saveTaskConfig(dataDir, cfg);
}

// ---------- 对外控制入口 ----------

// setTimeout 的最大时延约 2^31-1 毫秒（约 24.8 天），更长的时延会被立即触发——下一次检查的
// 等待超过该上限时按上限封顶（跨年 cron 的下一次到点在数月之外，封顶后到期检查每 24.8 天
// 空跑一次重排，可忽略）。
const f_MAX_TIMEOUT_MS = 2_147_483_647;

// 私有：下一次「可能到点」检查的等待毫秒（REQ-20261208-006 SPEC-04：调度器按下一个可能到点
// 时刻安排检查，不再固定间隔空转——空转时每 tick 都要重读执行账本与任务配置，拨快一小时会
// 触发数万次检查）。逐个启用任务取最早的下一次可能到点：
// - 有待重试（pendingRetry）：nextAttemptAt；
// - 否则最近一次 cron 触发分钟（≤ 当前时刻）已越过已处理下限（到点未处理 / 错过待落「跳过」
//   留痕）：立即检查（0）；
// - 否则按 cron 表达式取严格晚于当前时刻的下一次触发分钟。
// 没有任何已知到点时刻（无任务 / 全部停用）时按 ATB_CRON_TICK_MS 兜底节奏轮询——任务的增删改
// 都会经 i_ensureCronLoop 重排，兜底只为拾取不经理由配置面的变化。
function f_nextCheckDelayMs(dataDir, nowMs, tickMs) {
  let earliestMs = Infinity;
  const currentMinute = Math.floor(nowMs / 60000) * 60000;
  for (const task of i_readTaskConfig(dataDir).tasks) {
    if (!task || task.enabled === false) continue;
    const pr = task.pendingRetry || null;
    if (pr) {
      const at = Date.parse(pr.nextAttemptAt);
      if (Number.isFinite(at)) earliestMs = Math.min(earliestMs, Math.max(at, 0));
      continue;
    }
    const handledMs = task.lastHandledAt ? Date.parse(task.lastHandledAt) : null;
    const activatedMs = Date.parse(task.activatedAt || task.createdAt || task.updatedAt);
    const floorMs = Math.max(handledMs != null && Number.isFinite(handledMs) ? handledMs : 0,
      Number.isFinite(activatedMs) ? Math.floor(activatedMs / 60000) * 60000 : 0);
    const candidateMs = f_latestCronMinute(task.cron, nowMs);
    if (candidateMs != null && candidateMs > floorMs) return 0; // 本分钟到点 / 错过待落跳过留痕：立即检查
    let nextMs = null;
    try {
      nextMs = CronExpressionParser.parse(String(task.cron), { currentDate: new Date(nowMs + 1) }).next().getTime();
    } catch {
      nextMs = null; // 表达式非法（创建时已校验，此处兜底）：该任务不参与下一次到点计算
    }
    if (nextMs != null) earliestMs = Math.min(earliestMs, nextMs);
  }
  if (!Number.isFinite(earliestMs)) return tickMs;
  return Math.min(Math.max(earliestMs - nowMs, 0), f_MAX_TIMEOUT_MS);
}

// 内部：确保项目的到期检查循环在跑（ensure 语义：先清旧句柄再建新，服务/API 首次触达即启动；
// REQ-20261208-006 SPEC-04 起按「下一个可能到点时刻」安排下一次检查而不是固定间隔空转——
// 每次检查（或本轮到点运行收尾）完成后重排；ATB_CRON_TICK_MS 只作无已知到点时的兜底节奏
// （缺省 30000ms，仅压缩等待、不改变语义）。运行中的到点检查按既有口径直接让路（f_tickProject
// 的运行中早退），本轮运行收尾后才排下一次，避免运行期间按分钟空转探测。
function i_ensureCronLoop({ projectRoot, dataDir }) {
  const tickMs = Math.max(50, Number(process.env.ATB_CRON_TICK_MS || 30_000) || 30_000);
  const existing = f_LOOPS.get(projectRoot);
  if (existing) clearTimeout(existing);
  const f_schedule = () => {
    const delay = f_nextCheckDelayMs(dataDir, Date.now(), tickMs);
    const timer = setTimeout(() => {
      Promise.resolve(f_tickProject({ projectRoot, dataDir })).catch((e) => {
        console.warn(`定时任务到期检查失败（${projectRoot}）：`, e && e.message ? e.message : e);
      });
      f_schedule();
    }, delay);
    if (timer && typeof timer.unref === 'function') timer.unref();
    f_LOOPS.set(projectRoot, timer);
  };
  f_schedule();
  return f_LOOPS.get(projectRoot);
}

// ---------- REQ-20261211-009 SPEC-03b：延后合回补做的服务端兜底定时器 ----------
// 手工开发收口被延后的合回原有两个触发点：定时任务到期检查顺带补做（f_tickProjectJudge，
// 但到期循环只在定时任务变更或服务启动已有任务时拉起——无任务的项目不运行）与看板轮询
// 顺带补做（/api/board 处理内的异步触发）。REQ-20261211-009 SPEC-03 让主刷新离开需求模块
// 完全停止后，页面停在发布 / 任务 / 命令 / 设置模块或非两档档位时不再发列表请求，这两个
// 触发点都会消失，延后合回会被无限期搁置。这里为已初始化项目提供按兜底节奏
// （ATB_CRON_TICK_MS，与到期循环同源）调度的服务端定时器。BUG-20261212-008（人工确认口径）：
// 定时器只在「有待补做的延后合回」时才排——没有待补做事项时不安排（服务空闲期间不再每
// 30 秒空转一次），补做完成、已没有待补做事项后停表不再自排；拉起时机除服务启动、项目
// 登记、看板列表请求外，还有定时测试运行收尾（f_startRun 的 completion 收尾钩子）——
// 延后标记只会在定时测试运行中写入，运行一结束就拉起补做，不再依赖之后正好有看板请求。
// 补做的判定条件与执行内容不变（i_cronIdleCatchUp：定时测试运行中让路，不与定时运行重叠）。

// 补做兜底定时器句柄：projectRoot → setTimeout 句柄。句柄存在即代表「有待补做事项、定时器
// 在按兜底节奏补做」；没有待补做事项时表内无句柄。
const f_IDLE_LOOPS = new Map();

// 内部：确保项目的延后合回补做定时器与待补做事项一致（服务启动对注册表各已初始化项目触发；
// 显式导入 / 初始化 / 深链登记的项目经登记与看板请求入口同样触发；定时运行收尾经 completion
// 钩子触发）。没有待补做的延后合回：不排定时器，已在跑的立即停表；有：按兜底节奏调度，到点
// 执行 i_cronIdleCatchUp（async，运行中让路的判定在函数内），本轮落定后还有待补做事项才续排
// 下一轮，否则停表；失败只留一行警告，不中断节奏。定时器经 lite-timer 遮蔽绑定注入
//（与 i_ensureCronLoop 同口径），测试可控。
function i_ensureIdleCatchUpLoop({ projectRoot, dataDir }) {
  const existing = f_IDLE_LOOPS.get(projectRoot);
  if (!f_scanDeferredMergeBacks(dataDir).length) {
    if (existing) {
      clearTimeout(existing);
      f_IDLE_LOOPS.delete(projectRoot);
    }
    return null;
  }
  if (existing) return existing;
  const tickMs = Math.max(50, Number(process.env.ATB_CRON_TICK_MS || 30_000) || 30_000);
  const f_schedule = () => {
    const timer = setTimeout(() => {
      Promise.resolve(i_cronIdleCatchUp({ projectRoot, dataDir }))
        .catch((e) => {
          console.warn(`延后合回空闲补做失败（${projectRoot}）：`, e && e.message ? e.message : e);
        })
        .then(() => {
          // 本轮补做落定后再判定：还有待补做事项（补做失败留待下轮重试、或收口又被延后）才
          // 续排下一轮；已清空则停表删除句柄，不再按兜底节奏空转
          if (f_scanDeferredMergeBacks(dataDir).length) f_schedule();
          else f_IDLE_LOOPS.delete(projectRoot);
        });
    }, tickMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
    f_IDLE_LOOPS.set(projectRoot, timer);
  };
  f_schedule();
  return f_IDLE_LOOPS.get(projectRoot);
}

// 内部：看板手动触发，检查和写入运行记录在同一次同步调用内完成。
function i_triggerCronRun({ projectRoot, dataDir, taskId }) {
  const task = i_readTaskConfig(dataDir).tasks.find((entry) => entry.id === taskId);
  if (!task) throw new i_AtbError(`定时任务不存在：${taskId}`);
  const running = f_readLedger(dataDir).runs.find((run) => run?.status === 'running');
  if (running) return { ok: false, error: `定时测试运行中：${running.taskName}` };
  const blocker = f_findCronBlocker(dataDir);
  if (blocker) return { ok: false, error: blocker.reason };
  const trigger = 'manual';
  const { runId, completion } = f_startRun({ projectRoot, dataDir, task, triggerAt: new Date().toISOString(), trigger });
  completion.catch((error) => console.warn(`定时测试执行失败（${projectRoot}）：`, error));
  return { ok: true, runId, taskId, trigger };
}

// 内部：人工终止运行中的定时测试（SPEC-08）：整组终止子进程（BUG-20261204-006：不再只杀直接
// 一层）、账本记 aborted（不记通过）
function i_abortCronRun(dataDir) {
  const ledger = f_readLedger(dataDir);
  const running = ledger.runs.find((r) => r && r.status === 'running');
  if (!running) return { ok: false, error: '当前没有运行中的定时测试' };
  const handle = f_ACTIVE.get(dataDir);
  if (handle && handle.runId === running.id) handle.aborted = true;
  if (handle && handle.child) f_killCronChild(handle.child); // 子进程可能已自行退出（ESRCH 属预期终态），整组终止内部已兜底
  f_unlinkEventsFile(f_caseEventsFile(dataDir, running.id)); // REQ-20261211-004：终止同样清掉 sidecar 事件文件（成功 / 失败 / 终止都清）
  const finishedAt = new Date().toISOString();
  const startedMs = Date.parse(running.startedAt || finishedAt);
  running.status = 'aborted';
  running.finishedAt = finishedAt;
  running.durationMs = Number.isFinite(startedMs) ? Math.max(0, Date.parse(finishedAt) - startedMs) : (running.durationMs ?? null);
  running.summary = `已人工终止：${running.summary || '定时测试被人工终止，未等待其自然结束'}`;
  // 阶段进度（REQ-20261204-001 SPEC-07）：正在进行的阶段记已终止（已用时间停止在终止时刻、
  // 转为固定耗时），其后尚未开始的阶段记未执行；已出结论的阶段保持不变。旧记录没有 stages
  // 字段时不改写（SPEC-08）；迟到的回调因 handle.aborted 直接返回，不改写这些记录
  if (running.stages && typeof running.stages === 'object') {
    const stages = running.stages;
    let abortedSeen = false;
    for (const key of ['lint', 'test', 'rerun', 'summary']) {
      const st = stages[key];
      if (!st || typeof st !== 'object') continue;
      if (st.status === 'running') {
        abortedSeen = true;
        const stageStartMs = Date.parse(st.startedAt || finishedAt);
        stages[key] = {
          ...st,
          status: 'aborted',
          finishedAt,
          durationMs: Number.isFinite(stageStartMs) ? Math.max(0, Date.parse(finishedAt) - stageStartMs) : null,
        };
      } else if (abortedSeen && st.status === 'pending') {
        stages[key] = { status: 'not-run', startedAt: null, finishedAt: null, durationMs: null };
      }
    }
  }
  f_saveLedger(dataDir, ledger);
  if (f_ACTIVE.get(dataDir)?.runId === running.id) f_ACTIVE.delete(dataDir);
  return { ok: true, runId: running.id };
}

// 内部：服务关停时整组结束全部运行中的定时测试子进程（BUG-20261204-006 EXPECT-02）。
// 定时测试子进程句柄登记在 f_ACTIVE（进程内 Map），不经 server 的关停清单——关停时经此入口
// 统一整组终止，与确认 / 核验测试子进程（server.mjs confirmTaskChildren 清单）同一时刻生效，
// 服务重启 / 停止 / Electron 壳退出不再遗留孤儿测试进程。
// 关停同时给句柄置 aborted（与人工终止同构）：被杀子进程的 close 迟到回调按 aborted 短路——
// 重跑循环不再把「进程被杀」当未取得结果去起下一轮（SC-BUG6-QA06：关停窗口内新起的进程
// 之后无人结束，正是本单要消除的遗留形态）；执行收尾也不改写账本、不自动提 Bug，关停后
// 账本遗留 running 的处理沿 README EXPECT-02 既定边界（人工终止清账）。
function i_killActiveCronChildren() {
  for (const handle of f_ACTIVE.values()) {
    if (!handle) continue;
    handle.aborted = true;
    if (handle.child) f_killCronChild(handle.child);
  }
}

export {
  i_readTaskConfig,
  i_createCronTask,
  i_validateCronTaskInput,
  i_cronTaskScriptGaps,
  i_setupCronTaskScriptsAndCreate,
  i_updateCronTask,
  i_deleteCronTask,
  i_cronTasksView,
  i_cronRunningView,
  i_cronRunDetailView,
  i_cronGlobalView,
  i_cronRunBlock,
  i_ensureCronLoop,
  i_ensureIdleCatchUpLoop,
  i_abortCronRun,
  i_killActiveCronChildren,
  i_triggerCronRun,
  i_cronIdleCatchUp,
  i_slowCaseExceptionView,
  i_registerSlowCaseException,
  i_updateSlowCaseException,
  i_revokeSlowCaseException,
};
