// REQ-20260908-024 AI 测试 loop（第三套实时 loop）的数据层：Agent 以 QA（测试人员）身份给「待测试」
// 条目只补测试用例，根本目的是找到问题。骨架对齐 AI 分析 loop（refine-store.mjs），单飞互斥对齐
// AI 开发 loop（batch.mjs）。本模块自成一体，不把逻辑塞进既有 loop 的文件。
//
// 队列：「待测试」条目 = status 为 in-progress 且带 agentCompletedAt（atb report 上报时写入），按上报
// 时间最旧优先；挂着「待人工确认提交」的条目不进队列（人工确认会合回并删除工作区，与在途现场冲突）。
// 领取互斥两层：条目级认领锁（锁主记 test:<会话>，回执时释放）+ 全项目并发的在途运行上限 10
//（REQ-20261204-007，取代 REQ-20260908-024 的「同一时间只跑一个运行」单飞口径）。
// 不占项目实施互斥（可与 AI 开发 loop 在别的条目上并行）。
//
// 只增用例怎么核验：领取时冻结两份基线——测试文件内容与用例文档原文（内容对象存 runtime/test/baseline/）。
// atb test done 与合回前逐项对照：已有用例被改 / 删 / 改名、用例说明或登记块被改删、改动清单里出现
// 业务实现或 lint 配置文件 → 拦下回执；新增用例与测试装配不受限，但每条新用例都必须登记、lint 通过、
// 真实执行过（绿灯红灯都算执行过，红灯是 QA 找到的问题、不是核验失败）。
//
// 收口：核验通过后复用开发收口的合回通道（worktree.mjs i_mergeBackAsync 的只增用例口径），合回成功才算完成；
// 新用例有红灯 → 合回后经系统专用通路把条目退回已计划；全绿 → 停在待测试等人工确认。
//
// 存储（agent-team-board/runtime/test/，应用数据本地留存、不进 git）：
//   loop.json                  本轮状态（aborted 标记、startedAt）
//   runs/<runId>/run.json      运行记录（领取基线、逐条绿红、合回结果、流转结果）
//   baseline/objects/<2位>/<sha256>  领取时留存的测试文件与用例文档内容（内容寻址，不再被在途运行引用时回收）
// 定时测试运行中：领取暂缓（调用方传 cronRun 事实，本模块不依赖 cron 模块，避免互相导入）；回执照常
// 核验，合回延后并留标记，定时测试结束后的空闲检查经 i_retryDeferredTestMerge 自动补做。
import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import {
  i_AtbError,
  i_acquireLock,
  i_actor,
  i_listItems,
  i_orderedDocs,
  i_projectRootOfBoard,
  i_readStatus,
  i_releaseLock,
  i_resolveItemDir,
  i_writeJsonAtomic,
} from './core-base.mjs';
import { i_waitingDevelopConfirms } from './confirm-states.mjs';
import { i_declaredTestDirs, i_isTestPath } from './commit-store.mjs';
import { i_caseDiff, i_casesOf } from './case-protection.mjs';
import { i_resolveQaRefs, i_verifyQaTests } from './refine-verification.mjs';
import {
  i_ensureWorktreeForClaim,
  i_mergeBackAsync,
  i_parkWorktree,
  i_readWorktree,
  i_worktreeItemDirOf,
  i_worktreeView,
} from './worktree.mjs';
import { i_applyLitenviPrompt, i_litenviEnabledFromManifest, i_litenviInstructions } from './litenvi-policy.mjs';
import { i_FOLLOW_SESSION_PROMPT_LINE } from './task-settings.mjs';
import { i_returnReportedItemToPlanned } from './core.mjs';

