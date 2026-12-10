// REQ-20261201-006 API 接口文档检测 + AI 查漏补缺执行账本（api-docs-store）。
// 「文档与翻译」页在技能及配套文档块下方展示「API 接口文档」块：检测项目根 package.json 与
// scripts/tests/{export,bin} 目录存在性；atb apidocs start（或页面「AI 查漏补缺」）生成两份
// 初稿（API-export.md / API-bin.md）并返回只读对比提示词；AI 经 atb apidocs issue/done/fail
// 逐条回执差异；人工逐条接受 / 拒绝后定稿，把初稿写入项目根并登记进版本计划 customDocs
//（语言变体随既有翻译与审核流程）。
// 隔离口径（对齐 skills-check-store）：
//   - 独立锁 .locks/apidocs.lock：与 AI 总结 / 翻译 / 校对 / 技能核对 / 分析 / 开发互不占用；
//   - 不并入 TASK_KINDS、不占条目状态——只服务于版本发布的接口文档。
// 事实源：run 账本 <dataDir>/runtime/api-docs/runs/<runId>/run.json（runId 形如 api-YYYYMMDD-HHMMSS-xxxx）；
// 初稿 <dataDir>/runtime/builds/versions/<计划号>/api-docs/（runtime 不进 Git）。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import child from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError, i_acquireLock, i_writeJsonAtomic } from './core.mjs';
import { i_customDocsOf } from './publish-flow.mjs';
import { i_extractFileEntries } from './api-extract-core.mjs';

const API_FILES = Object.freeze(['API-export.md', 'API-bin.md']);
const API_KIND_LABEL = Object.freeze({ 'API-export.md': 'JS 接口', 'API-bin.md': '命令行' });
const ISSUE_TYPES = Object.freeze(['缺失', '多余']);
const NOTE_MAX_CHARS = 500;

const f_nowIso = () => new Date().toISOString();

// ---------- 检测（轻，进页面装配路径） ----------

// 内部：包内协作。检测清单：项目根 package.json 存在（Node 项目）+ scripts/tests/export 与
// scripts/tests/bin 目录存在性（只看存在，不看内容）。返回 { node, exportDir, binDir, files }：
// files 为按 export → bin 排序的接口文档文件名清单（两目录都没有时为空表）。
export function i_detectApiDocs(root) {
  const r = String(root || '');
  let node = false;
  try { node = fs.statSync(path.join(r, 'package.json')).isFile(); } catch { node = false; }
  const f_dir = (rel) => { try { return fs.statSync(path.join(r, rel)).isDirectory(); } catch { return false; } };
  const exportDir = node && f_dir(path.join('scripts', 'tests', 'export'));
  const binDir = node && f_dir(path.join('scripts', 'tests', 'bin'));
  // REQ-20261201-006：检测只看这两个目录是否存在（SPEC-01），不看目录内容；入口 / bin 未配置
  // 不影响检测行——对应初稿在正文标注「未配置 exports / main」（SPEC-02）或「未配置 bin」（SPEC-03）。
  // 两个目录都没有时 files 为空，start 以「未检测到 scripts/tests/export 与 scripts/tests/bin」拒绝（SPEC-01-1）。
  const pkg = node ? f_readPackageJson(r) : null;
  const hasEntry = Boolean(f_jsEntryRel(pkg));
  const hasBin = Boolean(pkg && (typeof pkg.bin === 'string' || (pkg.bin && typeof pkg.bin === 'object' && Object.keys(pkg.bin).length)));
  const files = [
    ...(exportDir ? ['API-export.md'] : []),
    ...(binDir ? ['API-bin.md'] : []),
  ];
  return { node, exportDir, binDir, files, hasEntry, hasBin };
}

