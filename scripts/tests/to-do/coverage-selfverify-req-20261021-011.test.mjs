// REQ-20261021-011 过程证据改为套件内断言：规约/模板/清理边界静态合同 + 变更范围插桩自证。
// 自证装配：先设插桩环境变量，再注册模块钩子，最后动态导入插桩版 core（本进程内不得有
// 其他 core.mjs 静态导入，否则模块缓存会绕过插桩、EV-05 探针为空而红）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { analyzeChangedCoverage, mergeInstrumentedCoverage } from '../../lib/testing-coverage.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');
const dataRoot = path.join(repoRoot, 'agent-team-board', 'data');
const coreFile = path.join(repoRoot, 'scripts', 'lib', 'core.mjs');
const coverageVar = 'ATB_SELF_COV_011';
const shaVar = 'ATB_SELF_COVERAGE_SHA';

process.env.ATB_SELFVERIFY_TARGET = coreFile;
process.env.ATB_SELFVERIFY_COV_VAR = coverageVar;
process.env.ATB_SELFVERIFY_SHA_VAR = shaVar;
const { register } = await import('node:module');
register(new URL('../lib/selfverify-hook.mjs', import.meta.url));
const core = await import(pathToFileURL(coreFile).href);

// 条目目录数据文件清单（相对 data 根）：清理合同与保留边界的共同输入。
function dataFiles() {
  const found = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, name.name);
      if (name.isDirectory()) walk(full);
      else found.push(path.relative(dataRoot, full).split(path.sep).join('/'));
    }
  };
  walk(dataRoot);
  return found;
}

// report() 场景夹具：临时项目内构造 submitted / in-progress 条目。
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-selfverify-011-'));
const project = path.join(tmp, 'proj');
fs.mkdirSync(project, { recursive: true });
core.initData(project);
process.env.ATB_AGENT_NAME = 'selfverify-011';
const dataDir = core.dataDirFrom(project);
const mkSubmitted = (title) => core.createItem(dataDir, { type: 'requirement', title, by: 'human' }).id;
const mkInProgress = (title) => {
  const id = mkSubmitted(title);
  core.setStatus(dataDir, id, 'accepted', { by: 'human' });
  core.claim(dataDir, id, 'selfverify-011');
  return id;
};
const itemDirOf = (id) => core.resolveItemDir(dataDir, id).dir;

/**
 * 编号：EV-01；单号：REQ-20261021-011。
 * 场景：AGENTS.md / AGENTS_en.md 证据条款与 atb-test-writing skill 两副本改为新口径。
 * 输入：仓库根 AGENTS.md、AGENTS_en.md 与 .trae / .codex 两份 skill 文本。
 * 预期：旧「报告列明…报告位置」句式消失，出现套件内断言 + 退出码口径；两副本内容一致。
 */
test('EV-01 spec docs adopt in-suite assertion wording', () => {
  const zh = fs.readFileSync(path.join(repoRoot, 'AGENTS.md'), 'utf8');
  const en = fs.readFileSync(path.join(repoRoot, 'AGENTS_en.md'), 'utf8');
  assert.doesNotMatch(zh, /报告列明变更范围、分支总数、已覆盖分支数及报告位置/, '中文证据条款旧句式应移除');
  assert.match(zh, /套件内自证/, '中文证据条款应含套件内自证口径');
  assert.match(zh, /不再写入条目目录/, '中文证据条款应声明过程证据不落条目目录');
  assert.doesNotMatch(en, /total branches, covered branches, and report location/, '英文证据条款旧句式应移除');
  assert.match(en, /in-suite self-attestation/, '英文证据条款应含套件内自证口径');
  const trae = fs.readFileSync(path.join(repoRoot, '.trae', 'skills', 'atb-test-writing', 'SKILL.md'), 'utf8');
  const codex = fs.readFileSync(path.join(repoRoot, '.codex', 'skills', 'atb-test-writing', 'SKILL.md'), 'utf8');
  assert.equal(trae, codex, 'skill 两副本必须内容一致');
  assert.match(trae, /套件内断言/, 'skill 应含套件内断言口径');
  assert.match(trae, /不再写入条目目录/, 'skill 应声明过程证据不落条目目录');
});