const f_REASON_MAX_CHARS = 200;   // fail reason / done summary 上限（与其他 loop 回执口径一致）
const f_ISSUE_MAX_CHARS = 400;    // 单条 --issue 问题上限
const f_RECEIPT_MAX_BYTES = 2048; // 回执协议载荷上限
const f_CHECK_MAX_BYTES = 2048;   // 核对响应上限
// REQ-20261204-007：AI 测试并发放宽为「最多 10 个在途运行」（取代 REQ-20260908-024 规格 1 的单飞口径）。
// 前端展示同一上限（scripts/web/actions/app.mjs 的 TEST_PARALLEL_LIMIT），改动时两边同步。
const f_TEST_PARALLEL_LIMIT = 10;
const f_NEXT_LOCK_STALE_MS = 30_000;
const f_ITEM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;
const f_FINAL_PHASES = new Set(['done', 'failed', 'interrupted']);
const f_GIT_TIMEOUT_MS = 60_000;
const f_OBJECT_MAX_BYTES = 8 * 1024 * 1024;
const f_RUN_ID_RE = /^run-\d{8}-\d{6}-[0-9a-f]{4}$/;
const f_DEFAULT_TEST_DIRS = ['scripts/tests'];
// lint 规则与配置文件（仓库根相对路径的文件名形态）：AI 测试不得改动
const f_LINT_CONFIG_RE = /^(?:eslint\.config\.[^/]+|\.eslintrc[^/]*|\.eslintignore|package\.json|package-lock\.json|npm-shrinkwrap\.json|\.prettierrc[^/]*|\.prettierignore)$/;
const f_CODE_REF_RE = /```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g;
const f_JS_FILE_RE = /\.(?:mjs|cjs|js)$/;

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATB_PATH = path.join(pluginRoot, 'scripts', 'atb.mjs');

const f_readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const f_nowIso = () => new Date().toISOString();

// ---------- QA 指引与调度提示词 ----------

// 私有：领取回执里的 QA 指引——规格第 3 节「Agent 做什么」的文字契约（两步做法、头脑风暴清单、
// 覆盖率口径、如实报告、落盘位置、铁律与回执命令）。子代理执行 atb test next 就能读到，不依赖主会话转述。
const f_QA_GUIDE = [
  'QA 指引（AI 测试：以找到问题为根本目的，只补用例、不改业务实现）：',
  '第一步·对照规格补用例：对照条目 README 的每一项规格，核对 test-cases.md 是否都有对应用例；没有的补写用例说明和用例代码。',
  '第二步·头脑风暴补路径分支：对 test-cases.md 里已有的全部用例，逐条想「正常路径之外还有什么路径和分支没被走到」，把漏掉的补成用例。要想到的分支：边界值、空值；重复操作；失败与回滚（预期写明原数据不部分落盘、操作可重试）；取消与超时（预期写明后续副作用停止、状态可恢复）；并发与竞态（如旧响应不覆盖新输入、重复操作不重复创建，按实现实际场景取）；权限与隔离；状态流转的非法路径；',
  '外部环境资源状态：文件系统（文件或目录不存在、无读写权限、磁盘写满、被占用锁定）、网络（断连、超时、慢响应、非预期响应）、子进程与外部命令（启动失败、非零退出、被信号终止、输出异常）、时钟（跨天跨月、时区、时间回拨）、Git（仓库损坏、索引被锁、冲突、detached HEAD、工作区脏）、宿主能力（剪贴板、浏览器存储等不可用）——通过可控注入触达，不靠真实网络或真实睡眠猜时序。',
  '覆盖率口径：本单覆盖率报告里「本单新增代码未覆盖行清单」只作参考输入，用来确认哪些分支确实没有用例跑到；头脑风暴不止于未覆盖行，不把「覆盖率达标」当验收，不设覆盖率门槛。',
  '如实报告：发现 README 规格不可验证、前后矛盾或标着待人工确认的，用 atb test done --issue "<问题>" 逐条如实列进回执，不替人工确认、不自行修改 README 规格；补用例只覆盖可验证的部分。发现已有用例写错时同样只在回执里报告（不改、不删）。',
  '落盘位置：用例写进本条目的 test-cases.md（用例说明）和对应的测试文件（用例代码），同步用例统计和编号；每条新用例在 test-cases.md 里用 code-ref-js 引用块登记（测试文件路径 + 具名用例方法），与现有登记口径一致。',
  '铁律（只能新增用例）：不得修改或删除已有用例、不得放宽断言、不得改业务实现、不得改 lint 规则和配置。atb test done 会对照领取时留存的基线逐用例检查，并核验新登记引用能解析到具名用例、lint 0 错误 0 警告、新用例真实执行过；绿灯红灯都如实记录，红灯就是找到的问题、不算核验失败。',
  '回执：完成后 atb test done <RUN-ID> --summary "<补了什么、发现了什么>" [--issue "<问题>"]...；无法完成时 atb test fail <RUN-ID> --reason "<短句>"；没开始就换单时 atb test release <RUN-ID>。',
];

// 私有：QA 指引全文 = 通用指引 + 项目阶段的 litenvi / JS 规则要求（未引入 litenvi 时只有 JS 规则指引）。
function f_qaInstructions(projectRoot) {
  return [...f_QA_GUIDE, ...i_litenviInstructions(projectRoot, 'test')].join('\n');
}

// 私有：主调度提示词——只含核对入口与启动下一项两个动作及必要纪律，不含批次编号。
// specifiedItemId 非空时生成指定条目轮的提示词（REQ-20260908-024 规格 8 第 4 条：复制出的调度提示词带上
// 该条目编号，使调度会话只领取该条目）：领取命令带条目编号，并写明本轮只领取并测试该条、收尾后本轮结束。
function f_buildPrompt(projectRoot, specifiedItemId = null) {
  const claimTarget = specifiedItemId
    ? `只领取并测试指定条目 ${specifiedItemId}（本轮只处理该条目：该条收尾后本轮自动结束、处理结束后停止，不领取其他条目）`
    : '领取当前队列中最早进入待测试的一个条目';
  const common = [
    '你是当前项目的 AI 测试调度员，只负责派发与接收短回执。',
    '定位是 QA（测试人员）：根本目的是找到问题，不是证明功能没问题；只补用例，不改业务实现。',
    '工作目录规则：子代理领取条目后，先进入领取回执给出的条目工作区（cd <工作区绝对路径>）；文件操作一律使用该工作区下的绝对路径，不要写进主仓；执行 Git、测试等命令时显式指定工作目录。',
    `每轮新启动一个子代理，按领取回执里的 QA 指引${claimTarget}，对照规格补用例、头脑风暴补路径分支、交回执。`,
    ...(specifiedItemId
      ? [`本轮是 ${specifiedItemId} 的指定条目轮：领取命令必须带该条目编号（见运行参数），该条回执后本轮结束，不得改领其他条目。`]
      : ['实时取单：每完成一项，立即核对并从当前待测试队列（按上报时间最旧优先）领取下一项；运行中新上报的条目立即可领取，无需任何并入操作；实时队列取空即本轮结束。']),
    '每个子代理只做一项；子代理会话命名统一为：<条目编号>（与主调度会话区分）。',
    `最多 ${f_TEST_PARALLEL_LIMIT} 个子代理并行领取（每个子代理一条、各自独立交回执，在途已满时等任一子代理交回执释放名额再派发）；不要让子代理再派发子代理。`,
    '只传项目根与领取命令，不复制本会话的历史记录。',
    '',
    '完整需求、代码、测试日志、报告均由子代理按需读取或落盘。',
    '主会话只接收规定的短回执，并调用最小核对入口（命令见运行参数）。',
    'nextAction=dispatch 时启动下一个新子代理；continue 时等待在途子代理回执后再核对；stop 时结束。',
    '不要重复读取全队列、完整报告，不逐项输出长总结，不高频轮询。',
    '收尾只给本轮计数和异常入口。不得代替人工确认完成。',
  ];
  const params = [
    '运行参数（随项目变化，命令占位符以本区实际值为准）：',
    `项目：${projectRoot}`,
    `领取入口：node ${ATB_PATH} test next ${specifiedItemId || '--by <会话标识>'} --by <会话标识> --dir ${projectRoot}`,
    `调度核对入口：node ${ATB_PATH} test check --dir ${projectRoot}`,
    '领取回执里有完整的 QA 指引（两步做法、头脑风暴清单、只增用例铁律与回执命令），主调度须原样传达到每个执行者。',
  ];
  return i_applyLitenviPrompt([...common, '', i_FOLLOW_SESSION_PROMPT_LINE, '', ...params].join('\n'), projectRoot, 'test');
}

// ---------- 目录与账本原语 ----------

// 私有：AI 测试的运行数据根目录。
function f_testDir(dataDir) {
  return path.join(dataDir, 'runtime', 'test');
}

function f_runsDir(dataDir) {
  return path.join(f_testDir(dataDir), 'runs');
}

function f_runDir(dataDir, runId) {
  if (!f_RUN_ID_RE.test(String(runId))) throw new i_AtbError(`非法 AI 测试 runId：${runId}`);
  return path.join(f_runsDir(dataDir), runId);
}

function f_loopStatePath(dataDir) {
  return path.join(f_testDir(dataDir), 'loop.json');
}

// 私有：初始化（幂等）：建目录，运行账本与基线对象不进版本控制（写进 runtime/.gitignore，不误排除既有需求文档）。
function f_ensureTest(dataDir) {
  fs.mkdirSync(f_testDir(dataDir), { recursive: true });
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  const wanted = ['test/runs/', 'test/baseline/'];
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; }
  const add = wanted.filter((l) => !cur.split('\n').includes(l));
  if (add.length) fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + add.join('\n') + '\n');
}

function f_readLoopState(dataDir) {
  return f_readJson(f_loopStatePath(dataDir)) || { version: 1, aborted: false, startedAt: null, finishedAt: null, specifiedItemId: null };
}

function f_saveLoopState(dataDir, st) {
  f_ensureTest(dataDir);
  i_writeJsonAtomic(f_loopStatePath(dataDir), st);
}

// 私有：运行编号 run-<日期>-<时间>-<4 位随机>（展示形态与分析 / 开发运行一致；随机段保证目录名唯一）。
function f_newRunId() {
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  return `run-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${rand}`;
}

function f_getRun(dataDir, runId) {
  const run = f_readJson(path.join(f_runDir(dataDir, runId), 'run.json'));
  if (!run || run.runId !== runId) throw new i_AtbError(`找不到 AI 测试运行记录：${runId}`);
  return run;
}

function f_saveRun(dataDir, run) {
  run.updatedAt = f_nowIso();
  fs.mkdirSync(f_runDir(dataDir, run.runId), { recursive: true });
  i_writeJsonAtomic(path.join(f_runDir(dataDir, run.runId), 'run.json'), run);
}

// 私有：全部运行记录（创建时间倒序，同一时间按编号倒序）。
function f_runs(dataDir) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((name) => f_readJson(path.join(dir, name, 'run.json')))
    .filter((run) => run && run.runId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.runId).localeCompare(String(a.runId)));
}

// 私有：每个条目最新的一次运行。
function f_latestRunByItem(dataDir) {
  const latest = new Map();
  for (const run of f_runs(dataDir)) if (!latest.has(run.itemId)) latest.set(run.itemId, run);
  return latest;
}

// 私有：在途运行（已领取、未回执）——最新的一条（面板「开始」的轮级互斥沿用单条事实）。
function f_activeRun(dataDir) {
  return f_runs(dataDir).find((run) => run.phase === 'reserved') || null;
}

// 私有：全部在途运行（已领取、未回执），按创建时间最旧优先（与待测试队列同一排序方向）。
// REQ-20261204-007：同一时间最多 f_TEST_PARALLEL_LIMIT 个在途，交回执后名额即释放。
function f_activeRuns(dataDir) {
  return f_runs(dataDir)
    .filter((run) => run.phase === 'reserved')
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || String(a.runId).localeCompare(String(b.runId)));
}

// 私有：核对载荷里的一条在途运行摘要——只带运行编号、条目编号与会话标识三个字段，
// 10 个在途并列时核对输出仍稳定在 2 KiB 内（标题等展示字段由面板接口另行带出）。
function f_runSummary(run) {
  return { runId: run.runId, itemId: run.itemId, owner: run.owner };
}

function f_itemLockPath(dataDir, itemId) {
  return path.join(dataDir, 'runtime', '.locks', `${itemId}.lock`);
}

// ---------- 基线：内容对象 ----------

function f_objectFile(dataDir, hash) {
  return path.join(f_testDir(dataDir), 'baseline', 'objects', hash.slice(0, 2), hash);
}

// 私有：把一段内容存成内容对象，返回 sha256。
function f_putObject(dataDir, data) {
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  const target = f_objectFile(dataDir, hash);
  if (!fs.existsSync(target)) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temp, data);
    fs.renameSync(temp, target);
  }
  return hash;
}

// 私有：读回内容对象；对象丢失返回 null（对照时按无法核对处理，不当作没有差异）。
function f_getObject(dataDir, hash) {
  try {
    return fs.readFileSync(f_objectFile(dataDir, hash));
  } catch {
    return null;
  }
}

// 私有：文件内容哈希（sha256）；不是常规文件（已删除）或读不到返回 null。
function f_hashFile(file) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return null;
  }
}

// 私有：只读 Git 命令（不抢 index.lock；quotePath=false 让非 ASCII 路径按原样输出，便于按行解析）。
function f_git(root, args) {
  return liteChildProcess.spawnSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', ...args], {
    cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: f_GIT_TIMEOUT_MS,
  });
}

// 私有：目录是否在 Git 工作树内。
function f_isGit(root) {
  const probe = f_git(root, ['rev-parse', '--is-inside-work-tree']);
  return probe.status === 0 && String(probe.stdout).trim() === 'true';
}

// 私有：工作目录的 porcelain 状态行（含未跟踪文件）。
function f_porcelain(root) {
  const result = f_git(root, ['status', '--porcelain', '-uall']);
  return result.status === 0 ? String(result.stdout || '').split('\n').filter(Boolean) : [];
}

// 私有：一行 porcelain 状态涉及的路径（改名行的「旧 -> 新」两侧都算；带引号的去掉引号）。
function f_porcelainPaths(line) {
  const f_unquote = (raw) => {
    const text = raw.trim();
    return text.length >= 2 && text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1) : text;
  };
  const body = line.slice(3);
  return (body.includes(' -> ') ? body.split(' -> ') : [body]).map(f_unquote).filter(Boolean);
}

// 私有：枚举测试目录内的现存文件——Git 项目取「已跟踪 + 未跟踪未忽略」的并集，并补一遍目录遍历
//（非 Git 项目只靠目录遍历）；跳过 node_modules 与隐藏目录。
function f_listTestFiles(root, testDirs, isGit) {
  const dirs = testDirs.length ? testDirs : f_DEFAULT_TEST_DIRS;
  const paths = new Set();
  if (isGit) {
    for (const args of [['ls-files', '--', ...dirs], ['ls-files', '--others', '--exclude-standard', ...dirs]]) {
      const result = f_git(root, args);
      if (result.status !== 0) continue;
      for (const rel of String(result.stdout || '').split('\n')) if (rel && i_isTestPath(rel, testDirs)) paths.add(rel);
    }
  }
  const f_walk = (rel) => {
    let entries;
    try {
      entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) f_walk(child);
      else if (entry.isFile()) paths.add(child);
    }
  };
  for (const dir of dirs) f_walk(dir);
  return [...paths].sort();
}

// 私有：领取时冻结基线——测试文件内容、用例文档原文、工作目录当时的提交与未提交改动、lint 配置文件内容。
// 后两项用来在回执时区分「本轮改动」与「领取前就有的改动」。读不到的文件记 null（对照时如实注明无法核对）。
function f_captureBaseline({ dataDir, root, itemDir, testDirs }) {
  const isGit = f_isGit(root);
  const files = {};
  for (const rel of f_listTestFiles(root, testDirs, isGit)) {
    try {
      const data = fs.readFileSync(path.join(root, rel));
      files[rel] = data.length > f_OBJECT_MAX_BYTES ? null : f_putObject(dataDir, data);
    } catch {
      files[rel] = null;
    }
  }
  const casesName = ['test-cases.md', 'testcase.md'].find((name) => fs.existsSync(path.join(itemDir, name))) || 'test-cases.md';
  let casesDoc = null;
  try { casesDoc = f_putObject(dataDir, fs.readFileSync(path.join(itemDir, casesName))); } catch { casesDoc = null; }
  const head = isGit ? (String(f_git(root, ['rev-parse', 'HEAD']).stdout || '').trim() || null) : null;
  const dirty = {};
  if (isGit) {
    for (const line of f_porcelain(root)) {
      for (const rel of f_porcelainPaths(line)) dirty[rel] = f_hashFile(path.join(root, rel));
    }
  }
  const lintConfig = {};
  for (const name of ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', '.eslintignore', '.prettierignore']) {
    if (fs.existsSync(path.join(root, name))) lintConfig[name] = f_hashFile(path.join(root, name));
  }
  for (const name of fs.existsSync(root) ? fs.readdirSync(root) : []) {
    if (/^(?:eslint\.config\.|\.eslintrc|\.prettierrc)/.test(name) && fs.statSync(path.join(root, name)).isFile()) lintConfig[name] = f_hashFile(path.join(root, name));
  }
  return { root, testDirs, casesName, files, casesDoc, head, dirty, lintConfig, capturedAt: f_nowIso() };
}

// 私有：回收不再被引用的基线内容对象——只有「还要用它对照」的运行（在途，或已核验但合回未完成、
// 可能重试）保留引用；其余运行的基线已完成使命。
function f_collectGarbage(dataDir) {
  const objectsDir = path.join(f_testDir(dataDir), 'baseline', 'objects');
  if (!fs.existsSync(objectsDir)) return;
  const referenced = new Set();
  for (const run of f_runs(dataDir)) {
    const keep = run.phase === 'reserved' || (run.phase === 'done' && run.merge?.status !== 'committed' && run.merge?.status !== 'skipped');
    if (!keep || !run.claim) continue;
    for (const hash of Object.values(run.claim.files || {})) if (hash) referenced.add(hash);
    if (run.claim.casesDoc) referenced.add(run.claim.casesDoc);
  }
  for (const shard of fs.readdirSync(objectsDir, { withFileTypes: true })) {
    if (!shard.isDirectory()) continue;
    for (const name of fs.readdirSync(path.join(objectsDir, shard.name))) {
      if (/^[0-9a-f]{64}$/.test(name) && referenced.has(name)) continue;
      try {
        fs.unlinkSync(path.join(objectsDir, shard.name, name));
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn(`AI 测试基线内容对象回收失败（忽略）：${error.message}`);
      }
    }
  }
}

// ---------- 只增用例核验 ----------

// 私有：用例文档里全部 code-ref-js 引用块的原文。
function f_refBlocks(text) {
  return [...String(text).matchAll(f_CODE_REF_RE)].map((match) => match[1]);
}

// 私有：用例文档里每条用例说明（`#####` 五级标题到下一条标题之前，代码围栏内的 # 行不算标题）。
// 返回「标题行 + 正文（去掉末尾空白）」文本清单，逐字对照用。
function f_caseSections(text) {
  const sections = [];
  let current = null;
  let inFence = false;
  for (const line of String(text).split('\n')) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (current) current.body.push(line);
      continue;
    }
    if (!inFence && /^#{1,6}\s/.test(line)) {
      current = /^#####\s/.test(line) ? { heading: line.trimEnd(), body: [] } : null;
      if (current) sections.push(current);
      continue;
    }
    if (current) current.body.push(line);
  }
  return sections.map((section) => `${section.heading}\n${section.body.join('\n').trimEnd()}`);
}

