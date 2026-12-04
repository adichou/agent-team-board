// 合回验证以登记的 Node 用例为范围。进程输出保存到工作区外的运行记录。
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { i_resolveCaseRef } from './case-source.mjs';
import { i_writeJsonAtomic } from './core-base.mjs';

const GIT_TIMEOUT_MS = 60_000;
const REPORT = 'test-report.md';
const BEFORE = '## 合回前验证';
const AFTER = '## 合回后复验';
const REPORT_START = '<!-- atb-closeout-verification -->';

// 私有：读出条目用例文档里按登记顺序排列的引用块（path、method）。
function f_caseRefs(itemDir) {
  const filename = ['test-cases.md', 'testcase.md'].map(name => path.join(itemDir, name)).find(file => fs.existsSync(file));
  if (!filename) return [];
  const text = fs.readFileSync(filename, 'utf8');
  return [...text.matchAll(/```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g)].map(([, json]) => JSON.parse(json));
}

// 内部：收集已登记的可运行用例，同一个文件内按实际用例名筛选。
export function i_closeoutCases(root, itemDir) {
  const files = new Map();
  for (const ref of f_caseRefs(itemDir)) {
    const result = i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang: 'js' });
    if (!result.ok || !result.runnable || !result.caseName) {
      throw new Error(`无法运行关联用例 ${ref.path} / ${ref.method}：${result.error || '不是具名 Node 测试'}`);
    }
    const filename = path.resolve(root, ref.path);
    if (!fs.realpathSync(filename).startsWith(fs.realpathSync(root) + path.sep)) throw new Error(`关联用例越出项目根：${ref.path}`);
    if (!files.has(ref.path)) files.set(ref.path, new Set());
    files.get(ref.path).add(result.caseName);
  }
  return files;
}

// 私有：只读 Git 查询（不抢锁），返回退出码与输出。
function f_gitQuery(root, args) {
  const result = child.spawnSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8', timeout: GIT_TIMEOUT_MS });
  return { status: result.status, stdout: String(result.stdout || ''), error: String(result.stderr || result.error?.message || '').trim() };
}

// 私有：某个提交里有没有这个文件（内容不读出，只看查得到查不到）。
function f_fileAt(root, rev, rel) {
  return f_gitQuery(root, ['show', `${rev}:${rel}`]).status === 0;
}

// 私有：目标分支历史里每笔提交改过的路径，新到旧。合并提交不列路径（与 git log 默认一致）。
function f_changedPathsByCommit(root, targetTip) {
  const log = f_gitQuery(root, ['log', '--format=%H', '--name-only', '--no-renames', targetTip]);
  if (log.status !== 0) throw new Error(`读不到目标分支的提交历史：${log.error}`);
  const records = [];
  for (const line of log.stdout.split('\n')) {
    if (!line.trim()) continue;
    if (/^[0-9a-f]{40}$/.test(line)) records.push({ commit: line, paths: [] });
    else if (records.length) records.at(-1).paths.push(line);
  }
  return records;
}

// 内部：合回前与合回后复验共用的判定（BUG-20261129-003）——登记用例所在文件在工作区里找不到、
// 目标分支最新提交上也没有，并且目标分支历史里有一笔提交删掉了它，才算「被目标分支删除」，
// 按登记顺序列出每条的文件、方法和删除提交。文件还在目标分支上（本单自己删的）、路径写错、
// 方法改名都不在这里，照旧走原有报错。只有文件确实缺失时才查 Git 历史。
export function i_deletedCaseFiles(root, itemDir, targetTip) {
  const refs = f_caseRefs(itemDir);
  const missing = refs.filter(ref => !fs.existsSync(path.join(root, ref.path)));
  if (!missing.length) return [];
  const candidates = missing.filter(ref => !f_fileAt(root, targetTip, ref.path));
  if (!candidates.length) return [];
  const history = f_changedPathsByCommit(root, targetTip);
  const deleted = new Map();
  for (const ref of candidates) {
    const record = history.find(({ commit, paths }) => paths.includes(ref.path) && !f_fileAt(root, commit, ref.path) && f_fileAt(root, `${commit}^`, ref.path));
    if (record) deleted.set(ref.path, record.commit);
  }
  return refs.filter(ref => deleted.has(ref.path)).map(ref => ({ path: ref.path, method: ref.method, commit: deleted.get(ref.path) }));
}

// 内部：上面判定命中时的原因文案。不限长度时逐条列全；给了上限时先保证指引放得下，
// 列得下的逐条列出，其余写明「另 N 条」。
export function i_deletedCaseFilesReason(itemId, target, deleted, limit = Infinity) {
  const head = `登记用例所在文件已被 ${target} 删除，未合回：`;
  const guide = `请执行 atb return-analysis ${itemId} 修订用例登记`;
  const line = ({ path: rel, method, commit }) => `${rel} / ${method}（提交 ${commit.slice(0, 7)}）`;
  if (limit === Infinity) return head + deleted.map(line).join('；') + `。${guide}`;
  const budget = limit;
  const fits = text => [...text].length <= budget;
  const listed = [];
  let rest = deleted;
  while (rest.length && fits(head + [...listed, line(rest[0])].join('；') + (rest.length > 1 ? `；另 ${rest.length - 1} 条` : '') + `；${guide}`)) {
    listed.push(line(rest[0]));
    rest = rest.slice(1);
  }
  const extra = rest.length - (listed.length ? 0 : 1);
  let first = '';
  if (!listed.length && rest.length) {
    const room = budget - [...head + `…${extra > 0 ? `；另 ${extra} 条` : ''}；${guide}`].length - 1;
    first = [...line(rest[0])].slice(0, Math.max(0, room)).join('') + '…';
  }
  return head + [...listed, first].filter(Boolean).join('；') + (extra > 0 ? `；另 ${extra} 条` : '') + `；${guide}`;
}

// 内部：执行外部命令并记录退出码、目录、输出和被验证的提交。
export function i_closeoutCommand(logDir, step, root, revision, command, args) {
  const at = new Date().toISOString();
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = child.spawnSync(command, args, { cwd: root, encoding: 'utf8', env, timeout: 300_000, maxBuffer: 16 * 1024 * 1024 });
  const entry = {
    step, at, root, revision, command, args,
    exitCode: result.status, stdout: result.stdout || '', stderr: result.stderr || '',
    error: result.error?.message || result.signal || null,
  };
  fs.mkdirSync(logDir, { recursive: true });
  i_writeJsonAtomic(path.join(logDir, `${String(fs.readdirSync(logDir).length + 1).padStart(4, '0')}.json`), entry);
  return { ...entry, stdout: entry.stdout.slice(0, 12_000), stderr: entry.stderr.slice(0, 12_000) };
}

// 私有：将测试名按字面量传给 Node，避免重复名称以外的匹配。
function f_escapePattern(name) {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 内部：从项目清单识别既定 lint 入口。
export function i_hasCloseoutLint(root) {
  const filename = path.join(root, 'package.json');
  if (!fs.existsSync(filename)) return false;
  return Boolean(JSON.parse(fs.readFileSync(filename, 'utf8')).scripts?.lint);
}

// 内部：运行合回前的项目 lint，以及各指定文件里已登记的关联用例。
// withLint：合回后复验默认不跑 lint；人工选定当前 dev 版本重新复验时传 true，与关联用例一起重跑
//（BUG-20261129-008）。
export function i_runCloseoutChecks(logDir, step, root, revision, cases, { withLint = false } = {}) {
  const results = [];
  if ((step === '合回前验证' || withLint) && i_hasCloseoutLint(root)) {
    const lint = i_closeoutCommand(logDir, step, root, revision, 'npm', ['run', 'lint']);
    results.push(lint);
    if (lint.exitCode !== 0) return results;
  }
  for (const [file, names] of cases) {
    const pattern = `^(?:${[...names].map(f_escapePattern).join('|')})$`;
    results.push(i_closeoutCommand(logDir, step, root, revision, 'node', ['--test', '--test-name-pattern', pattern, file]));
  }
  return results;
}

// 内部：i_closeoutCommand 的异步版本（BUG-20261202-007）——用 spawn 在后台跑外部命令，期间事件
// 循环不被阻塞，看板服务照常处理其它请求。记录文件与返回值口径与同步版一致：同一批字段写入
// <logDir>/NNNN.json，stdout / stderr 截断后随结果返回。超时上限与同步版相同（300 秒）。
function f_closeoutCommandAsync(logDir, step, root, revision, command, args) {
  return new Promise((resolve) => {
    const at = new Date().toISOString();
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const proc = child.spawn(command, args, { cwd: root, env, timeout: 300_000 });
    const out = [];
    const errOut = [];
    let error = null;
    let exitCode = null;
    let signal = null;
    proc.stdout?.on('data', (chunk) => out.push(Buffer.from(chunk)));
    proc.stderr?.on('data', (chunk) => errOut.push(Buffer.from(chunk)));
    proc.on('error', (e) => { error = e?.message || String(e); });
    proc.on('close', (code, sig) => {
      exitCode = code;
      signal = sig;
      const entry = {
        step, at, root, revision, command, args,
        exitCode, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(errOut).toString('utf8'),
        error: error || signal || null,
      };
      fs.mkdirSync(logDir, { recursive: true });
      i_writeJsonAtomic(path.join(logDir, `${String(fs.readdirSync(logDir).length + 1).padStart(4, '0')}.json`), entry);
      resolve({ ...entry, stdout: entry.stdout.slice(0, 12_000), stderr: entry.stderr.slice(0, 12_000) });
    });
  });
}

// 内部：i_runCloseoutChecks 的异步版本（BUG-20261202-007）——命令改走 spawn 后台执行，阶段经
// onStage 上报（'lint' / 'test'，进度落任务账本供页面轮询）；判定顺序与记录口径与同步版一致。
export async function i_runCloseoutChecksAsync(logDir, step, root, revision, cases, { withLint = false, onStage } = {}) {
  const results = [];
  if ((step === '合回前验证' || withLint) && i_hasCloseoutLint(root)) {
    onStage?.('lint');
    const lint = await f_closeoutCommandAsync(logDir, step, root, revision, 'npm', ['run', 'lint']);
    results.push(lint);
    if (lint.exitCode !== 0) return results;
  }
  onStage?.('test');
  for (const [file, names] of cases) {
    const pattern = `^(?:${[...names].map(f_escapePattern).join('|')})$`;
    results.push(await f_closeoutCommandAsync(logDir, step, root, revision, 'node', ['--test', '--test-name-pattern', pattern, file]));
  }
  return results;
}

// 私有：提取 Node TAP 的失败用例与诊断，不把失败的父套件计作一条用例。
function f_tapFailures(entry) {
  if (entry.command !== 'node' || !entry.args.includes('--test')) return [];
  const failures = [];
  for (const [, indent, name, diagnostics] of entry.stdout.matchAll(/^([ \t]*)not ok \d+ - ([^\r\n]+)((?:\r?\n(?![ \t]*(?:# Subtest:|(?:not )?ok \d+ - ))[^\r\n]*)*)/gm)) {
    const field = key => diagnostics.match(new RegExp(`^${indent}  ${key}: ([^\\r\\n]+)`, 'm'))?.[1];
    if (field('failureType') === "'subtestsFailed'") continue;
    const expected = field('expected');
    const actual = field('actual');
    const error = field('error');
    const detail = expected != null && actual != null
      ? `期望 ${expected}，实际 ${actual}`
      : (/^[|>][-+]?$/u.test(error || '') ? diagnostics.match(/^ {4,}(\S[^\r\n]*)/m)?.[1] : error);
    failures.push({ name, detail });
  }
  return failures;
}

// 私有：先给完整用例名预留空间，再补充能放下的诊断。
function f_caseSummary(failures, limit) {
  const header = `关联用例未通过（${failures.length} 条）：`;
  const names = [];
  for (const { name } of failures) {
    const remaining = failures.length - names.length - 1;
    const suffix = remaining ? `；另 ${remaining} 条` : '';
    if ((header + [...names, name].join('；') + suffix).length > limit) break;
    names.push(name);
  }
  const remaining = failures.length - names.length;
  const suffix = remaining ? `；另 ${remaining} 条` : '';
  if (!names.length) {
    const first = failures[0].name.slice(0, Math.max(0, limit - header.length - suffix.length - 1));
    return `${header}${first}…${suffix}`;
  }
  let summary = header + names.join('；') + suffix;
  for (const { detail } of failures.slice(0, names.length)) {
    if (detail && summary.length + detail.length + 1 <= limit) summary += `；${detail}`;
  }
  return summary;
}

// 内部：短原因优先保留用例，完整原因另附标准错误输出。
// allowRedCaseNames（REQ-20260908-024 AI 测试收口）：允许以红灯合回的用例名——这些用例的红灯是 QA 找到的
// 问题、按测试先行口径随合回进入来源分支，不算合回前验证失败；其余用例红灯、lint 失败、命令异常照旧拦下。
// 缺省空清单时判定与原先逐字一致。
export function i_closeoutFailure(entries, limit = Infinity, { allowRedCaseNames = [] } = {}) {
  const allowed = new Set(allowRedCaseNames);
  const f_unescape = (name) => name.replace(/\\([\\#])/g, '$1');
  const failed = entries.filter(entry => entry.exitCode !== 0);
  if (!failed.length) return null;
  const failures = failed.flatMap(f_tapFailures).filter(({ name }) => !allowed.has(f_unescape(name)));
  if (failures.length) {
    const summary = f_caseSummary(failures, limit);
    const extra = failed.map(entry => entry.stderr.trim()).filter(Boolean).join('\n');
    return limit === Infinity && extra ? `${summary}\n附：${extra}` : summary;
  }
  // 失败的测试命令里只有允许红灯的用例才算放行；lint 或非测试命令失败、或失败形态里找不到这些用例，照旧报失败
  const tolerated = allowed.size > 0 && failed.every(entry => entry.command === 'node' && entry.args.includes('--test')
    && f_tapFailures(entry).some(({ name }) => allowed.has(f_unescape(name))));
  if (tolerated) return null;
  const [first] = failed;
  return [first.error, first.stderr.trim(), first.stdout.trim(), `退出码 ${first.exitCode ?? '无'}`].find(Boolean);
}

// 私有：阶段中保留可读结果与 TAP 用例明细；完整输出另外存档。
function f_stage(entries) {
  return entries.map(entry => {
    const detail = [entry.stdout.split('\n').filter(line => /^\s*(?:not )?ok \d+ - /.test(line)).join('\n'), entry.stderr.trim()].filter(Boolean).join('\n');
    return [
      `- ${entry.at} · ${entry.root} · ${entry.revision} · \`${entry.command} ${entry.args.join(' ')}\` · ${entry.exitCode === 0 ? '通过' : '失败'}（退出码 ${entry.exitCode ?? '无'}）`,
      detail ? ['\n````text', detail, '````\n'].join('\n') : '',
    ].filter(Boolean).join('\n');
  }).join('\n');
}

// 内部：原地更新自动验证段，开发自测原文保持可读。
export function i_writeCloseoutReport(itemDir, { before, install, recheck, installRequired, logDir, error, development }) {
  const file = path.join(itemDir, REPORT);
  const current = fs.readFileSync(file, 'utf8');
  const start = current.indexOf(`\n${REPORT_START}\n`);
  const base = (start < 0 ? current : current.slice(0, start)).replace(/^## 总结$/m,
    `## 开发自测\n\n- 工作区：${development.root}\n- 上报时工作区 HEAD：${development.revision}`);
  const installation = install ? f_stage([install]) : (installRequired === false ? '依赖清单和锁文件无变更，无需安装。' : '依赖安装尚未运行。');
  const tests = recheck?.length ? f_stage(recheck) : '关联用例尚未运行。';
  fs.writeFileSync(file, [
    base.trimEnd(), '', REPORT_START, '', BEFORE, '', f_stage(before), '', AFTER, '',
    installation, '', tests, '', ...(error ? [error, ''] : []),
    `完整命令和日志保存在 \`${logDir}\`。`, '',
  ].join('\n'), 'utf8');
}
