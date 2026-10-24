// REQ-20261023-003 Java 桌面对齐门禁（本轮批次：命令模块，人工决策 q1=A 纯 Java 重写 / q2 分轮）：
// 1) 注册表同步（G2）：desktop 命令清单资源 board/cmd/cli-commands.json 与唯一事实源
//    scripts/lib/cli-registry.mjs 双向结构化比对（分组顺序/标签/agentOnly、命令清单与顺序、
//    desc/danger/long/serve/disabled/needsBoard/options/args 元数据全等）——Java 清单漂移即红，
//    口径对齐 req-20260920-004 的注册表↔CLI 双向同步测试；
// 2) 构建门禁（G1）：desktop mvn verify（TestNG 全绿 + JaCoCo board.core/board.vm 分支 100%），
//    并解析 jacoco.csv 断言本轮新增类（CliRegistry/CliRunner/CommandRecents/AtbLocator/
//    CommandsViewModel）零漏分支（REQ-20261021-011 套件内自证口径）。
// 本文件不定义函数（顶层直线断言）；冷缓存首次构建较慢，run-all 单文件失败重试一次可兜底。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cliRegistry from '../../scripts/lib/cli-registry.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const desktop = path.join(repo, 'desktop');
const csv = path.join(desktop, 'target', 'site', 'jacoco', 'jacoco.csv');
const resource = path.join(desktop, 'src', 'main', 'resources', 'board', 'cmd', 'cli-commands.json');
const i18nResource = path.join(desktop, 'src', 'main', 'resources', 'board', 'i18n', 'messages.json');

// ---- G2 注册表同步：Java 清单 ↔ cli-registry.mjs 双向全等 ----
assert.ok(fs.existsSync(resource), 'cli-commands.json 命令清单资源必须存在（board/cmd/）');
const javaDoc = JSON.parse(fs.readFileSync(resource, 'utf8'));
assert.ok(Array.isArray(javaDoc.groups), 'cli-commands.json groups 必须是数组');

const normCommand = (agentOnlyOfGroup) => (c) => ({
  name: c.name,
  desc: c.desc || '',
  needsBoard: c.needsBoard !== false,
  danger: !!c.danger,
  long: !!c.long,
  serve: !!c.serve,
  disabled: !!c.disabled,
  agentOnly: !!(c.agentOnly || agentOnlyOfGroup),
  options: c.options || null,
  args: (c.args || []).map((a) => ({
    label: a.label,
    required: !!a.required,
    placeholder: a.placeholder || null,
    flag: a.flag || null,
  })),
});
const normGroups = (groups) => groups.map((g) => ({
  id: g.id,
  label: g.label,
  agentOnly: !!g.agentOnly,
  commands: (g.commands || []).map(normCommand(!!g.agentOnly)),
}));

assert.deepEqual(
  normGroups(javaDoc.groups),
  normGroups(cliRegistry.CLI_GROUPS),
  'Java 命令注册表与 cli-registry.mjs 不一致（结构化差异见 diff）',
);
// 可见清单口径抽查：hidden/agentOnly 组与命令在 Java 侧数据同样标记（过滤行为由 TestNG C1 覆盖）
const javaFlat = normGroups(javaDoc.groups).flatMap((g) => g.commands);
assert.ok(javaFlat.some((c) => c.name === 'batch delete' && c.agentOnly && c.danger), 'batch delete 应为 agentOnly 高危');
assert.ok(javaFlat.some((c) => c.name === 'serve' && c.serve), 'serve 应带影响标记');
assert.ok(javaFlat.some((c) => c.name === 'cli install' && c.disabled), 'cli install 应为终端禁用');
assert.ok(javaFlat.some((c) => c.name === 'init' && c.needsBoard === false), 'init 应为 needsBoard=false');