// 私有：用例文档保护——领取时已有的用例说明与登记块必须逐字保留（可以追加新的）。
// 返回被改 / 被删的清单文字。
function f_docViolations(before, after) {
  const remaining = new Map();
  for (const key of [...f_caseSections(after), ...f_refBlocks(after)]) remaining.set(key, (remaining.get(key) || 0) + 1);
  const lines = [];
  for (const key of [...f_caseSections(before), ...f_refBlocks(before)]) {
    const left = remaining.get(key) || 0;
    if (left > 0) {
      remaining.set(key, left - 1);
      continue;
    }
    if (key.startsWith('#####')) lines.push(`已修改或删除的用例说明：${key.split('\n')[0].replace(/^#####\s*/, '')}`);
    else lines.push(`已删除的用例登记：${key.replace(/\s+/g, ' ').trim()}`);
  }
  return lines;
}

// 私有：已有用例保护——领取时留存的每个测试文件与当前版本逐用例对照：整文件删除、用例被改 / 被删
//（含改名）都列出；文件有变化但解析失败时无法按用例区分，如实列为「无法对照」（不猜测、不放行）。
function f_codeViolations(dataDir, run, root) {
  const lines = [];
  const unverified = [];
  for (const [rel, hash] of Object.entries(run.claim.files)) {
    const before = hash ? f_getObject(dataDir, hash) : null;
    if (!before) {
      unverified.push(rel);
      continue;
    }
    const beforeText = before.toString('utf8');
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) {
      const titles = i_casesOf(beforeText).cases.map((entry) => entry.title);
      lines.push(`已删除的测试文件：\`${rel}\`${titles.length ? `（其中的用例：${titles.map((title) => `「${title}」`).join('、')}）` : ''}`);
      continue;
    }
    const afterText = fs.readFileSync(file, 'utf8');
    if (afterText === beforeText) continue;
    const diff = i_caseDiff(beforeText, afterText);
    if (!diff) {
      lines.push(`测试文件有变化但无法按用例对照（解析失败）：\`${rel}\`——请恢复到领取时的版本后重试`);
      continue;
    }
    for (const title of diff.modified) lines.push(`已修改的用例：「${title}」\`${rel}\``);
    for (const title of diff.removed) lines.push(`已删除的用例：「${title}」\`${rel}\``);
  }
  return { lines, unverified };
}

// 私有：本轮改动清单（Git 项目）——领取后新产生的提交与未提交改动；领取时就在的未提交改动
//（内容哈希未变）不算本轮改动。领取时没有记录提交（当时不是 Git 项目）返回 null。
function f_changedSinceClaim(run, root) {
  const claim = run.claim;
  if (!claim.head) return null;
  const changed = new Set();
  const committed = f_git(root, ['diff', '--name-only', '--no-renames', claim.head, 'HEAD']);
  if (committed.status === 0) {
    for (const rel of String(committed.stdout || '').split('\n')) if (rel) changed.add(rel);
  }
  for (const line of f_porcelain(root)) {
    for (const rel of f_porcelainPaths(line)) {
      if (claim.dirty[rel] && claim.dirty[rel] === f_hashFile(path.join(root, rel))) continue;
      changed.add(rel);
    }
  }
  return changed;
}

// 私有：路径在领取时就存在（领取时的提交里有，或当时就是未提交改动）。
function f_existedAtClaim(run, root, rel) {
  if (rel in run.claim.dirty) return true;
  if (!run.claim.head) return false;
  return f_git(root, ['cat-file', '-e', `${run.claim.head}:${rel}`]).status === 0;
}

// 私有：改动范围核验——本轮只允许改用例文档、新增条目目录里的文档、新增或追加测试目录下的文件；
// 业务实现、lint 规则与配置、其余已有文件（含 README / 设计 / 测试报告等条目文档）出现改动即拦下。
function f_scopeViolations(run, root, itemRel) {
  const changed = f_changedSinceClaim(run, root);
  if (!changed) return { lines: [], changed: [], unverified: true };
  const casesRels = new Set([`${itemRel}/${run.claim.casesName}`]);
  const lines = [];
  for (const rel of [...changed].sort()) {
    if (casesRels.has(rel)) continue;
    if (rel.startsWith(`${itemRel}/`)) {
      if (f_existedAtClaim(run, root, rel)) lines.push(`改动了条目文档（AI 测试只允许改用例文档 ${run.claim.casesName}，不改 README / 设计 / 测试报告）：\`${rel}\``);
      continue;
    }
    if (i_isTestPath(rel, run.claim.testDirs)) continue;
    if (f_LINT_CONFIG_RE.test(path.posix.basename(rel))) lines.push(`改动了 lint 规则或配置：\`${rel}\``);
    else lines.push(`改动了业务实现或其他非测试文件（只能新增用例）：\`${rel}\``);
  }
  return { lines, changed: [...changed].sort(), unverified: false };
}

// 私有：非 Git 项目没有改动清单——lint 配置文件按领取时留存的内容对照；业务文件无法核对，如实注明。
function f_nonGitScope(run, root) {
  const lines = [];
  for (const [name, hash] of Object.entries(run.claim.lintConfig)) {
    if (f_hashFile(path.join(root, name)) !== hash) lines.push(`改动了 lint 规则或配置：\`${name}\``);
  }
  return lines;
}

// 私有：登记完整性——本轮新增或改动过的测试脚本里，每个 test()/it() 用例要么是领取时已有的，
// 要么已由本轮新登记的引用块登记；没登记的新用例不会被核验，拦下并指名。
function f_registrationViolations(dataDir, run, root, newRefs) {
  const registered = new Map();
  for (const entry of newRefs.cases) {
    if (!registered.has(entry.file)) registered.set(entry.file, new Set());
    registered.get(entry.file).add(entry.name);
  }
  const changed = f_changedSinceClaim(run, root);
  const candidates = changed
    ? [...changed].filter((rel) => i_isTestPath(rel, run.claim.testDirs) && f_JS_FILE_RE.test(rel))
    : f_listTestFiles(root, run.claim.testDirs, false).filter((rel) => f_JS_FILE_RE.test(rel)
      && f_hashFile(path.join(root, rel)) !== (run.claim.files[rel] ?? null));
  const lines = [];
  for (const rel of candidates) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) continue;
    const parsed = i_casesOf(fs.readFileSync(file, 'utf8'));
    if (!parsed.ok) continue; // 解析不了的文件交给引用解析与 lint 去拦
    const baseline = run.claim.files[rel] ? f_getObject(dataDir, run.claim.files[rel]) : null;
    const known = new Set([...(baseline ? i_casesOf(baseline.toString('utf8')).cases.map((entry) => entry.title) : []), ...(registered.get(rel) || [])]);
    for (const entry of parsed.cases) {
      if (!known.has(entry.title)) lines.push(`新增用例未登记：\`${rel}\` 的「${entry.title}」——每条新用例都要在用例文档用 code-ref-js 引用块登记`);
    }
  }
  return lines;
}

