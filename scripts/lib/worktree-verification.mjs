// 合回验证以登记的 Node 用例为范围。进程输出保存到工作区外的运行记录。
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { i_resolveCaseRef } from './case-source.mjs';
import { i_writeJsonAtomic } from './core-base.mjs';

const REPORT = 'test-report.md';
const BEFORE = '## 合回前验证';
const AFTER = '## 合回后复验';
const REPORT_START = '<!-- atb-closeout-verification -->';

// 内部：收集已登记的可运行用例，同一个文件内按实际用例名筛选。
export function i_closeoutCases(root, itemDir) {
  const filename = ['test-cases.md', 'testcase.md'].map(name => path.join(itemDir, name)).find(file => fs.existsSync(file));
  const files = new Map();
  if (!filename) return files;
  const text = fs.readFileSync(filename, 'utf8');
  for (const [, json] of text.matchAll(/```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g)) {
    const ref = JSON.parse(json);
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
export function i_runCloseoutChecks(logDir, step, root, revision, cases) {
  const results = [];
  if (step === '合回前验证' && i_hasCloseoutLint(root)) {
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
export function i_closeoutFailure(entries, limit = Infinity) {
  const failed = entries.filter(entry => entry.exitCode !== 0);
  if (!failed.length) return null;
  const failures = failed.flatMap(f_tapFailures);
  if (failures.length) {
    const summary = f_caseSummary(failures, limit);
    const extra = failed.map(entry => entry.stderr.trim()).filter(Boolean).join('\n');
    return limit === Infinity && extra ? `${summary}\n附：${extra}` : summary;
  }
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
