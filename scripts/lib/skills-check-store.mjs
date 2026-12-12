// REQ-20261201-007 技能文档检测 + AI 技能核对执行账本（skills-check-store）。
// 「文档与翻译」页在发布文档列表下方列出项目根 skills/ 里的技能及配套文档；AI 拿「AI 技能核对」
// 提示词只读核对（不改、不存、不提交技能文档），结论经 atb skillscheck CLI 逐条回执，本账本落盘
// 供看板轮询展示；人工逐条接受 / 拒绝后，看板在「文档合并」时校验原文、写盘并单独提交。
// 隔离口径（对齐 docs-check-store）：
//   - 独立锁 .locks/skillscheck.lock：与 AI 总结 / 翻译 / 校对 / 分析 / 开发互不占用；
//   - 不并入 TASK_KINDS、不占条目状态——只服务于版本发布的技能文档。
// 事实源：<dataDir>/runtime/skills-check/runs/<runId>/run.json（runId 形如 skc-YYYYMMDD-HHMMSS-xxxx）。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { i_AtbError, i_acquireLock, i_writeJsonAtomic } from './core.mjs';
import { i_DOCS_FLOW_LABEL, i_buildSkillsCheckPrompt } from './publish-flow.mjs';

const f_ISSUE_TYPES = Object.freeze(['过时', '缺失']);
const f_SKILLS_DIR = 'skills';
const f_TEXT_MAX_CHARS = 4000;
const f_NOTE_MAX_CHARS = 500;

const f_nowIso = () => new Date().toISOString();
const f_readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

// ---------- 检测：项目根 skills/ 下的技能及配套文档 ----------

// 字母序（按字符码位比较：大写在小写前，与路径书写顺序一致）
const f_byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// 递归收集一个技能目录下全部 .md（相对项目根的 posix 路径，字母序）。跳过隐藏目录与
// node_modules（依赖与工具缓存不是技能文档）。
function f_collectMarkdown(root, dir, relDir, out) {
  let names = [];
  try {
    names = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of names) {
    if (ent.name.startsWith('.') || ent.name === 'node_modules') continue;
    const rel = relDir ? `${relDir}/${ent.name}` : ent.name;
    if (ent.isDirectory()) f_collectMarkdown(root, path.join(dir, ent.name), rel, out);
    else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) out.push(rel);
  }
}

// 私有：检测清单。只认项目根 skills/；其直接子目录含 SKILL.md 才算一个技能，该目录下所有 .md
//（递归）都算它的配套文档；skills/references/ 下的共用文档没有 SKILL.md，也计入检测清单
//（REQ-20261211-010 SPEC-21，按现行流程核对、回执、合并）；skills/ 根下散落的 .md、其余没有
// SKILL.md 的目录、非 .md 文件都不算。
// 返回 [{ file, skill }]：条目按名字母序（技能名或 references），同目录内文档按路径字母序。
// 没有可检测文档时返回空数组。
export function i_detectSkillDocs(root) {
  const skillsRoot = path.join(String(root || ''), f_SKILLS_DIR);
  let names = [];
  try {
    names = fs.readdirSync(skillsRoot, { withFileTypes: true });
  } catch {
    return [];
  }
  const dirs = names
    .filter((ent) => ent.isDirectory() && !ent.name.startsWith('.'))
    .map((ent) => ent.name)
    .filter((name) => name === 'references' || (() => {
      try { return fs.statSync(path.join(skillsRoot, name, 'SKILL.md')).isFile(); } catch { return false; }
    })())
    .sort(f_byCode);
  const docs = [];
  for (const dir of dirs) {
    const files = [];
    f_collectMarkdown(root, path.join(skillsRoot, dir), `${f_SKILLS_DIR}/${dir}`, files);
    for (const file of files.sort(f_byCode)) docs.push({ file, skill: dir });
  }
  return docs;
}

// ---------- 账本读写与独立锁 ----------

function f_runsDir(dataDir) {
  return path.join(dataDir, 'runtime', 'skills-check', 'runs');
}
function f_runDir(dataDir, runId) {
  if (!/^skc-\d{8}-\d{6}-[0-9a-f]{4,}$/.test(String(runId))) throw new i_AtbError(`非法 runId：${runId}`);
  return path.join(f_runsDir(dataDir), runId);
}
function f_lockPath(dataDir) {
  return path.join(dataDir, 'runtime', '.locks', 'skillscheck.lock');
}

// 幂等初始化：目录 + .gitignore（执行账本不进版本控制）
function f_ensure(dataDir) {
  fs.mkdirSync(f_runsDir(dataDir), { recursive: true });
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  const wanted = 'skills-check/runs/';
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; }
  if (!cur.split('\n').includes(wanted)) fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + wanted + '\n');
}