// 私有：只增用例的整体核验（不改任何账本）：用例文档保护、已有用例保护、改动范围、登记完整性。
// 返回 { ok, lines, unverified: 无法核对的部分的说明（没有则省略）, refs（本轮新登记的引用）, changed }。
function f_checkAddOnly(dataDir, run, { root, itemDir, itemRel, resolveRefs }) {
  const lines = [];
  const notes = [];
  const before = run.claim.casesDoc ? f_getObject(dataDir, run.claim.casesDoc) : null;
  const casesFile = path.join(itemDir, run.claim.casesName);
  if (before && fs.existsSync(casesFile)) lines.push(...f_docViolations(before.toString('utf8'), fs.readFileSync(casesFile, 'utf8')));
  else if (before) lines.push(`用例文档 ${run.claim.casesName} 已不存在：已有用例说明与登记必须逐字保留`);
  else notes.push(`用例文档领取时未能留存，已有用例说明与登记是否被改动未核对（${run.claim.casesName}）`);
  const code = f_codeViolations(dataDir, run, root);
  lines.push(...code.lines);
  if (code.unverified.length) notes.push(`${code.unverified.length} 个测试文件领取时未能留存，其中已有用例是否被改动未核对：${code.unverified.slice(0, 5).join('、')}`);
  const scope = run.claim.head ? f_scopeViolations(run, root, itemRel) : { lines: f_nonGitScope(run, root), changed: null, unverified: true };
  lines.push(...scope.lines);
  if (scope.unverified) notes.push('非 Git 项目没有改动清单：业务实现文件是否被改动无法核对（lint 配置文件已按领取时留存的内容对照），请人工核对');
  if (lines.length) return { ok: false, lines, notes };
  let refs = { cases: [], files: [] };
  if (resolveRefs) {
    refs = i_resolveQaRefs({ root, itemDir, existingRefs: run.existingCaseRefs });
    lines.push(...f_registrationViolations(dataDir, run, root, refs));
  }
  return { ok: lines.length === 0, lines, notes, refs, changed: scope.changed };
}

// ---------- 队列 ----------

// 私有：待测试队列（实时读取）：status 为 in-progress 且带上报标记的条目，按上报时间最旧优先（同一时间
// 按编号）。供领取、核对与看板「开始」前的队列判断共用。
function f_testCandidates(dataDir) {
  return i_listItems(dataDir)
    .filter((st) => st.status === 'in-progress' && st.agentCompletedAt)
    .sort((a, b) => String(a.agentCompletedAt).localeCompare(String(b.agentCompletedAt)) || String(a.id).localeCompare(String(b.id)));
}

// 私有：条目当前为什么不可领（null = 可领）。挂在「待人工确认提交」、工作区登记失效、在途、本轮已交
// 失败回执（本轮 = 最近一次「开始」之后）、本次上报已做过 AI 测试，都不再派发。
function f_holdReason(dataDir, itemId, latest, startedAt) {
  if (i_waitingDevelopConfirms(dataDir).some((record) => record.itemId === itemId)) return '挂着待人工确认提交';
  const record = i_readWorktree(dataDir, itemId);
  if (record && !i_worktreeView(dataDir, itemId, { reverify: false })?.valid) return '工作区登记存在但目录已失效';
  if (!latest) return null;
  if (latest.phase === 'reserved') {
    // REQ-20261204-008：在途运行拦队列的前提是它测的仍是当前这次上报——人工在测试期间重新上报
    //（上报时间变化）后，旧在途运行与当前上报不再匹配，条目回到「待测试」可再领（与看板 testState
    // 的判定口径一致，见 f_testStateOf）；旧运行要真领到还由条目认领锁把守，旧的子代理仍可用
    // atb test fail 收尾（done 回执会因上报时间变化被拦，见 f_finishDone）。
    const st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
    if (st.agentCompletedAt && st.agentCompletedAt === latest.reportedAt) return 'AI 测试在途';
    return null;
  }
  if (latest.phase === 'failed' && String(latest.createdAt) >= startedAt) return '本轮已交失败回执（重新开始一轮后可再领）';
  if (latest.phase === 'done') {
    const st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
    if (st.agentCompletedAt && st.agentCompletedAt === latest.reportedAt) {
      return latest.merge?.status === 'committed' || latest.merge?.status === 'skipped'
        ? '本次上报已做过 AI 测试'
        : '本次上报已核验、合回待处理（atb test done <RUN-ID> 重试）';
    }
  }
  return null;
}

// 私有：计数与被跳过条目（面板 / 核对展示用；队列只看条目状态）。
// total = 当前待测试条目数；remaining = 现在可领取的条目数；done / failed / released = 最新一次运行
// 已核验 / 失败 / 已释放的条目数；redCases / greenCases = 全部运行里登记新用例的红灯、绿灯总条数。
function f_testCounts(dataDir) {
  const { queue, skipped } = f_testQueue(dataDir);
  const counts = { total: queue.length + skipped.length, remaining: queue.length, done: 0, failed: 0, released: 0, redCases: 0, greenCases: 0 };
  for (const run of f_latestRunByItem(dataDir).values()) {
    if (run.phase === 'done') counts.done++;
    else if (run.phase === 'failed') counts.failed++;
    else if (run.phase === 'interrupted') counts.released++;
  }
  for (const run of f_runs(dataDir)) {
    for (const entry of run.cases || []) {
      if (entry.result === 'fail') counts.redCases++;
      else if (entry.result === 'pass') counts.greenCases++;
    }
  }
  return { counts, skipped };
}

// 私有：条目标题（状态不可读时回退运行记录里领取时的快照）。
function f_titleOf(dataDir, itemId, fallback = '') {
  try {
    return i_readStatus(i_resolveItemDir(dataDir, itemId).dir).title || fallback;
  } catch {
    return fallback;
  }
}

// 私有：合回待补做的运行（已核验通过、因定时测试运行中延后了合回）。
function f_deferredRun(dataDir) {
  return f_runs(dataDir).find((run) => run.phase === 'done' && run.merge?.status === 'deferred') || null;
}

// ---------- 终止 / 重置 ----------

// 内部：包内协作——终止本轮 AI 测试（面板「终止本轮」与 atb test abort 共用）。只写终止标记：之后
// test next 一律返回 stop aborted；在途执行不受影响，条目认领锁保留给在途运行；终止后可再开新一轮。
export function i_abortTestLoop(dataDir) {
  f_ensureTest(dataDir);
  const st = f_readLoopState(dataDir);
  st.aborted = true;
  st.abortedAt = f_nowIso();
  f_saveLoopState(dataDir, st);
  return { ok: true, aborted: true, notice: '任务已终止：停止派发后续项；在途子代理请在对应子代理会话人工停止' };
}

// 私有：开新一轮（面板「开始」/「按条目发起」经 i_startTestRound 调用）：清除终止标记并记下本轮起点，
// specifiedItemId 非空表示这是指定条目轮（该条回执后本轮自动结束）。之后才交失败回执的条目不再被本轮
// 跳过；只由人工显式开始触发，不放 test next——后台残留调度不得自行解除人工终止。
function f_resetTestLoop(dataDir, { specifiedItemId = null } = {}) {
  f_ensureTest(dataDir);
  const st = f_readLoopState(dataDir);
  const changed = st.aborted === true || Boolean(st.startedAt);
  f_saveLoopState(dataDir, { version: 1, aborted: false, startedAt: f_nowIso(), finishedAt: null, specifiedItemId: specifiedItemId || null });
  return { ok: true, changed };
}

// 私有：本轮是否仍在进行——从人工点「开始」起，到调度核对取空（finishedAt）或被人工终止为止。
function f_roundOpen(loop) {
  return Boolean(loop.startedAt) && !loop.finishedAt && !loop.aborted;
}

// 私有：调度领取发现队列已空（本轮取空即停）时记下本轮结束时间；已被人工终止的本轮不改。
function f_finishRound(dataDir, loop) {
  if (loop.aborted || loop.finishedAt) return;
  f_saveLoopState(dataDir, { ...loop, finishedAt: f_nowIso() });
}

// 私有：指定轮收尾（REQ-20260908-024 规格 1「本轮只处理该条目，处理结束后停止」）——指定条目的回执
//（done / fail / release）落地后本轮自动结束：写 finishedAt、清除指定标记，面板回到「可再点开始」；
// 非指定轮的回执不改本轮状态。
function f_finishSpecifiedRound(dataDir, run) {
  const loop = f_readLoopState(dataDir);
  if (!loop.specifiedItemId || loop.specifiedItemId !== run.itemId) return;
  f_finishRound(dataDir, loop);
  const latest = f_readLoopState(dataDir);
  if (latest.specifiedItemId) f_saveLoopState(dataDir, { ...latest, specifiedItemId: null });
}

// 私有：待测试队列按此刻是否可领拆成两组（面板的队列分区与「开始」前的准入判断共用）。
function f_testQueue(dataDir) {
  const loop = f_readLoopState(dataDir);
  const latest = f_latestRunByItem(dataDir);
  const queue = [];
  const skipped = [];
  for (const cand of f_testCandidates(dataDir)) {
    const why = f_holdReason(dataDir, cand.id, latest.get(cand.id) || null, loop.startedAt || '');
    if (why) skipped.push({ id: cand.id, reason: why });
    else queue.push({ id: cand.id, title: f_titleOf(dataDir, cand.id) });
  }
  return { queue, skipped };
}

// 内部：包内协作——待测试队列视图（实时读取）：queue 是此刻可领取的条目（最旧优先），skipped 是暂不可领取的
// 条目及原因。供面板「队列」分区展示。
export function i_testQueueView(dataDir) {
  return f_testQueue(dataDir);
}