// 私有：读项目根 package.json（非 Node / 非 JSON 返回 null）。
function f_readPackageJson(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(String(root || ''), 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

// 私有：JS 入口文件解析（SPEC-02）：exports 为对象取 '.' 入口、为字符串直接使用；两者都缺
// 时回退 main；都没有返回 null。
function f_jsEntryRel(pkg) {
  const exportsField = pkg?.exports;
  if (typeof exportsField === 'string' && exportsField.trim()) return exportsField.trim();
  if (exportsField && typeof exportsField === 'object' && typeof exportsField['.'] === 'string' && exportsField['.'].trim()) return exportsField['.'].trim();
  if (typeof pkg?.main === 'string' && pkg.main.trim()) return pkg.main.trim();
  return null;
}

// ---------- 账本读写与独立锁 ----------

function f_runsDir(dataDir) {
  return path.join(dataDir, 'runtime', 'api-docs', 'runs');
}
function f_runDir(dataDir, runId) {
  if (!/^api-\d{8}-\d{6}-[0-9a-f]{4,}$/.test(String(runId))) throw new i_AtbError(`非法 runId：${runId}`);
  return path.join(f_runsDir(dataDir), runId);
}
function f_draftDir(dataDir, verId) {
  return path.join(dataDir, 'runtime', 'builds', 'versions', String(verId || ''), 'api-docs');
}
function f_lockPath(dataDir) {
  return path.join(dataDir, 'runtime', '.locks', 'apidocs.lock');
}

// 幂等初始化：目录 + .gitignore（执行账本不进版本控制）。
function f_ensure(dataDir) {
  fs.mkdirSync(f_runsDir(dataDir), { recursive: true });
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  const wanted = 'api-docs/runs/';
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; }
  if (!cur.split('\n').includes(wanted)) fs.writeFileSync(gi, cur.replace(/\n*$/, '\n') + wanted + '\n');
}

function f_newRunId() {
  const d = new Date();
  const p = (n, l = 2) => String(n).padStart(l, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  return `api-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${rand}`;
}

function f_listRuns(dataDir) {
  const dir = f_runsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((n) => { try { return JSON.parse(fs.readFileSync(path.join(dir, n, 'run.json'), 'utf8')); } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

function f_saveRun(dataDir, run) {
  run.updatedAt = f_nowIso();
  i_writeJsonAtomic(path.join(f_runDir(dataDir, run.runId), 'run.json'), run);
  return run;
}

// 内部：包内协作。读取一轮查漏补缺执行（不存在 → AtbError → 400）。
export function i_getApiDocsRun(dataDir, runId) {
  const r = JSON.parse(fs.readFileSync(path.join(f_runDir(dataDir, runId), 'run.json'), 'utf8'));
  if (!r || r.runId !== runId) throw new i_AtbError(`找不到 API 文档查漏补缺执行：${runId}`);
  return r;
}

// 内部：包内协作。该版本最新一轮（任意状态）；没有返回 null。
export function i_latestApiDocsRun(dataDir, verId) {
  const runs = f_listRuns(dataDir).filter((r) => r.verId === String(verId || ''));
  return runs.length ? runs[runs.length - 1] : null;
}

// ---------- 初稿生成（重，只由 start / 页面按钮触发） ----------

// 私有：渲染 JS 接口初稿（SPEC-02）：只收录公开可用与 t_ 测试专用两类；每条目写名称、入参
//（含默认值）、出参、报错说明；源码没写 JSDoc 参数 / 返回的条目标「缺参数说明（源码未写 JSDoc）」。
function f_renderExportDraft(root, pkg, detect) {
  const rel = f_jsEntryRel(pkg);
  const head = [
    '# API 参考 — JS 接口',
    '',
    '> 初稿（系统自动生成）：按 package.json exports → main 定位入口，用 scripts/api-extract.mjs 静态提取导出面（不执行模块）。',
    '> 只收录无前缀（公开可用）与 t_ 前缀（测试专用）导出；pkg_、f_ 与未导出符号不收录。',
    '',
  ];
  if (!rel) {
    return [...head, '> package.json 未配置 exports / main：无 JS 入口，未生成条目。', ''].join('\n');
  }
  const absFile = path.join(root, rel);
  let entries = [];
  try {
    entries = i_extractFileEntries(absFile, rel);
  } catch (error) {
    return [...head, `> 入口文件解析失败（${rel}）：${String(error && error.message || error)}；本节未生成条目，其余流程不中断。`, ''].join('\n');
  }
  const included = entries.filter((e) => e.level === '公开可用' || e.level === '测试专用');
  const lines = [...head, `## 入口文件 ${rel}`, ''];
  for (const group of ['公开可用', '测试专用']) {
    const groupEntries = included.filter((e) => e.level === group);
    if (!groupEntries.length) continue;
    lines.push(`### ${group}（${groupEntries.length}）${group === '测试专用' ? '（测试专用）' : ''}`, '');
    for (const e of groupEntries.sort((a, b) => a.line - b.line)) {
      lines.push(`#### ${e.signature}`, '');
      if (e.description) lines.push(e.description, '');
      const paramRows = e.paramFacts.map((fact) => {
        const doc = (e.params || []).find((p) => p.name === fact.name.split('=')[0]);
        return { name: fact.source, type: doc?.type || '', default: fact.default || '', description: doc?.description || '' };
      });
      if (paramRows.length) {
        const hasDoc = paramRows.some((row) => row.description || row.type || row.default);
        lines.push('- 入参：');
        if (hasDoc) {
          lines.push('  | 参数 | 类型 | 默认值 | 说明 |', '  | --- | --- | --- | --- |');
          for (const row of paramRows) lines.push(`  | \`${row.name}\` | ${row.type || '—'} | ${row.default ? `\`${row.default}\`` : '—'} | ${row.description || '—'} |`);
        } else {
          lines.push(`  ${paramRows.map((row) => `\`${row.name}\``).join('、')} — 缺参数说明（源码未写 JSDoc）`);
        }
      } else {
        lines.push('- 入参：（无参数）');
      }
      lines.push(e.returns && (e.returns.description || e.returns.type)
        ? `- 出参：${e.returns.type ? `\`${e.returns.type}\` ` : ''}${e.returns.description || ''}`.trimEnd()
        : '- 出参：缺参数说明（源码未写 JSDoc）');
      const throwParts = [];
      if (e.throws && (e.throws.description || e.throws.type)) throwParts.push(e.throws.type ? `\`${e.throws.type}\` ${e.throws.description}`.trim() : e.throws.description);
      for (const msg of e.thrownMessages || []) if (!throwParts.some((p) => p.includes(msg))) throwParts.push(`throw 字面量：${msg}`);
      lines.push(throwParts.length ? `- 报错说明：${throwParts.join('；')}` : '- 报错说明：源码未写 @throws');
      lines.push(`- 位置：行 ${e.line}　级别：${e.level}`, '');
    }
  }
  if (!included.length) lines.push('> 该入口没有公开可用或测试专用导出。', '');
  return lines.join('\n');
}

// 私有：读首行声明行（shebang），返回解释器名（basename）：`#!/bin/sh` → 'sh'、
// `#!/usr/bin/env node` → 'node'、无声明行 → null。
function f_shebangName(source) {
  const first = String(source).split(/\r?\n/, 1)[0] || '';
  const m = first.match(/^#!\s*(\S+)(?:\s+(.*))?$/);
  if (!m) return null;
  let name = m[1];
  if (name.endsWith('/env')) name = String(m[2] || '').trim().split(/\s+/)[0] || '';
  return path.basename(name) || null;
}

// 私有：按 argv 异步启动取 help 输出（真实执行、不预置输出）。
// 不传 spawn 的 options.timeout：虚拟世界把该超时钟注册进当前虚拟 runtime 的 pending，而内层
// 退出事件在已切换的清理上下文里触发，外层清不掉该句柄会导致 CLI 进程无法 idle 结束；help 输出
// 来自项目自身的 bin --help，正常即时返回。
// 退出码非 0 或无输出 → 该命令一节标注「未获取到 help（原因）」，其余命令照常。
async function f_runHelp(argv, cwd) {
  let out = '', errText = '';
  try {
    const proc = child.spawn(argv[0], argv.slice(1), { cwd: String(cwd) });
    proc.stdout?.on('data', (chunk) => { out += chunk; });
    proc.stderr?.on('data', (chunk) => { errText += chunk; });
    const close = await new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      proc.on('error', () => done({ code: null }));
      proc.on('close', (code) => done({ code }));
    });
    const code = close?.code;
    const stdout = String(out);
    if ((code ?? 1) !== 0 || !stdout.trim()) {
      const reason = (code ?? 1) !== 0
        ? `退出码 ${code ?? '未知'}${errText ? `：${String(errText).trim().split('\n')[0].slice(0, 200)}` : ''}`
        : '无输出';
      return { ok: false, reason, stdout, stderr: String(errText) };
    }
    return { ok: true, reason: '', stdout, stderr: String(errText) };
  } catch (error) {
    return { ok: false, reason: String(error && error.message || error), stdout: '', stderr: '' };
  }
}

// 私有：对单个 bin 命令执行 --help 并结构化（SPEC-03 / SPEC-03-1）。
// BUG-20261207-006：按文件首行声明行选择解释器——shell 声明行（如 #!/bin/sh，本仓 bin/atb 即
// 此形态）的命令文件是脚本不是 JS，把内容交给 `node -e` 当 JS 求值必然语法报错（[eval]:2 退出码 1）；
// 改为把命令文件当程序以声明行解释器启动（`sh <命令文件> --help`）。litenvi 虚拟 sh 的「启动脚本
// 子集」（路径赋值 / case / while 链接穿透 / exec 透传 / echo / exit，bin/atb 全文正是该子集）
// 在虚拟世界可真实执行；解释器不可用或执行失败照旧落「未获取到 help（原因）」分支（SPEC-03-1）。
// JS 文件（node 声明行或无声明行）沿用 `node -e <源码> -- --help`——npm 约定的「直接执行命令文件」
// 在 litenvi 虚拟命令集下拿不到结果（虚拟 node 只能加载透传域脚本，spawnSync 对 node 脚本无异步
// 执行面）；`-e <源码> -- --help` 在真实与虚拟环境语义一致（-- 之后的 --help 进入脚本 argv），
// 都是真实执行脚本，不预置输出。
async function f_binHelp(root, relTarget) {
  const abs = path.join(root, relTarget);
  let source;
  try {
    source = fs.readFileSync(abs, 'utf8');
  } catch (error) {
    return { ok: false, reason: `读取命令文件失败：${String(error && error.message || error)}`, stdout: '', stderr: '' };
  }
  const bang = f_shebangName(source);
  const argv = bang && bang !== 'node'
    ? [bang, abs, '--help']
    : ['node', '-e', source, '--', '--help'];
  return f_runHelp(argv, root);
}

// 私有：渲染命令行初稿（SPEC-03）：读 package.json bin 配置，每个命令一节；没有 bin 配置时标注。
async function f_renderBinDraft(root, pkg) {
  const lines = [
    '# API 参考 — 命令行接口',
    '',
    '> 初稿（系统自动生成）：对 package.json bin 清单里的每个命令执行 --help，把用法原文结构化收录。',
    '',
  ];
  const bins = pkg?.bin;
  const entries = typeof bins === 'string' ? [[pkg.name || 'cli', bins]] : (bins && typeof bins === 'object' ? Object.entries(bins) : []);
  if (!entries.length) {
    lines.push('> package.json 未配置 bin：未生成命令条目。', '');
    return lines.join('\n');
  }
  for (const [name, relTarget] of entries) {
    lines.push(`## ${name}`, '');
    const help = await f_binHelp(root, relTarget);
    if (!help.ok) {
      lines.push(`- 未获取到 help（${help.reason}）；其余命令不受影响。`, '');
      continue;
    }
    lines.push('- 用法（--help 原文）：', '', '```text', ...help.stdout.replace(/\n*$/, '').split('\n'), '```', '');
    const paramLines = help.stdout.split('\n').filter((l) => /^\s*(参数|参数说明|Options|Arguments)/i.test(l));
    const throwLines = help.stdout.split('\n').filter((l) => /^\s*(报错|错误|Error|Exit)/i.test(l));
    lines.push(`- 参数说明：${paramLines.length ? paramLines.map((l) => l.trim()).join('；') : 'help 未说明参数'}`);
    lines.push(`- 报错说明：${throwLines.length ? throwLines.map((l) => l.trim()).join('；') : 'help 未说明报错'}`, '');
  }
  return lines.join('\n');
}

// 私有：生成检测出的初稿（写版本运行目录 api-docs/），返回 { drafts: { 文件名: 内容 } }。
async function f_generateDrafts(root, dataDir, verId, detect) {
  const pkg = f_readPackageJson(root);
  const drafts = {};
  if (detect.files.includes('API-export.md')) drafts['API-export.md'] = f_renderExportDraft(root, pkg, detect);
  if (detect.files.includes('API-bin.md')) drafts['API-bin.md'] = await f_renderBinDraft(root, pkg);
  const dir = f_draftDir(dataDir, verId);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, content] of Object.entries(drafts)) fs.writeFileSync(path.join(dir, file), content);
  return drafts;
}

// ---------- 提示词 ----------

// 私有：查漏补缺提示词（SPEC-05）：项目路径、计划号、执行编号、CLI 入口、两份初稿全文、
// 比对范围、三条回执命令原文与只读对比约束。
function f_buildPrompt({ root, verId, runId, drafts, detect, pkg, atbPath }) {
  const rel = f_jsEntryRel(pkg || {});
  const bins = (() => {
    const b = pkg?.bin;
    return typeof b === 'string' ? [b] : (b && typeof b === 'object' ? Object.entries(b).map(([name, target]) => `${name} → ${target}`) : []);
  })();
  const scope = [
    '比对范围：',
    '- JS 接口（API-export.md）入口文件：' + (detect.exportDir ? (rel || '（package.json 未配置 exports / main）') : '（未检测出 scripts/tests/export，本轮无此文档）'),
    '- 命令行（API-bin.md）bin 清单：' + (detect.binDir && bins.length ? bins.join('、') : (detect.binDir ? '（package.json 未配置 bin）' : '（未检测出 scripts/tests/bin，本轮无此文档）')),
  ].join('\n');
  const draftText = API_FILES
    .filter((f) => drafts[f] != null)
    .map((f) => `【初稿：${f}】（路径：${path.join(root, 'agent-team-board', 'runtime', 'builds', 'versions', verId, 'api-docs', f)}）\n${drafts[f]}`)
    .join('\n\n');
  return [
    `你是「API 接口文档查漏补缺」执行者。项目：${root}`,
    `发布计划号：${verId}　执行编号：${runId}　CLI 入口：${atbPath} apidocs`,
    '',
    '任务：把初稿与代码事实只读比对，找出「缺失」（代码里有、初稿没有或写错了）与「多余」（初稿里有、代码里没有或已经变了）的差异。',
    scope,
    '',
    draftText,
    '',
    '回执命令（逐条）：',
    'atb apidocs issue <执行编号> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"',
    'atb apidocs done <执行编号> --summary "<一两句要点>"',
    'atb apidocs fail <执行编号> --reason "<短句原因>"',
    '',
    '约束：只读对比：不改初稿、不改源码、不提交任何文件。',
    '每条差异给出接口名（--symbol）与具体修改方案（--new：补哪段文字、删哪段文字、怎么改），拿不准的不报；缺失与多余分开标注。',
  ].join('\n');
}

// ---------- 生命周期 ----------

// 内部：包内协作。启动一轮（页面按钮与 atb apidocs start 共用）。门禁：版本不在合并中、
// Node 项目、检测出至少一类接口文档、没有进行中的轮次。生成初稿（覆盖旧稿）后创建 run 并
// 加独立锁。返回 { run, prompt, drafts }。
export async function i_startApiDocs(root, dataDir, { v, owner = 'apidocs', atbPath = 'node scripts/atb.mjs' } = {}) {
  const id = String(v?.id || '').trim();
  if (!/^BLD-\d{8}-\d{3,}$/.test(id)) throw new i_AtbError(`版本计划号非法：${id || '（空）'}（形如 BLD-YYYYMMDD-NNN）`);
  if (v.status === 'merging') throw new i_AtbError('版本合并中，暂不可启动 API 文档查漏补缺');
  const detect = i_detectApiDocs(root);
  if (!detect.node) throw new i_AtbError('非 Node 项目，不做接口文档检测（项目根没有 package.json）');
  if (!detect.files.length) throw new i_AtbError('未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档');
  f_ensure(dataDir);
  const active = f_listRuns(dataDir).filter((r) => r.phase === 'running');
  if (active.length) {
    throw new i_AtbError(`已有进行中的 API 文档查漏补缺（${active[0].verId}，owner ${active[0].owner}）：同一时间只有一轮执行；请先 atb apidocs done / fail 收尾当前轮次`);
  }
  const drafts = await f_generateDrafts(root, dataDir, id, detect);
  const run = {
    version: 1,
    runId: f_newRunId(),
    verId: id,
    owner: String(owner || 'apidocs').slice(0, 80),
    phase: 'running',
    kinds: [...detect.files],
    issues: [],
    decisions: {},
    createdAt: f_nowIso(),
    updatedAt: f_nowIso(),
    finishedAt: null,
    summary: null,
    reason: null,
  };
  fs.mkdirSync(f_runDir(dataDir, run.runId), { recursive: true });
  f_saveRun(dataDir, run);
  i_acquireLock(f_lockPath(dataDir), Infinity, { kind: 'apidocs', runId: run.runId, owner: run.owner, at: f_nowIso() });
  const prompt = f_buildPrompt({ root, verId: id, runId: run.runId, drafts, detect, pkg: f_readPackageJson(root), atbPath });
  return { run, prompt, drafts };
}

// 内部：包内协作。回执一条差异。校验：--file 必须是接口文档文件（点名 --file）、--type 为
// 缺失 | 多余（点名 --type）、--symbol 与 --new 齐备（点名 --symbol 与 --new）；运行进行中
//（已收尾拒绝，原因含「已收尾」）。idx 按文件内递增。
export function i_addApiDocsIssue(dataDir, runId, { file, type, symbol, new: newPlan, note = '' } = {}) {
  const f = String(file || '');
  if (!API_FILES.includes(f)) throw new i_AtbError(`--file 必须是 <API-export.md|API-bin.md>，得到：${f || '（空）'}`);
  if (!ISSUE_TYPES.includes(type)) throw new i_AtbError(`--type 必须是 <缺失|多余>，得到：${String(type || '（空）')}`);
  if (!String(symbol ?? '').trim() || !String(newPlan ?? '').trim()) {
    throw new i_AtbError('回执必须同时携带 --symbol "<接口名或命令名>" 与 --new "<修改方案>"');
  }
  if ([...String(newPlan)].length > 4000) throw new i_AtbError('--new 不能超过 4000 字');
  if ([...String(note)].length > NOTE_MAX_CHARS) throw new i_AtbError(`--note 不能超过 ${NOTE_MAX_CHARS} 字`);
  const run = i_getApiDocsRun(dataDir, runId);
  if (run.phase !== 'running') throw new i_AtbError(`运行 ${runId} 已收尾（${run.phase}）：不能再回执差异`);
  if (!(run.kinds || []).includes(f)) throw new i_AtbError(`--file 不在本轮检测清单：${f}（本轮：${(run.kinds || []).join('、')}）`);
  const idx = (run.issues || []).filter((x) => x.file === f).length;
  run.issues = [...(run.issues || []), { idx, file: f, type, symbol: String(symbol).trim(), new: String(newPlan), note: String(note || '') }];
  f_saveRun(dataDir, run);
  return run;
}

// 内部：包内协作。收尾：done（必带 summary ≤200 字）/ failed（必带 reason ≤200 字）。收尾释放独立锁。
export function i_finishApiDocsRun(dataDir, runId, { result, summary = '', reason = '' } = {}) {
  const run = i_getApiDocsRun(dataDir, runId);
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
  try {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (lock && (lock.runId === runId || lock.owner === run.owner)) fs.unlinkSync(lockPath);
  } catch (error) {
    // 锁不存在或读取失败：本轮已收尾，残留锁由后续加锁的陈旧锁判定兜底（与技能核对同口径）。
    console.warn(`apidocs 锁文件清理失败（不阻断）：${error && error.message ? error.message : error}`);
  }
  return run;
}

// ---------- 决断（人工，SPEC-07 / SPEC-07-1） ----------

// 内部：包内协作。人工决断：单条（file + idx + decision = accepted | rejected）或全部采纳
//（all=true：该轮所有未决断差异记为 accepted）。仅已收尾（done）的运行可记；非法输入一律
// AtbError（接口 400）：file 不在本轮清单、idx 越界、decision 非法。只记录决断，不改初稿、不改源码。
export function i_recordApiDecision(dataDir, { verId, runId, file, idx, decision, all = false } = {}) {
  const run = i_getApiDocsRun(dataDir, String(runId || ''));
  if (run.verId !== String(verId || '')) throw new i_AtbError(`执行 ${run.runId} 不属于版本 ${verId || '（空）'}`);
  if (run.phase !== 'done') throw new i_AtbError(`运行 ${run.runId} 未收尾（${run.phase}）：差异决断仅在查漏补缺完成后记录`);
  if (all) {
    for (const issue of run.issues || []) {
      const key = `${issue.file}|${issue.idx}`;
      if (!run.decisions[key]) run.decisions[key] = 'accepted';
    }
    f_saveRun(dataDir, run);
    return run;
  }
  if (!['accepted', 'rejected'].includes(decision)) throw new i_AtbError(`decision 必须是 accepted | rejected，得到：${decision || '（空）'}`);
  const f = String(file || '');
  if (!(run.kinds || []).includes(f)) throw new i_AtbError(`非接口文档文件：${f || '（空）'}（本轮清单：${(run.kinds || []).join('、')}）`);
  const i = Number(idx);
  const issue = Number.isInteger(i) && i >= 0 ? (run.issues || []).find((x) => x.file === f && x.idx === i) : null;
  if (!issue) throw new i_AtbError(`差异序号越界：${idx}（${f} 共 ${(run.issues || []).filter((x) => x.file === f).length} 条差异）`);
  run.decisions[`${f}|${issue.idx}`] = decision;
  f_saveRun(dataDir, run);
  return run;
}

// ---------- 视图 ----------

// 内部：包内协作。文档编写页视图：运行状态、差异列表（带决断）、待确认计数、每行状态。
// 行状态口径（SPEC-01 / SPEC-06）：初稿未生成 → 对比中 / 有 n 处待确认（未收尾为「对比中」）
// → 无差异 / 有 n 处待确认 / 已确认 n 处（已收尾）→ 已加入发布文档（定稿后）。
export function i_apiDocsView(run, detect = null, { finalizedFiles = [] } = {}) {
  const files = (run?.kinds || (detect ? detect.files : [])).slice();
  const issues = (run?.issues || []).map((x) => ({ ...x, decision: run.decisions?.[`${x.file}|${x.idx}`] || null }));
  const rowState = (file) => {
    if (finalizedFiles.includes(file)) return '已加入发布文档';
    if (!run) return '初稿未生成';
    const mine = issues.filter((x) => x.file === file);
    if (run.phase === 'running') return mine.length && mine.every((x) => x.decision) ? '对比中' : mine.length ? `有 ${mine.filter((x) => !x.decision).length} 处待确认` : '对比中';
    if (run.phase === 'failed') return mine.length ? `有 ${mine.filter((x) => !x.decision).length} 处待确认` : '对比中';
    if (!mine.length) return '无差异';
    const pending = mine.filter((x) => !x.decision).length;
    if (pending) return `有 ${pending} 处待确认`;
    return `已确认 ${mine.length} 处`;
  };
  return {
    runId: run ? run.runId : null,
    verId: run ? run.verId : null,
    owner: run ? run.owner : null,
    phase: run ? run.phase : null,
    node: detect ? Boolean(detect.node) : null,
    lock: 'apidocs',
    files: files.map((f) => ({ file: f, kind: API_KIND_LABEL[f] || '接口文档', state: rowState(f) })),
    issues,
    pending: issues.filter((x) => !x.decision).length,
    finalizedFiles: [...finalizedFiles],
    summary: run?.summary || null,
    reason: run?.reason || null,
    createdAt: run?.createdAt || null,
    updatedAt: run?.updatedAt || null,
    finishedAt: run?.finishedAt || null,
  };
}

// 内部：包内协作。show 视图（atb apidocs show）：基本视图 + 两份初稿全文（读运行目录现内容——
// AI 改稿直接改运行目录文件，show 反映改后内容）。
export function i_apiDocsShow(dataDir, run) {
  const dir = f_draftDir(dataDir, run.verId);
  const drafts = {};
  for (const file of run.kinds || []) {
    try { drafts[file] = fs.readFileSync(path.join(dir, file), 'utf8'); } catch { drafts[file] = ''; }
  }
  return { ...i_apiDocsView(run), drafts };
}

// ---------- 改稿提示词与定稿（SPEC-08） ----------

// 内部：包内协作。改稿提示词（有已接受差异且全部决断后）：初稿文件路径 + 已确认的修改方案
// 清单（每条：类型、接口名、目标文件、方案原文）+ 只改初稿约束。
export function i_buildApiDraftPrompt(root, dataDir, { verId, runId } = {}) {
  const run = i_getApiDocsRun(dataDir, String(runId || ''));
  if (run.phase !== 'done') throw new i_AtbError(`运行 ${run.runId} 未收尾（${run.phase}）：改稿提示词在查漏补缺完成后生成`);
  const accepted = (run.issues || []).filter((x) => run.decisions?.[`${x.file}|${x.idx}`] === 'accepted');
  if (!accepted.length) throw new i_AtbError('没有已接受的差异：无需改稿，可直接定稿并加入发布文档');
  const pending = (run.issues || []).filter((x) => !run.decisions?.[`${x.file}|${x.idx}`]);
  if (pending.length) throw new i_AtbError(`还有 ${pending.length} 处差异未决断：逐条接受或拒绝后再生成改稿提示词`);
  const dir = f_draftDir(dataDir, run.verId);
  const list = accepted.map((x) => `- 【${x.type}】${x.symbol}（${x.file}）：${x.new}${x.note ? `（${x.note}）` : ''}`).join('\n');
  const paths = (run.kinds || []).map((f) => `${f}：${path.join(root, 'agent-team-board', 'runtime', 'builds', 'versions', run.verId, 'api-docs', f)}`).join('\n');
  return [
    '你是「API 接口文档改稿」执行者。按下方已确认的修改方案清单修改初稿文件（用文件写入工具直接改运行目录里的初稿）。',
    `发布计划号：${run.verId}　执行编号：${run.runId}`,
    `初稿文件路径：\n${paths}`,
    '',
    '已确认的修改方案清单：',
    list,
    '',
    '约束：只改初稿：不修改源码，不提交任何文件。改完即可回到看板点「定稿并加入发布文档」。',
  ].join('\n');
}

// 内部：包内协作。定稿（SPEC-08）：把运行目录里当前初稿内容写入项目根（只写检测出并生成过
// 初稿的类目），按版本语言集登记进版本计划 customDocs 清单（KEY 保留精确大小写：API-export /
// API-bin，语言变体由既有展开与翻译机制接管）。防重复：已登记时拒绝（「已加入发布文档」）。
// 门禁：最新一轮已收尾（done）、差异全部决断；合并中 / 已发布锁定沿用自定义文档同口径。
export function i_finalizeApiDocs(root, dataDir, { v, by = 'board' } = {}) {
  const id = String(v?.id || '').trim();
  if (v.status === 'merging') throw new i_AtbError('版本合并中，暂不可定稿接口文档');
  const detect = i_detectApiDocs(root);
  if (!detect.files.length) throw new i_AtbError('未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档');
  const run = i_latestApiDocsRun(dataDir, id);
  if (!run || run.phase !== 'done') throw new i_AtbError(run ? `查漏补缺未完成（${run.phase}）：收尾并决断全部差异后再定稿` : '尚未进行 API 文档查漏补缺：先生成初稿并完成一轮查漏补缺');
  const pending = (run.issues || []).filter((x) => !run.decisions?.[`${x.file}|${x.idx}`]);
  if (pending.length) throw new i_AtbError(`还有 ${pending.length} 处差异未决断：逐条接受或拒绝后再定稿`);
  const have = i_customDocsOf(v);
  const keys = { 'API-export.md': 'API-export', 'API-bin.md': 'API-bin' };
  const toAdd = detect.files.map((f) => keys[f]).filter((k) => !have.includes(k));
  if (!toAdd.length) throw new i_AtbError('已加入发布文档：接口文档已在发布文档清单中，不重复登记');
  const dir = f_draftDir(dataDir, id);
  for (const f of detect.files) {
    let content = '';
    try { content = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { content = ''; }
    fs.writeFileSync(path.join(String(root), f), content);
  }
  v.customDocs = [...have, ...toAdd];
  v.by = by;
  return v;
}
