// BUG-20261124-001 开发开始测试基线：认领（开发周期起点）时把测试目录内现存文件的工作区内容
// 留存为可重读的内容对象，供「代码检视」区分 AI 分析阶段已有用例与 AI 开发后的净变化。
// 背景：检视报告原先按「关联首提交的父提交」取基线，分析阶段生成、开发阶段才首次入库的
// 测试文件被整体算成开发新增（REQ-20261031-001 口径缺陷）。工作区快照
//（git-flow i_workingTreeSnapshot）只留脏路径与哈希、不留原文，不能当源码用，故本模块另存内容。
// 存储（agent-team-board/runtime/dispatch/baseline/，应用数据本地留存、不进 git）：
//   items/<条目编号>.json      条目当前开发周期的基线清单：周期序号、留存状态、路径 → 内容对象哈希
//   objects/<前两位>/<sha1>    内容对象（按内容寻址，跨条目、跨周期去重；不再被引用时回收）
// 留存根（REQ-20261125-001）：独立工作区的条目，开发改动与确认用例都在工作区里，认领时从
// 工作区留存（调用方传入 worktreePath，失效回落项目根）；无工作区沿用项目根，两处口径一致。
// 周期口径：以状态历史里「进入开发中」的真实流转次数为周期序号；同一周期重复留存保持最早
// 一份（续认不覆写）。重排 / 重分析的周期口径（REQ-20261125-001）：
//   · 干净周期（首次进入开发中，或上一轮已完成被驳回重开）：按当前工作区重新留存；
//   · 退回已计划后重新认领（撤单重排 / 待人工决策复工）：沿用第一次认领留存的文件版本
//     （只更新能确认由目标分支同步带入的版本，保留被退回轮次中本单改动的对照）；
//   · 期间有新一轮分析完成（完善状态 refined 且 runId 变化）时：分析修订后的工作区版本
//     重新留存，作为下一轮开发的对照基准（SPEC-02）。
// 两个读取口径共存：i_loadTestBaseline（检视报告用）对重排周期仍按「基线缺失」返回——检视
// 无法区分被退回轮次的改动归属，不猜测；i_loadConfirmedCaseBaseline（上报拦截用）按清单里
// 留存的文件版本逐用例对照，重排周期沿用上一轮经同步校正的版本。读取时清单缺失、周期不符、记录
// 损坏或原文不可读按各自口径返回，不把留存失败（内容对象丢失、权限、超过上限等）当作开发前不存在。
// 清单里的「留存时不存在」条目（BUG-20261129-001）：认领时文件不在磁盘上（暂存删除、合并冲突里
// 本方已删等），读不到的原因是 ENOENT，没有留存内容。它与留存失败是两回事——读取时按「认领时
// 无此文件」处理、不记问题；重排周期同步目标分支时，目标分支上已删除、同步后的工作区里也不复
// 存在的文件条目从清单移出（删除来自目标分支，留着旧条目会把其中用例误判为本单删除）。
import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_readRefineStates } from './refine-states.mjs';
import { i_readStatus, i_resolveItemDir, i_writeJsonAtomic } from './core-base.mjs';
import { i_resolveTestDirs } from './commit-store.mjs';

// 旧口径缺省目录（BUG-20261217-019）：仅剩 i_isTestFilePath 未传解析目录时的兼容形态使用
//（上报拦截的用例登记检查沿用既有 scripts/tests 范围）；基线留存范围改由 i_resolveTestDirs
// 统一解析（项目配置声明 ∪ 任务设置，都解析不到回落 scripts/tests，缺省值集中在 commit-store）。
const f_TEST_DIR = 'scripts/tests';
// 单文件留存上限：测试源码远小于此值；超限文件不留原文，检视涉及时按基线缺失处理
const f_OBJECT_MAX_BYTES = 8 * 1024 * 1024;
const f_SHA1_RE = /^[0-9a-f]{40}$/;
const f_GIT_TIMEOUT_MS = 60_000;
const f_RECORD_VERSION = 1;