// 私有：指定条目此刻为什么不可领（null = 此刻可领）。CLI 指定领取（atb test next <条目ID>）、指定提示词
//（atb test prompt <条目ID>）与看板「按条目发起」共用同一准入：不在可领队列时区分「挂起 / 锁被持有 / 登记
// 失效等暂不可领原因」「不在待测试队列（未上报或已流转）」「条目不存在或编号非法」三类，原因都带进报错。
// REQ-20261204-007：「AI 测试在途」不再拦指定准入——在途条目能否真正领到由条目认领锁把守（锁被其他
// 会话持有时按锁原因报错），其余暂不可领原因口径不变。
function f_specifiedHold(dataDir, itemId) {
  const cand = f_testCandidates(dataDir).find((entry) => entry.id === itemId);
  if (cand) {
    const loop = f_readLoopState(dataDir);
    const why = f_holdReason(dataDir, itemId, f_latestRunByItem(dataDir).get(itemId) || null, loop.startedAt || '');
    if (why && why !== 'AI 测试在途') return why;
    return null;
  }
  let st = null;
  try {
    st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
  } catch {
    return '条目不存在或编号非法';
  }
  if (st.status !== 'in-progress' || !st.agentCompletedAt) {
    return `不在待测试队列（当前 ${st.status}${st.agentCompletedAt ? '' : '、未上报进入待测试'}）`;
  }
  return '不在待测试队列';
}

// 内部：包内协作——指定条目准入结果（atb test prompt <条目ID> 用）：null = 此刻可领，否则返回原因文字。
export function i_specifiedTestItemHold(dataDir, itemId) {
  f_ensureTest(dataDir);
  return f_specifiedHold(dataDir, itemId);
}

// 内部：包内协作——面板「开始」开一轮的准入（/api/test/create）。队列已空时抛「当前没有待测试条目」；本轮仍在
// 进行（在途运行未收尾，或人工已开始、尚未取空也未被终止）时抛「已有进行中的任务：同一时间只有一轮执行」——
// 两种情况都不改本轮状态。通过时重置本轮（清除终止标记、记下起点）并返回可领计数。
// 带 itemId（看板「按条目发起」，REQ-20260908-024 规格 8 第 4 条）：同一时间仍只有一轮执行；该条目此刻
// 可领才开指定轮（本轮只领取并测试该条目，回执后自动结束），不可领时带编号与原因拒绝。
export function i_startTestRound(dataDir, { itemId = null } = {}) {
  f_ensureTest(dataDir);
  const loop = f_readLoopState(dataDir);
  const active = f_activeRun(dataDir);
  const deferred = f_deferredRun(dataDir);
  const { queue, skipped } = f_testQueue(dataDir);
  const f_busy = () => {
    throw new i_AtbError(active
      ? '已有进行中的任务：同一时间只有一轮执行（在途运行未收尾：等待子代理交回执；要在新会话继续本轮请点「复制调度提示词」，要重新开一轮请先「终止本轮」）'
      : '已有进行中的任务：同一时间只有一轮执行（本轮已开始、等待调度会话领取；要在新会话继续本轮请点「复制调度提示词」，要重新开一轮请先「终止本轮」）');
  };
  if (itemId) {
    if (!loop.aborted && (active || f_roundOpen(loop))) f_busy();
    const hold = f_specifiedHold(dataDir, itemId);
    if (hold) throw new i_AtbError(`条目 ${itemId} 现在不能发起 AI 测试（${hold}）`);
    f_resetTestLoop(dataDir, { specifiedItemId: itemId });
    return { counts: { candidates: queue.length }, specifiedItemId: itemId };
  }
  if (!queue.length && !active) {
    if (deferred) {
      throw new i_AtbError('当前没有待测试条目：有条目的新用例已核验通过、合回等待定时测试结束后自动补做');
    }
    if (skipped.length) {
      throw new i_AtbError(`当前没有待测试条目：暂不可领取——${skipped.slice(0, 5).map((entry) => `${entry.id}（${entry.reason}）`).join('、')}`);
    }
    throw new i_AtbError('当前没有待测试条目：条目开发上报（atb report）后进入待测试队列');
  }
  if (!loop.aborted && (active || f_roundOpen(loop))) f_busy();
  f_resetTestLoop(dataDir);
  return { counts: { candidates: queue.length } };
}

// ---------- 领取 ----------

// 私有：领取机制（自动队列与指定领取共用同一套）：确认条目仍在待测试 → 取条目认领锁（锁主 test:<会话>）→
// 确保工作区（复用 / 新建；非 Git 无工作区）→ 冻结基线 → 落运行记录。
// 返回 { ok: true, receipt }；领不了时 { ok: false, reason, silent? }——silent 标记「自然出局」（目录损坏 /
// 已流转），自动队列按跳过处理且不进 skipped 清单，指定领取则按原因抛错。
function f_claimTestItem(dataDir, { owner, itemId, specified = false }) {
  let dir;
  let st;
  try {
    dir = i_resolveItemDir(dataDir, itemId).dir;
    st = i_readStatus(dir);
  } catch {
    return { ok: false, reason: '条目目录损坏或编号非法', silent: true };
  }
  if (st.status !== 'in-progress' || !st.agentCompletedAt) {
    return { ok: false, reason: `不在待测试队列（当前 ${st.status}）`, silent: true }; // 已流转：自然出局
  }
  const projectRoot = i_projectRootOfBoard(dataDir);
  const lockFile = f_itemLockPath(dataDir, itemId);
  try {
    i_acquireLock(lockFile, f_ITEM_LOCK_STALE_MS, { owner: `test:${owner}`, at: f_nowIso() });
  } catch {
    return { ok: false, reason: '条目认领锁被其他会话持有' };
  }
  let view = null;
  try {
    i_ensureWorktreeForClaim({ dataDir, projectRoot, itemId });
    const record = i_readWorktree(dataDir, itemId);
    view = record ? i_worktreeView(dataDir, itemId, { reverify: false }) : null;
    if (view && !view.valid) throw new Error('工作区目录无效');
  } catch (error) {
    i_releaseLock(lockFile);
    return { ok: false, reason: `工作区无法就绪：${error.message}` };
  }
  const itemDir = view ? i_worktreeItemDirOf(projectRoot, view.path, dir) : dir;
  const verifyRoot = view ? view.path : projectRoot;
  const testDirs = i_declaredTestDirs(projectRoot);
  const casesText = ['test-cases.md', 'testcase.md']
    .map((name) => path.join(itemDir, name))
    .find((file) => fs.existsSync(file));
  const run = {
    version: 1,
    runId: f_newRunId(),
    itemId,
    type: st.type || (String(itemId).startsWith('BUG-') ? 'bug' : 'requirement'),
    itemTitle: st.title || '',
    owner,
    executor: 'subagent',
    phase: 'reserved',
    createdAt: f_nowIso(),
    startedAt: null,
    finishedAt: null,
    completedAt: null,
    reportedAt: st.agentCompletedAt,
    reason: null,
    summary: null,
    issues: [],
    ...(specified ? { specified: true } : {}),
    existingCaseRefs: casesText ? f_refBlocks(fs.readFileSync(casesText, 'utf8')) : [],
    claim: f_captureBaseline({ dataDir, root: verifyRoot, itemDir, testDirs }),
    worktree: view ? { path: view.path, state: 'active', branch: view.branch } : null,
    targetBranch: view ? view.targetBranch : null,
    cases: [],
    counts: { green: 0, red: 0 },
    merge: null,
    mergeBackDeferred: null,
    transition: null,
    attempts: [],
  };
  f_saveRun(dataDir, run);
  f_collectGarbage(dataDir);
  return {
    ok: true,
    receipt: {
      runId: run.runId,
      itemId,
      type: run.type,
      title: run.itemTitle,
      itemDir,
      docs: i_orderedDocs(itemDir),
      ...(view ? { worktree: { path: view.path, state: 'active' } } : {}),
      ...(view ? { targetBranch: view.targetBranch } : {}),
      reportedAt: st.agentCompletedAt,
      owner,
      qaInstructions: f_qaInstructions(verifyRoot),
    },
  };
}

// 私有：指定条目领取（atb test next <条目ID>，REQ-20260908-024 规格 1「支持指定一条符合领取条件的待测试
// 条目」）：本轮只处理该条目、处理结束后停止（f_finishSpecifiedRound）。指定条目领不了时抛错（编号 + 具体
// 原因，命令以非 0 退出），不创建运行记录、不自动改领其他条目；未指定时的队列规则不受影响。
// REQ-20261204-007：在途未满员时指定领取放行（不再因「已有在途运行」被拒）；满员时写明在途数与上限。
function f_nextSpecifiedTestItem(dataDir, { owner, itemId, loop }) {
  if (loop.aborted) {
    throw new i_AtbError(`指定领取被拒：本轮已被人工终止，不能领取 ${itemId}（终止后不再派发后续项；可点「开始」开新一轮后再指定）`);
  }
  const actives = f_activeRuns(dataDir);
  if (actives.length >= f_TEST_PARALLEL_LIMIT) {
    throw new i_AtbError(`指定领取被拒：在途 AI 测试运行已满 ${f_TEST_PARALLEL_LIMIT} 个（当前 ${actives.length} 个在途），等任一在途运行交回执（atb test done / fail / release）释放名额后再领取 ${itemId}`);
  }
  const hold = f_specifiedHold(dataDir, itemId);
  if (hold) {
    throw new i_AtbError(`指定领取失败：${itemId} 当前不可领取（${hold}）；不自动改领其他条目`);
  }
  const claimed = f_claimTestItem(dataDir, { owner, itemId, specified: true });
  if (!claimed.ok) {
    throw new i_AtbError(`指定领取失败：${itemId}（${claimed.reason || '条目目录损坏'}）；不自动改领其他条目`);
  }
  // 记下指定轮标记：该条回执（done / fail / release）后本轮自动结束，面板回「可再点开始」
  const st = f_readLoopState(dataDir);
  if (st.specifiedItemId !== itemId) f_saveLoopState(dataDir, { ...st, specifiedItemId: itemId });
  return claimed.receipt;
}