/**
 * 编号：EV-02；单号：REQ-20261021-011。
 * 场景：report() 生成的 test-report.md 采用套件内断言 + 退出码口径，不落过程证据文件。
 * 输入：临时项目 in-progress 条目上带全量参数的 report()，随后读取条目目录。
 * 预期：报告含新口径、不含「可粘贴命令输出」；条目目录内无新增 txt / 过程 json。
 */
test('EV-02 test-report template uses in-suite assertion wording', () => {
  const id = mkInProgress('selfverify-template');
  core.report(dataDir, id, { coverage: 100, framework: 'node:test', summary: '自证口径检查', by: 'selfverify-011', run: { runId: 'run-selfverify-1' } });
  const dir = itemDirOf(id);
  const text = fs.readFileSync(path.join(dir, 'test-report.md'), 'utf8');
  assert.match(text, /套件内断言/, '报告明细应声明套件内断言口径');
  assert.match(text, /退出码/, '报告明细应以退出码为证据口径');
  assert.doesNotMatch(text, /可粘贴命令输出/, '旧「粘贴命令输出」引导应移除');
  const strays = fs.readdirSync(dir).filter((name) => name.endsWith('.txt') || name.endsWith('.json'));
  assert.deepEqual(strays, [], 'report 不得向条目目录写入执行留痕 txt 或过程 json');
});

/**
 * 编号：EV-03；单号：REQ-20261021-011。
 * 场景：既有过程证据归档一次性清理后，条目数据树不再有留痕 txt 与过程证据 json。
 * 输入：agent-team-board/data/{requirements,bugs} 全树文件清单。
 * 预期：无 *.txt；*.json 仅允许出现在 attachments/（用户附件）内。
 */
test('EV-03 no process-evidence txt or json remains in item directories', () => {
  const files = dataFiles();
  const forbidden = files.filter((rel) => rel.endsWith('.txt') || (rel.endsWith('.json') && !rel.includes('/attachments/')));
  assert.deepEqual(forbidden, [], `条目目录仍有过程证据文件：${forbidden.join('、')}`);
});

/**
 * 编号：EV-04；单号：REQ-20261021-011。
 * 场景：清理保留边界——人工材料、四件套、licenses、草稿叙事与探针脚本不受伤。
 * 输入：条目数据树文件清单按类别匹配。
 * 预期：ui-demo.html、attachments 附件、licenses.md、draft-*、*-history.md、deep-test-report.md、action-*.md、evidence/*.mjs 各至少一例仍在。
 */
test('EV-04 retained manual materials survive the cleanup', () => {
  const files = dataFiles();
  const expectOne = (pattern, label) => assert.ok(files.some((rel) => pattern.test(rel)), `保留边界缺少实例：${label}`);
  expectOne(/\/ui-demo\.html$/, 'ui-demo.html');
  expectOne(/\/attachments\/[^/]+$/, 'attachments 附件');
  expectOne(/\/licenses\.md$/, 'licenses.md');
  expectOne(/\/draft-[^/]+\.md$/, '草稿 md');
  expectOne(/-history\.md$/, '叙事 history md');
  expectOne(/\/deep-test-report\.md$/, 'deep-test-report.md');
  expectOne(/\/action-[^/]+\.md$/, 'action 叙事 md');
  expectOne(/\/evidence\/[^/]+\.mjs$/, 'evidence 探针脚本');
  expectOne(/\/REQ-20261021-011\/README\.md$/, '本单条目四件套');
});