// 基线缺失的三类原因：短因供摘要行显示，详述供详情弹层与报告正文说明
const f_REASON_NOT_CAPTURED = '缺少开发开始基线';
const f_DETAIL_NOT_CAPTURED = '该条目本轮 AI 开发开始时没有留存测试文件内容（历史条目，或认领时留存失败）。';
const f_REASON_REQUEUED = '开发中途退回已计划后重新认领';
const f_DETAIL_REQUEUED = '撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。';
const f_REASON_DAMAGED = '基线记录损坏或原文缺失';

// 内部：测试文件判定——落在给定测试目录（i_resolveTestDirs 的解析结果）之下的文件（与开发
// 代码变更报告的测试分类同一边界，BUG-20261217-019）。未传目录清单时沿旧口径只认 scripts/tests/
// 前缀（既有调用方 case-registration 的用例登记检查范围保持不变）。
export function i_isTestFilePath(p, testDirs = null) {
  if (!Array.isArray(testDirs)) {
    return typeof p === 'string' && p.length > f_TEST_DIR.length && p.startsWith(`${f_TEST_DIR}/`);
  }
  const rel = String(p || '');
  return testDirs.some((d) => {
    const dir = String(d || '').trim().replace(/\\/g, '/').replace(/\/+$/, '');
    return Boolean(dir) && (rel === dir || rel.startsWith(`${dir}/`));
  });
}

function f_git(root, args) {
  // 只读命令不抢 index.lock；quotePath=false 让非 ASCII 路径按原样输出，便于按行解析
  return liteChildProcess.spawnSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', ...args], {
    cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: f_GIT_TIMEOUT_MS,
  });
}

function f_baselineRoot(dataDir) {
  return path.join(dataDir, 'runtime', 'dispatch', 'baseline');
}

function f_itemFile(dataDir, itemId) {
  return path.join(f_baselineRoot(dataDir), 'items', `${itemId}.json`);
}

function f_objectFile(dataDir, hash) {
  return path.join(f_baselineRoot(dataDir), 'objects', hash.slice(0, 2), hash);
}

// 私有：开发周期——状态历史里「进入开发中」的真实流转次数为序号（上报等同状态留痕不计）。
// 干净周期：首次进入开发中，或上一轮已由人工确认完成后被驳回重开（上一轮改动已被检视过）。
// 其余（退回已计划后重新认领）不干净：序号为 0 表示无法确定周期。
function f_cycleFromHistory(history) {
  const entries = Array.isArray(history)
    ? history.filter((h) => h && h.to === 'in-progress' && h.from !== 'in-progress')
    : [];
  const key = entries.length;
  return { key, clean: key > 0 && (key === 1 || entries[key - 1].from === 'done') };
}

function f_missing(reason, detail) {
  return { state: 'missing', reason, detail };
}

// 私有：文件读不到时写进清单的说明（留存失败与「留存时不存在」共用这一种写法，靠原因区分）。
function f_unreadable(code) {
  return `无法读取（${code}）`;
}

// 私有：「留存时不存在」的条目——没有留存内容，且读不到的原因是文件不存在（ENOENT）。认领时
// 该文件不在磁盘上，没有已确认用例可对照，读取时不算问题；权限错误、超过留存上限、内容在留存
// 期间变化等其余原因仍属留存失败（BUG-20261129-001）。
function f_isAbsentEntry(entry) {
  return Boolean(entry && typeof entry === 'object' && !entry.object && entry.missing === f_unreadable('ENOENT'));
}

// 私有：条目当前完善状态里的分析轮次 runId——仅「已完善（refined）」且带 runId 时返回，
// 其余（未完善 / 完善中 / 无记录）返回 null。上报拦截以此为「认领之间是否有新一轮分析完成」
// 的判定：runId 相对上一份基线记录变化，说明分析修订过用例，下一轮认领按修订版重新留存。
function f_refineRunIdOf(dataDir, itemId) {
  const rec = i_readRefineStates(dataDir)[itemId];
  return rec && rec.state === 'refined' && typeof rec.runId === 'string' && rec.runId ? rec.runId : null;
}

// 私有：读取并校验基线清单；缺失或结构不合法返回 null（按基线缺失处理，不猜测）。
function f_readRecord(file) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || parsed.version !== f_RECORD_VERSION) return null;
  if (typeof parsed.itemId !== 'string' || !Number.isInteger(parsed.cycleKey) || parsed.cycleKey < 1) return null;
  if (typeof parsed.state !== 'string' || !parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) return null;
  return parsed;
}