// 内部：包内协作——AI 测试领取（atb test next）：候选实时读取待测试队列（最旧优先），一次领一条。
// 在途未达上限时继续派发（REQ-20261204-007：并行上限 10，取代单飞）；满员返回 stop busy（提示写明
// 在途数与上限并给出等待指引）。返回领取回执 { runId, itemId, type, title, itemDir, docs, worktree?,
// targetBranch?, reportedAt, owner, qaInstructions }；无可领时返回
// { stop: 'busy'|'aborted'|'finished', counts, notice, current?, skipped? }。
// 带 itemId（REQ-20260908-024 规格 1）：只领取该指定条目，领不了按明确报错抛出（不自动改领）。
export function i_nextTestItemLoop(dataDir, { owner = null, itemId = null } = {}) {
  owner = owner || i_actor();
  f_ensureTest(dataDir);
  const nextLockPath = path.join(dataDir, 'runtime', '.locks', 'test-next.lock');
  i_acquireLock(nextLockPath, f_NEXT_LOCK_STALE_MS, { kind: 'test-loop-next', owner, at: f_nowIso() });
  try {
    const loop = f_readLoopState(dataDir);
    if (itemId) return f_nextSpecifiedTestItem(dataDir, { owner, itemId, loop });
    if (loop.aborted) return { stop: 'aborted', counts: f_testCounts(dataDir).counts, notice: '任务已终止：不再派发后续项' };
    const actives = f_activeRuns(dataDir);
    if (actives.length >= f_TEST_PARALLEL_LIMIT) {
      return {
        stop: 'busy',
        counts: f_testCounts(dataDir).counts,
        current: actives.map(f_runSummary),
        notice: `在途 AI 测试运行已满 ${f_TEST_PARALLEL_LIMIT} 个（当前 ${actives.length} 个在途）：等任一在途子代理交回执（atb test done / fail / release）释放名额后再领取`,
      };
    }
    const latest = f_latestRunByItem(dataDir);
    const candidates = f_testCandidates(dataDir);
    const skipped = [];
    for (const cand of candidates) {
      const why = f_holdReason(dataDir, cand.id, latest.get(cand.id) || null, loop.startedAt || '');
      if (why) {
        skipped.push({ id: cand.id, reason: why });
        continue;
      }
      const claimed = f_claimTestItem(dataDir, { owner, itemId: cand.id });
      if (!claimed.ok) {
        if (!claimed.silent) skipped.push({ id: cand.id, reason: claimed.reason });
        continue;
      }
      return claimed.receipt;
    }
    const { counts } = f_testCounts(dataDir);
    f_finishRound(dataDir, loop); // 队列取空即停：本轮到此结束（面板据此回到「可再点开始」的状态）
    if (!candidates.length) return { stop: 'finished', counts, notice: '当前没有待测试条目' };
    return {
      stop: 'finished',
      counts,
      skipped,
      notice: `当前没有可领取的待测试条目：${skipped.map((entry) => `${entry.id}（${entry.reason}）`).join('、')}`,
    };
  } finally {
    i_releaseLock(nextLockPath);
  }
}

// ---------- 核对与提示词 ----------

// 内部：包内协作——AI 测试 loop 最小核对（主调度入口）：nextAction + 在途运行清单 + 计数，≤2KiB。
// nextAction（REQ-20261204-007）：dispatch = 在途未满员且队列可领，执行 atb test next 继续派发；
// continue = 满员（等任一在途回执释放名额）、有在途但队列无可领（等回执）、或合回待补做；
// stop = 本轮已终止或没有可领条目。
// current 为全部在途运行的摘要清单（每条含运行编号、条目编号、会话标识；没有在途时为 null）。
export function i_checkTestLoop(dataDir) {
  f_ensureTest(dataDir);
  const loop = f_readLoopState(dataDir);
  const actives = f_activeRuns(dataDir);
  const deferred = f_deferredRun(dataDir);
  const { counts, skipped } = f_testCounts(dataDir);
  let nextAction = 'stop';
  let notice;
  if (loop.aborted) {
    notice = '任务已人工终止：不再派发后续项；在途子代理请在对应子代理会话人工停止';
  } else if (actives.length >= f_TEST_PARALLEL_LIMIT) {
    nextAction = 'continue';
    notice = `在途运行已满 ${f_TEST_PARALLEL_LIMIT} 个：等待任一在途子代理交回执（atb test done / fail / release）释放名额后再核对`;
  } else if (deferred) {
    nextAction = 'continue';
    notice = `${deferred.itemId} 新用例已核验通过，合回等待定时测试结束后自动补做`;
  } else if (counts.remaining > 0) {
    nextAction = 'dispatch';
    notice = actives.length
      ? `在途 ${actives.length} 个、未达上限 ${f_TEST_PARALLEL_LIMIT}：继续派发——执行 atb test next 领取下一条`
      : `有 ${counts.remaining} 个可领取的待测试条目：执行 atb test next 领取`;
  } else if (actives.length) {
    nextAction = 'continue';
    notice = `在途运行未收尾（共 ${actives.length} 个）：等待子代理交回执（atb test done / fail / release）后再核对`;
  } else {
    notice = counts.total
      ? `当前没有可领取的待测试条目：${skipped.slice(0, 5).map((entry) => `${entry.id}（${entry.reason}）`).join('、')}`
      : '当前没有待测试条目';
  }
  // 运行状态：running = 有在途运行，或本轮已开始、等待调度领取；merging = 新用例已核验、合回待补做；
  // finished = 本轮已取空结束（或以前做过 AI 测试、当前没有开着的轮次）；aborted = 本轮被人工终止；
  // idle = 从未开始过（没有任何运行记录）
  const hasHistory = f_runs(dataDir).length > 0;
  const status = loop.aborted ? 'aborted'
    : (actives.length ? 'running' : (deferred ? 'merging' : (f_roundOpen(loop) ? 'running' : (loop.startedAt || hasHistory ? 'finished' : 'idle'))));
  const payload = {
    version: 1,
    status,
    startedAt: loop.startedAt || null,
    finishedAt: loop.finishedAt || null,
    current: actives.length ? actives.map(f_runSummary) : null,
    counts,
    nextAction,
    notice,
  };
  const bytes = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  if (bytes > f_CHECK_MAX_BYTES) throw new i_AtbError(`核对响应超过 ${f_CHECK_MAX_BYTES} 字节（${bytes}）：请检查 notice 长度`);
  return payload;
}

// 内部：包内协作——AI 测试 loop 调度提示词（复制到 Agent 会话开一轮；领取即开一轮，不含批次号）。
// itemId 非空时生成该指定条目的提示词（REQ-20260908-024 规格 8 第 4 条）；未指定时若本轮是按条目发起的
// 指定轮，沿本轮指定条目生成（面板提示词分区与「复制调度提示词」带编号），否则输出通用提示词。
export function i_testLoopPrompt(dataDir, { projectRoot = null, itemId = null } = {}) {
  const root = projectRoot || i_projectRootOfBoard(dataDir);
  const specified = itemId || f_readLoopState(dataDir).specifiedItemId || null;
  return f_buildPrompt(root, specified);
}

// 内部：包内协作——全部在途运行的展示视图（看板 /api/test/current 用）：每条带运行编号、条目编号、
// 标题（状态不可读时回退运行记录快照）、会话标识、阶段与开始时间，最旧优先。与 i_checkTestLoop 的
// 摘要清单不同：这里面向面板展示，字段可以全，不受核对 2 KiB 上限约束。
export function i_activeTestRunViews(dataDir) {
  f_ensureTest(dataDir);
  return f_activeRuns(dataDir).map((run) => ({
    runId: run.runId,
    itemId: run.itemId,
    title: f_titleOf(dataDir, run.itemId, run.itemTitle),
    owner: run.owner,
    phase: run.phase,
    at: run.createdAt,
  }));
}

// ---------- 回执 ----------

// 私有：--issue 清单归一（去空白、去空、限长、限条数）。
function f_normalizeIssues(issues) {
  const list = (Array.isArray(issues) ? issues : []).map((text) => String(text ?? '').trim()).filter(Boolean);
  if (list.some((text) => [...text].length > f_ISSUE_MAX_CHARS)) {
    throw new i_AtbError(`--issue 单条超过 ${f_ISSUE_MAX_CHARS} 字：请精简为短摘要，完整依据写进条目目录的文档后引用`);
  }
  return list.slice(0, 20);
}

// 私有：核验被拒的统一出口——原因随运行记录留痕（attempts），命令以错误退出，运行不记完成、不合回。
function f_reject(dataDir, run, error) {
  run.attempts = [...(run.attempts || []), { at: f_nowIso(), kind: 'rejected', lines: String(error.message || error).split('\n').slice(0, 60) }];
  f_saveRun(dataDir, run);
  throw new i_AtbError(
    `${String(error.message || error)}\n已拦下 AI 测试回执（运行不记完成、不合回）：请修正后用原来的运行重新执行 atb test done；`
    + '无法完成时改用 atb test fail 登记原因'
  );
}

// 私有：释放条目认领锁（幂等）。
function f_releaseItemLock(dataDir, itemId) {
  i_releaseLock(f_itemLockPath(dataDir, itemId));
}

// 私有：停放工作区（失败 / 释放回执）：现场提交到书签分支保留；停放失败不阻断回执，如实记录。
function f_parkRunWorktree(dataDir, projectRoot, run, reason) {
  if (!run.worktree?.path) return;
  try {
    const parked = i_parkWorktree({ dataDir, projectRoot, itemId: run.itemId, reason });
    run.worktree.state = parked.ok ? 'parked' : (run.worktree.state || 'active');
    if (!parked.ok) run.worktree.parkError = parked.error || '未知原因';
  } catch (error) {
    run.worktree.parkError = error.message;
  }
}

// 私有：合回后的状态流转——新用例里有红灯：条目经系统专用通路退回已计划（由 AI 开发 loop 领走修实现）；
// 全绿：停在待测试等人工确认完成。流转失败不回滚已合回的事实，原因随运行记录落盘并在回执里带出。
function f_applyTransition(dataDir, run) {
  const at = f_nowIso();
  if (!run.counts.red) {
    run.transition = { status: 'stayed-in-test', at };
    return;
  }
  try {
    i_returnReportedItemToPlanned(dataDir, run.itemId, {
      by: 'system',
      note: `AI 测试发现 ${run.counts.red} 条红灯用例（run ${run.runId}），系统退回已计划`,
    });
    run.transition = { status: 'returned-to-planned', at };
  } catch (error) {
    run.transition = { status: 'failed', error: String(error.message || error), at };
  }
}

