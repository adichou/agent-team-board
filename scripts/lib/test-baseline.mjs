// BUG-20261124-001 开发开始测试基线：认领（开发周期起点）时把测试目录内现存文件的工作区内容
// 留存为可重读的内容对象，供「代码检视」区分 AI 分析阶段已有用例与 AI 开发后的净变化。
// 背景：检视报告原先按「关联首提交的父提交」取基线，分析阶段生成、开发阶段才首次入库的
// 测试文件被整体算成开发新增（REQ-20261031-001 口径缺陷）。工作区快照
//（git-flow i_workingTreeSnapshot）只留脏路径与哈希、不留原文，不能当源码用，故本模块另存内容。
// 存储（agent-team-board/runtime/dispatch/baseline/，应用数据本地留存、不进 git）：
//   items/<条目编号>.json      条目当前开发周期的基线清单：周期序号、留存状态、路径 → 内容对象哈希
//   objects/<前两位>/<sha1>    内容对象（按内容寻址，跨条目、跨周期去重；不再被引用时回收）
// 周期口径：以状态历史里「进入开发中」的真实流转次数为周期序号；同一周期重复留存保持最早
// 一份（续认不覆写）。开发中途退回已计划再重新认领（撤单重排 / 待人工决策复工）后的周期
// 不提供可用基线——被退回轮次的改动已混入工作区，不猜测归属。读取时清单缺失、周期不符、
// 记录损坏或原文不可读一律按「基线缺失」返回，不把缺失内容当作开发前不存在。
import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_readStatus, i_resolveItemDir, i_writeJsonAtomic } from './core-base.mjs';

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

// 内部：测试文件判定——scripts/tests/ 下的文件（与开发代码变更报告的测试分类同一边界）。
export function i_isTestFilePath(p) {
  return typeof p === 'string' && p.length > f_TEST_DIR.length && p.startsWith(`${f_TEST_DIR}/`);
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
function f_retainObject({ dataDir, projectRoot, rel, known }) {
  if (typeof known === 'string' && f_SHA1_RE.test(known) && fs.existsSync(f_objectFile(dataDir, known))) return { object: known };
  let data;
  try {
    data = fs.readFileSync(path.join(projectRoot, rel));
  } catch (error) {
    return { missing: `无法读取（${error.code || error.message}）` };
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
//（快照已列）取并集；工作区已删除的已跟踪文件视为开发开始时不存在于工作区。
function f_retainFiles({ dataDir, projectRoot, snapshot }) {
  const listed = f_git(projectRoot, ['ls-files', '--', f_TEST_DIR]);
  if (listed.status !== 0) throw new Error(`git ls-files 失败：${String(listed.stderr || listed.stdout || '').trim().slice(0, 200)}`);
  const files = {};
  const untracked = snapshot.untracked || {};
  const trackedHashes = snapshot.trackedHashes || {};
  const entries = snapshot.entries || {};
  const paths = new Set(String(listed.stdout || '').split('\n').filter((p) => p && i_isTestFilePath(p)));
  for (const p of Object.keys(entries)) if (i_isTestFilePath(p)) paths.add(p);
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

// 内部：开发周期起点留存测试基线（认领 / 例外进入开发 / 驳回重开时由 git-flow 调用）。
// snapshot 为同一时刻的工作区快照（git-flow i_workingTreeSnapshot 产物）。永不抛错：失败只
// 告警并返回 null，认领与自动收口行为不变，检视按基线缺失口径处理。
export function i_captureTestBaseline({ dataDir, projectRoot, itemId, owner = null, snapshot }) {
  try {
    if (!dataDir || !snapshot || !snapshot.entries) return null; // 非 git 项目 / 快照失败：无基线可留
    const history = f_historyOf(dataDir, itemId);
    if (!history) return null; // 状态不可读：无法确定开发周期，不留存（按基线缺失处理）
    const cycle = f_cycleFromHistory(history);
    if (cycle.key === 0) return null;
    const file = f_itemFile(dataDir, itemId);
    const previous = f_readRecord(file);
    if (previous && previous.cycleKey === cycle.key) return previous; // 同周期续认：保留最早基线
    const record = {
      version: f_RECORD_VERSION,
      itemId,
      cycleKey: cycle.key,
      state: cycle.clean ? 'ok' : 'requeued',
      owner: owner || null,
      capturedAt: new Date().toISOString(),
      files: cycle.clean ? f_retainFiles({ dataDir, projectRoot, snapshot }) : {},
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

// 内部：读取条目当前开发周期的测试基线，供开发代码变更报告计算测试文件净变化。
// 返回 { state: 'ok', problem, paths, contentOf, missingNow } 或 { state: 'missing', reason, detail }：
//   · paths() → 开发开始时留存过内容的测试文件路径；
//   · contentOf(相对路径) → 开发开始时的工作区原文；开发开始时无此文件返回 null；
//   · 原文不可读时不抛错：contentOf 返回 null 并记下问题，调用方读完所需路径后调用
//     missingNow()——有问题即得到「基线缺失」结果，由调用方整体改按旧口径处理，
//     不让缺失内容混成「开发前不存在」。
export function i_loadTestBaseline({ dataDir, itemId }) {
  if (!dataDir) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  const record = f_readRecord(f_itemFile(dataDir, itemId));
  if (!record || record.itemId !== itemId) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  const history = f_historyOf(dataDir, itemId);
  const cycle = history ? f_cycleFromHistory(history) : { key: 0, clean: false };
  if (cycle.key !== record.cycleKey) return f_missing(f_REASON_NOT_CAPTURED, f_DETAIL_NOT_CAPTURED);
  if (record.state === 'requeued') return f_missing(f_REASON_REQUEUED, f_DETAIL_REQUEUED);
  if (record.state !== 'ok') return f_missing(f_REASON_DAMAGED, '基线清单记录的状态无法识别。');
  const cache = new Map();
  const baseline = {
    state: 'ok',
    problem: null,
    // 开发开始时留存过内容的全部测试文件路径（条目关联范围的判定素材之一）
    paths() {
      return Object.keys(record.files);
    },
    contentOf(rel) {
      if (cache.has(rel)) return cache.get(rel);
      const entry = record.files[rel];
      let content = null;
      if (entry != null) {
        const object = typeof entry.object === 'string' && f_SHA1_RE.test(entry.object) ? entry.object : null;
        if (!object) {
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