// 私有：留存单个文件的工作区内容。known 为快照已算出的哈希（未跟踪 / 已脏路径才有）：
// 对象已在则免读。读不到或超过上限的文件记 missing 原因，不伪造内容。
function f_retainObject({ dataDir, projectRoot, rel, known, verifyKnown = false }) {
  if (!verifyKnown && typeof known === 'string' && f_SHA1_RE.test(known) && fs.existsSync(f_objectFile(dataDir, known))) return { object: known };
  let data;
  try {
    data = fs.readFileSync(path.join(projectRoot, rel));
  } catch (error) {
    return { missing: f_unreadable(error.code || error.message) };
  }
  const hash = crypto.createHash('sha1').update(data).digest('hex');
  if (data.length > f_OBJECT_MAX_BYTES) return { missing: `文件超过留存上限（${data.length} 字节）` };
  if (typeof known === 'string' && f_SHA1_RE.test(known) && known !== hash) return { missing: '内容在留存期间发生变化' };
  const target = f_objectFile(dataDir, hash);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, data);
  fs.renameSync(temp, target);
  return { object: hash };
}

// 私有：枚举开发开始时测试目录内的现存文件并留存——已跟踪（git ls-files）与未跟踪 / 已脏
//（快照已列）取并集；工作区已删除的已跟踪文件视为开发开始时不存在于工作区。只有未暂存的删除
//（状态码第二位为 D）在这里跳过；暂存删除（D ）、合并冲突里本方已删（DU）等状态下文件已不在
// 磁盘上却仍在索引里，会照样列入清单并记为读不到（ENOENT）——这类条目读取时按「留存时不存在」
// 处理，不算留存失败（见 f_isAbsentEntry）。留存范围是 i_resolveTestDirs 解析出的测试目录
//（BUG-20261217-019：项目声明目录并入留存范围，不只看 scripts/tests）。
function f_retainFiles({ dataDir, projectRoot, snapshot, testDirs }) {
  const listed = f_git(projectRoot, ['ls-files', '--', ...testDirs]);
  if (listed.status !== 0) throw new Error(`git ls-files 失败：${String(listed.stderr || listed.stdout || '').trim().slice(0, 200)}`);
  const files = {};
  const untracked = snapshot.untracked || {};
  const trackedHashes = snapshot.trackedHashes || {};
  const entries = snapshot.entries || {};
  const paths = new Set(String(listed.stdout || '').split('\n').filter((p) => p && i_isTestFilePath(p, testDirs)));
  for (const p of Object.keys(entries)) if (i_isTestFilePath(p, testDirs)) paths.add(p);
  for (const p of paths) {
    const code = entries[p];
    if (typeof code === 'string' && code[1] === 'D') continue;
    files[p] = f_retainObject({ dataDir, projectRoot, rel: p, known: untracked[p] ?? trackedHashes[p] });
  }
  return files;
}

// 私有：回收不再被任何基线清单引用的内容对象（同周期覆盖旧清单后旧对象即无引用）。
// 清单损坏的条目无法判断引用，其对象同样回收——损坏清单本就按基线缺失处理。
function f_collectGarbage(dataDir) {
  const itemsDir = path.join(f_baselineRoot(dataDir), 'items');
  const objectsDir = path.join(f_baselineRoot(dataDir), 'objects');
  if (!fs.existsSync(itemsDir) || !fs.existsSync(objectsDir)) return;
  const referenced = new Set();
  for (const name of fs.readdirSync(itemsDir)) {
    if (!name.endsWith('.json')) continue;
    const rec = f_readRecord(path.join(itemsDir, name));
    if (!rec) continue;
    for (const entry of Object.values(rec.files)) {
      if (entry && typeof entry.object === 'string') referenced.add(entry.object);
    }
  }
  for (const shard of fs.readdirSync(objectsDir, { withFileTypes: true })) {
    if (!shard.isDirectory()) continue;
    for (const name of fs.readdirSync(path.join(objectsDir, shard.name))) {
      if (!f_SHA1_RE.test(name) || referenced.has(name)) continue;
      try {
        fs.unlinkSync(path.join(objectsDir, shard.name, name));
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn(`基线内容对象回收失败（忽略）：${error.message}`);
      }
    }
  }
}