// 私有：只增用例收口的合回（只增用例口径的合回；非 Git 项目没有合回步骤）。
// 合回前再对照一次只增约束（领取到合回之间工作区可能被改动）；合回成功才标记完成、释放锁并做流转；
// 合回失败如实落记录、现场保留可重试、释放锁。
// BUG-20261210-001：改 async 并走 i_mergeBackAsync——本函数也在看板服务的空闲补做
//（i_retryDeferredTestMerge）里执行，合回前验证（lint 与登记用例）须 spawn 后台执行，不阻塞看板；
// atb CLI 路径（atb test done）照常 await，行为不变。
async function f_mergeTestRun(dataDir, run, projectRoot, { itemRel }) {
  const at = f_nowIso();
  const attempts = (run.merge?.attempts || 0) + 1;
  if (!run.worktree) {
    run.merge = { status: 'skipped', commits: [], reason: '非 Git 项目没有合回步骤', at, attempts };
    run.mergeBackDeferred = null;
    run.completedAt = at;
    f_releaseItemLock(dataDir, run.itemId);
    f_applyTransition(dataDir, run);
    return;
  }
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const verifyRoot = run.worktree.path;
  const f_unmerged = (reason) => {
    run.merge = { status: 'failed', commits: [], reason, at, attempts };
    run.mergeBackDeferred = null;
    f_releaseItemLock(dataDir, run.itemId);
  };
  try {
    const guard = f_checkAddOnly(dataDir, run, { root: verifyRoot, itemDir: i_worktreeItemDirOf(projectRoot, verifyRoot, dir), itemRel, resolveRefs: true });
    if (!guard.ok) {
      f_unmerged(`合回前对照未通过（只增用例约束被破坏）：${guard.lines.slice(0, 3).join('；')}`);
      return;
    }
  } catch (error) {
    f_unmerged(`合回前对照未通过：${String(error.message || error)}`);
    return;
  }
  const merged = await i_mergeBackAsync({
    dataDir,
    projectRoot,
    itemId: run.itemId,
    run,
    testOnly: true,
    allowRedCaseNames: run.cases.filter((entry) => entry.result === 'fail').map((entry) => entry.name),
  });
  run.merge = {
    status: merged.status,
    commits: (merged.commits || []).map((commit) => ({ hash: commit.hash, subject: commit.subject })),
    reason: merged.reason || null,
    errorFull: merged.errorFull || null,
    conflictFiles: merged.conflictFiles?.length ? merged.conflictFiles : undefined,
    at,
    attempts,
  };
  run.mergeBackDeferred = null;
  run.worktree.state = merged.worktreeState;
  if (merged.status === 'committed') {
    run.completedAt = at;
    f_applyTransition(dataDir, run);
  }
  f_releaseItemLock(dataDir, run.itemId);
}

// 私有：done 回执的 JSON（≤2KiB）：逐条绿红（超过 12 条只带前 12 条并注明省略条数，完整清单在运行
// 记录与面板「记录」里）、合回结果、流转结果。
function f_doneReceipt(run) {
  const receipt = {
    version: 1,
    runId: run.runId,
    itemId: run.itemId,
    title: run.itemTitle,
    result: 'done',
    summary: run.summary,
    cases: run.cases.slice(0, 12).map(({ name, result }) => ({ name, result })),
    ...(run.cases.length > 12 ? { casesOmitted: run.cases.length - 12 } : {}),
    counts: { executed: run.cases.length, red: run.counts.red, green: run.counts.green },
    ...(run.issues.length ? { issues: run.issues.slice(0, 2).map((text) => [...text].slice(0, 200).join('')) } : {}),
    verification: run.verification,
    merge: {
      status: run.merge.status,
      commits: (run.merge.commits || []).map((commit) => String(commit.hash).slice(0, 7)),
      ...(run.merge.reason ? { reason: run.merge.reason } : {}),
    },
    transition: { status: run.transition?.status || 'pending', ...(run.transition?.error ? { error: run.transition.error } : {}) },
    ...(run.worktree ? { worktree: { path: run.worktree.path, state: run.worktree.state } } : {}),
    notes: run.notes,
  };
  const bytes = Buffer.byteLength(JSON.stringify(receipt), 'utf8');
  if (bytes > f_RECEIPT_MAX_BYTES) {
    receipt.cases = receipt.cases.slice(0, 4);
    receipt.casesOmitted = run.cases.length - receipt.cases.length;
    receipt.issues = receipt.issues?.slice(0, 1);
    receipt.notes = undefined;
  }
  const shrunk = Buffer.byteLength(JSON.stringify(receipt), 'utf8');
  if (shrunk > f_RECEIPT_MAX_BYTES) throw new i_AtbError(`回执超过 ${f_RECEIPT_MAX_BYTES} 字节（${shrunk}）：请缩短 summary / --issue`);
  return receipt;
}

// 私有：done 回执——条目现状核对、只增用例核验、新用例 lint 与真实执行、合回与流转。
async function f_finishDone(dataDir, run, { summary, issues, cronRun, projectRoot }) {
  const retry = run.phase === 'done'; // 合回待处理（延后 / 失败）后的重试：再走一遍核验并补做合回
  if (retry && ['committed', 'skipped'].includes(run.merge?.status)) throw new i_AtbError(`运行 ${run.runId} 已完成（新用例已合回），无需重复回执`);
  if (run.phase !== 'reserved' && !retry) throw new i_AtbError(`运行 ${run.runId} 已收尾（${run.phase}），同一运行不得重复回执`);
  summary = String(summary || '').trim() || (retry ? run.summary : '') || '';
  if (!summary) throw new i_AtbError('done 回执必须携带 summary（补了哪些用例、发现了什么，≤200 字）');
  if ([...summary].length > f_REASON_MAX_CHARS) throw new i_AtbError(`summary 超过 ${f_REASON_MAX_CHARS} 字，请精简（完整内容写进条目文档）`);
  const { dir } = i_resolveItemDir(dataDir, run.itemId);
  const itemRel = path.relative(projectRoot, dir).split(path.sep).join('/');
  const st = i_readStatus(dir);
  if (st.status !== 'in-progress' || !st.agentCompletedAt) {
    throw new i_AtbError(`条目已离开待测试（当前 ${st.status}）：补的用例请人工核对，改用 atb test fail 登记原因`);
  }
  if (st.agentCompletedAt !== run.reportedAt) {
    throw new i_AtbError('条目在 AI 测试期间被重新上报（上报时间已变化）：本轮领取时的基线已过期，请改用 atb test fail 登记原因后重新领取');
  }
  let itemDir = dir;
  let verifyRoot = projectRoot;
  if (run.worktree) {
    const view = i_worktreeView(dataDir, run.itemId, { reverify: false });
    if (!view?.valid || view.path !== run.worktree.path) throw new i_AtbError('请恢复原条目工作区，再重试 AI 测试回执');
    verifyRoot = view.path;
    itemDir = i_worktreeItemDirOf(projectRoot, view.path, dir);
  }
  const lockFile = f_itemLockPath(dataDir, run.itemId);
  if (!fs.existsSync(lockFile)) {
    // 重试合回（延后 / 失败后的 done）时锁可能已释放：重新取锁，避免合回期间别的会话进入同一现场
    try {
      i_acquireLock(lockFile, f_ITEM_LOCK_STALE_MS, { owner: `test:${run.owner}`, at: f_nowIso() });
    } catch (error) {
      throw new i_AtbError(`条目正被其他会话持有（${error.message}）：请等对方结束后再重试 AI 测试回执`);
    }
  }
  const litenviOn = i_litenviEnabledFromManifest(verifyRoot);
  let cases = [];
  const notes = [];
  try {
    const guard = f_checkAddOnly(dataDir, run, { root: verifyRoot, itemDir, itemRel, resolveRefs: litenviOn });
    if (!guard.ok) {
      throw new Error([
        `只增用例检查未通过：发现 ${guard.lines.length} 处超出「只能新增用例」的改动，已拦下回执。`,
        ...guard.lines.map((line) => `- ${line}`),
        '已有用例指领取那一刻测试文件与用例文档里已有的每个用例（标题加正文）与登记，以领取时留存的版本为准；新增用例和测试装配不受限。',
        '处理：把上述内容恢复到领取时的版本（新增用例追加在后面），再用原来的运行重新交回执；确需变动已有用例时交人工 / 分析轮处理。',
      ].join('\n'));
    }
    notes.push(...(guard.notes || []));
    if (litenviOn) {
      const executed = await i_verifyQaTests({ root: verifyRoot, refs: guard.refs });
      cases = executed.cases;
    } else {
      notes.push('项目未引入 litenvi-node：新登记用例的引用解析、lint 与真实执行核验未启用，结果未经系统核验');
    }
  } catch (error) {
    f_reject(dataDir, run, error);
  }
  // 私有流程：异步核验期间运行若已被释放 / 条目被人工移走，不得用旧快照覆盖新状态
  if (f_getRun(dataDir, run.runId).phase !== run.phase) throw new i_AtbError(`运行 ${run.runId} 状态已被其他回执改写，本次回执作废`);
  const nowStatus = i_readStatus(dir);
  if (nowStatus.status !== 'in-progress' || nowStatus.agentCompletedAt !== run.reportedAt) throw new i_AtbError('条目在核验期间离开了待测试，本次回执作废：请改用 atb test fail 登记原因');
  const at = f_nowIso();
  run.cases = cases;
  run.counts = { green: cases.filter((entry) => entry.result === 'pass').length, red: cases.filter((entry) => entry.result === 'fail').length };
  run.summary = summary;
  run.issues = issues;
  run.notes = notes;
  run.verification = litenviOn ? 'verified' : 'skipped';
  run.phase = 'done';
  run.finishedAt = run.finishedAt || at;
  if (cronRun && run.worktree) {
    // 定时测试运行中不合回：核验结论先落账，合回延后并留标记，空闲检查自动补做；认领锁保留给待合回的现场
    const deferReason = `定时测试运行中，合回延后（${cronRun.taskName ? `任务「${cronRun.taskName}」` : '定时测试'}结束后自动补做）`;
    run.merge = { status: 'deferred', commits: [], reason: deferReason, at, attempts: (run.merge?.attempts || 0) + 1 };
    run.mergeBackDeferred = { at, cronRunId: cronRun.runId || null, reason: deferReason };
    run.transition = null;
    f_saveRun(dataDir, run);
    return { ok: true, receipt: f_doneReceipt(run) };
  }
  await f_mergeTestRun(dataDir, run, projectRoot, { itemRel });
  f_saveRun(dataDir, run);
  f_collectGarbage(dataDir);
  return { ok: true, receipt: f_doneReceipt(run) };
}

