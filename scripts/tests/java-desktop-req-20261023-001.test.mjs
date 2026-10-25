// REQ-20261023-001 Java 桌面重写门禁：npm test 内执行 desktop 的 mvn verify（TestNG 94 用例 +
// JaCoCo board.core / board.vm 分支覆盖 100% 构建门禁），并解析 jacoco.csv 断言门禁包内各类
// BRANCH_MISSED == 0——Java 体系自证落在套件内断言 + 退出码（REQ-20261021-011 口径）。
// 本文件按该口径**不定义任何函数**（顶层直线断言）：新增文件「全部函数覆盖率 100%」天然满足。
// 冷缓存首次构建可能较慢（依赖经阿里云镜像拉取）；run-all 单文件失败重试一次可兜底。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const desktop = path.join(repo, 'desktop');
const csv = path.join(desktop, 'target', 'site', 'jacoco', 'jacoco.csv');

assert.ok(fs.existsSync(path.join(desktop, 'pom.xml')), 'desktop/ Maven 工程必须存在');
const javaHomeCheck = spawnSync('mvn', ['-version'], { encoding: 'utf8' });
assert.equal(javaHomeCheck.status, 0, `mvn 不可用（REQ-20261023-001 Java 门禁需要 JDK 25 + Maven）：${javaHomeCheck.stderr || ''}`);
assert.match(javaHomeCheck.stdout, /Java version: 25/, 'Java 门禁需要 JDK 25（人工定界 q1）');

const build = spawnSync('mvn', ['-f', path.join(desktop, 'pom.xml'), 'verify'], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 * 1024,
  timeout: 170_000,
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
assert.ok(gated.length >= 25, `门禁包类数量异常（board.core/board.vm 至少 25 类，得到 ${gated.length}）`);
const missed = gated.filter((r) => Number(r[missIdx]) > 0);
assert.deepEqual(
  missed.map((r) => `${r[pkgIdx]}.${r[clsIdx]}(missed=${r[missIdx]})`),
  [],
  'board.core / board.vm 各类分支必须零遗漏（JaCoCo CSV 自证）',
);
console.log(`✓ Java 门禁通过：board.core/board.vm ${gated.length} 类分支覆盖 100%（JaCoCo CSV 断言）`);