// 私有：重新认领（重排周期）时，把清单里「本单没有改动过」的测试文件换成目标分支最新版本。
// 判定口径（BUG-20261201-006）：认领会先把目标分支最新提交合进工作区（合不进时不进本函数），
// 所以本单没动过的文件，在工作区当前提交里的版本就是目标分支最新版本——它和留存版本的差异
// 全部来自目标分支，换成目标分支最新版本。不再以「同步前版本」为参照：那个参照点取的是本次认领
// 时工作区碰巧所在的提交，工作区在认领前已同步过 dev（人工合并、上一轮上报时的自动同步）时，
// 它里面的文件已经是 dev 版本、与留存版本对不上，校正就被跳过，沿用旧版本会把 dev 带入的改动
// 误判为本单改动。
// 目标分支上已删除的文件（BUG-20261129-001）：工作区当前提交与目标分支上都没有、工作区里也没有
// 它的改动痕迹——说明删除是随目标分支同步带进来的，不是本单改动，从清单移出，免得上报时把其中
// 用例误判为本单删除。下列情形一律保留条目、上报时照常拦截：本单在分支上提交过该文件的改动或
// 删除（工作区版本与目标分支对不上）；本单在工作区里删了或改了目标分支仍保留的文件（状态条目
// 还在）；文件只存在于本单工作分支、目标分支上从来没有（如分析阶段产出、尚未合回的用例文件）。
function f_refreshSyncedFiles({ dataDir, projectRoot, previousFiles, baselineSync, snapshot, testDirs }) {
  if (!baselineSync) return previousFiles;
  const { targetTip } = baselineSync;
  const head = f_git(projectRoot, ['rev-parse', 'HEAD']);
  if (head.status !== 0) return previousFiles;
  const headTip = String(head.stdout).trim();
  const f_blobHash = (tip, rel) => {
    const shown = f_git(projectRoot, ['show', `${tip}:${rel}`]);
    return shown.status === 0 ? crypto.createHash('sha1').update(shown.stdout).digest('hex') : null;
  };
  const files = { ...previousFiles };
  for (const [rel, entry] of Object.entries(previousFiles)) {
    if (!entry?.object || !i_isTestFilePath(rel, testDirs) || snapshot.entries[rel]) continue;
    const inHead = f_blobHash(headTip, rel);
    const onTarget = f_blobHash(targetTip, rel);
    if (inHead == null) {
      if (onTarget == null && !fs.existsSync(path.join(projectRoot, rel))) delete files[rel]; // 目标分支已删除且工作区里也没有
      continue;
    }
    if (onTarget == null || onTarget === entry.object || inHead !== onTarget) continue;
    const retained = f_retainObject({ dataDir, projectRoot, rel, known: onTarget, verifyKnown: true });
    if (retained.object) files[rel] = retained;
  }
  return files;
}