// 内部：包内协作——AI 测试回执收尾（atb test done / fail）。异步：done 会真实 lint 与执行新用例。
// cronRun：调用方传入的「定时测试运行中」事实（i_cronRunBlock 查询结果）——运行中时 done 照常核验，
// 合回延后并留标记（mergeBackDeferred），由空闲检查 i_retryDeferredTestMerge 自动补做。
// done 被核验拦下时抛错：运行保持未收尾，修正后用同一 runId 重试；合回失败不抛错——如实随回执返回
// （merge.status = failed），现场保留，排除故障后再执行一次 atb test done 即只补合回。
export async function i_finishTestRun(dataDir, runId, { result, summary = '', reason = '', issues = [], cronRun = null } = {}) {
  const run = f_getRun(dataDir, runId);
  const projectRoot = i_projectRootOfBoard(dataDir);
  if (result === 'done') {
    const out = await f_finishDone(dataDir, run, { summary, issues: f_normalizeIssues(issues), cronRun, projectRoot });
    f_finishSpecifiedRound(dataDir, run); // 指定轮：该条收尾后本轮自动结束（规格 1「处理结束后停止」）
    return out;
  }
  if (result !== 'failed') throw new i_AtbError(`result 必须是 done | failed，得到：${result}`);
  reason = String(reason || '').trim();
  if (!reason) throw new i_AtbError('failed 回执必须携带简短 reason（≤200 字）');
  if ([...reason].length > f_REASON_MAX_CHARS) throw new i_AtbError(`reason 超过 ${f_REASON_MAX_CHARS} 字：完整错误请写入运行目录文件，回执只留短摘要`);
  if (f_FINAL_PHASES.has(run.phase)) throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），同一运行不得重复回执`);
  run.phase = 'failed';
  run.reason = reason;
  run.finishedAt = f_nowIso();
  f_parkRunWorktree(dataDir, projectRoot, run, `AI 测试未完成：${reason}`);
  f_releaseItemLock(dataDir, run.itemId);
  f_saveRun(dataDir, run);
  f_collectGarbage(dataDir);
  f_finishSpecifiedRound(dataDir, run);
  const receipt = { version: 1, runId, itemId: run.itemId, title: run.itemTitle, result: 'failed', reason, ...(run.worktree ? { worktree: { path: run.worktree.path, state: run.worktree.state } } : {}) };
  return { ok: true, receipt };
}

// 内部：包内协作——释放未回执的领取（子代理没开始就换单等）：运行记为已释放、工作区停放、认领锁释放；
// 条目仍是待测试，可被下一次领取领到。
export function i_releaseTestRun(dataDir, runId, { reason = '' } = {}) {
  const run = f_getRun(dataDir, runId);
  if (f_FINAL_PHASES.has(run.phase)) throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），无需释放`);
  const projectRoot = i_projectRootOfBoard(dataDir);
  run.phase = 'interrupted';
  run.reason = String(reason || '预留释放').slice(0, f_REASON_MAX_CHARS);
  run.finishedAt = f_nowIso();
  f_parkRunWorktree(dataDir, projectRoot, run, 'AI 测试运行已释放，保留现场');
  f_releaseItemLock(dataDir, run.itemId);
  f_saveRun(dataDir, run);
  f_collectGarbage(dataDir);
  f_finishSpecifiedRound(dataDir, run);
  return { ok: true, runId, itemId: run.itemId, result: 'interrupted', reason: run.reason, ...(run.worktree ? { worktree: { path: run.worktree.path, state: run.worktree.state } } : {}) };
}

// 内部：包内协作——补做延后的合回（cron 空闲检查调用；永不抛错）。无延后标记不处理；条目已离开
// 本次上报的待测试、或工作区登记已不存在 → 标记清除并记为合回失败（原因如实落记录），释放认领锁。
// BUG-20261210-001：改 async——调用点在看板服务的事件循环上，合回验证须走异步通道（f_mergeTestRun）。
export async function i_retryDeferredTestMerge({ dataDir, projectRoot, runId }) {
  const run = f_readJson(path.join(f_runsDir(dataDir), String(runId), 'run.json'));
  if (!run || run.phase !== 'done' || run.merge?.status !== 'deferred') return { retried: false };
  const at = f_nowIso();
  try {
    const st = i_readStatus(i_resolveItemDir(dataDir, run.itemId).dir);
    const stillReported = st.status === 'in-progress' && st.agentCompletedAt === run.reportedAt;
    if (!stillReported || (run.worktree && !i_readWorktree(dataDir, run.itemId))) {
      run.merge = { ...run.merge, status: 'failed', reason: stillReported ? '工作区登记已不存在，无法补做合回' : `条目已离开待测试（当前 ${st.status}），未合回`, at };
      run.mergeBackDeferred = null;
      f_releaseItemLock(dataDir, run.itemId);
      f_saveRun(dataDir, run);
      return { retried: true, merged: run.merge, suspended: false };
    }
    const { dir } = i_resolveItemDir(dataDir, run.itemId);
    await f_mergeTestRun(dataDir, run, projectRoot, { itemRel: path.relative(projectRoot, dir).split(path.sep).join('/') });
    f_saveRun(dataDir, run);
    f_collectGarbage(dataDir);
    return { retried: true, merged: run.merge, suspended: false };
  } catch (error) {
    console.warn(`AI 测试延后合回补做失败（${runId}，下个空闲检查点重试）：`, error && error.message ? error.message : error);
    return { retried: false, error: error && error.message ? error.message : String(error) };
  }
}

// ---------- 记录 ----------

// 内部：包内协作——AI 测试运行记录分页（面板「记录」读取；全量运行倒序）。每条带逐条绿红、合回与
// 流转结果：面板据此看出每条新增用例是绿是红、条目是否已退回已计划。
export function i_listTestLoopRuns(dataDir, { offset = 0, limit = 20 } = {}) {
  const runs = f_runs(dataDir);
  const attemptByRun = new Map();
  const seenPerItem = new Map();
  for (const run of [...runs].reverse()) {
    seenPerItem.set(run.itemId, (seenPerItem.get(run.itemId) || 0) + 1);
    attemptByRun.set(run.runId, seenPerItem.get(run.itemId));
  }
  const records = runs.slice(offset, offset + limit).map((run) => ({
    runId: run.runId,
    itemId: run.itemId,
    title: f_titleOf(dataDir, run.itemId, run.itemTitle) || '',
    owner: run.owner,
    result: f_FINAL_PHASES.has(run.phase) ? run.phase : 'in-flight',
    reason: run.reason || null,
    summary: run.summary || null,
    issues: run.issues || [],
    cases: (run.cases || []).map(({ name, result, detail }) => ({ name, result, detail })),
    counts: run.counts || { green: 0, red: 0 },
    merge: run.merge
      ? { status: run.merge.status, commits: (run.merge.commits || []).map((commit) => String(commit.hash).slice(0, 7)), reason: run.merge.reason || null }
      : null,
    transition: run.transition || null,
    verification: run.verification || null,
    ...(run.worktree ? { worktree: {
      path: run.worktree.path,
      // 工作区随合回删除后登记已不存在：记录里显示「已合回并删除」
      state: !i_readWorktree(dataDir, run.itemId) && ['committed', 'merged'].includes(run.merge?.status) ? 'merged' : (run.worktree.state || 'active'),
    } } : {}),
    at: run.finishedAt || run.createdAt,
    attempt: attemptByRun.get(run.runId) || 1,
  }));
  return { total: runs.length, records };
}

// ---------- 看板展示状态（REQ-20261204-008） ----------

// 私有：单条目的 AI 测试展示状态（null = 无标记）：最新运行在途（reserved）、或已核验
// 但合回未完成（done 且 merge.status 不是 committed / skipped）→ 'testing'；最新运行已完成合回
//（done 且 merge.status 为 committed / skipped）→ 'tested'。两种状态都要求运行领取时的上报时间
//（reportedAt）与条目当前上报时间（agentCompletedAt）一致——人工重新上报后旧运行不再构成标记。
// 条目不在待测试家族（状态非开发中或无上报标记）、无运行记录、最新运行失败（failed）或已释放
//（interrupted）时返回 null：条目按「待测试」呈现、队列可再领取。判定口径与 f_holdReason 读同一份
// 运行账本事实（在途 / 已做过 AI 测试 / 合回待处理的跳过原因），二者不分叉。
function f_testStateOf(st, latestRun) {
  if (!st || st.status !== 'in-progress' || !st.agentCompletedAt) return null;
  if (!latestRun || latestRun.reportedAt !== st.agentCompletedAt) return null;
  if (latestRun.phase === 'reserved') return 'testing';
  if (latestRun.phase === 'done') {
    return latestRun.merge?.status === 'committed' || latestRun.merge?.status === 'skipped' ? 'tested' : 'testing';
  }
  return null;
}

// 内部：包内协作——按 AI 测试运行账本给一批条目装配 testState（/api/board 列表与 /api/item 详情
// 及其下属 bugs 共用同一出口）：每个条目按自己的最新一条运行记录独立判断（f_testStateOf），无标记
// 的条目不带 testState 字段。运行目录缺失或 run.json 损坏按「无运行记录」降级（f_latestRunByItem
// 既有读取口径），不阻断看板加载。
export function i_attachTestStates(dataDir, items) {
  const latest = f_latestRunByItem(dataDir);
  for (const it of Array.isArray(items) ? items : []) {
    const ts = f_testStateOf(it, latest.get(it.id) || null);
    if (ts) it.testState = ts;
  }
  return items;
}