// ---- G3 i18n 同步：desktop 词典 ↔ i18n.js 共有键译文一致 + EN_CLI 全量收录 ----
assert.ok(fs.existsSync(i18nResource), 'board/i18n/messages.json 词典资源必须存在');
const javaDict = JSON.parse(fs.readFileSync(i18nResource, 'utf8'));
const i18nSrc = fs.readFileSync(path.join(repo, 'scripts', 'web', 'i18n.js'), 'utf8');
const extractDict = (name) => {
  const start = i18nSrc.indexOf(`const ${name} = {`);
  const end = i18nSrc.indexOf('const ', start + 10);
  const body = i18nSrc.slice(start, end);
  return new Function('return ' + body.slice(body.indexOf('{')))();
};
const browserDict = { ...extractDict('EN'), ...extractDict('EN_CLI') }; // BUG-20260925-003 运行时并集口径
const shared = Object.keys(javaDict).filter((k) => k in browserDict);
assert.ok(shared.length >= 200, `共有键异常偏少（得到 ${shared.length}，应 ≥200）`);
for (const key of shared) {
  assert.equal(javaDict[key], browserDict[key], `i18n 共有键译文漂移：${key}`);
}
for (const [zh, en] of Object.entries(extractDict('EN_CLI'))) {
  assert.ok(zh in javaDict, `EN_CLI 词条未收录进桌面词典：${zh}`);
  assert.equal(javaDict[zh], en, `EN_CLI 词条译文不一致：${zh}`);
}
console.log(`✓ i18n 同步：共有键 ${shared.length} 译文一致；EN_CLI ${Object.keys(extractDict('EN_CLI')).length} 词条全量收录`);

// ---- G1 构建门禁：mvn verify + JaCoCo 分支自证 ----
assert.ok(fs.existsSync(path.join(desktop, 'pom.xml')), 'desktop/ Maven 工程必须存在');
const javaHomeCheck = spawnSync('mvn', ['-version'], { encoding: 'utf8' });
assert.equal(javaHomeCheck.status, 0, `mvn 不可用（REQ-20261023-003 Java 门禁需要 JDK 25 + Maven）：${javaHomeCheck.stderr || ''}`);
assert.match(javaHomeCheck.stdout, /Java version: 25/, 'Java 门禁需要 JDK 25（人工定界 q1）');

const build = spawnSync('mvn', ['-f', path.join(desktop, 'pom.xml'), 'verify'], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 * 1024,
  timeout: 220_000,
});
assert.equal(
  build.status, 0,
  `mvn verify 必须通过（TestNG 全绿 + JaCoCo 分支门禁）：\n${(build.stdout || '').split('\n').slice(-40).join('\n')}\n${build.stderr || ''}`,
);
assert.ok(fs.existsSync(csv), 'jacoco.csv 必须生成（mvn verify 内含 report）');

const rows = fs.readFileSync(csv, 'utf8').trim().split('\n').map((line) => line.split(','));
const header = rows.shift();
const pkgIdx = header.indexOf('PACKAGE');
const clsIdx = header.indexOf('CLASS');
const missIdx = header.indexOf('BRANCH_MISSED');
const gated = rows.filter((r) => r[pkgIdx] === 'board.core' || r[pkgIdx] === 'board.vm');
assert.ok(gated.length >= 30, `门禁包类数量异常（board.core/board.vm 至少 30 类，得到 ${gated.length}）`);
// 各批新增类必须在门禁内且零漏分支（第 3 批追加 DocSearch）
const required = ['CliRegistry', 'CliRunner', 'CommandRecents', 'AtbLocator', 'CommandsViewModel',
  'ProjectOps', 'GlobalTasks', 'I18n', 'DesktopPrefs', 'ShellViewModel', 'DocSearch'];
const present = new Set(gated.map((r) => `${r[pkgIdx]}.${r[clsIdx]}`));
for (const cls of required) {
  assert.ok(
    gated.some((r) => r[clsIdx] === cls),
    `本轮新增类 ${cls} 必须出现在 JaCoCo 门禁统计中`,
  );
}
const missed = gated.filter((r) => Number(r[missIdx]) > 0);
assert.deepEqual(
  missed.map((r) => `${r[pkgIdx]}.${r[clsIdx]}(missed=${r[missIdx]})`),
  [],
  'board.core / board.vm 各类分支必须零遗漏（JaCoCo CSV 自证）',
);
console.log(`✓ Java 门禁通过：board.core/board.vm ${gated.length} 类分支覆盖 100%（含本轮新增 ${required.join('/')}；注册表同步 ${javaFlat.length} 命令）`);