// 内部：开发周期起点留存测试基线（认领 / 例外进入开发 / 驳回重开时由 git-flow 调用）。
// snapshot 为同一时刻、同一留存根的工作区快照（git-flow i_workingTreeSnapshot 产物；有独立
// 工作区的条目由调用方传工作区路径与其快照）。永不抛错：失败只告警并返回 null，认领与自动
// 收口行为不变，检视按基线缺失口径处理。
// 周期留存口径（REQ-20261125-001）：干净周期按当前工作区留存；退回已计划后的非干净周期沿用
// 上一份记录留存的文件版本，并校正确认来自目标分支同步的改动（目标分支改过的文件换成目标分支
// 版本，目标分支已删除的文件移出清单——BUG-20261129-001）；期间有新一轮
// 分析完成（refined 且 runId 变化）或上一份记录缺失时，按当前工作区重新留存。清单里始终记录
// 本轮判定所依据的 refineRunId，供下一轮认领比较。
export function i_captureTestBaseline({ dataDir, projectRoot, itemId, owner = null, snapshot, baselineSync = null }) {
  try {
    if (!dataDir || !snapshot || !snapshot.entries) return null; // 非 git 项目 / 快照失败：无基线可留
    const history = f_historyOf(dataDir, itemId);
    if (!history) return null; // 状态不可读：无法确定开发周期，不留存（按基线缺失处理）
    const cycle = f_cycleFromHistory(history);
    if (cycle.key === 0) return null;
    const file = f_itemFile(dataDir, itemId);
    const previous = f_readRecord(file);
    if (previous && previous.cycleKey === cycle.key) return previous; // 同周期续认：保留最早基线
    const refineRunId = f_refineRunIdOf(dataDir, itemId);
    const reanalyzed = previous != null && refineRunId != null && previous.refineRunId !== refineRunId;
    const testDirs = i_resolveTestDirs(projectRoot); // 留存范围与提交分组、报告分类同一解析（BUG-20261217-019）
    // 非干净周期且上一份记录存在时沿用其文件版本（可能是空清单：老格式重排记录或当轮留存失败，
    // 如实沿用，不把中途工作区内容补拍成基线）；其余（干净周期 / 无记录可沿用 / 已重新分析）重新留存
    const files = (cycle.clean || previous == null || reanalyzed)
      ? f_retainFiles({ dataDir, projectRoot, snapshot, testDirs })
      : f_refreshSyncedFiles({ dataDir, projectRoot, previousFiles: previous.files, baselineSync, snapshot, testDirs });
    const record = {
      version: f_RECORD_VERSION,
      itemId,
      cycleKey: cycle.key,
      state: cycle.clean ? 'ok' : 'requeued',
      owner: owner || null,
      capturedAt: new Date().toISOString(),
      refineRunId,
      files,
    };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    i_writeJsonAtomic(file, record);
    f_collectGarbage(dataDir);
    return record;
  } catch (error) {
    console.warn(`测试基线留存失败（不阻断认领，代码检视按缺少基线处理）：${error.message}`);
    return null;
  }
}

// 私有：条目状态历史（状态文件损坏 / 条目不存在时返回 null）。
function f_historyOf(dataDir, itemId) {
  try {
    const st = i_readStatus(i_resolveItemDir(dataDir, itemId).dir);
    return Array.isArray(st.history) ? st.history : [];
  } catch (error) {
    return null;
  }
}

// 私有：按一份已通过校验的清单记录构造可逐文件读取的基线对象（两个读取口径共用）：
//   · paths() → 清单里的全部测试文件路径（含「留存时不存在」的条目）；
//   · contentOf(相对路径) → 留存时的工作区原文；清单里没有的文件、以及「留存时不存在」的条目
//     （f_isAbsentEntry）返回 null——认领时无此文件，其中后来出现的用例都算开发新增，不算问题；
//     「留存失败」（其余没有内容对象的条目）记入 problem；
//   · 原文不可读时不抛错：contentOf 返回 null 并记下问题，调用方读完所需路径后调用
//     missingNow()——有问题即得到「基线缺失」结果，由调用方整体改按各自口径处理，
//     不让缺失内容混成「当时不存在」。
function f_okBaselineOf(dataDir, record) {
  const cache = new Map();
  const baseline = {
    state: 'ok',
    problem: null,
    paths() {
      return Object.keys(record.files);
    },
    contentOf(rel) {
      if (cache.has(rel)) return cache.get(rel);
      const entry = record.files[rel];
      let content = null;
      if (entry != null) {
        const object = typeof entry.object === 'string' && f_SHA1_RE.test(entry.object) ? entry.object : null;
        if (f_isAbsentEntry(entry)) {
          content = null; // 留存时不存在：按认领时无此文件处理，不记问题
        } else if (!object) {
          baseline.problem = `测试文件 ${rel} 的开发开始内容未能留存${entry.missing ? `（${entry.missing}）` : ''}。`;
        } else {
          const file = f_objectFile(dataDir, object);
          let data = null;
          try {
            data = fs.readFileSync(file);
          } catch (error) {
            data = null;
          }
          if (data == null || crypto.createHash('sha1').update(data).digest('hex') !== object) {
            baseline.problem = `测试文件 ${rel} 的开发开始内容已丢失或损坏，无法读取。`;
          } else {
            content = data.toString('utf8');
          }
        }
      }
      cache.set(rel, content);
      return content;
    },
    missingNow() {
      return f_missing(f_REASON_DAMAGED, baseline.problem || '基线清单内容无法读取。');
    },
  };
  return baseline;
}