function f_newRunId() {
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  return `skc-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${rand}`;
}

function f_listRuns(dataDir) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => f_readJson(path.join(dir, n, 'run.json')))
    .filter(Boolean)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

function f_saveRun(dataDir, run) {
  run.updatedAt = f_nowIso();
  i_writeJsonAtomic(path.join(f_runDir(dataDir, run.runId), 'run.json'), run);
  return run;
}

// 内部：包内协作。读取一轮核对执行（不存在 → AtbError → 400）。
export function i_getSkillsCheckRun(dataDir, runId) {
  const r = f_readJson(path.join(f_runDir(dataDir, runId), 'run.json'));
  if (!r || r.runId !== runId) throw new i_AtbError(`找不到 AI 技能核对执行：${runId}`);
  return r;
}

// 内部：包内协作。该版本最新一轮核对（任意状态）；没有返回 null。
export function i_latestSkillsCheckRun(dataDir, verId) {
  const runs = f_listRuns(dataDir).filter((r) => r.verId === String(verId || ''));
  return runs.length ? runs[runs.length - 1] : null;
}

function f_unfinishedRuns(dataDir) {
  return f_listRuns(dataDir).filter((r) => r.phase === 'running');
}

// ---------- 生命周期 ----------

// 内部：包内协作。启动一轮 AI 技能核对（看板按钮与 atb skillscheck start 共用）。门禁：版本
// 不在合并中、检测到技能文档、默认语言非单文件文档全部「已审核」、没有进行中的核对。
// 返回 { run, prompt, docs }。
export function i_startSkillsCheck(root, dataDir, { v, owner, flowEval, atbPath = 'node scripts/atb.mjs', items = [] } = {}) {
  const id = String(v?.id || '').trim();
  if (!/^BLD-\d{8}-\d{3,}$/.test(id)) throw new i_AtbError(`版本计划号非法：${id || '（空）'}（形如 BLD-YYYYMMDD-NNN）`);
  if (v.status === 'merging') throw new i_AtbError('版本合并中，暂不可启动 AI 技能核对');
  const docs = i_detectSkillDocs(root);
  if (!docs.length) throw new i_AtbError('未检测到技能文档：项目根 skills/ 下没有含 SKILL.md 的技能目录，也没有 skills/references/ 共用文档，无需核对');
  const defFiles = (flowEval?.defaultFiles || []).filter((f) => !f.single);
  const reviewed = defFiles.filter((f) => f.state === 'reviewed').map((f) => f.file);
  const missing = defFiles.filter((f) => f.state !== 'reviewed');
  if (missing.length) {
    const gap = missing.map((m) => `${m.file}（${i_DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、');
    throw new i_AtbError(
      `AI 技能核对未解锁：默认语言尚缺 ${missing.length} 个文件审核（${gap}）；请先在「审查」中完成默认语言文档的人工审核，再以已审核的发布文档为口径核对技能文档`,
    );
  }
  f_ensure(dataDir);
  const active = f_unfinishedRuns(dataDir);
  if (active.length) {
    throw new i_AtbError(
      `已有进行中的 AI 技能核对（${active[0].verId}，owner ${active[0].owner}）：同一时间只有一轮执行；` +
      '请先完成（atb skillscheck done）或收尾当前任务后再启动',
    );
  }
  const run = {
    version: 1,
    runId: f_newRunId(),
    verId: id,
    owner: String(owner || 'skillscheck').slice(0, 80),
    phase: 'running',
    docs,
    issues: [],
    decisions: {}, // 建议决断账本（键 'file|idx' → accepted / rejected / stale）
    createdAt: f_nowIso(),
    updatedAt: f_nowIso(),
    finishedAt: null,
    summary: null,
    reason: null,
  };
  fs.mkdirSync(f_runDir(dataDir, run.runId), { recursive: true });
  f_saveRun(dataDir, run);
  i_acquireLock(f_lockPath(dataDir), Infinity, { kind: 'skillscheck', runId: run.runId, owner: run.owner, at: f_nowIso() });
  const prompt = i_buildSkillsCheckPrompt({
    projectRoot: root,
    planId: id,
    runId: run.runId,
    docs,
    reviewedFiles: reviewed,
    items,
    atbPath,
    version: v.version || null,
  });
  return { run, prompt, docs };
}

// 内部：包内协作。回执一条建议。校验：运行进行中（已收尾拒绝，原因含「已收尾」）、--file 在
// 检测清单里（否则「非技能文档文件」）、--type 为 过时 | 缺失（否则指向 --type）、--orig /
// --new 齐备（缺失类允许 --orig 为空，表示在 --at 位置插入）。同一文件内 idx 递增。
export function i_addSkillsCheckIssue(dataDir, runId, { file, type, at = '', orig, newText, note = '' } = {}) {
  if (!f_ISSUE_TYPES.includes(type)) {
    throw new i_AtbError(`--type 必须是 过时 | 缺失，得到：${type || '（空）'}`);
  }
  const run = i_getSkillsCheckRun(dataDir, runId);
  if (run.phase !== 'running') throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}）：不能再回执建议`);
  const f = String(file || '');
  if (!(run.docs || []).some((d) => d.file === f)) {
    throw new i_AtbError(`非技能文档文件：${f || '（空）'}（只能回执本轮清单里的技能文档，见 atb skillscheck show ${runId}）`);
  }
  if (orig == null || newText == null || !String(newText).trim()) {
    throw new i_AtbError('回执必须同时携带 --orig "<原文片段>" 与 --new "<替换文字>"（缺失类建议的 --orig 可为空串，但不可省略）');
  }
  const o = String(orig);
  if (type === '过时' && !o.trim()) throw new i_AtbError('过时类建议的 --orig 不能为空：需给出要被替换的原文片段');
  if ([...o].length > f_TEXT_MAX_CHARS || [...String(newText)].length > f_TEXT_MAX_CHARS) {
    throw new i_AtbError(`--orig / --new 各不能超过 ${f_TEXT_MAX_CHARS} 字`);
  }
  if ([...String(note)].length > f_NOTE_MAX_CHARS) throw new i_AtbError(`--note 不能超过 ${f_NOTE_MAX_CHARS} 字`);
  const idx = run.issues.filter((x) => x.file === f).length;
  run.issues.push({ idx, file: f, type, at: String(at || ''), orig: o, new: String(newText), note: String(note || '') });
  f_saveRun(dataDir, run);
  return run;
}

// 内部：包内协作。收尾：done（本轮核对完成，必带 summary）/ failed（中断，必带 reason）。收尾释放独立锁。
export function i_finishSkillsCheckRun(dataDir, runId, { result, summary = '', reason = '' } = {}) {
  const run = i_getSkillsCheckRun(dataDir, runId);
  if (run.phase !== 'running') throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}），同一运行不得重复回执`);
  if (result === 'done') {
    const s = String(summary || '').trim();
    if (!s) throw new i_AtbError('done 回执必须携带 summary（一两句要点，≤200 字）');
    if ([...s].length > 200) throw new i_AtbError('summary 超过 200 字');
    run.phase = 'done';
    run.summary = s;
  } else if (result === 'failed') {
    const rsn = String(reason || '').trim();
    if (!rsn) throw new i_AtbError('fail 回执必须携带简短 reason（≤200 字）');
    if ([...rsn].length > 200) throw new i_AtbError('reason 超过 200 字');
    run.phase = 'failed';
    run.reason = rsn;
  } else {
    throw new i_AtbError(`result 必须是 done | failed，得到：${result}`);
  }
  run.finishedAt = f_nowIso();
  f_saveRun(dataDir, run);
  const lockPath = f_lockPath(dataDir);
  const lock = f_readJson(lockPath);
  if (lock && (lock.runId === runId || lock.owner === run.owner)) {
    try {
      fs.unlinkSync(lockPath);
    } catch (error) {
      console.warn('技能核对锁文件清理失败（不阻断，后续加锁走陈旧锁判定）', error); // 并发下锁可能已被对方释放
    }
  }
  return run;
}

// ---------- 决断账本（接受 / 拒绝 / 过期持久化） ----------

function f_issueAt(run, file, idx) {
  const i = Number(idx);
  if (!Number.isInteger(i) || i < 0) return null;
  return (run.issues || []).find((x) => x.file === String(file || '') && x.idx === i) || null;
}

// 内部：包内协作。人工决断：单条（file + idx + decision = accepted | rejected）或全部采纳
//（all=true：把该轮所有未决断的建议记为 accepted）。仅已收尾（done）的运行可记；非法输入
// 一律 AtbError（接口 400），不记决断。返回更新后的 run。
export function i_recordSkillsDecision(dataDir, { verId, runId, file, idx, decision, all = false } = {}) {
  if (all) {
    const run = i_getSkillsCheckRun(dataDir, String(runId || ''));
    if (run.verId !== String(verId || '')) throw new i_AtbError(`技能核对执行 ${run.runId} 不属于版本 ${verId || '（空）'}`);
    if (run.phase !== 'done') throw new i_AtbError(`运行 ${run.runId} 未收尾（${run.phase}）：建议决断仅在核对完成后记录`);
    for (const issue of run.issues || []) {
      const key = `${issue.file}|${issue.idx}`;
      if (!run.decisions[key]) run.decisions[key] = 'accepted';
    }
    f_saveRun(dataDir, run);
    return run;
  }
  if (!['accepted', 'rejected'].includes(decision)) {
    throw new i_AtbError(`decision 必须是 accepted | rejected，得到：${decision || '（空）'}`);
  }
  const run = i_getSkillsCheckRun(dataDir, String(runId || ''));
  if (run.verId !== String(verId || '')) throw new i_AtbError(`技能核对执行 ${run.runId} 不属于版本 ${verId || '（空）'}`);
  if (run.phase !== 'done') throw new i_AtbError(`运行 ${run.runId} 未收尾（${run.phase}）：建议决断仅在核对完成后记录`);
  const f = String(file || '');
  if (!(run.docs || []).some((d) => d.file === f)) throw new i_AtbError(`非技能文档文件：${f || '（空）'}`);
  const issue = f_issueAt(run, f, idx);
  if (!issue) {
    throw new i_AtbError(`建议序号越界：${idx}（${f} 共 ${(run.issues || []).filter((x) => x.file === f).length} 条建议）`);
  }
  run.decisions[`${f}|${issue.idx}`] = decision;
  f_saveRun(dataDir, run);
  return run;
}

// 内部：包内协作。文档合并时发现原文片段已找不到或出现多次：把这些已接受建议标为「过期」
//（过期不可再应用，提示重新核对）。keys = ['file|idx', …]。
export function i_markSkillsStale(dataDir, runId, keys = []) {
  const run = i_getSkillsCheckRun(dataDir, String(runId || ''));
  run.decisions = run.decisions || {};
  for (const key of keys) run.decisions[key] = 'stale';
  f_saveRun(dataDir, run);
  return run;
}

// ---------- 视图 ----------

// 内部：包内协作。文档编写页 / 合并步视图：检测清单每行的状态、建议列表（带决断）、待处理数。
// 行状态：没有建议且已收尾 → 无问题；有 n 条未决断 → 有 n 处待确认；全部决断 → 已处理 n 处；
// 其余（未核对 / 进行中且没有建议 / 中断）→ 未核对。
export function i_skillsCheckView(run, docs = []) {
  const list = Array.isArray(docs) ? docs : [];
  const issues = (run?.issues || []).map((x) => ({ ...x, decision: run.decisions?.[`${x.file}|${x.idx}`] || null }));
  const rowState = (file) => {
    if (!run) return '未核对';
    const mine = issues.filter((x) => x.file === file);
    if (!mine.length) return run.phase === 'done' ? '无问题' : '未核对';
    const pending = mine.filter((x) => !x.decision).length;
    if (pending) return `有 ${pending} 处待确认`;
    return `已处理 ${mine.length} 处`;
  };
  return {
    runId: run ? run.runId : null,
    verId: run ? run.verId : null,
    owner: run ? run.owner : null,
    phase: run ? run.phase : null,
    lock: 'skillscheck',
    issues,
    decisions: { ...(run?.decisions || {}) },
    pending: issues.filter((x) => !x.decision).length,
    docs: list.map((d) => ({ ...d, state: rowState(d.file) })),
    summary: run?.summary || null,
    reason: run?.reason || null,
    createdAt: run?.createdAt || null,
    updatedAt: run?.updatedAt || null,
    finishedAt: run?.finishedAt || null,
  };
}

// 内部：包内协作。文档合并前的技能核对门禁：没有技能文档 → 不设门禁（null）；否则按最新一轮
// 核对给出禁用原因：未做过、进行中 / 中断、还有未决断建议。全部决断后返回 null（放行）。
export function i_skillsMergeGate(root, dataDir, verId) {
  if (!i_detectSkillDocs(root).length) return null;
  const run = i_latestSkillsCheckRun(dataDir, verId);
  if (!run) return '尚未进行 AI 技能核对：请先在「文档与翻译」页启动核对并处理全部建议';
  if (run.phase === 'running') return 'AI 技能核对进行中：等 Agent 收尾并处理全部建议后再合并';
  if (run.phase === 'failed') return `AI 技能核对中断：${run.reason || '未知原因'}；请重新核对并处理全部建议后再合并`;
  const pending = i_skillsCheckView(run).pending;
  if (pending > 0) return `技能文档核对还有 ${pending} 条建议待确认：逐条接受或拒绝后再合并`;
  return null;
}