/**
 * 编号：EV-05a；单号：REQ-20261021-011。
 * 场景：report() 变更范围全分支场景矩阵（供 EV-05 插桩计数）。
 * 输入：最小参数、无 runId 的 run、空串覆盖率、非法覆盖率三态（NaN/负数/超百）与非 in-progress 拒绝。
 * 预期：成功路径产出报告；非法输入按原错误语义抛错。
 */
test('EV-05a report() branch scenario matrix', () => {
  const minimal = mkInProgress('selfverify-minimal');
  core.report(dataDir, minimal);
  core.report(dataDir, minimal, {});
  core.report(dataDir, minimal, { summary: 'run 不带 runId', by: 'selfverify-011', run: {} });
  core.report(dataDir, minimal, { coverage: '', summary: '空串覆盖率', by: 'selfverify-011' });
  assert.throws(() => core.report(dataDir, minimal, { coverage: 'abc', by: 'selfverify-011' }), /覆盖率必须是 0-100 的数字/, 'NaN 覆盖率应拒绝');
  assert.throws(() => core.report(dataDir, minimal, { coverage: -1, by: 'selfverify-011' }), /覆盖率必须是 0-100 的数字/, '负覆盖率应拒绝');
  assert.throws(() => core.report(dataDir, minimal, { coverage: 101, by: 'selfverify-011' }), /覆盖率必须是 0-100 的数字/, '超百覆盖率应拒绝');
  const submitted = mkSubmitted('selfverify-submitted');
  assert.throws(() => core.report(dataDir, submitted, { summary: '状态拒绝', by: 'selfverify-011' }), /只有 in-progress 的条目才能上报测试报告/, '非 in-progress 应拒绝');
});

/**
 * 编号：EV-05；单号：REQ-20261021-011。
 * 场景：变更范围（scripts/lib/core.mjs）插桩执行的覆盖率自证。
 * 输入：本进程探针计数（含 SHA-256 登记值）与当前磁盘源码、HEAD 基线源码。
 * 预期：探针 SHA-256 与当前源码一致；相对基线变更的函数分支覆盖 100%、全部执行，任一不满足即红。
 */
test('EV-05 instrumented self-attestation of the changed scope', () => {
  const probes = globalThis[coverageVar] || {};
  const recorded = (globalThis[shaVar] || {})[coreFile];
  const current = fs.readFileSync(coreFile, 'utf8');
  const shaNow = createHash('sha256').update(current).digest('hex');
  assert.equal(recorded, shaNow, '探针登记的 SHA-256 与当前源码不一致（插桩目标漂移）');
  const head = spawnSync('git', ['-C', repoRoot, 'show', 'HEAD:scripts/lib/core.mjs'], { encoding: 'utf8' });
  assert.ifError(head.error, 'git 不可用');
  assert.equal(head.status, 0, `读取 HEAD 基线失败：${head.stderr}`);
  const merged = mergeInstrumentedCoverage([probes], { [coreFile]: current });
  const result = analyzeChangedCoverage({
    sources: { [coreFile]: current },
    baseline: { [coreFile]: head.stdout },
    coverage: merged,
  });
  const unexecuted = result.changed.functions.filter((fn) => !fn.executed).map((fn) => `${path.basename(fn.file)}#${fn.name}`);
  assert.deepEqual(unexecuted, [], '变更范围内函数未全部执行');
  assert.deepEqual(result.changed.uncovered, [], `变更范围分支未覆盖 100%：${result.changed.covered}/${result.changed.total}`);
  assert.ok(result.changed.complete, '变更范围分支覆盖判定不完整');
  assert.ok(Object.keys(probes).length > 0, '探针为空：core.mjs 未经过插桩加载');
});

// 场景夹具收尾：临时项目整体移除（含 git 沙盒），不遗留任何过程输出。
test('EV-06 fixture cleanup', () => {
  fs.rmSync(tmp, { recursive: true, force: true });
  assert.equal(fs.existsSync(tmp), false, '临时项目应清除');
});