// 内部：读取条目当前开发周期的测试基线，供开发代码变更报告计算测试文件净变化。
// 返回 { state: 'ok', problem, paths, contentOf, missingNow } 或 { state: 'missing', reason, detail }。
// 重排周期（state requeued，无论清单是否沿用文件版本）一律按缺失返回：检视无法区分被退回
// 轮次的改动归属，不猜测；上报拦截用的对照版本请用 i_loadConfirmedCaseBaseline。
export function i_loadTestBaseline({ dataDir, itemId }) {
  if (!dataDir) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  const record = f_readRecord(f_itemFile(dataDir, itemId));
  if (!record || record.itemId !== itemId) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  const history = f_historyOf(dataDir, itemId);
  const cycle = history ? f_cycleFromHistory(history) : { key: 0, clean: false };
  if (cycle.key !== record.cycleKey) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  if (record.state === 'requeued') return f_missing(f_REASON_REQUEUED, f_DETAIL_REQUEUED);
  if (record.state !== 'ok') return f_missing(f_REASON_DAMAGED, '基线清单记录的状态无法识别。');
  return f_okBaselineOf(dataDir, record);
}

// 内部：读取上报拦截用的已确认用例对照基准（REQ-20261125-001）。「已确认的用例」指 AI 认领
// 那一刻测试文件里已经存在的每个用例（标题加正文），以认领时留存的版本为准。与检视口径
// （i_loadTestBaseline）的差别：
//   · 重排周期沿用清单里留存的文件版本（认领时已校正由目标分支同步带入的版本）参与对照；
//   · 老格式重排记录（清单无文件版本，如功能上线前已重排的条目）没有可对照版本，按缺失返回
//     （上报注明未校验，不拦截）；
//   · 记录文件读不了（权限等）或结构损坏时按 damaged 返回——有版本但读不出来须先恢复再上报，
//     不能当作「没有版本」静默放行；
//   · 清单里「留存时不存在」的条目（读不到的原因是 ENOENT）按认领时无此文件对照，不算基准
//     不可用；其余没有留存内容的条目（留存失败）以及内容对象丢失、损坏仍按不可用拦截
//     （BUG-20261129-001）。
// 返回 { state: 'ok', problem, paths, contentOf, missingNow } / { state: 'missing', reason, detail }
// / { state: 'damaged', reason, detail }。
export function i_loadConfirmedCaseBaseline({ dataDir, itemId }) {
  if (!dataDir) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  const file = f_itemFile(dataDir, itemId);
  let text = null;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
    return { state: 'damaged', reason: '用例对照基准记录不可读', detail: `读取基线清单失败（${error.code || error.message}）。` };
  }
  let record = null;
  try {
    record = JSON.parse(text);
  } catch (error) {
    record = null;
  }
  const f_validShape = (r) => r && typeof r === 'object' && r.version === f_RECORD_VERSION
    && r.itemId === itemId && Number.isInteger(r.cycleKey) && r.cycleKey >= 1
    && r.files && typeof r.files === 'object' && !Array.isArray(r.files);
  if (!f_validShape(record)) {
    return { state: 'damaged', reason: '用例对照基准记录损坏', detail: '基线清单结构无法识别，无法逐用例对照。' };
  }
  const history = f_historyOf(dataDir, itemId);
  const cycle = history ? f_cycleFromHistory(history) : { key: 0, clean: false };
  if (cycle.key !== record.cycleKey) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  if (!Object.keys(record.files).length) {
    // 空清单：干净周期可能是认领时测试目录本就为空（无已确认用例，可直接上报）；重排周期则
    // 表示没有可对照的留存版本（老格式记录 / 留存失败），按缺失注明未校验。
    if (record.state === 'ok') return f_okBaselineOf(dataDir, record);
    return f_missing(f_REASON_REQUEUED, f_DETAIL_REQUEUED);
  }
  return f_okBaselineOf(dataDir, record);
}
